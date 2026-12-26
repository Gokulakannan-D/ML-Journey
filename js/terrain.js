/* The 3D landscape. A valley drawn with WebGL2 and nothing else: no libraries.
   A path winds down the valley floor from a high ridge (the start) to a glowing bowl (the goal).
   You are a point of light on that path. Lower ground means lower loss, as in a training run.

   J.terrain.supported()                       can this browser draw it
   J.terrain.create(canvas, { mode, stops })   one view: mode 'hero' is a chase camera, 'stage' an overview you can turn
                                               (view.ready: a promise kept once the view has drawn its first picture)
   What a view can do is listed where it is built, near the end of this file.
   The page must give the canvas its size with CSS; this file only sets how many pixels it draws. */
(function () {
  'use strict';
  const J = window.J = window.J || {};

  /* ---------- small maths ---------- */
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const ease = t => t * t * (3 - 2 * t);
  const RAD = Math.PI / 180;

  /* the same "random" numbers every time, so the valley never changes shape */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* smooth noise (Perlin), about -1..1 */
  function makeNoise(seed) {
    const rnd = rng(seed), perm = [], p = new Uint8Array(512);
    for (let i = 0; i < 256; i++) perm.push(i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    function grad(h, x, y) {
      switch (h & 7) {
        case 0: return x + y; case 1: return x - y; case 2: return y - x; case 3: return -x - y;
        case 4: return x; case 5: return -x; case 6: return y; default: return -y;
      }
    }
    return function (x, y) {
      const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fade(fx), v = fade(fy);
      const xi = X & 255, yi = Y & 255, a = p[xi] + yi, b = p[xi + 1] + yi;
      return lerp(lerp(grad(p[a], fx, fy), grad(p[b], fx - 1, fy), u), lerp(grad(p[a + 1], fx, fy - 1), grad(p[b + 1], fx - 1, fy - 1), u), v);
    };
  }
  /* layers of noise added up, each finer and fainter than the last. keep (optional) is how many layers to use, and need not be whole:
     far ground is drawn with big cells, and a bump smaller than its cell would only show as jitter */
  function fbm(noise, x, y, octaves, keep) {
    let amp = 0.5, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      const w = keep === undefined ? 1 : clamp(keep - i, 0, 1);
      if (w > 0) sum += amp * noise(x * f, y * f) * w;
      norm += amp; amp *= 0.5; f *= 2.03;
    }
    return sum / norm;
  }

  /* 4x4 matrices, stored column by column as WebGL wants them */
  function perspective(out, fovy, aspect, near, far, shiftX, shiftY) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect; out[5] = f;
    out[8] = -(shiftX || 0); out[9] = -(shiftY || 0);          // lens shift: moves the whole picture on screen
    out[10] = (far + near) * nf; out[11] = -1; out[14] = 2 * far * near * nf;
    return out;
  }
  function lookAt(out, e, c) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = zz, xy = 0, xz = -zx;                                // up is always +y
    l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
    out[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
    out[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
    out[15] = 1;
    return out;
  }
  function multiply(out, a, b) {
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
    }
    return out;
  }

  /* a value that glides to its target and settles without overshoot */
  function spring(x) { return { x: x, v: 0, to: x }; }
  function springStep(s, omega, dt) {
    const d = s.x - s.to, e = Math.exp(-omega * dt), k = (s.v + omega * d) * dt;
    s.x = s.to + (d + k) * e;
    s.v = (s.v - omega * k) * e;
    return Math.abs(s.x - s.to) > 1e-4 || Math.abs(s.v) > 1e-4;
  }
  function springSnap(s) { s.x = s.to; s.v = 0; }

  /* ---------- the world: built once, shared by every view ---------- */
  const C = {
    X0: -11, X1: 11, Z0: -5.5, Z1: 31.5,     // the ground, in world units (x across, z along, y up)
    NX: 200, NZ: 300,                         // cells across and along
    PZ0: 0, PZ1: 26,                          // the path starts at this z and ends at this z
    SWING: 4.0, TURNS: 1.38,                  // how far the path swings, and how many times
    FLOOR: 4.8,                               // how high the start sits above the goal
    WALL: 3.3,                                // how high the valley sides rise
    BOWL: 0.95,                               // depth of the bowl at the goal
    STEP: 0.25,                               // height between two contour lines
    FAR: 120, HAZE: 70,                        // the model view: the land goes on this far from the middle of the valley; from HAZE on it sinks into the page colour
    LIFT: 0.05,                               // the path floats this far above the ground
    DROPS: 300, TRACK: 72, STRIDE: 0.17       // drops of light that roll downhill: how many, samples each, step length
  };
  let world = null;

  function buildWorld() {
    const noiseA = makeNoise(20261226), noiseB = makeNoise(4177);
    const zSpan = C.PZ1 - C.PZ0;
    const pathX = s => C.SWING * Math.pow(Math.max(0, 1 - s), 1.15) * Math.sin(2 * Math.PI * C.TURNS * s + 0.55);
    const slope = s => { const a = Math.max(0, s - 5e-4), b = Math.min(1, s + 5e-4); return (pathX(b) - pathX(a)) / (b - a) / zSpan; };
    const goal = { x: pathX(1), y: 0, z: C.PZ1 };
    /* small hollows beside the path: local minima, the places a learner can get stuck */
    const hollows = [
      { s: 0.27, off: 3.5, r: 1.15, deep: 1.3 },
      { s: 0.53, off: -3.4, r: 1.2, deep: 1.35 },
      { s: 0.77, off: 3.3, r: 1.05, deep: 1.15 }
    ].map(h => ({ x: pathX(h.s) + h.off, z: C.PZ0 + zSpan * h.s, r: h.r, deep: h.deep }));

    const info = { d: 0, s: 0 };
    /* the height of the ground at a point. cell (optional) is the size of the cell that point is drawn with, for the far land:
       there the fine bumps are left out, more of them the bigger the cell (a bump needs about four cells to show) */
    const OCT = Math.log(2.03), layers = (cell, f) => Math.log(0.25 / (cell * f)) / OCT + 1;
    function field(x, z, cell) {
      const zc = clamp(z, C.PZ0, C.PZ1), s = (zc - C.PZ0) / zSpan;
      const m = slope(s), across = (x - pathX(s)) / Math.sqrt(1 + m * m), past = z - zc;
      const d = Math.sqrt(across * across + past * past);
      let h = C.FLOOR * Math.pow(1 - s, 1.3);                       // the floor falls from the start to the goal
      if (past < 0) h += 1.6 * smooth(0, 5, -past);                  // behind the start the ground keeps climbing: the far ridge
      const wide = lerp(4.8, 5.8, smooth(0.7, 1, s));
      h += C.WALL * (1 - Math.exp(-(d * d) / (wide * wide)));       // the sides
      const rough = smooth(2.0, 7.0, d);                             // the floor stays smooth, the ridges get rough
      const kA = cell ? layers(cell, 0.19) : undefined, kB = cell ? layers(cell, 0.12) : undefined, kC = cell ? layers(cell, 0.47) : undefined;
      h += rough * (2.3 * fbm(noiseA, x * 0.19, z * 0.19, 4, kA) + 1.5 * (0.5 - Math.abs(fbm(noiseB, x * 0.12 + 3.3, z * 0.12 - 1.7, 3, kB)) * 2.2) + 0.55 * fbm(noiseB, x * 0.47 - 6.1, z * 0.47 + 2.9, 3, kC));
      h += 0.05 * smooth(0.5, 2.6, d) * noiseA(x * 0.83 + 9.1, z * 0.83 - 4.2) * (cell ? clamp(layers(cell, 0.83), 0, 1) : 1);
      for (let i = 0; i < hollows.length; i++) {
        const q = hollows[i], ex = x - q.x, ez = z - q.z;
        h -= q.deep * Math.exp(-(ex * ex + ez * ez) / (q.r * q.r));
      }
      const gx = x - goal.x, gz = z - goal.z;
      h -= C.BOWL * Math.exp(-(gx * gx + gz * gz) / 3.2);            // the bowl at the goal
      info.d = d; info.s = s;
      return h;
    }

    /* the path, first by z, then re-spaced so that t counts distance walked */
    const RAW = 2400, rx = new Float32Array(RAW + 1), rz = new Float32Array(RAW + 1), rl = new Float32Array(RAW + 1);
    for (let i = 0; i <= RAW; i++) {
      const s = i / RAW;
      rx[i] = pathX(s); rz[i] = C.PZ0 + zSpan * s;
      if (i) rl[i] = rl[i - 1] + Math.hypot(rx[i] - rx[i - 1], rz[i] - rz[i - 1]);
    }
    const LEN = rl[RAW], M = 420;
    const PX = new Float32Array(M), PY = new Float32Array(M), PZ = new Float32Array(M), TX = new Float32Array(M), TZ = new Float32Array(M);
    for (let i = 0, j = 0; i < M; i++) {
      const want = LEN * i / (M - 1);
      while (j < RAW - 1 && rl[j + 1] < want) j++;
      const u = clamp((want - rl[j]) / (rl[j + 1] - rl[j] || 1), 0, 1);
      PX[i] = lerp(rx[j], rx[j + 1], u); PZ[i] = lerp(rz[j], rz[j + 1], u);
    }
    for (let i = 0; i < M; i++) {
      const a = Math.max(0, i - 1), b = Math.min(M - 1, i + 1), l = Math.hypot(PX[b] - PX[a], PZ[b] - PZ[a]) || 1;
      TX[i] = (PX[b] - PX[a]) / l; TZ[i] = (PZ[b] - PZ[a]) / l;
    }
    /* how much of the path is walked (0..1) by the time you are this far down the valley (0..1) */
    const tOfS = s => { const f = clamp(s, 0, 1) * RAW, i = Math.min(RAW - 1, Math.floor(f)); return lerp(rl[i], rl[i + 1], f - i) / LEN; };

    /* heights on a grid */
    const nx1 = C.NX + 1, nz1 = C.NZ + 1, cellX = (C.X1 - C.X0) / C.NX, cellZ = (C.Z1 - C.Z0) / C.NZ;
    const H = new Float32Array(nx1 * nz1), Dd = new Float32Array(nx1 * nz1), Tt = new Float32Array(nx1 * nz1);
    let yMin = 1e9, yMax = -1e9;
    for (let iz = 0; iz < nz1; iz++) {
      const z = C.Z0 + cellZ * iz;
      for (let ix = 0; ix < nx1; ix++) {
        const i = iz * nx1 + ix, h = field(C.X0 + cellX * ix, z);
        H[i] = h; Dd[i] = info.d; Tt[i] = tOfS(info.s);
        if (h < yMin) yMin = h;
        if (h > yMax) yMax = h;
      }
    }
    function heightAt(x, z) {
      const fx = clamp((x - C.X0) / cellX, 0, C.NX), fz = clamp((z - C.Z0) / cellZ, 0, C.NZ);
      const ix = Math.min(C.NX - 1, Math.floor(fx)), iz = Math.min(C.NZ - 1, Math.floor(fz));
      const u = fx - ix, v = fz - iz, i = iz * nx1 + ix;
      return lerp(lerp(H[i], H[i + 1], u), lerp(H[i + nx1], H[i + nx1 + 1], u), v);
    }
    for (let i = 0; i < M; i++) PY[i] = heightAt(PX[i], PZ[i]);
    goal.y = heightAt(goal.x, goal.z);

    /* a point on the path: t = 0 the start, t = 1 the goal; outside that it runs straight on */
    function pathAt(t, out) {
      out = out || {};
      if (t <= 0 || t >= 1) {
        const e = t <= 0 ? 0 : M - 1, over = (t <= 0 ? t : t - 1) * LEN;
        out.x = PX[e] + TX[e] * over; out.z = PZ[e] + TZ[e] * over;
        out.tx = TX[e]; out.tz = TZ[e];
        out.y = over === 0 ? PY[e] : heightAt(out.x, out.z);
        return out;
      }
      const f = t * (M - 1), i = Math.floor(f), u = f - i;
      out.x = lerp(PX[i], PX[i + 1], u); out.y = lerp(PY[i], PY[i + 1], u); out.z = lerp(PZ[i], PZ[i + 1], u);
      const tx = lerp(TX[i], TX[i + 1], u), tz = lerp(TZ[i], TZ[i + 1], u), l = Math.hypot(tx, tz) || 1;
      out.tx = tx / l; out.tz = tz / l;
      return out;
    }

    /* the model view sets its stops out so that they come out evenly spaced down the screen as it looks at rest (HOME_AZ, HOME_EL), each with room
       for its name. spread(t) is how much of the path is walked at the place a share t of the way down the screen, from the start (0) to the goal (1) */
    const SPREAD = 96;
    let down = null;
    function spread(t) {
      if (!down) {
        const D = 90, LABEL = 0.9;                                 // about how far back that camera stands; how far above the ground the names sit
        const bx = Math.cos(HOME_EL) * Math.sin(HOME_AZ), by = Math.sin(HOME_EL), bz = Math.cos(HOME_EL) * Math.cos(HOME_AZ);   // from the middle of the valley to the eye
        const ux = -by * Math.sin(HOME_AZ), uy = Math.cos(HOME_EL), uz = -by * Math.cos(HOME_AZ);                                // up on screen
        down = new Float32Array(SPREAD + 1);
        for (let k = 0; k <= SPREAD; k++) {                         // how far down the screen each place on the path is
          const s = k / SPREAD, x = pathX(s), z = C.PZ0 + zSpan * s;
          const px = x - centre[0], py = heightAt(x, z) + LABEL - centre[1], pz = z - centre[2];
          down[k] = -(px * ux + py * uy + pz * uz) / (D - (px * bx + py * by + pz * bz));
        }
        const first = down[0], whole = down[SPREAD] - first;
        for (let k = 0; k <= SPREAD; k++) down[k] = k ? Math.max(down[k - 1], (down[k] - first) / whole) : 0;      // 0 at the start, 1 at the goal, never backwards
      }
      t = clamp(t, 0, 1);
      let a = 0, b = SPREAD;
      while (b - a > 1) { const m = (a + b) >> 1; if (down[m] <= t) a = m; else b = m; }
      const gap = down[b] - down[a];
      return tOfS((a + (gap > 1e-9 ? (t - down[a]) / gap : 0)) / SPREAD);
    }

    /* the ground as triangles. Each corner: position 3, normal 3, (how far along the path, distance from it) 2 */
    const FL = 8;
    const verts = new Float32Array(nx1 * nz1 * FL);
    for (let iz = 0; iz < nz1; iz++) {
      for (let ix = 0; ix < nx1; ix++) {
        const i = iz * nx1 + ix, o = i * FL;
        const hx = (H[i + (ix < C.NX ? 1 : 0)] - H[i - (ix > 0 ? 1 : 0)]) / ((ix > 0 && ix < C.NX ? 2 : 1) * cellX);
        const hz = (H[i + (iz < C.NZ ? nx1 : 0)] - H[i - (iz > 0 ? nx1 : 0)]) / ((iz > 0 && iz < C.NZ ? 2 : 1) * cellZ);
        const l = Math.hypot(hx, 1, hz);
        verts[o] = C.X0 + cellX * ix; verts[o + 1] = H[i]; verts[o + 2] = C.Z0 + cellZ * iz;
        verts[o + 3] = -hx / l; verts[o + 4] = 1 / l; verts[o + 5] = -hz / l;
        verts[o + 6] = Tt[i]; verts[o + 7] = Dd[i];
      }
    }
    const surfaceCount = C.NX * C.NZ * 6;
    const index = new Uint32Array(surfaceCount);
    let k = 0;
    for (let iz = 0; iz < C.NZ; iz++) {
      for (let ix = 0; ix < C.NX; ix++) {
        const a = iz * nx1 + ix, b = a + 1, c = a + nx1, d = c + 1;
        index[k++] = a; index[k++] = c; index[k++] = b; index[k++] = b; index[k++] = c; index[k++] = d;
      }
    }
    /* the land beyond the valley, for the model view: the same ground carried on in every direction. It is laid out in rings around the
       valley, and each ring's cells are twice the size of those in the ring inside it, so far land costs little. It is made the first
       time a model view asks for it. Its corners are laid out like the valley's */
    let far = null;
    function apron() {
      if (far) return far;
      const cx = centre[0], cz = centre[2], big = Math.max(cellX, cellZ), THICK = 20;      // THICK: how many cells thick a ring is
      const out = [], idx = [], ids = new Map(), kept = [];
      let inner = { a: 0, b: C.NX, c: 0, d: C.NZ }, ring = inner, level = 0;               // boxes, counted in valley cells. The first one is the valley itself
      /* one corner of the far land, at place (i, j) on the valley's grid carried outward */
      function corner(i, j) {
        const key = (i + 30000) * 60000 + (j + 30000);
        let v = ids.get(key);
        if (v !== undefined) return v;
        v = out.length / FL;
        if (i >= 0 && i <= C.NX && j >= 0 && j <= C.NZ) {             // on the valley's edge: the very same corner, so the two meet without a seam
          const o = (j * nx1 + i) * FL;
          for (let n = 0; n < FL; n++) out.push(verts[o + n]);
          kept[v] = true;
        } else {
          /* how far out through its ring this corner lies, 0 to 1. The fine bumps thin out by that, so they fade smoothly from ring to ring */
          const ux = i < inner.a ? (inner.a - i) / (inner.a - ring.a) : i > inner.b ? (i - inner.b) / (ring.b - inner.b) : 0;
          const uz = j < inner.c ? (inner.c - j) / (inner.c - ring.c) : j > inner.d ? (j - inner.d) / (ring.d - inner.d) : 0;
          const x = C.X0 + cellX * i, z = C.Z0 + cellZ * j;
          out.push(x, field(x, z, big * Math.pow(2, level - 1 + Math.max(ux, uz))), z, 0, 1, 0, tOfS(info.s), info.d);
        }
        ids.set(key, v);
        return v;
      }
      while (level < 9 && (C.X0 + cellX * inner.a > cx - C.FAR || C.X0 + cellX * inner.b < cx + C.FAR || C.Z0 + cellZ * inner.c > cz - C.FAR || C.Z0 + cellZ * inner.d < cz + C.FAR)) {
        level++;
        const S = 1 << level, two = 2 * S, reach = THICK * S, h = S / 2;                   // S: the size of this ring's cells. Its outer edge is rounded to two of them, so the next ring lines up
        ring = { a: Math.floor((inner.a - reach) / two) * two, b: Math.ceil((inner.b + reach) / two) * two, c: Math.floor((inner.c - reach) / two) * two, d: Math.ceil((inner.d + reach) / two) * two };
        for (let j = ring.c; j < ring.d; j += S) {
          const inZ = j >= inner.c && j < inner.d;
          for (let i = ring.a; i < ring.b; i += S) {
            const inX = i >= inner.a && i < inner.b;
            if (inX && inZ) continue;                                 // finer land already lies here
            if (Math.hypot(C.X0 + cellX * (i + h) - cx, C.Z0 + cellZ * (j + h) - cz) > C.FAR + big * S * 1.5) continue;   // past the horizon: never seen
            const A = corner(i, j), B = corner(i + S, j), Cc = corner(i, j + S), Dd = corner(i + S, j + S);
            /* a cell that lies against the finer ring inside has one more corner halfway along that side: the triangles fan out from it, so nothing gapes */
            const fan = inZ && i + S === inner.a ? [corner(i + S, j + h), B, A, Cc, Dd] : inZ && i === inner.b ? [corner(i, j + h), Cc, Dd, B, A]
              : inX && j + S === inner.c ? [corner(i + h, j + S), Dd, B, A, Cc] : inX && j === inner.d ? [corner(i + h, j), A, Cc, Dd, B] : null;
            if (fan) idx.push(fan[0], fan[1], fan[2], fan[0], fan[2], fan[3], fan[0], fan[3], fan[4]);
            else idx.push(A, Cc, B, B, Cc, Dd);
          }
        }
        inner = ring;
      }
      /* which way each corner faces: the average of the triangles around it (corners shared with the valley keep the valley's own) */
      const count = out.length / FL, lean = new Float32Array(count * 3);
      for (let t = 0; t < idx.length; t += 3) {
        const p = idx[t] * FL, q = idx[t + 1] * FL, r = idx[t + 2] * FL;
        const ux = out[q] - out[p], uy = out[q + 1] - out[p + 1], uz = out[q + 2] - out[p + 2], vx = out[r] - out[p], vy = out[r + 1] - out[p + 1], vz = out[r + 2] - out[p + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }                // the side that faces up
        for (let n = 0; n < 3; n++) { const w = idx[t + n] * 3; lean[w] += nx; lean[w + 1] += ny; lean[w + 2] += nz; }
      }
      for (let v = 0; v < count; v++) {
        if (kept[v]) continue;
        const l = Math.hypot(lean[v * 3], lean[v * 3 + 1], lean[v * 3 + 2]) || 1;
        out[v * FL + 3] = lean[v * 3] / l; out[v * FL + 4] = lean[v * 3 + 1] / l; out[v * FL + 5] = lean[v * 3 + 2] / l;
      }
      /* the height of the land anywhere: exact in the valley, a good guess beyond it (read off a grid with cells one unit wide).
         The grid reaches as far as a hill could still stand between the eye and the path */
      const REACH = 48, gx = cx - REACH, gz = cz - REACH, GN = 2 * REACH, row = GN + 1, grid = new Float32Array(row * row);
      for (let j = 0; j <= GN; j++) for (let i = 0; i <= GN; i++) grid[j * row + i] = field(gx + i, gz + j, 1);
      function landAt(x, z) {
        if (x >= C.X0 && x <= C.X1 && z >= C.Z0 && z <= C.Z1) return heightAt(x, z);
        const fx = x - gx, fz = z - gz;
        if (fx < 0 || fz < 0 || fx >= GN || fz >= GN) return -1e9;   // off the land altogether
        const i = Math.floor(fx), j = Math.floor(fz), o = j * row + i, u = fx - i, v = fz - j;
        return lerp(lerp(grid[o], grid[o + 1], u), lerp(grid[o + row], grid[o + row + 1], u), v);
      }
      return (far = { verts: new Float32Array(out), index: new Uint32Array(idx), heightAt: landAt });
    }

    /* the path as a strip: two corners per sample. Each: position 3, direction 3, (side, t, distance walked) 3 */
    const ribbon = new Float32Array(M * 2 * 9);
    for (let i = 0; i < M; i++) {
      const a = Math.max(0, i - 1), b = Math.min(M - 1, i + 1);
      let dx = PX[b] - PX[a], dy = PY[b] - PY[a], dz = PZ[b] - PZ[a];
      const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      for (let sd = 0; sd < 2; sd++) {
        const o = (i * 2 + sd) * 9;
        ribbon[o] = PX[i]; ribbon[o + 1] = PY[i] + C.LIFT; ribbon[o + 2] = PZ[i];
        ribbon[o + 3] = dx; ribbon[o + 4] = dy; ribbon[o + 5] = dz;
        ribbon[o + 6] = sd ? 1 : -1; ribbon[o + 7] = i / (M - 1); ribbon[o + 8] = LEN * i / (M - 1);
      }
    }

    /* drops of light that roll downhill (gradient descent). Each drop's whole track is worked out here, once.
       Each sample: where it is 3, the next sample 3, (sample number, this drop's time offset, its speed) 3 */
    const rnd = rng(77123), NP = C.DROPS, NK = C.TRACK;
    const drops = new Float32Array(NP * NK * 9), dropLines = new Uint32Array(NP * (NK - 1) * 2);
    const track = new Float32Array(NK * 3);
    let dl = 0;
    for (let p = 0; p < NP; p++) {
      let x = 0, z = 0;
      for (let tries = 0; tries < 40; tries++) {                    // start on a slope, not on the path itself
        x = lerp(C.X0 + 0.8, C.X1 - 0.8, rnd()); z = lerp(C.Z0 + 1.5, C.Z1 - 1.5, rnd());
        field(x, z);
        if (info.d > 1.6 && info.d < 8.5) break;
      }
      let stuck = false;
      for (let s = 0; s < NK; s++) {
        const y = heightAt(x, z);
        track[s * 3] = x; track[s * 3 + 1] = y + 0.06; track[s * 3 + 2] = z;
        if (stuck) continue;
        const gx = (heightAt(x + 0.12, z) - heightAt(x - 0.12, z)) / 0.24, gz = (heightAt(x, z + 0.12) - heightAt(x, z - 0.12)) / 0.24;
        const g = Math.hypot(gx, gz);
        if (g < 0.012) { stuck = true; continue; }
        const nx = clamp(x - gx / g * C.STRIDE, C.X0 + 0.2, C.X1 - 0.2), nz = clamp(z - gz / g * C.STRIDE, C.Z0 + 0.2, C.Z1 - 0.2);
        if (heightAt(nx, nz) > y - 0.0015) { stuck = true; continue; }   // nowhere lower to go: it has found a minimum
        x = nx; z = nz;
      }
      const offset = rnd(), speed = 0.75 + rnd() * 0.6;
      for (let s = 0; s < NK; s++) {
        const o = (p * NK + s) * 9, n = Math.min(NK - 1, s + 1);
        drops[o] = track[s * 3]; drops[o + 1] = track[s * 3 + 1]; drops[o + 2] = track[s * 3 + 2];
        drops[o + 3] = track[n * 3]; drops[o + 4] = track[n * 3 + 1]; drops[o + 5] = track[n * 3 + 2];
        drops[o + 6] = s; drops[o + 7] = offset; drops[o + 8] = speed;
        if (s < NK - 1) { dropLines[dl++] = p * NK + s; dropLines[dl++] = p * NK + s + 1; }
      }
    }

    let minX = 1e9, maxX = -1e9;
    for (let i = 0; i < M; i++) { if (PX[i] < minX) minX = PX[i]; if (PX[i] > maxX) maxX = PX[i]; }
    const centre = [(minX + maxX) / 2, C.FLOOR * 0.36, (C.PZ0 + C.PZ1) / 2];

    return {
      M: M, LEN: LEN, PX: PX, PY: PY, PZ: PZ, TX: TX, TZ: TZ,
      heightAt: heightAt, pathAt: pathAt, spread: spread, goal: goal, yMin: yMin, yMax: yMax,
      centre: centre,
      verts: verts, index: index, surfaceCount: surfaceCount, apron: apron,
      ribbon: ribbon, drops: drops, dropLines: dropLines
    };
  }
  function getWorld() { return world || (world = buildWorld()); }

  /* ---------- shaders (GLSL ES 3.00) ---------- */
  const HASH = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;
  const FOG = `
uniform vec3 uFog;                       // x: thickness, y: where it starts, z: how sharply it sets in
float fogAt(float d) { return 1.0 - exp(-pow(max(d - uFog.y, 0.0) * uFog.x, uFog.z)); }`;

  /* the backdrop: the page colour, with a soft light where the goal is */
  const BG_VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
  const BG_FS = `#version 300 es
precision highp float;
uniform vec3 uBg, uAccent;                // uAccent here is the colour of the haze
uniform vec2 uSize;
uniform vec4 uGlow;                      // x, y: the goal on screen in pixels, z: strength, w: 1 = glow adds light
out vec4 o;
${HASH}
void main() {
  vec2 q = (gl_FragCoord.xy - uGlow.xy) / uSize.y;
  float near = exp(-dot(q, q) * 9.0), wide = exp(-(q.x * q.x * 0.8 + q.y * q.y * 5.0) * 2.2);
  float g = (near * 0.20 + wide * 0.085) * uGlow.z;
  vec3 c = mix(mix(uBg, uAccent, g * 0.35), uBg + uAccent * g, uGlow.w);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * 1.6;       // a grain so soft gradients do not show steps
  o = vec4(c, 1.0);
}`;

  /* the ground */
  const LAND_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aPath;      // how far along the path this ground is (0..1), and how far from the path
uniform mat4 uViewProj;
out vec3 vPos; out vec3 vNor; out vec2 vPath;
void main() {
  vPos = aPos; vNor = aNor; vPath = aPath;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;
  const LAND_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec2 vPath;
uniform vec3 uRamp[6];                   // colours from high ground down to the goal
uniform float uStop[6];                  // the heights those colours sit at
uniform vec3 uBg, uLine, uAccent, uEye, uGoal;
uniform vec4 uYou;                       // x, y: where you are on the ground (world x and z); w: strength of the light around you
uniform vec4 uPulse[3];                  // rings sent out by pulse(): x, y: centre (world x and z); z: seconds since it began; w: strength
uniform int uPulses;                     // how many of them are alive right now
uniform vec4 uBox;                       // the edges of the ground: x0, x1, z0, z1
uniform float uMelt;                     // 1 = the ground fades out before the edges of that box (the chase view), 0 = it does not (the model view)
uniform vec4 uRim;                       // the horizon: x, y: its middle on the ground (world x and z); z, w: between these two distances from it the land sinks into the page colour
uniform vec4 uK;                         // x: line strength, y: 1 = glow adds light (dark), 0 = glow is paint (daylight), z: time, w: line width in pixels
uniform vec4 uK2;                        // x: how far along the path you are, y: height between contour lines, z: motion on (1) or off (0), w: strength of the goal's light
out vec4 o;
${HASH}
${FOG}
vec3 ramp(float h) {
  vec3 c = uRamp[0];
  for (int i = 0; i < 5; i++) {
    float k = clamp((uStop[i] - h) / (uStop[i] - uStop[i + 1]), 0.0, 1.0);
    c = mix(c, uRamp[i + 1], k * k * (3.0 - 2.0 * k));
  }
  return c;
}
/* a thin line wherever v crosses a whole number, the same width on screen near or far */
float lineAt(float v, float px) {
  float w = max(fwidth(v), 0.0006);
  float d = abs(fract(v - 0.5) - 0.5) / w;
  return (1.0 - smoothstep(px * 0.5 - 0.5, px * 0.5 + 0.5, d)) * (1.0 - smoothstep(0.30, 0.66, w));
}
void main() {
  float add = uK.y, time = uK.z, px = uK.w;
  vec3 toEye = uEye - vPos;
  float dist = length(toEye);
  vec3 V = toEye / dist;
  float fog = fogAt(dist);

  /* everything that needs to know how fast a value changes across the screen is worked out here, before any branch */
  float hs = vPos.y / uK2.y;
  float minor = lineAt(hs, px), major = lineAt(hs / 5.0, 1.5 * px);
  float grid = max(lineAt(vPos.x, px), lineAt(vPos.z, px)) * (1.0 - smoothstep(9.0, 26.0, dist));
  float dy = distance(vPos.xz, uYou.xy);
  float aw = max(fwidth(dy), 1e-4);

  vec3 n = normalize(vNor);
  vec3 base = ramp(vPos.y);
  vec3 hue = base / max(max(base.r, max(base.g, base.b)), 0.12);     // the same colour at full strength, for the lines

  /* light: one soft lamp from the side, a little from the sky, a sheen on slopes that turn away */
  vec3 L = normalize(vec3(-0.52, 0.72, -0.46));
  float dif = clamp(dot(n, L), 0.0, 1.0);
  float sky = n.y * 0.5 + 0.5;
  float rim = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);
  vec3 night = base * (0.17 + 0.44 * dif + 0.09 * sky) + (base + 0.04) * rim * 0.24;
  vec3 day = base * (0.76 + 0.26 * dif + 0.04 * sky) - vec3(0.10, 0.09, 0.07) * (1.0 - n.y) * 1.6;
  vec3 col = mix(day, night, add);

  /* ground you have already covered is a little more alive than ground still ahead */
  float passed = 1.0 - smoothstep(uK2.x - 0.012, uK2.x + 0.03, vPath.x);
  float beside = exp(-vPath.y * vPath.y / 10.0);
  col *= mix(1.0, mix(0.90, 1.12, passed * beside), add);

  /* contour lines, every fifth one stronger, and a fine grid */
  float run = fract(vPath.x * 2.5 - time * 0.045);                   // a slow wave of light that rolls down the valley
  float wave = exp(-run * 7.0) * smoothstep(0.0, 0.07, run) * 1.4 * uK2.z * beside;
  float away = (1.0 - uMelt) * smoothstep(9.0, 24.0, vPath.y);          // the model view: far from the path the land goes quiet, so the valley is what you look at
  float la = uK.x * (minor * (1.0 - away) * mix(1.0, 1.7, add) + major * (1.0 - 0.62 * away) * mix(2.0, 3.4, add) + grid * 0.3) * (1.0 + wave * 0.9);
  vec3 lc = mix(uLine, hue, 0.62 * add);
  lc = mix(lc, uAccent, passed * beside * 0.5 * add);
  col = mix(col, lc, clamp(la, 0.0, 1.0));

  float dg = distance(vPos.xz, uGoal.xz);
  col = mix(col, uBg + uAccent * exp(-dg * dg / 90.0) * 0.06 * add, fog);         // far ground fades into the dark; near the goal the haze carries its light

  /* light added on top: the goal, you, and the rings sent out by pulse() */
  float breathe = 0.84 + 0.16 * sin(time * 1.3) * uK2.z;
  float glow = exp(-dg * dg / 3.4) * uK2.w * breathe;
  glow += (0.5 + 0.5 * sin(dg * 5.2 + time * 1.5)) * exp(-dg * dg / 9.0) * 0.09 * uK2.z;    // rings closing in on the goal
  glow += (minor + major) * exp(-dg * dg / 7.0) * 0.30;
  glow += exp(-dy * dy / 1.6) * 0.13 * uYou.w;
  glow += (1.0 - smoothstep(0.012, 0.012 + aw * 1.5, abs(dy - 0.30))) * 0.7 * uYou.w;         // the ring you stand in
  float pp = fract(time * 0.42);
  glow += (1.0 - smoothstep(0.016, 0.016 + aw * 2.0, abs(dy - (0.30 + pp * 1.3)))) * (1.0 - pp) * (1.0 - pp) * 0.5 * uYou.w * uK2.z;
  for (int i = 0; i < 3; i++) {
    if (i >= uPulses) break;
    vec4 p = uPulse[i];
    float dp = distance(vPos.xz, p.xy), rad = p.z * 7.0, life = clamp(1.0 - p.z / 2.4, 0.0, 1.0);
    float ring = exp(-pow((dp - rad) / 0.34, 2.0)) + 0.35 * exp(-pow((dp - rad) / 1.3, 2.0)) * step(dp, rad);
    glow += ring * life * life * p.w * (0.50 + 1.5 * (minor + major));
  }
  glow *= 1.0 - fog * 0.55;
  col = mix(mix(col, uAccent, clamp(glow * 0.5, 0.0, 0.7)), col + uAccent * glow, add);
  float rimDist = min(min(vPos.x - uBox.x, uBox.y - vPos.x), min(vPos.z - uBox.z, uBox.w - vPos.z));
  col = mix(col, uBg, uMelt * (1.0 - smoothstep(0.0, 3.2, rimDist)));
  col = mix(col, uBg, smoothstep(uRim.z, uRim.w, distance(vPos.xz, uRim.xy)));       // far land sinks into the page colour, like a horizon in haze
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * 1.6;                 // a grain so soft gradients do not show steps
  o = vec4(col, 1.0);
}`;

  /* a strip that turns to face the eye: the path, and the short spurs to side stops */
  const RIBBON_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aDir;
layout(location = 2) in vec3 aInfo;      // side (-1 or 1), t along the path, distance walked
uniform mat4 uView, uProj;
uniform vec2 uSize;
uniform vec4 uW;                         // x: half width with its glow, y: half width of the bright core, z: thinnest core in pixels, w: pull toward the eye
out float vSide, vCore, vT, vLen, vDist;
void main() {
  vec4 vp = uView * vec4(aPos, 1.0);
  vec3 dir = normalize(mat3(uView) * aDir);
  vec3 side = cross(dir, normalize(-vp.xyz));
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  float pxPerUnit = uProj[1][1] * uSize.y * 0.5 / max(-vp.z, 0.05);
  float corePx = max(uW.y * pxPerUnit, uW.z);
  float halfPx = max(uW.x * pxPerUnit, corePx * 2.5);
  vec3 p = vp.xyz + side * (aInfo.x * halfPx / pxPerUnit);
  vCore = corePx / halfPx; vSide = aInfo.x; vT = aInfo.y; vLen = aInfo.z; vDist = length(vp.xyz);
  vec4 clip = uProj * vec4(p, 1.0);
  vec4 near = uProj * vec4(p.xy, min(p.z + uW.w, -0.06), 1.0);     // depth as if a little nearer, so the ground never bites into the glow
  clip.z = near.z / near.w * clip.w;
  gl_Position = clip;
}`;
  const RIBBON_FS = `#version 300 es
precision highp float;
in float vSide, vCore, vT, vLen, vDist;
uniform vec3 uColA, uColB;               // the part behind you, the part ahead
uniform vec4 uP;                         // x: how far along you are, y: time, z: motion on, w: length of one dash
uniform vec2 uA;                         // x: 1 = glow adds light, y: overall strength
out vec4 o;
${FOG}
void main() {
  float add = uA.x;
  float s = abs(vSide), aa = max(fwidth(s), 1e-4);
  float core = 1.0 - smoothstep(vCore - aa, vCore + aa, s);
  float halo = pow(max(1.0 - s, 0.0), 2.4);
  float edge = max(fwidth(vT) * 1.5, 1e-5);
  float done = 1.0 - smoothstep(uP.x - edge, uP.x + edge, vT);

  float q = fract(uP.y * 0.13 - vT * 6.0);                       // light running along the finished part, toward the goal
  float comet = exp(-q * 6.5) * smoothstep(0.0, 0.08, q) * 1.5 * uP.z;
  vec3 cd = mix(uColA, vec3(1.0), (0.30 + 0.55 * comet) * core * add);
  float ad = core * (0.90 + 0.10 * comet) + halo * (0.20 + 0.32 * comet) * mix(0.22, 1.0, add);

  float dl = vLen / uP.w, dw = max(fwidth(dl), 1e-4);            // the part still ahead: dashes, lit one after another like runway lights
  float dash = 1.0 - smoothstep(0.27 - dw, 0.27 + dw, abs(fract(dl) - 0.5));
  float q2 = fract(uP.y * 0.20 - vT * 8.0);
  float wave = exp(-q2 * 5.0) * smoothstep(0.0, 0.08, q2) * 1.4 * uP.z;
  vec3 ct = mix(uColB, uColA, wave * 0.75 * add);
  float at = core * dash * (0.50 + 0.50 * wave) + halo * dash * wave * 0.18 * add;

  vec3 col = mix(ct, cd, done);
  float a = clamp(mix(at, ad, done), 0.0, 1.0) * uA.y * (1.0 - fogAt(vDist) * 0.88);
  o = vec4(col * a, a * (1.0 - add));
}`;

  /* an upright beam of light at a stop */
  const BEAM_VS = `#version 300 es
layout(location = 0) in vec2 aQ;         // x: -1..1 across, y: 0..1 up
uniform mat4 uView, uProj;
uniform vec2 uSize;
uniform vec3 uBase;                      // the foot of the beam
uniform vec4 uW;                         // x: half width with its glow, y: half width of the core, z: thinnest core in pixels, w: height
out vec2 vQ; out float vCore, vDist;
void main() {
  vec3 up = mat3(uView) * vec3(0.0, 1.0, 0.0);
  vec3 c = (uView * vec4(uBase, 1.0)).xyz + up * (aQ.y * uW.w);
  vec3 side = cross(up, normalize(-c));
  float sl = length(side);
  side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
  float pxPerUnit = uProj[1][1] * uSize.y * 0.5 / max(-c.z, 0.05);
  float corePx = max(uW.y * pxPerUnit, uW.z);
  float halfPx = max(uW.x * pxPerUnit, corePx * 2.5);
  vec3 p = c + side * (aQ.x * halfPx / pxPerUnit);
  vQ = aQ; vCore = corePx / halfPx; vDist = length(c);
  vec4 clip = uProj * vec4(p, 1.0);
  vec4 near = uProj * vec4(p.xy, min(p.z + 0.14, -0.06), 1.0);
  clip.z = near.z / near.w * clip.w;
  gl_Position = clip;
}`;
  const BEAM_FS = `#version 300 es
precision highp float;
in vec2 vQ; in float vCore, vDist;
uniform vec3 uCol;
uniform vec4 uP;                         // x: strength, y: time, z: 1 = glow adds light, w: a different flicker for each beam
uniform float uF;                        // how much the fog dims it (the goal's beam stays bright from far away)
out vec4 o;
${FOG}
void main() {
  float add = uP.z;
  float s = abs(vQ.x), aa = max(fwidth(s), 1e-4);
  float core = 1.0 - smoothstep(vCore - aa, vCore + aa, s);
  float halo = pow(max(1.0 - s, 0.0), 2.6);
  float rise = pow(1.0 - vQ.y, 1.5);                              // fades as it climbs
  float foot = exp(-vQ.y * 9.0);
  float run = 0.86 + 0.14 * sin(vQ.y * 28.0 - uP.y * 2.6 + uP.w);
  float a = (core * (0.72 + 0.5 * foot) * run + halo * (0.20 + 0.55 * foot) * mix(0.25, 1.0, add)) * rise;
  a = clamp(a * uP.x, 0.0, 1.0) * (1.0 - fogAt(vDist) * uF);
  vec3 col = mix(uCol, vec3(1.0), core * 0.42 * add);
  o = vec4(col * a, a * (1.0 - add));
}`;

  /* a round light that always faces the eye: glows, and the ball that is you */
  const SPRITE_VS = `#version 300 es
layout(location = 0) in vec2 aQ;
uniform mat4 uView, uProj;
uniform vec2 uSize;
uniform vec4 uC;                         // centre, and radius
uniform vec2 uM;                         // x: smallest radius in pixels, y: pull toward the eye
out vec2 vUV; out float vDist;
void main() {
  vec3 c = (uView * vec4(uC.xyz, 1.0)).xyz;
  float pxPerUnit = uProj[1][1] * uSize.y * 0.5 / max(-c.z, 0.05);
  float r = max(uC.w, uM.x / pxPerUnit);
  vec2 q = vec2(aQ.x, aQ.y * 2.0 - 1.0);
  vec3 p = c + vec3(q * r, 0.0);
  vUV = q; vDist = length(c);
  vec4 clip = uProj * vec4(p, 1.0);
  vec4 near = uProj * vec4(p.xy, min(p.z + uM.y, -0.06), 1.0);
  clip.z = near.z / near.w * clip.w;
  gl_Position = clip;
}`;
  const SPRITE_FS = `#version 300 es
precision highp float;
in vec2 vUV; in float vDist;
uniform vec3 uCol;
uniform vec4 uP;                         // x: strength, y: 0 = soft glow, 1 = ball, z: 1 = glow adds light, w: how much the fog dims it
out vec4 o;
${FOG}
void main() {
  float add = uP.z;
  float r = length(vUV), aa = max(fwidth(r), 1e-4);
  float glow = max(exp(-r * r * 4.6) - 0.0101, 0.0);
  vec3 col = uCol; float a = glow;
  if (uP.y > 0.5) {
    float ball = 1.0 - smoothstep(0.50 - aa, 0.50 + aa, r);
    vec2 hp = vUV - vec2(-0.14, 0.17);
    float shine = exp(-dot(hp, hp) * 14.0);
    vec3 nightCol = mix(uCol, vec3(1.0), ball * (0.55 + 0.4 * (1.0 - r * 2.0)));
    float nightA = ball + (1.0 - ball) * glow * 1.5;
    float collar = 1.0 - smoothstep(0.66 - aa, 0.66 + aa, r);     // daylight: a white collar so the ball reads on any ground
    vec3 dayCol = mix(vec3(1.0), mix(uCol, vec3(1.0), shine * 0.6), ball);
    col = mix(dayCol, nightCol, add); a = mix(collar, nightA, add);
  }
  a = clamp(a * uP.x, 0.0, 1.0) * (1.0 - fogAt(vDist) * uP.w);
  o = vec4(col * a, a * (1.0 - add));
}`;

  /* a mark lying on the ground: the ring at each stop, the start, the goal */
  const DECAL_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUV;
uniform mat4 uViewProj;
uniform vec3 uEye;
out vec2 vUV; out float vDist;
void main() { vUV = aUV; vDist = distance(aPos, uEye); gl_Position = uViewProj * vec4(aPos, 1.0); }`;
  const DECAL_FS = `#version 300 es
precision highp float;
in vec2 vUV; in float vDist;
uniform vec3 uCol;
uniform vec4 uP;                         // x: strength, y: which mark, z: how full (0..1), w: lift from hover or focus (0..1)
uniform vec4 uQ;                         // x: time, y: 1 = glow adds light, z: motion on
out vec4 o;
${FOG}
float band(float r, float at, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(r - at)); }
float disc(float r, float at, float aa) { return 1.0 - smoothstep(at - aa, at + aa, r); }
void main() {
  float add = uQ.y, t = uQ.x, kind = uP.y, lift = uP.w;
  float r = length(vUV), aa = max(fwidth(r), 1e-4);
  float a = 0.0, hot = 0.0;
  if (kind < 0.5) {                      // later: a faint ring
    a = band(r, 0.46, 0.03, aa) * 0.9;
  } else if (kind < 1.5) {               // next: a ring and a dot
    a = band(r, 0.52, 0.036, aa) + disc(r, 0.11, aa) * 0.9;
  } else if (kind < 2.5) {               // now: a gauge that fills as the skill is learned, and a ripple
    float ang = fract(atan(vUV.x, vUV.y) / 6.2831853);
    float aw = aa / max(r * 6.2831853, 1e-3);
    float fill = smoothstep(-aw, aw, uP.z - ang) * step(0.0005, uP.z);
    float ring = band(r, 0.60, 0.046, aa);
    float ph = fract(t * 0.5);
    float ripple = band(r, 0.60 + 0.38 * ph, 0.026, aa) * (1.0 - ph) * uQ.z;
    a = ring * (0.30 + 0.70 * fill) + ripple * 0.75 + exp(-r * r * 6.0) * 0.24 + disc(r, 0.13, aa);
    hot = ring * fill * 0.35 + disc(r, 0.13, aa) * 0.5;
  } else if (kind < 3.5) {               // done: a solid ring, lit inside
    a = band(r, 0.58, 0.045, aa) + disc(r, 0.19, aa) + exp(-r * r * 4.0) * 0.18;
    hot = disc(r, 0.19, aa) * 0.25;
  } else if (kind < 4.5) {               // the goal: two rings, and marks turning slowly around them
    float turn = fract(atan(vUV.y, vUV.x) / 6.2831853 + t * 0.015 * uQ.z);
    float ticks = 1.0 - smoothstep(0.20, 0.26, abs(fract(turn * 28.0) - 0.5));
    a = band(r, 0.30, 0.022, aa) + band(r, 0.55, 0.016, aa) * 0.8 + band(r, 0.84, 0.035, aa) * ticks * 0.75;
    hot = band(r, 0.30, 0.022, aa) * 0.4;
  } else if (kind < 5.5) {               // the start: a thin double ring
    a = band(r, 0.52, 0.03, aa) + band(r, 0.74, 0.016, aa) * 0.6 + disc(r, 0.10, aa);
  } else {                               // a side stop: a small ring; lit inside when done
    a = band(r, 0.56, 0.05, aa) + disc(r, 0.20, aa) * uP.z + exp(-r * r * 5.0) * 0.18 * uP.z;
  }
  a *= 1.0 + 0.9 * lift;
  a = clamp(a * uP.x, 0.0, 1.0) * (1.0 - fogAt(vDist) * 0.85);
  vec3 col = mix(uCol, vec3(1.0), clamp(hot + lift * 0.3, 0.0, 1.0) * add);
  o = vec4(col * a, a * (1.0 - add));
}`;

  /* drops of light rolling downhill: dots with a faint tail */
  const DROP_VS = `#version 300 es
