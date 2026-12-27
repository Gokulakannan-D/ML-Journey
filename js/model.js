/* Turns saved progress into everything the page shows: percentages, the living
   schedule, streaks, levels and badges. Pure maths, no DOM. */
(function () {
  const J = window.J, U = J.u;
  const BOX_DAYS = [0, 1, 2, 4, 8, 16];          // card box -> days until it is due again
  J.BOX_DAYS = BOX_DAYS;

  function int(v, lo, hi) { const n = Math.round(Number(v)); return Number.isFinite(n) ? U.clamp(n, lo, hi) : null; }

  J.compute = function (state) {
    const D = J.data, today = U.today();
    const ticks = state.ticks || {}, days = state.days || {}, caps = state.caps || {}, cards = state.cards || {};

    /* ---- skills and topics ---- */
    const skills = D.skills.map(s => {
      const topics = s.topics.map((name, i) => {
        const id = s.id + '-' + (i + 1), t = ticks[id];
        return { id, n: i + 1, name, done: !!(t && t.done), at: t && U.isISO(t.at) ? t.at : null };
      });
      const done = topics.filter(t => t.done).length;
      return Object.assign({}, s, { topics, done, total: topics.length, pct: done / topics.length, complete: done === topics.length });
    });
    const byId = {};
    skills.forEach(s => { byId[s.id] = s; });
    const main = skills.filter(s => s.track !== 'side');
    const current = main.find(s => !s.complete) || null;
    const curIdx = current ? main.indexOf(current) : main.length;
    main.forEach((s, i) => { s.state = s.complete ? 'done' : i === curIdx ? 'now' : i === curIdx + 1 ? 'next' : 'later'; });
    skills.forEach(s => { if (s.track === 'side') s.state = s.complete ? 'done' : 'side'; });
    const nextTopic = current ? current.topics.find(t => !t.done) || null : null;

    const total = skills.reduce((a, s) => a + s.total, 0);
    const done = skills.reduce((a, s) => a + s.done, 0);
    const skillsDone = skills.filter(s => s.complete).length;

    /* ---- study days ---- */
    const studied = Object.keys(days).filter(d => U.isISO(d) && days[d] && days[d].studied === true).sort();
    const studiedSet = new Set(studied);
    let best = 0, run = 0, prev = null;
    studied.forEach(d => { run = prev && U.diff(d, prev) === 1 ? run + 1 : 1; if (run > best) best = run; prev = d; });
    let cur = 0, walk = studiedSet.has(today) ? today : U.addDays(today, -1);
    while (studiedSet.has(walk)) { cur++; walk = U.addDays(walk, -1); }
    const mon = U.monday(today);
    let thisWeek = 0, last14 = 0;
    for (let i = 0; i < 7; i++) if (studiedSet.has(U.addDays(mon, i))) thisWeek++;
    for (let i = 0; i < 14; i++) if (studiedSet.has(U.addDays(today, -i))) last14++;
    const weekday = [0, 0, 0, 0, 0, 0, 0];
    studied.forEach(d => { weekday[U.dow(d)]++; });
    /* minutes from the session timer (optional: a day can be logged without them) */
    const minsOf = d => { const n = Math.round(Number(days[d] && days[d].mins)); return Number.isFinite(n) && n > 0 ? Math.min(n, 900) : 0; };
    let minsTotal = 0, minsDays = 0;
    Object.keys(days).forEach(d => { if (U.isISO(d) && minsOf(d)) { minsTotal += minsOf(d); minsDays++; } });
    /* how fast topics were really ticked in the last two weeks */
    let ticked14 = 0;
    Object.keys(ticks).forEach(id => { const t = ticks[id]; if (t && t.done && U.isISO(t.at) && U.diff(today, t.at) >= 0 && U.diff(today, t.at) < 14) ticked14++; });

    /* ---- the living schedule ---- */
    const capOf = s => int(caps[s.id] && caps[s.id].days, 1, 180) || s.cap || 7;
    const firstActivity = s => {
      let f = null;
      for (const d of studied) { if (days[d].skill === s.id) { f = d; break; } }
      s.topics.forEach(t => { if (t.at && (!f || t.at < f)) f = t.at; });
      return f;
    };
    const lastTick = s => { let l = null; s.topics.forEach(t => { if (t.at && (!l || t.at > l)) l = t.at; }); return l; };
    const rows = {};
    let cursor = D.start;
    main.forEach(s => {
      const ov = caps[s.id] || {};
      const startOv = s.fixedStart || (U.isISO(ov.start) ? ov.start : null);      // a start fixed in the plan wins over a saved one
      const first = firstActivity(s), cap = capOf(s);
      let row;
      if (s.complete) {
        const start = startOv ? (first ? U.minISO(startOv, first) : startOv) : (first || cursor);
        const end = U.maxISO(lastTick(s) || U.addDays(start, cap - 1), start);
        row = { start, end, kind: 'done', cap, plannedEnd: U.addDays(start, cap - 1) };
      } else if (s === current) {
        const start = first ? (startOv ? U.minISO(startOv, first) : first) : (startOv || U.maxISO(cursor, today));
        const plannedEnd = U.addDays(start, cap - 1);
        let end = plannedEnd;
        if (start <= today) { const need = Math.ceil((1 - s.pct) * cap); end = need <= 0 ? today : U.addDays(today, need - 1); }
        row = { start, end, kind: 'now', cap, plannedEnd, startSet: !!startOv };
      } else {
        const start = cursor;
        row = { start, end: U.addDays(start, cap - 1), kind: 'plan', cap, plannedEnd: U.addDays(start, cap - 1) };
      }
      row.days = U.diff(row.end, row.start) + 1;
      row.late = Math.max(0, U.diff(row.end, row.plannedEnd));
      rows[s.id] = row;
      cursor = U.addDays(row.end, 1);
    });
    skills.forEach(s => {
      if (s.track !== 'side') return;
      const a = rows[s.beside[0]], b = rows[s.beside[1]];
      let end = b.end;
      if (s.complete && lastTick(s)) end = lastTick(s);
      const start = U.minISO(a.start, end);
      rows[s.id] = { start, end, kind: s.complete ? 'done' : 'side', cap: U.diff(end, start) + 1, plannedEnd: end, days: U.diff(end, start) + 1, late: 0 };
    });
    skills.forEach(s => { s.row = rows[s.id]; });
    const lastMain = main[main.length - 1];
    const finish = rows[lastMain.id].end;
    const buffer = U.diff(D.target, finish);
    const allDone = !current;
    const forecast = allDone ? { level: 'good', label: 'Finished' }
      : buffer >= 0 ? { level: 'good', label: 'On track' }
      : buffer >= -14 ? { level: 'warning', label: 'Tight' }
      : { level: 'serious', label: 'Behind' };

    /* ---- cards ---- */
    const decks = D.decks.map(d => {
      const boxes = [0, 0, 0, 0, 0, 0];
      let due = 0, learned = 0;
      const list = d.cards.map(c => {
        const rec = cards[c.id] || null;
        const box = rec ? int(rec.box, 1, 5) || 1 : 0;
        const isDue = !rec || !U.isISO(rec.due) || rec.due <= today;
        boxes[box]++;
        if (isDue) due++;
        if (box >= 3) learned++;
        return Object.assign({}, c, { box, due: isDue, seen: rec ? int(rec.seen, 0, 9999) || 0 : 0 });
      });
      return { id: d.id, skill: d.skill, name: d.name, cards: list, boxes, due, learned, total: list.length };
    });
    const cardsLearned = decks.reduce((a, d) => a + d.learned, 0);

    /* ---- level and badges ---- */
    const xp = done * 20 + studied.length * 10 + cardsLearned * 5;
    const have = { topics: done, skills: skillsDone, days: studied.length, streak: best, pct: Math.floor(done / total * 100), cards: cardsLearned };
    const badges = D.badges.map(b => ({ id: b.id, name: b.name, hint: b.hint, need: b.need, have: Math.min(have[b.kind], b.need), got: have[b.kind] >= b.need }));

    /* ---- today ---- */
    const dayToday = days[today] || {};
    const tomorrow = U.addDays(today, 1);
    const daysLeft = U.diff(D.target, today);
    const focusWeek = [];
    for (let i = 6; i >= 0; i--) {
      const d = U.addDays(today, -i), f = (days[d] && days[d].focus) || {};
      focusWeek.push({ date: d, n: D.focus.filter(r => f[r.id] === true).length, kept: f });
    }

    return {
      today, tomorrow, dayNo: U.diff(today, D.start) + 1, daysLeft,
      skills, byId, main, current, curIdx, nextTopic,
      routeIndex: curIdx, routeFrac: current ? current.pct : 1,
      total, done, pct: done / total, skillsDone,
      studied, studiedSet, days,
      streak: { current: cur, best }, thisWeek, last14, weekday,
      rows, finish, buffer, forecast, allDone,
      topicsLeft: total - done, perWeek: (total - done) / Math.max(1, daysLeft / 7), paceNow: ticked14 / 2,
      minsOf, minsTotal, minsDays, minsToday: minsOf(today),
      decks, cardsLearned,
      xp, level: Math.floor(xp / 100) + 1, xpIn: xp % 100,
      badges,
      logged: dayToday.studied === true, todayNote: dayToday.studied === true ? String(dayToday.note || '') : '',
      todayPlan: typeof dayToday.plan === 'string' ? dayToday.plan : '',
      tomorrowPlan: days[tomorrow] && typeof days[tomorrow].plan === 'string' ? days[tomorrow].plan : '',
      focusToday: dayToday.focus || {}, focusWeek
    };
  };
})();