layout(location = 0) in vec3 aA;         // this sample of the drop's track
layout(location = 1) in vec3 aB;         // the next sample
layout(location = 2) in vec3 aInfo;      // sample number, this drop's time offset, its speed
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform vec4 uP;                         // x: time, y: 1 = draw dots, 0 = draw tails, z: dot size, w: samples in a track
out float vA;
${FOG}
void main() {
  float ph = fract(uP.x * 0.042 * aInfo.z + aInfo.y);
  float head = ph * (uP.w - 1.0), behind = head - aInfo.x;
  float life = smoothstep(0.0, 0.07, ph) * (1.0 - smoothstep(0.86, 1.0, ph));
  vec3 pos = aA; float a = 0.0; float size = 0.0;
  if (uP.y > 0.5) {                      // a dot: the head, and two fainter ones just behind it
    if (behind >= 0.0 && behind < 3.0) {
      float m = floor(behind);
      pos = mix(aA, aB, fract(head));
      a = pow(1.0 - m / 3.0, 1.6);
      size = uP.z * (1.0 - m * 0.22);
    }
  } else {                               // the tail: a thin line that fades out behind the head
    if (behind > -1.0) a = behind < 0.0 ? 1.0 + behind : pow(max(1.0 - behind / 11.0, 0.0), 1.8) ;
    a *= 0.42;
  }
  float dist = distance(pos, uEye);
  vA = a * life * (1.0 - fogAt(dist) * 0.9);
  gl_Position = a > 0.0 ? uViewProj * vec4(pos, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = clamp(size / max(dist, 0.5), 1.5, 9.0);
}`;
  const DROP_FS = `#version 300 es
precision highp float;
in float vA;
uniform vec3 uCol;
uniform vec3 uA;                         // x: 1 = glow adds light, y: strength, z: 1 = dots (round them off)
out vec4 o;
void main() {
  float a = vA * uA.y;
  if (uA.z > 0.5) { float r = length(gl_PointCoord - 0.5) * 2.0; a *= 1.0 - smoothstep(0.25, 1.0, r); }
  o = vec4(uCol * a, a * (1.0 - uA.x));
}`;

  /* A program is made in two steps, so the page never has to wait for the graphics card.
     startProgram hands the shaders over and asks nothing. finishProgram reads the result, once it is there. */
  function startProgram(gl, vs, fs) {
    const prog = gl.createProgram();
    const parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(function (pair) {
      const sh = gl.createShader(pair[0]);
      gl.shaderSource(sh, pair[1]);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
      return sh;
    });
    gl.linkProgram(prog);
    return { id: prog, u: {}, parts: parts };
  }
  function finishProgram(gl, p) {
    const prog = p.id;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) {
      p.parts.forEach(function (sh) { if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error('terrain: shader did not compile:', gl.getShaderInfoLog(sh)); });
      console.error('terrain: program did not link:', gl.getProgramInfoLog(prog));
    }
    p.parts.forEach(function (sh) { gl.deleteShader(sh); });          // the linked program keeps what it needs
    p.parts = [];
    const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(prog, i);
      if (info) p.u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(prog, info.name);
    }
    return p;
  }

  /* ---------- colours: read from the page's CSS, so themes and accent colours just work ---------- */
  const FALLBACK = {
    '--t-bg': '#07080a', '--t-ramp-0': '#0c0f1c', '--t-ramp-1': '#172250', '--t-ramp-2': '#1b4a86', '--t-ramp-3': '#17877d',
    '--t-ramp-4': '#6fc35a', '--t-ramp-5': '#c6ff3a', '--t-line': '#ffffff', '--t-accent': '#c6ff3a', '--t-ink': '#a9b1be', '--accent-2': '#4de8ff'
  };
  let pixel = null;
  function readTheme(el) {
    const host = el.parentNode && el.parentNode.nodeType === 1 ? el.parentNode : document.body;
    const probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none';
    host.appendChild(probe);
    if (!pixel) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 1;
      pixel = cv.getContext('2d', { willReadFrequently: true });
    }
    /* a CSS colour can be a mix of two others, so let the browser work it out, paint one pixel with it, and read that pixel */
    function colour(name) {
      probe.style.backgroundColor = '';
      probe.style.backgroundColor = 'var(' + name + ')';
      let css = getComputedStyle(probe).backgroundColor;
      if (!css || css === 'transparent' || css === 'rgba(0, 0, 0, 0)') css = FALLBACK[name];
      pixel.fillStyle = '#010203';
      pixel.fillStyle = css;
      if (pixel.fillStyle === '#010203') pixel.fillStyle = FALLBACK[name];       // a colour the canvas could not read
      pixel.fillRect(0, 0, 1, 1);
      const d = pixel.getImageData(0, 0, 1, 1).data;
      return [d[0] / 255, d[1] / 255, d[2] / 255];
    }
    const cs = getComputedStyle(el);
    const number = (name, fallback) => { const v = parseFloat(cs.getPropertyValue(name)); return isFinite(v) ? v : fallback; };
    const ramp = new Float32Array(18);
    for (let i = 0; i < 6; i++) ramp.set(colour('--t-ramp-' + i), i * 3);
    const theme = {
      bg: colour('--t-bg'), ramp: ramp, line: colour('--t-line'), lineA: number('--t-line-a', 0.16),
      accent: colour('--t-accent'), ink: colour('--t-ink'), now: colour('--accent-2'), add: number('--t-add', 1) > 0.5 ? 1 : 0
    };
    host.removeChild(probe);
    return theme;
  }

  /* ---------- can this browser draw it ---------- */
  /* No test picture is started just to find out: that costs as much as a real one. A browser that knows WebGL2 but
     will not start it says so when the first view is made (create), and from then on the answer here is no. */
  let can = null;
  function supported() {
    if (can === null) can = !!window.WebGL2RenderingContext;
    return can;
  }

  /* how a stop looks in each state */
  const STYLE = {
    done:  { mark: 3, beam: 1.10, power: 1.00, tint: 'accent' },
    now:   { mark: 2, beam: 1.70, power: 1.00, tint: 'now' },
    next:  { mark: 1, beam: 0.80, power: 0.62, tint: 'ink' },
    later: { mark: 0, beam: 0.50, power: 0.36, tint: 'ink' }
  };
  const GRID = 6, MARK_VERTS = GRID * GRID * 6;      // a ground mark is a small draped grid
  const START_POLE = 2.2;                            // the model view: how tall the pole at the start stands
  /* the model view's camera */
  const HOME_AZ = -6 * RAD, HOME_EL = 54 * RAD;      // at rest it looks almost straight down the valley from well above, so the path runs down the screen
  const STAGE_FOV = 22 * RAD;                        // a long lens: stops far away are spaced nearly as wide as near ones
  const EL_MIN = 18 * RAD, EL_MAX = 68 * RAD, AZ_MAX = 70 * RAD;      // how far a drag may tilt and turn it
  const FOCUS_EL = 35 * RAD, FOCUS_DIST = 2.8 / Math.tan(STAGE_FOV / 2);   // looking closely at one stop: the tilt, and how far back (about 2.8 units show above and below it)
  const SWAY_AZ = 1.5 * RAD, SWAY_EL = 0.4 * RAD;    // how far it turns and tilts by itself when left alone
  const FIT_TOP = 20, FIT_BOTTOM = 6, FIT_SIDE = 0.05;   // room kept around the path: pixels above it (the start's label) and below it, and a share of the width on each side

  /* ---------- one view ---------- */
  function create(canvas, opts) {
    opts = opts || {};
    if (!canvas || !supported()) return null;
    const mode = opts.mode === 'hero' ? 'hero' : 'stage';
    let gl = null;
    try { gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, stencil: false, preserveDrawingBuffer: !!opts.preserve }); } catch (e) { gl = null; }
    if (!gl) { can = false; return null; }                        // the browser knows WebGL2 but will not start it here
    if (gl.isContextLost()) return null;

    const Wd = getWorld(), goal = Wd.goal;
    /* a place on the path, from t = 0 (the start) to t = 1 (the goal). The chase view counts t as distance walked. The model view counts it as
       distance down the screen at rest: that spaces the stops evenly down the screen, so each one has room for its name beside it */
    const along = mode === 'stage' ? Wd.spread : function (t) { return t; };
    const onPath = function (t, out) { return Wd.pathAt(along(t), out); };
    const view = { canvas: canvas, mode: mode, onFrame: null, onPick: null, onHover: null, onQuality: null, ready: null };
    let readyDone = null, isReady = false;
    view.ready = new Promise(function (ok) { readyDone = ok; });  // kept when the view can draw (its shaders are built) and has drawn once
    let theme = readTheme(canvas), themeStale = false;
    let motion = opts.motion !== false;
    const manual = !!opts.manual;                                 // for tests: nothing is drawn until renderAt() is called
    let n = 0, stops = [], sides = [], marks = [], spurs = [];
    let hoverI = null, ownHover = null, focusI = null;
    let clock = 0, raf = 0, last = 0, onScreen = true, lost = false, dead = false;
    let quality = 0, slowFrames = 0, avgMs = 16, idleAt = Infinity, drag = null;
    let insets = { top: 0, right: 0, bottom: 0, left: 0 };
    const size = { w: 1, h: 1, pw: 2, ph: 2, d: 1 };
    const safe = { cx: 0, cy: 0, hx: 1, hy: 1 };
    const pulses = [{ x: 0, z: 0, at: -1e9, power: 0 }, { x: 0, z: 0, at: -1e9, power: 0 }, { x: 0, z: 0, at: -1e9, power: 0 }];
    let pulseNext = 0;
    const pulseData = new Float32Array(12);

    /* things that glide */
    const prog = spring(0);                                       // where you are on the path, 0..1
    const scroll = spring(mode === 'hero' && motion && opts.intro === true ? 0.42 : 0);       // hero: the crane (setScroll). With intro: true it starts high and settles
    scroll.to = 0;
    const par = { x: spring(0), y: spring(0), n: spring(0) };     // hero: the pointer nudges the camera (x, y). On a phone look() does: x the same way, and n, a nod
    let parRate = 3.2;                                            // how fast the camera follows: a soft glide for the pointer, closer to the hand for a phone's tilt
    const orb = {                                                 // stage: the turning camera
      az: spring(motion && opts.intro !== false ? -10 * RAD : 0), el: spring(0), zoom: spring(motion && opts.intro !== false ? -0.10 : 0), sway: spring(1),
      tx: spring(Wd.centre[0]), ty: spring(Wd.centre[1]), tz: spring(Wd.centre[2])
    };
    orb.az.to = 0; orb.zoom.to = 0;

    /* ---------- stops ---------- */
    function placeStops(count) {
      const old = stops;
      n = Math.max(1, Math.min(40, count | 0));
      stops = [];
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / (n + 1), p = onPath(t), was = old[i];
        stops.push({ t: t, x: p.x, y: p.y, z: p.z, tx: p.tx, tz: p.tz, state: was ? was.state : 'later', pct: was ? was.pct : 0, lift: spring(0), flash: 0, seed: i * 2.4 });
      }
    }
    function placeSides(list) {
      sides = (Array.isArray(list) ? list : []).map(function (s) {
        const after = clamp(s && s.after != null ? s.after | 0 : 0, 0, n - 1), base = stops[after], sd = s && s.side < 0 ? -1 : 1;
        const p = onPath(base.t + 0.3 / (n + 1));
        const x = p.x - p.tz * sd * 2.1, z = p.z + p.tx * sd * 2.1;             // (-tz, tx) is to your right as you walk toward the goal
        return { after: after, side: sd, x: x, y: Wd.heightAt(x, z), z: z, state: s && STYLE[s.state] ? s.state : 'later', pct: s && s.pct ? clamp(+s.pct, 0, 1) : 0, lift: spring(0), seed: after * 3.1 + 1 };
      });
    }

    /* ---------- what lives on the graphics card ---------- */
    let G = null, building = null, buildTimer = 0;
    function attrib(loc, count, stride, offset) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, count, gl.FLOAT, false, stride, offset); }
    function gpu() {
      if (buildTimer) { clearTimeout(buildTimer); buildTimer = 0; }
      building = null;
      if (gl.isContextLost()) { G = null; return; }
      const g = { buffers: [], vaos: [] };
      const buf = function () { const b = gl.createBuffer(); g.buffers.push(b); return b; };
      const vao = function () { const v = gl.createVertexArray(); g.vaos.push(v); return v; };
      g.bg = startProgram(gl, BG_VS, BG_FS); g.land = startProgram(gl, LAND_VS, LAND_FS); g.ribbon = startProgram(gl, RIBBON_VS, RIBBON_FS);
      g.beam = startProgram(gl, BEAM_VS, BEAM_FS); g.sprite = startProgram(gl, SPRITE_VS, SPRITE_FS); g.decal = startProgram(gl, DECAL_VS, DECAL_FS);
      g.drop = startProgram(gl, DROP_VS, DROP_FS);
      g.empty = vao();

      g.landVao = vao(); gl.bindVertexArray(g.landVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, Wd.verts, gl.STATIC_DRAW);
      attrib(0, 3, 32, 0); attrib(1, 3, 32, 12); attrib(2, 2, 32, 24);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Wd.index, gl.STATIC_DRAW);

      if (mode === 'stage') {                                        // the model view also shows the land around the valley
        const far = Wd.apron();
        g.farVao = vao(); gl.bindVertexArray(g.farVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, far.verts, gl.STATIC_DRAW);
        attrib(0, 3, 32, 0); attrib(1, 3, 32, 12); attrib(2, 2, 32, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, far.index, gl.STATIC_DRAW);
        g.farCount = far.index.length;
      }

      g.pathVao = vao(); gl.bindVertexArray(g.pathVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, Wd.ribbon, gl.STATIC_DRAW);
      attrib(0, 3, 36, 0); attrib(1, 3, 36, 12); attrib(2, 3, 36, 24);

      g.spurVao = vao(); gl.bindVertexArray(g.spurVao);
      g.spurBuf = buf(); gl.bindBuffer(gl.ARRAY_BUFFER, g.spurBuf);
      attrib(0, 3, 36, 0); attrib(1, 3, 36, 12); attrib(2, 3, 36, 24);

      g.quadVao = vao(); gl.bindVertexArray(g.quadVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), gl.STATIC_DRAW);
      attrib(0, 2, 8, 0);

      g.markVao = vao(); gl.bindVertexArray(g.markVao);
      g.markBuf = buf(); gl.bindBuffer(gl.ARRAY_BUFFER, g.markBuf);
      attrib(0, 3, 20, 0); attrib(1, 2, 20, 12);

      g.dropVao = vao(); gl.bindVertexArray(g.dropVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf()); gl.bufferData(gl.ARRAY_BUFFER, Wd.drops, gl.STATIC_DRAW);
      attrib(0, 3, 36, 0); attrib(1, 3, 36, 12); attrib(2, 3, 36, 24);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Wd.dropLines, gl.STATIC_DRAW);

      gl.bindVertexArray(null);

      /* The shaders are being built now, and that takes the graphics card a moment. Most browsers can say when it is
         done: there the page does not wait, it looks again shortly. Elsewhere it asks and waits, as it always did. */
      const progs = [g.bg, g.land, g.ribbon, g.beam, g.sprite, g.decal, g.drop];
      const par = manual ? null : gl.getExtension('KHR_parallel_shader_compile');
      const finish = function () {
        buildTimer = 0; building = null;
        if (dead || gl.isContextLost()) return;
        progs.forEach(function (p) { finishProgram(gl, p); });
        G = g;
        uploadMarks();
        last = 0;
        /* The first picture is drawn at once, also for a view that is not on the screen yet: what the graphics card
           does only the first time is then done here, and not in the middle of a scroll. */
        setTimeout(function () {
          if (!dead && !lost && G === g && !manual) { try { frame(performance.now() / 1000, 0, false); } catch (e) { console.error(e); } }
          if (!isReady) { isReady = true; readyDone(); }
          wake();
        }, 0);
      };
      if (!par) { finish(); return; }
      building = g;
      gl.flush();
      const look = function () {
        buildTimer = 0;
        if (dead || building !== g) return;
        if (gl.isContextLost()) { building = null; return; }           // it comes back with 'webglcontextrestored', and gpu() runs again
        if (progs.every(function (p) { return gl.getProgramParameter(p.id, par.COMPLETION_STATUS_KHR); })) finish();
        else buildTimer = setTimeout(look, 12);
      };
      buildTimer = setTimeout(look, 0);
    }

    /* give back everything this view put on the graphics card. The canvas keeps its context, so a new view can be made on it later */
    function release() {
      if (buildTimer) { clearTimeout(buildTimer); buildTimer = 0; }
      const g = G || building;
      G = null; building = null;
      if (!g || gl.isContextLost()) return;
      gl.bindVertexArray(null);
      g.vaos.forEach(function (v) { gl.deleteVertexArray(v); });
      g.buffers.forEach(function (b) { gl.deleteBuffer(b); });
      [g.bg, g.land, g.ribbon, g.beam, g.sprite, g.decal, g.drop].forEach(function (p) {
        p.parts.forEach(function (sh) { gl.deleteShader(sh); });
        gl.deleteProgram(p.id);
      });
    }

    /* the rings on the ground and the spurs to side stops: rebuilt when the stops change */
    function uploadMarks() {
      if (!G) return;
      const data = [];
      marks = [];
      function drape(x, z, radius, what) {
        marks.push({ first: data.length / 5, what: what });
        const corner = function (i, j) {
          const u = i / GRID * 2 - 1, v = j / GRID * 2 - 1, px = x + u * radius, pz = z + v * radius;
          data.push(px, Wd.heightAt(px, pz) + 0.035, pz, u, v);
        };
        for (let j = 0; j < GRID; j++) {
          for (let i = 0; i < GRID; i++) { corner(i, j); corner(i, j + 1); corner(i + 1, j); corner(i + 1, j); corner(i, j + 1); corner(i + 1, j + 1); }
        }
      }
      const k = mode === 'hero' ? 0.7 : 1;                         // the chase camera is close: smaller marks
      drape(Wd.PX[0], Wd.PZ[0], 0.62 * k, 'start');
      drape(goal.x, goal.z, 1.75, 'goal');
      stops.forEach(function (s) { drape(s.x, s.z, 0.66 * k, s); });
      sides.forEach(function (s) { drape(s.x, s.z, 0.46 * k, s); });
      gl.bindBuffer(gl.ARRAY_BUFFER, G.markBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);

      const strip = [], STEPS = 12;
      spurs = [];
      sides.forEach(function (s) {
        const from = stops[s.after], first = strip.length / 9;
        const pts = [];
        for (let k = 0; k <= STEPS; k++) {
          const f = k / STEPS, x = lerp(from.x, s.x, f), z = lerp(from.z, s.z, f);
          pts.push([x, Wd.heightAt(x, z) + C.LIFT, z]);
        }
        const whole = Math.hypot(s.x - from.x, s.z - from.z);
        for (let k = 0; k <= STEPS; k++) {
          const a = pts[Math.max(0, k - 1)], b = pts[Math.min(STEPS, k + 1)];
          let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
          const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
          for (let sd = -1; sd <= 1; sd += 2) strip.push(pts[k][0], pts[k][1], pts[k][2], dx, dy, dz, sd, 0, whole * k / STEPS);
        }
        spurs.push({ first: first, count: (STEPS + 1) * 2, side: s });
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, G.spurBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.DYNAMIC_DRAW);
    }

    /* ---------- the camera ---------- */
    const cam = { eye: [0, 8, -8], at: [0, 0, 8], view: new Float32Array(16), proj: new Float32Array(16), vp: new Float32Array(16), dist: 30, fov: 0.6 };
    const landAt = mode === 'stage' ? Wd.apron().heightAt : null;                 // the model view: the height of the land anywhere, also beyond the valley
    const tA = {}, tB = {}, tC = {}, tYou = {};
    const fitPts = [];
    for (let i = 0; i < Wd.M; i += 14) {
      const x = Wd.PX[i], y = Wd.PY[i], z = Wd.PZ[i], rx = -Wd.TZ[i], rz = Wd.TX[i];
      fitPts.push(x, y + 1.9, z, x + rx * 2.4, y + 0.6, z + rz * 2.4, x - rx * 2.4, y + 0.6, z - rz * 2.4);
    }
    fitPts.push(goal.x, goal.y + 3.0, goal.z, Wd.PX[0], Wd.PY[0] + START_POLE, Wd.PZ[0]);
    for (let k = 0; k < 8; k++) {                                                  // the ring on the ground around the goal
      const x = goal.x + 1.85 * Math.cos(k * Math.PI / 4), z = goal.z + 1.85 * Math.sin(k * Math.PI / 4);
      fitPts.push(x, Wd.heightAt(x, z), z);
    }

    /* the part of the canvas the page left free, and inside it the box the model view fits its path into, as the lens sees them (-1..1 across and up) */
    const box = { l: -0.9, r: 0.9, b: -0.9, t: 0.9 };
    function safeBox() {
      safe.cx = (insets.left - insets.right) / size.w; safe.cy = (insets.bottom - insets.top) / size.h;
      safe.hx = Math.max(0.2, 1 - (insets.left + insets.right) / size.w); safe.hy = Math.max(0.2, 1 - (insets.top + insets.bottom) / size.h);
      const fw = safe.hx * size.w, fh = safe.hy * size.h;                          // the free part, in pixels
      const side = FIT_SIDE * fw, top = Math.min(FIT_TOP, 0.08 * fh), bottom = Math.min(FIT_BOTTOM, 0.03 * fh);
      box.l = safe.cx - safe.hx + 2 * side / size.w; box.r = safe.cx + safe.hx - 2 * side / size.w;
      box.b = safe.cy - safe.hy + 2 * bottom / size.h; box.t = safe.cy + safe.hy - 2 * top / size.h;
    }
    /* where the camera must stand, at this angle, for the path to just fill that box: how far back (fit.dist),
       and how far the picture must slide for the path to sit in the middle of the box (fit.sx, fit.sy) */
    const fit = { dist: 30, sx: 0, sy: 0 }, seen = new Float32Array(fitPts.length);
    function fitStage(az, el, fov) {
      const bx = Math.cos(el) * Math.sin(az), by = Math.sin(el), bz = Math.cos(el) * Math.cos(az);     // from the middle of the valley to the eye
      const rx = Math.cos(az), rz = -Math.sin(az);                                                        // to the right on screen
      const ux = by * rz, uy = bz * rx - bx * rz, uz = -by * rx;                                           // up on screen
      const f = 1 / Math.tan(fov / 2), fa = f / (size.w / size.h), c = Wd.centre;
      let lo = 6, hi = 900;
      for (let i = 0; i < fitPts.length; i += 3) {                                                        // each point as the camera sees it: right, up, towards the eye
        const px = fitPts[i] - c[0], py = fitPts[i + 1] - c[1], pz = fitPts[i + 2] - c[2];
        seen[i] = px * rx + pz * rz; seen[i + 1] = px * ux + py * uy + pz * uz; seen[i + 2] = px * bx + py * by + pz * bz;
        if (seen[i + 2] + 1 > lo) lo = seen[i + 2] + 1;
      }
      const wide = box.r - box.l, high = box.t - box.b;
      let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
      for (let pass = 0; pass <= 24; pass++) {                                                           // halve the range 24 times, then measure the answer itself
        const d = pass < 24 ? (lo + hi) / 2 : hi;
        x0 = y0 = 1e9; x1 = y1 = -1e9;
        for (let i = 0; i < seen.length; i += 3) {
          const k = 1 / (d - seen[i + 2]), x = seen[i] * fa * k, y = seen[i + 1] * f * k;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
        if (pass < 24) { if (x1 - x0 > wide || y1 - y0 > high) lo = d; else hi = d; }
      }
      fit.dist = hi; fit.sx = (box.l + box.r - x0 - x1) / 2; fit.sy = (box.b + box.t - y0 - y1) / 2;
    }
    function stageCamera(time) {
      const sway = motion ? orb.sway.x : 0;
      const az = HOME_AZ + orb.az.x + sway * SWAY_AZ * Math.sin(time * 0.19);        // left alone, the land turns a little, slowly: small enough that the names on the page keep their places
      const el = clamp(HOME_EL + orb.el.x + sway * SWAY_EL * Math.sin(time * 0.13 + 1.3), EL_MIN, EL_MAX);
      cam.fov = STAGE_FOV;
      fitStage(az, el, cam.fov);
      const z = orb.zoom.x, close = z > 0 ? ease(clamp(z, 0, 1)) : 0;                // close: 1 = looking closely at one stop
      cam.dist = z >= 0 ? lerp(fit.dist, Math.min(fit.dist, FOCUS_DIST * (size.w < size.h ? 1.25 : 1)), close) : fit.dist * (1 - z);
      cam.at[0] = orb.tx.x; cam.at[1] = orb.ty.x; cam.at[2] = orb.tz.x;
      cam.eye[0] = cam.at[0] + cam.dist * Math.cos(el) * Math.sin(az);
      cam.eye[1] = cam.at[1] + cam.dist * Math.sin(el);
      cam.eye[2] = cam.at[2] + cam.dist * Math.cos(el) * Math.cos(az);
      cam.eye[1] = Math.max(cam.eye[1], landAt(cam.eye[0], cam.eye[2]) + 1.2);    // never inside a hill
      lookAt(cam.view, cam.eye, cam.at);
      /* the picture slides so that the path sits in the middle of its box; close to one stop, so that the stop sits in the middle of the free part */
      perspective(cam.proj, cam.fov, size.w / size.h, 0.8, 420, lerp(fit.sx, safe.cx, close), lerp(fit.sy, safe.cy, close));
      multiply(cam.vp, cam.proj, cam.view);
    }
    function heroCamera(time) {
      const p = prog.x, crane = ease(clamp(scroll.x, 0, 1)), tall = smooth(1.3, 0.6, size.w / size.h);
      const B = Wd.pathAt(p, tB), A = Wd.pathAt(p - 0.02, tA), F = Wd.pathAt(Math.min(1, p + 0.10), tC);
      /* which way to face: partly the way the path is heading, partly straight at the goal */
      let dx = F.x - A.x, dz = F.z - A.z, l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      const gx = goal.x - B.x, gz = goal.z - B.z, gl2 = Math.hypot(gx, gz);
      if (gl2 > 0.5) {
        const k = lerp(0.5, 0.78, tall) * smooth(0.5, 4, gl2);
        dx = lerp(dx, gx / gl2, k); dz = lerp(dz, gz / gl2, k);
        l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      }
      /* stand behind and above you, look past you down the valley; the crane lifts the eye and tips it down */
      const back = 5.2 + 1.2 * tall + 2.0 * crane, up = 3.0 + 0.6 * tall + 8.0 * crane, ahead = 7.5 - 4.5 * crane;
      const fov = (50 + 16 * tall) * RAD;
      /* a three-quarter view, so the stop ahead is not hidden behind you: turn a little to the left, which puts the goal to the right of you
         (the page's words sit on the left). If the goal would still end up too far to one side of the free part of the canvas, turn towards it */
      let turn = -lerp(15, 5, tall) * RAD;
      if (gl2 > 0.5) {
        const c = Math.cos(turn), s = Math.sin(turn), fx = dx * c - dz * s, fz = dx * s + dz * c;      // the way the camera would face
        const bearing = Math.atan2(gz * fx - gx * fz, gx * fx + gz * fz);                               // the goal is this far to the right of that
        const limit = Math.atan(0.55 * safe.hx * Math.tan(fov / 2) * size.w / size.h), soft = 5 * RAD, over = Math.abs(bearing) - limit;
        if (over > -soft) turn += Math.sign(bearing) * (over >= soft ? over : (over + soft) * (over + soft) / (4 * soft)) * smooth(0.5, 4, gl2);
      }
      const cdx = dx * Math.cos(turn) - dz * Math.sin(turn), cdz = dx * Math.sin(turn) + dz * Math.cos(turn);
      dx = cdx; dz = cdz;
      let ex = B.x - dx * back, ez = B.z - dz * back, ey = B.y + up;
      let lx = B.x + dx * ahead, lz = B.z + dz * ahead;
      const ly = B.y - 0.7 - 0.8 * crane + par.n.x * 0.35;                        // the nod: look a little higher or lower (a phone tipped away or towards you)
      const rx = -dz, rz = dx;                                                     // to the camera's right
      const mo = motion ? 1 : 0;
      const sx = mo * 0.11 * Math.sin(time * 0.23) + par.x.x * 0.55, sy = mo * 0.05 * Math.sin(time * 0.17 + 1.1) - par.y.x * 0.22;
      ex += rx * sx; ez += rz * sx; ey += sy;
      lx -= rx * par.x.x * 0.5; lz -= rz * par.x.x * 0.5;
      ey = Math.max(ey, Wd.heightAt(ex, ez) + 1.1);                                // never inside a hill
      for (let k = 1; k <= 8; k++) {                                               // and never with a hill between the eye and you
        const f = k / 10, h = Wd.heightAt(lerp(ex, B.x, f), lerp(ez, B.z, f)) + 0.45;
        const need = (h - (B.y + 0.4) * f) / (1 - f);
        if (need > ey) ey = need;
      }
      cam.eye[0] = ex; cam.eye[1] = ey; cam.eye[2] = ez; cam.at[0] = lx; cam.at[1] = ly; cam.at[2] = lz;
      cam.dist = Math.hypot(lx - ex, ly - ey, lz - ez);
      cam.fov = fov;
      lookAt(cam.view, cam.eye, cam.at);
      perspective(cam.proj, cam.fov, size.w / size.h, 0.12, 110, safe.cx, safe.cy);
      multiply(cam.vp, cam.proj, cam.view);
    }

    /* a world point on screen, in CSS pixels from the canvas's top left corner */
    function toScreen(x, y, z, out) {
      const m = cam.vp;
      const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      out.depth = cw;
      if (cw <= 0.05) { out.x = -9999; out.y = -9999; out.visible = false; return out; }
      out.x = (cx / cw * 0.5 + 0.5) * size.w; out.y = (0.5 - cy / cw * 0.5) * size.h;
      out.visible = !hidden(x, y, z);
      return out;
    }
    /* is there a hill between the eye and this point: walk the line of sight and compare with the ground */
    function hidden(x, y, z) {
      const e = cam.eye;
      for (let k = 0; k < 34; k++) {
        const f = k < 12 ? 0.05 + 0.55 * k / 12 : 0.6 + 0.37 * (k - 12) / 21;
        const qx = e[0] + (x - e[0]) * f, qz = e[2] + (z - e[2]) * f;
        if (landAt) { if (e[1] + (y - e[1]) * f < landAt(qx, qz) - 0.04) return true; continue; }
        if (qx < C.X0 || qx > C.X1 || qz < C.Z0 || qz > C.Z1) continue;
        if (e[1] + (y - e[1]) * f < Wd.heightAt(qx, qz) - 0.04) return true;
      }
      return false;
    }
    function beamTop(s) { return STYLE[s.state].beam * (1 + 0.45 * s.lift.x); }
    const pA = {}, pB = {};
    /* the stop under a point of the canvas, or null */
    function pickAt(px, py, reach) {
      let best = null, bestD = reach;
      for (let i = 0; i < n; i++) {
        const s = stops[i];
        toScreen(s.x, s.y + 0.05, s.z, pA); toScreen(s.x, s.y + beamTop(s), s.z, pB);
        if (!pA.visible && !pB.visible) continue;
        if (pA.depth <= 0.05 || pB.depth <= 0.05) continue;
        const vx = pB.x - pA.x, vy = pB.y - pA.y, l2 = vx * vx + vy * vy || 1;
        const u = clamp(((px - pA.x) * vx + (py - pA.y) * vy) / l2, 0, 1);
        const d = Math.hypot(px - (pA.x + vx * u), py - (pA.y + vy * u));
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    }

    /* ---------- drawing one frame ---------- */
    const HEIGHTS = new Float32Array([C.FLOOR + C.WALL + 1.1, C.FLOOR + 1.5, C.FLOOR * 0.8, C.FLOOR * 0.4, 0.45, -0.72]);   // where each colour of the ramp sits
    const dropCol = [1, 1, 1];
    function tint(name) { return name === 'accent' ? theme.accent : name === 'now' ? theme.now : theme.ink; }

    function draw(time) {
      const g = G;
      if (!g) return;
      const T = theme, add = T.add, pw = size.pw, ph = size.ph, mo = motion ? 1 : 0, px = Math.max(1, size.d);
      const hero = mode === 'hero';
      const fogX = hero ? 0.043 : 0.011, fogY = hero ? 3.0 : Math.max(0, cam.dist - 15), fogZ = hero ? 1.35 : 1.3;
      const you = onPath(prog.x, tYou), walked = along(prog.x);      // walked: how much of the path lies behind you
      const soft = add ? 1 : 0.55;                                   // in daylight a glow is paint, so keep it light
      const breathe = mo ? 0.88 + 0.12 * Math.sin(time * 1.3) : 1;
      const beat = mo ? 0.80 + 0.20 * Math.sin(time * 2.3) : 1;
      const goalLight = hero ? lerp(0.5, 0.3, smooth(0.55, 1, prog.x)) : 0.26;   // near the goal its light fills the view, so it eases down as you arrive
      let u;

      gl.viewport(0, 0, pw, ph);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.CULL_FACE);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      /* the backdrop, with a soft light where the goal is */
      const m = cam.vp, gx = goal.x, gy = goal.y + 1.0, gz = goal.z;
      const gw = m[3] * gx + m[7] * gy + m[11] * gz + m[15];
      const gsx = gw > 0.05 ? ((m[0] * gx + m[4] * gy + m[8] * gz + m[12]) / gw * 0.5 + 0.5) * pw : 0;
      const gsy = gw > 0.05 ? ((m[1] * gx + m[5] * gy + m[9] * gz + m[13]) / gw * 0.5 + 0.5) * ph : 0;
      u = g.bg.u;
      gl.useProgram(g.bg.id); gl.bindVertexArray(g.empty);
      gl.uniform3fv(u.uBg, T.bg); gl.uniform3f(u.uAccent, lerp(T.accent[0], T.ramp[9], 0.45), lerp(T.accent[1], T.ramp[10], 0.45), lerp(T.accent[2], T.ramp[11], 0.45)); gl.uniform2f(u.uSize, pw, ph);
      gl.uniform4f(u.uGlow, gsx, gsy, gw > 0.05 ? (hero ? 1 : 0.6) : 0, add);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      /* the ground */
      let alive = 0;
      for (let i = 0; i < 3; i++) {
        const p = pulses[i], age = time - p.at;
        if (age < 0 || age >= 2.4) continue;
        pulseData[alive * 4] = p.x; pulseData[alive * 4 + 1] = p.z; pulseData[alive * 4 + 2] = age; pulseData[alive * 4 + 3] = p.power;
        alive++;
      }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      u = g.land.u;
      gl.useProgram(g.land.id); gl.bindVertexArray(g.landVao);
      gl.uniformMatrix4fv(u.uViewProj, false, cam.vp);
      gl.uniform3fv(u.uRamp, T.ramp); gl.uniform1fv(u.uStop, HEIGHTS);
      gl.uniform3fv(u.uBg, T.bg); gl.uniform3fv(u.uLine, T.line); gl.uniform3fv(u.uAccent, T.accent);
      gl.uniform3fv(u.uEye, cam.eye); gl.uniform3f(u.uGoal, goal.x, goal.y, goal.z);
      gl.uniform4f(u.uYou, you.x, you.z, 0, 1);
      gl.uniform4fv(u.uPulse, pulseData); gl.uniform1i(u.uPulses, alive);
      gl.uniform4f(u.uBox, C.X0, C.X1, C.Z0, C.Z1); gl.uniform1f(u.uMelt, hero ? 1 : 0);
      if (hero) gl.uniform4f(u.uRim, 0, 0, 1e6, 2e6); else gl.uniform4f(u.uRim, Wd.centre[0], Wd.centre[2], C.HAZE, C.FAR);
      gl.uniform4f(u.uK, T.lineA, add, time, px); gl.uniform4f(u.uK2, walked, C.STEP, mo, goalLight);
      gl.uniform3f(u.uFog, fogX, fogY, fogZ);
      gl.drawElements(gl.TRIANGLES, Wd.surfaceCount, gl.UNSIGNED_INT, 0);
      if (!hero) { gl.bindVertexArray(g.farVao); gl.drawElements(gl.TRIANGLES, g.farCount, gl.UNSIGNED_INT, 0); }      // the land around the valley

      /* everything that glows: drawn over the ground, hidden by hills, never hiding each other.
         One blend rule serves both themes: in the dark the colours add up, in daylight they paint over. */
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);

      /* marks on the ground */
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1.5, -3);
      u = g.decal.u;
      gl.useProgram(g.decal.id); gl.bindVertexArray(g.markVao);
      gl.uniformMatrix4fv(u.uViewProj, false, cam.vp); gl.uniform3fv(u.uEye, cam.eye); gl.uniform3f(u.uFog, fogX, fogY, fogZ);
      gl.uniform4f(u.uQ, time, add, mo, 0);
      for (let i = 0; i < marks.length; i++) {
        const w = marks[i].what;
        if (w === 'start') { gl.uniform3fv(u.uCol, T.ink); gl.uniform4f(u.uP, 0.75, 5, 0, 0); }
        else if (w === 'goal') { gl.uniform3fv(u.uCol, T.accent); gl.uniform4f(u.uP, 1, 4, 0, 0); }
        else {
          const st = STYLE[w.state];
          gl.uniform3fv(u.uCol, tint(st.tint));
          if (w.after !== undefined) gl.uniform4f(u.uP, Math.min(1, st.power + 0.15), 6, w.state === 'done' ? 1 : 0, w.lift.x);
          else gl.uniform4f(u.uP, Math.min(1, st.power + 0.2) + w.flash * 0.6, st.mark, w.pct, w.lift.x);
        }
        gl.drawArrays(gl.TRIANGLES, marks[i].first, MARK_VERTS);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);

      /* the path, and the spurs to side stops */
      u = g.ribbon.u;
      gl.useProgram(g.ribbon.id);
      gl.uniformMatrix4fv(u.uView, false, cam.view); gl.uniformMatrix4fv(u.uProj, false, cam.proj); gl.uniform2f(u.uSize, pw, ph);
      gl.uniform3f(u.uFog, fogX, fogY, fogZ);
      gl.uniform3fv(u.uColA, T.accent); gl.uniform3fv(u.uColB, T.ink);
      if (spurs.length) {
        gl.bindVertexArray(g.spurVao);
        gl.uniform4f(u.uW, 0.10, 0.018, 0.6 * px, 0.3);
        for (let i = 0; i < spurs.length; i++) {
          const done = spurs[i].side.state === 'done';
          gl.uniform4f(u.uP, done ? 2 : -1, time, 0, 0.34);          // on a spur every point counts as t = 0, so 2 means "all done" and -1 "all ahead"
          gl.uniform2f(u.uA, add, done ? 0.7 : 0.75);
          gl.drawArrays(gl.TRIANGLE_STRIP, spurs[i].first, spurs[i].count);
        }
      }
      gl.bindVertexArray(g.pathVao);
      gl.uniform4f(u.uW, hero ? 0.24 : 0.42, hero ? 0.018 : 0.040, 1.0 * px, 0.32);
      gl.uniform4f(u.uP, walked, time, mo, 0.5);
      gl.uniform2f(u.uA, add, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, Wd.M * 2);

      /* drops of light rolling downhill */
      if (mo && quality < 3) {
        u = g.drop.u;
        gl.useProgram(g.drop.id); gl.bindVertexArray(g.dropVao);
        gl.uniformMatrix4fv(u.uViewProj, false, cam.vp); gl.uniform3fv(u.uEye, cam.eye); gl.uniform3f(u.uFog, fogX, fogY, fogZ);
        gl.uniform3fv(u.uCol, add ? dropCol : T.ink);
        gl.uniform4f(u.uP, time, 0, 0, C.TRACK); gl.uniform3f(u.uA, add, add ? 0.55 : 0.35, 0);
        gl.drawElements(gl.LINES, Wd.dropLines.length, gl.UNSIGNED_INT, 0);
        gl.uniform4f(u.uP, time, 1, 0.05 * cam.proj[5] * ph * 0.5, C.TRACK); gl.uniform3f(u.uA, add, add ? 0.9 : 0.6, 1);
        gl.drawArrays(gl.POINTS, 0, C.DROPS * C.TRACK);
      }

      /* beams */
      u = g.beam.u;
      gl.useProgram(g.beam.id); gl.bindVertexArray(g.quadVao);
      gl.uniformMatrix4fv(u.uView, false, cam.view); gl.uniformMatrix4fv(u.uProj, false, cam.proj); gl.uniform2f(u.uSize, pw, ph);
      gl.uniform3f(u.uFog, fogX, fogY, fogZ);
      const beam = function (x, y, z, height, wide, core, col, power, seed, fogShare) {
        gl.uniform3f(u.uBase, x, y, z); gl.uniform4f(u.uW, wide, core, 0.6 * px, height);
        gl.uniform3fv(u.uCol, col); gl.uniform4f(u.uP, power, mo ? time : 0, add, seed); gl.uniform1f(u.uF, fogShare);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      for (let i = 0; i < n; i++) {
        const s = stops[i], st = STYLE[s.state], k = s.lift.x;
        beam(s.x, s.y, s.z, beamTop(s), 0.15 + 0.07 * k, 0.017, tint(st.tint), st.power * (s.state === 'now' ? beat : 1) + k * 0.6 + s.flash, s.seed, 0.82);
      }
      for (let i = 0; i < sides.length; i++) {
        const s = sides[i], st = STYLE[s.state];
        beam(s.x, s.y, s.z, st.beam * 0.5, 0.11, 0.013, tint(st.tint), st.power * 0.9 + s.lift.x * 0.6, s.seed, 0.82);
      }
      beam(goal.x, goal.y, goal.z, 7.5, 0.85, 0.05, T.accent, 1.0 * soft * breathe, 0, 0.35);
      beam(you.x, you.y, you.z, 2.4, 0.22, 0.019, T.accent, 0.85, 9, 0.5);
      if (!hero) beam(Wd.PX[0], Wd.PY[0], Wd.PZ[0], START_POLE, 0.13, 0.015, T.ink, 0.6, 4, 0.82);                    // the model view: a slim pole at the start, for its label to stand on

      /* round lights: the goal's halo, the stop you are on, anything pointed at, and you */
      u = g.sprite.u;
      gl.useProgram(g.sprite.id);
      gl.uniformMatrix4fv(u.uView, false, cam.view); gl.uniformMatrix4fv(u.uProj, false, cam.proj); gl.uniform2f(u.uSize, pw, ph);
      gl.uniform3f(u.uFog, fogX, fogY, fogZ);
      const light = function (x, y, z, radius, minPx, pull, col, power, ball, fogShare) {
        gl.uniform4f(u.uC, x, y, z, radius); gl.uniform2f(u.uM, minPx, pull);
        gl.uniform3fv(u.uCol, col); gl.uniform4f(u.uP, power, ball, add, fogShare);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      light(goal.x, goal.y + 0.9, goal.z, 3.6, 0, 2.6, T.accent, goalLight * soft * breathe, 0, 0.4);
      for (let i = 0; i < n; i++) {
        const s = stops[i], k = s.lift.x + s.flash;
        if (s.state === 'now') light(s.x, s.y + 0.15, s.z, 0.85, 0, 0.6, T.now, 0.42 * beat * soft, 0, 0.8);
        if (k > 0.01) light(s.x, s.y + 0.12, s.z, 0.8, 0, 0.6, tint(STYLE[s.state].tint), Math.min(1, 0.5 * k) * soft, 0, 0.8);
      }
      const bob = mo ? 0.05 * Math.sin(time * 1.7) : 0;
      light(you.x, you.y + 0.46 + bob, you.z, 0.6, 0, 0.7, T.accent, 0.42 * soft, 0, 0.6);
      light(you.x, you.y + 0.46 + bob, you.z, 0.15, 5 * px, 0.7, T.accent, 1, 1, 0.3);

      gl.depthMask(true);
      gl.bindVertexArray(null);
    }

    /* ---------- time ---------- */
    function everySpring(fn) {
      fn(prog, 3.4); fn(scroll, 4.2); fn(par.x, parRate); fn(par.y, parRate); fn(par.n, 9);
      fn(orb.az, drag ? 18 : 5.6); fn(orb.el, drag ? 18 : 5.6); fn(orb.zoom, 5.2); fn(orb.sway, 1.6);
      fn(orb.tx, 5.2); fn(orb.ty, 5.2); fn(orb.tz, 5.2);
      for (let i = 0; i < stops.length; i++) fn(stops[i].lift, 11);
      for (let i = 0; i < sides.length; i++) fn(sides[i].lift, 11);
    }
    function step(dt) {
      let busy = false;
      if (!motion) {
        everySpring(springSnap);
        stops.forEach(function (s) { s.flash = 0; });
        return false;
      }
      everySpring(function (s, omega) { if (springStep(s, omega, dt)) busy = true; });
      stops.forEach(function (s) { if (s.flash > 0.003) { s.flash *= Math.exp(-dt * 2.4); busy = true; } else s.flash = 0; });
      return busy;
    }
    function pixelRatio() {
      const cap = mode === 'hero' ? 1.25 : 1.5, base = Math.min(window.devicePixelRatio || 1, cap);
      return Math.max(0.7, base * (quality >= 2 ? 0.64 : quality === 1 ? 0.8 : 1));
    }
    /* if frames keep taking longer than about 24 ms: draw fewer pixels, then drop the rolling drops */
    function measure(dt) {
      const ms = dt * 1000;
      if (ms > 100) return;                                          // a pause, not a slow frame
      avgMs += (ms - avgMs) * 0.06;
      if (avgMs > 24) { if (++slowFrames > 45 && quality < 3) { quality++; slowFrames = 0; avgMs = 16; if (typeof view.onQuality === 'function') view.onQuality(quality); } }
      else if (slowFrames > 0) slowFrames--;
    }
    /* The canvas's size is read only when it may have changed (the browser tells: the ResizeObserver near the end),
       not on every frame. Asking on every frame made the browser lay the page out in the middle of each one. */
    let sizeStale = true, sizeFor = 0, sizeWatched = false;
    function resize() {
      const d = pixelRatio();
      if (sizeStale || d !== sizeFor) {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        sizeStale = !sizeWatched; sizeFor = d;
        const pw = Math.max(2, Math.round(w * d)), ph = Math.max(2, Math.round(h * d));
        if (canvas.width !== pw) canvas.width = pw;
        if (canvas.height !== ph) canvas.height = ph;
        size.w = w; size.h = h; size.pw = pw; size.ph = ph; size.d = pw / w;
      }
      safeBox();
    }
    function frame(time, dt, settle) {
      if (themeStale) {
        theme = readTheme(canvas); themeStale = false;
      }
      for (let i = 0; i < 3; i++) dropCol[i] = lerp(theme.now[i], 1, 0.45);
      resize();
      if (time > idleAt) { idleAt = Infinity; orb.sway.to = focusI == null ? 1 : 0.35; }
      let busy = false;
      if (settle) everySpring(springSnap); else busy = step(dt);
      clock = time;
      if (mode === 'hero') heroCamera(time); else stageCamera(time);
      draw(time);
      if (typeof view.onFrame === 'function') view.onFrame(view);
      return busy;
    }
    function tick(ms) {
      raf = 0;
      if (dead || lost || !G) return;
      const time = ms / 1000;
      let dt = last ? time - last : 1 / 60;
      last = time;
      if (motion) measure(dt);
      dt = dt > 0 ? Math.min(dt, 0.5) : 1 / 60;                      // slow frames: keep real time, half a second at most per step
      const busy = frame(time, dt, false);
      if ((motion || busy) && onScreen && !document.hidden) raf = requestAnimationFrame(tick);
      else last = 0;
    }
    /* ask for a frame; while motion is on the frames keep coming by themselves */
    function wake() { if (!raf && !dead && !lost && !manual && G && onScreen && !document.hidden) raf = requestAnimationFrame(tick); }

    /* ---------- pointer ---------- */
    function aim() {
      const h = hoverI != null ? hoverI : ownHover;
      for (let i = 0; i < stops.length; i++) stops[i].lift.to = i === h || i === focusI ? 1 : 0;
      wake();
    }
    function local(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function onDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const p = local(e);
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, px: p[0], py: p[1], moved: 0, az: orb.az.to, el: orb.el.to, touch: e.pointerType !== 'mouse' };
      if (mode === 'stage') {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
        orb.sway.to = 0; idleAt = Infinity; canvas.style.cursor = 'grabbing';
      }
      wake();
    }
    function onMove(e) {
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
        if (mode === 'stage' && drag.moved > 3) {
          orb.az.to = clamp(drag.az - dx * 0.0065, -AZ_MAX, AZ_MAX);                                  // drag sideways: turn
          if (!drag.touch) orb.el.to = clamp(drag.el + dy * 0.0045, EL_MIN - HOME_EL, EL_MAX - HOME_EL);   // mouse drag up or down: tilt (a finger scrolls the page instead)
          wake();
        }
        return;
      }
      if (e.pointerType !== 'mouse') return;
      const p = local(e), i = pickAt(p[0], p[1], 20);
      if (i !== ownHover) {
        ownHover = i;
        canvas.style.cursor = i != null && typeof view.onPick === 'function' ? 'pointer' : (mode === 'stage' ? 'grab' : '');   // a hand only where a click does something
        aim();
        if (typeof view.onHover === 'function') view.onHover(i);
      }
    }
    function onUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (mode === 'stage') {
        try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
        canvas.style.cursor = 'grab'; idleAt = clock + 4;
      }
      if (e.type === 'pointerup' && d.moved < 6) {
        const i = pickAt(d.px, d.py, d.touch ? 30 : 20);
        if (i != null && typeof view.onPick === 'function') view.onPick(i);
      }
      wake();
    }
    function onLeave() {
      if (ownHover == null) return;
      ownHover = null; aim();
      if (typeof view.onHover === 'function') view.onHover(null);
    }
    function onParallax(e) {
      if (e.pointerType !== 'mouse' || !motion) return;
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      parRate = 3.2;
      par.x.to = clamp((e.clientX - r.left) / r.width * 2 - 1, -1.2, 1.2);
      par.y.to = clamp((e.clientY - r.top) / r.height * 2 - 1, -1.2, 1.2);
    }

    /* ---------- what the page can ask of a view ---------- */
    const miss = function () { return { x: -9999, y: -9999, depth: 0, visible: false }; };

    /* how many main stops the path has; they sit at t = (i + 1) / (n + 1) (the chase view: by distance walked; the model view: evenly down the screen) */
    view.setStops = function (count) { placeStops(count); sides = []; uploadMarks(); aim(); return view; };
    /* one entry per stop: { state: 'done' | 'now' | 'next' | 'later', pct: 0..1 } (or just the state as a string) */
    view.setStates = function (list) {
      (list || []).forEach(function (it, i) {
        const s = stops[i];
        if (!s || it == null) return;
        const state = typeof it === 'string' ? it : it.state;
        if (STYLE[state]) s.state = state;
        if (typeof it === 'object' && it.pct != null) s.pct = clamp(+it.pct || 0, 0, 1);
      });
      wake(); return view;
    };
    /* small extra stops beside the path: { after: stop index, side: 1 (right of the walker) or -1, state } */
    view.setSideStops = function (list) { placeSides(list); uploadMarks(); wake(); return view; };
    /* where you are: 0 = start, 1 = goal. It glides there; pass true as the second value to jump */
    view.setProgress = function (t, jump) { prog.to = clamp(+t || 0, 0, 1); if (jump) springSnap(prog); wake(); return view; };
    /* a point of the path on screen: { x, y } in CSS pixels from the canvas corner, depth (distance in front of the camera), visible (not behind the camera or a hill) */
    view.project = function (t, lift) { const p = onPath(clamp(+t || 0, 0, 1)); return toScreen(p.x, p.y + (lift || 0), p.z, {}); };
    view.projectStop = function (i, lift) { const s = stops[i]; return s ? toScreen(s.x, s.y + (lift == null ? STYLE[s.state].beam : lift), s.z, {}) : miss(); };   // no lift given: the tip of its beam at rest
    view.projectSide = function (k, lift) { const s = sides[k]; return s ? toScreen(s.x, s.y + (lift == null ? STYLE[s.state].beam * 0.5 : lift), s.z, {}) : miss(); };
    view.projectYou = function (lift) { const p = onPath(prog.x); return toScreen(p.x, p.y + (lift == null ? 1.0 : lift), p.z, {}); };
    /* the goal's beam. No lift given: a little above the lowest point of the beam that the camera can see (a ridge often hides the bowl itself),
       so a label always has something to stand on. visible is false only when the whole beam is behind a hill */
    view.projectGoal = function (lift) {
      if (lift != null) return toScreen(goal.x, goal.y + lift, goal.z, {});
      const TOP = 6.0;                                              // the beam is 7.5 tall and fades towards its tip
      let at = 1.6;
      if (hidden(goal.x, goal.y + at, goal.z)) {
        let under = at, over = at;
        while (over < TOP && hidden(goal.x, goal.y + over, goal.z)) { under = over; over = Math.min(TOP, over + 0.7); }
        if (hidden(goal.x, goal.y + over, goal.z)) return toScreen(goal.x, goal.y + 1.6, goal.z, {});
        for (let k = 0; k < 6; k++) { const mid = (under + over) / 2; if (hidden(goal.x, goal.y + mid, goal.z)) under = mid; else over = mid; }
        at = Math.min(TOP, over + 0.35);
      }
      return toScreen(goal.x, goal.y + at, goal.z, {});
    };
    view.projectStart = function (lift) { return toScreen(Wd.PX[0], Wd.PY[0] + (lift == null ? (mode === 'stage' ? START_POLE : 0.6) : lift), Wd.PZ[0], {}); };   // no lift: the tip of the start pole (model view)
    /* the stop under a point of the canvas (CSS pixels), or null */
    view.pick = function (x, y) { return pickAt(x, y, 22); };
    /* light a stop up, for example while its label is pointed at; null clears it */
    view.hover = function (i) { hoverI = i == null || !stops[i] ? null : i | 0; aim(); return view; };
    /* stage: fly to a closer view of one stop; null goes back to the overview. Hero: only lights the stop */
    view.focus = function (i) {
      const was = focusI;
      focusI = i == null || !stops[i] ? null : i | 0;
      if (mode === 'stage') {
        const s = focusI == null ? null : stops[focusI];
        orb.tx.to = s ? s.x : Wd.centre[0]; orb.ty.to = s ? s.y + 0.5 : Wd.centre[1]; orb.tz.to = s ? s.z : Wd.centre[2];
        orb.zoom.to = s ? 1 : 0;
        if (s) orb.el.to = FOCUS_EL - HOME_EL;
        else if (was != null) { orb.el.to = 0; orb.az.to = 0; }
        orb.sway.to = s ? 0.35 : 1;
      }
      aim(); return view;
    };
    /* one ring of light across the ground, from a stop, from 'you' or from the 'goal' */
    view.pulse = function (i) {
      if (!motion) return view;
      let x, z;
      if (i === 'you') { const p = onPath(prog.x); x = p.x; z = p.z; }
      else if (i === 'goal') { x = goal.x; z = goal.z; }
      else if (stops[i]) { x = stops[i].x; z = stops[i].z; stops[i].flash = 1; }
      else return view;
      const p = pulses[pulseNext];
      pulseNext = (pulseNext + 1) % pulses.length;
      p.x = x; p.z = z; p.at = clock; p.power = 1;
      wake(); return view;
    };
    /* hero: 0..1 as the page scrolls; the camera cranes up and tilts down */
    view.setScroll = function (p) { scroll.to = clamp(+p || 0, 0, 1); wake(); return view; };
    /* hero: nudge the camera from something other than the pointer (a phone's tilt). x works like the pointer's: -1 moves the eye left, 1 right.
       y nods the camera: below 0 it looks lower (as if your eye went up), above 0 higher. It may run to 2.4 either way */
    view.look = function (x, y) {
      if (mode !== 'hero' || !motion) return view;
      parRate = 9;
      par.x.to = clamp(+x || 0, -1.2, 1.2); par.n.to = clamp(+y || 0, -2.4, 2.4);
      wake(); return view;
    };
    /* false: no idle movement, no drops, nothing glides; it only draws when something changes */
    view.setMotion = function (on) { motion = !!on; if (!motion) { par.x.to = 0; par.y.to = 0; par.n.to = 0; } last = 0; wake(); return view; };
    /* parts of the canvas covered by other things, in CSS pixels: the view keeps its subject in what is left */
    view.setInsets = function (box) {
      box = box || {};
      insets = { top: +box.top || 0, right: +box.right || 0, bottom: +box.bottom || 0, left: +box.left || 0 };
      wake(); return view;
    };
    /* read the colours from CSS again (after a theme or accent change) */
    view.refreshTheme = function () { themeStale = true; wake(); return view; };
    view.resize = function () { sizeStale = true; resize(); wake(); return view; };
    /* forget how slow the frames were so far: the page calls this once it has started, so a busy start is not held against the device */
    view.steady = function () { avgMs = 16; slowFrames = 0; return view; };
    /* stage: back to the home angle and the overview */
    view.reset = function () {
      focusI = null;
      orb.az.to = 0; orb.el.to = 0; orb.zoom.to = 0; orb.sway.to = 1;
      orb.tx.to = Wd.centre[0]; orb.ty.to = Wd.centre[1]; orb.tz.to = Wd.centre[2];
      aim(); return view;
    };
    /* draw one frame for a given time in milliseconds, with everything settled: for screenshots and tests */
    view.renderAt = function (ms) { if (!dead && !lost && G) frame((+ms || 0) / 1000, 0, true); return view; };
    /* a few facts, for tests */
    view.info = function () { return { mode: mode, stops: n, progress: prog.x, quality: quality, pixelRatio: size.d, frameMs: avgMs, width: size.pw, height: size.ph, motion: motion, add: theme.add, ready: !!G }; };
    view.destroy = function () {
      if (dead) return;
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
      observers.forEach(function (o) { o.disconnect(); });
      canvas.style.touchAction = ''; canvas.style.cursor = '';
      if (!gl.isContextLost()) { gl.clearColor(theme.bg[0], theme.bg[1], theme.bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); }   // leave the plain background behind, not a frozen picture
      release();
    };

    /* ---------- start ---------- */
    const listeners = [], observers = [];
    function on(target, type, fn, options) { target.addEventListener(type, fn, options); listeners.push([target, type, fn, options]); }

    placeStops(opts.stops || 12);
    canvas.style.touchAction = 'pan-y';                             // a finger moving up or down still scrolls the page
    if (mode === 'stage') canvas.style.cursor = 'grab';
    resize();
    gpu();

    on(canvas, 'pointerdown', onDown);
    on(canvas, 'pointermove', onMove);
    on(canvas, 'pointerup', onUp);
    on(canvas, 'pointercancel', onUp);
    on(canvas, 'pointerleave', onLeave);
    if (mode === 'stage') on(canvas, 'dblclick', function () { view.reset(); });
    if (mode === 'hero') on(window, 'pointermove', onParallax, { passive: true });
    on(document, 'visibilitychange', wake);
    on(canvas, 'webglcontextlost', function (e) {
      e.preventDefault();
      lost = true; G = null; building = null;
      if (buildTimer) { clearTimeout(buildTimer); buildTimer = 0; }
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    });
    on(canvas, 'webglcontextrestored', function () { lost = false; last = 0; gpu(); wake(); });
    if (window.IntersectionObserver) {
      const io = new IntersectionObserver(function (entries) { onScreen = entries[entries.length - 1].isIntersecting; if (onScreen) { last = 0; wake(); } }, { rootMargin: '120px' });
      io.observe(canvas); observers.push(io);
    }
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(function () { sizeStale = true; wake(); });
      ro.observe(canvas); observers.push(ro);
      sizeWatched = true;
    }
    if (window.MutationObserver && opts.watchTheme !== false) {
      const mo = new MutationObserver(function () { themeStale = true; wake(); });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent', 'class', 'style'] });
      observers.push(mo);
    }
    wake();
    return view;
  }

  J.terrain = { supported: supported, create: create };
})();
