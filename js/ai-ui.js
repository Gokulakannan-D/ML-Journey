/* The AI features of the page. Each one keeps its button even when AI is off: pressing it then
   says in one line how to turn AI on.

   Coach      a short briefing on Today, made from your own numbers and notes.
   Tutor      an "Ask" button on every topic row. Answers open in a drawer.
   Mock       five interview questions from finished skills, each answer scored.
   Tidy it    turns a rough study note into one clean line and picks the skill.
   Settings   where the answers come from (only asked for on a plain site).

   Whatever a model returns is untrusted text: it is cleaned, cut to a length and put on the page
   with textContent only. Nothing here saves to your progress by itself. */
(function () {
  'use strict';
  const J = window.J = window.J || {};
  const aiui = J.aiui = J.aiui || {};
  let U = null, AI = null, started = false, seq = 0;

  const KEY = { coach: 'mlj:coach', mock: 'mlj:mock', tutor: 'mlj:tutor' };
  const WAIT = 'This can take up to a minute.';
  const ONLY = 'Reply with only one JSON object and no other text:';
  const STYLE = '- Use simple everyday words and short sentences. One idea in each point. No praise words, no emojis, no markdown.';

  function ready() { U = U || J.u || null; AI = AI || J.ai || null; return !!(U && AI); }

  /* ---------- storage (it can be blocked: then things last for this visit only) ---------- */
  function getLS(k) { try { return JSON.parse(window.localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function setLS(k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* fine */ } }
  function getSS(k) { try { return JSON.parse(window.sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function setSS(k, v) { try { window.sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* fine */ } }

  /* ---------- text from a model: made plain, made short ---------- */
  const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
  function cut(s, max) {
    if (s.length <= max) return s;
    const part = s.slice(0, max), sp = part.lastIndexOf(' ');
    return (sp > max * 0.6 ? part.slice(0, sp) : part).replace(/[\s,;:.\-]+$/, '') + '…';
  }
  /* one plain line: no control characters, no markdown marks, no bullet in front */
  function plain(v, max) {
    if (typeof v === 'number' && Number.isFinite(v)) v = String(v);
    if (typeof v !== 'string') return '';
    const s = v.replace(CTRL, '').replace(/\s+/g, ' ').trim()
      .replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^(?:[-*\u2022]|\d{1,2}[.)])\s+/, '')
      .trim();
    return cut(s, max || 300);
  }
  function plainList(v, count, max) {
    const arr = Array.isArray(v) ? v : (typeof v === 'string' && v.trim() ? v.split(/\n+/) : []);
    return arr.map(function (x) { return plain(x, max); }).filter(Boolean).slice(0, count);
  }
  /* code keeps its line breaks and its spaces */
  function plainCode(v) {
    if (typeof v !== 'string') return '';
    let s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '');
    const fence = s.match(/```[a-zA-Z0-9_+-]*\n([\s\S]*?)```/);
    if (fence) s = fence[1];
    s = s.replace(/^\n+/, '').replace(/\s+$/, '');
    return s.split('\n').slice(0, 30).join('\n').slice(0, 1600);
  }
  /* the learner's own words, on their way into a prompt */
  function quote(v, max) { return String(v == null ? '' : v).replace(CTRL, '').replace(/\s+/g, ' ').replace(/"/g, "'").trim().slice(0, max || 200); }
  function one(n) { return Number.isFinite(n) ? String(Math.round(n * 10) / 10) : '0'; }
  function clock(ms) { const d = new Date(ms); return U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes()); }

  /* ---------- errors and small pieces of UI ---------- */
  function isAi(e) { return !!e && e.name === 'AiError'; }
  function stopped(e) { return isAi(e) && e.code === 'stopped'; }
  function unclear() { const e = new Error('The answer came back unclear. Try again.'); e.name = 'AiError'; e.code = 'bad_reply'; return e; }
  function ico(name, size) { return U.icon(name, size || 16); }
  /* true when a request can go out now, or as soon as start-up is over */
  function canAsk() { const st = AI.status(); return st.ready || st.starting; }
  function model() { return J.app && typeof J.app.model === 'function' ? J.app.model() : null; }
  function loading() { return !!(J.app && typeof J.app.loading === 'function' && J.app.loading()); }

  function thinking(text) {
    return U.h('div', { class: 'ai-scan', role: 'status' },
      U.h('div', { class: 'ai-scan-lines', 'aria-hidden': 'true' }, U.h('i'), U.h('i'), U.h('i')),
      U.h('p', { class: 'ai-scan-text' }, U.h('span', { class: 'led on', 'aria-hidden': 'true' }), U.h('span', { text: text })));
  }
  function infoLine(text) { return U.h('p', { class: 'ai-off' }, ico('info'), U.h('span', { text: text })); }
  /* why AI did not run, in one line, with a way to turn it on where there is one */
  function offLine(e) {
    const st = AI.status();
    let text = '', open = false;
    if (isAi(e) && e.code === 'not_allowed') { text = e.message; open = st.canSetup; }
    else if (st.starting) text = 'AI is still starting. Try again in a few seconds.';
    else if (st.canSetup) { text = 'AI is off. Turn it on in Settings.'; open = true; }
    else text = 'AI is not available in this view.';
    const p = infoLine(text);
    if (open) p.append(U.h('button', { class: 'link-btn', type: 'button', text: 'Open settings', onclick: function (ev) { aiui.openSettings(ev.currentTarget); } }));
    return p;
  }
  /* any other failure: the reason, and a way to try again */
  function errorLine(e, retry) {
    if (isAi(e) && (e.code === 'no_provider' || e.code === 'not_allowed')) return offLine(e);
    const p = U.h('p', { class: 'ai-err' }, ico('warn'), U.h('span', { text: isAi(e) && e.message ? e.message : 'The AI did not answer. Try again.' }));
    if (typeof retry === 'function') p.append(U.h('button', { class: 'link-btn', type: 'button', text: 'Try again', onclick: retry }));
    return p;
  }
  /* a topic id like "python-3" -> the topic and its skill */
  function find(id) {
    const m = /^(.+)-(\d+)$/.exec(String(id || ''));
    if (!m || !J.data) return null;
    const s = J.data.skills.find(function (k) { return k.id === m[1]; }), i = Number(m[2]) - 1;
    if (!s || !s.topics[i]) return null;
    return { id: s.id + '-' + (i + 1), n: i + 1, name: s.topics[i], skill: s };
  }
  /* keys typed inside one of these dialogs stay inside it (the page listens for Esc, "/" and Ctrl K) */
  function keepKeys(dlg) { dlg.addEventListener('keydown', function (e) { e.stopPropagation(); }); }
  /* a press that starts and ends on the dimmed area closes the dialog; a press on its own edge does not */
  function closeOnBackdrop(dlg) {
    let down = false;
    const outside = function (e) {
      const r = dlg.getBoundingClientRect();
      return e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    };
    dlg.addEventListener('pointerdown', function (e) { down = outside(e); });
    dlg.addEventListener('click', function (e) { if (down && outside(e)) dlg.close(); down = false; });
  }

  /* ============================== 1. the coach briefing (Today) ============================== */
  const coach = (function () {
    let card = null, body = null, go = null, goText = null, stop = null, meta = null;
    let ctl = null, mem = null, shownDay = '', noteUp = false;

    function shape(o) {
      if (!o || typeof o !== 'object') return null;
      const d = { headline: plain(o.headline, 90), did: plain(o.did, 220), next: plain(o.next, 220), watch: plain(o.watch, 220), tip: plain(o.tip, 220) };
      return d.headline || d.did || d.next || d.watch || d.tip ? d : null;
    }
    /* today's briefing, if one was made today */
    function saved() {
      const today = U.today();
      if (mem && mem.day === today) return mem;
      const c = getLS(KEY.coach), d = c && c.day === today ? shape(c.data) : null;
      mem = d ? { day: today, at: Number(c.at) || Date.now(), by: plain(c.by, 60), data: d } : null;
      return mem;
    }

    function facts(m) {
      const D = J.data, out = [];
      out.push('Today is ' + U.fmt(m.today, 'med') + '. It is day ' + m.dayNo + ' of the plan.');
      out.push('Target date: ' + U.fmt(D.target, 'med') + ', ' + U.plural(Math.max(0, m.daysLeft), 'day') + ' from now.');
      out.push('Topics done: ' + m.done + ' of ' + m.total + '. Skills done: ' + m.skillsDone + ' of ' + m.skills.length + '.');
      if (m.allDone || !m.current) out.push('Every skill in the plan is finished.');
      else {
        const cur = m.current;
        out.push('Skill they are on now: ' + cur.name + ' (step ' + cur.n + '). ' + cur.done + ' of ' + cur.total + ' topics done.' + (cur.row && cur.row.start > m.today ? ' It starts on ' + U.fmt(cur.row.start, 'med') + '.' : ''));
        if (m.nextTopic) out.push('Next topic to study: ' + m.nextTopic.name + '.');
        out.push('Forecast: ' + m.forecast.label + '. Finish date on this plan: ' + U.fmt(m.finish, 'med') + ', ' + (m.buffer >= 0 ? U.plural(m.buffer, 'day') + ' before the target.' : U.plural(-m.buffer, 'day') + ' after the target.'));
        out.push('Pace needed: ' + one(m.perWeek) + ' topics a week. Pace in the last two weeks: ' + one(m.paceNow) + ' a week.');
      }
      out.push('Study days logged: ' + m.studied.length + '. This week: ' + m.thisWeek + ' of 7. Streak now: ' + U.plural(m.streak.current, 'day') + '. Best streak: ' + U.plural(m.streak.best, 'day') + '.');
      out.push(m.logged ? 'Today is already logged: "' + quote(m.todayNote || 'Studied.', 160) + '"' : 'Today is not logged yet.');
      if (m.todayPlan) out.push('The one task they wrote last night for today: "' + quote(m.todayPlan, 160) + '"');
      const lastDays = m.studied.slice(-5).reverse();
      if (lastDays.length) {
        out.push('Their last study notes, newest first:');
        lastDays.forEach(function (iso) {
          const d = m.days[iso] || {}, sk = m.byId[d.skill];
          out.push('- ' + U.fmt(iso, 'dm') + (sk ? ' (' + sk.short + ')' : '') + ': "' + quote(d.note || 'Studied.', 160) + '"');
        });
      } else out.push('No study notes are logged yet.');
      const rules = D.focus.map(function (r) {
        let n = 0;
        for (let i = 0; i < 7; i++) { const f = (m.days[U.addDays(m.today, -i)] || {}).focus; if (f && f[r.id] === true) n++; }
        return r.name + ': ' + n + ' of 7 days';
      });
      out.push('Focus rules kept in the last 7 days. ' + rules.join('. ') + '.');
      return out.join('\n');
    }
    function wording(m) {
      return [
        'You are a calm study coach. Write a very short morning briefing for one learner who is becoming a machine learning engineer.',
        'The learner is new to IT and English is not their first language.',
        '',
        'Facts:',
        facts(m),
        '',
        ONLY,
        '{"headline": "...", "did": "...", "next": "...", "watch": "...", "tip": "..."}',
        '',
        'Rules:',
        '- "headline": at most 8 words. It says where the learner stands today.',
        '- "did": one short sentence about what they did lately. Use the study notes. If there are none, say so plainly.',
        '- "next": one short sentence that names the next thing to study today.',
        '- "watch": one short sentence about the biggest risk now: the pace, missed days, or a focus rule. If nothing is at risk, say what to keep doing.',
        '- "tip": one small action for this morning that takes under five minutes to start.',
        '- Each value has at most 20 words. Speak to the learner as "you".',
        '- Use only the facts above. Do not invent numbers or dates.',
        '- Use simple everyday words and short sentences. No praise words, no emojis, no markdown.'
      ].join('\n');
    }

    function brief(d) {
      const rows = [['did', 'Done'], ['next', 'Next'], ['watch', 'Watch'], ['tip', 'Tip']].filter(function (r) { return d[r[0]]; });
      return U.h('div', { class: 'ai-brief' },
        d.headline ? U.h('p', { class: 'ai-headline', text: d.headline }) : null,
        U.h('dl', { class: 'ai-lines' }, rows.map(function (r, i) {
          return U.h('div', { class: 'ai-line is-' + r[0], style: { '--i': i + 1 } }, U.h('dt', { text: r[1] }), U.h('dd', { text: d[r[0]] }));
        })));
    }
    /* before the first briefing of the day: the four lines it will have, shown quietly */
    function preview() {
      const rows = [['did', 'Done', 'What you did lately'], ['next', 'Next', 'What to study today'], ['watch', 'Watch', 'The one risk right now'], ['tip', 'Tip', 'One small thing to start with']];
      return U.h('dl', { class: 'ai-lines is-idle', 'aria-hidden': 'true' }, rows.map(function (r) {
        return U.h('div', { class: 'ai-line is-' + r[0] }, U.h('dt', { text: r[1] }), U.h('dd', { text: r[2] }));
      }));
    }
    function fill() {
      body.textContent = '';
      for (let i = 0; i < arguments.length; i++) if (arguments[i]) body.append(arguments[i]);
    }
    /* what the card shows when nothing is running: today's briefing, or the invitation */
    function rest(fresh) {
      const c = saved();
      shownDay = U.today();
      noteUp = false;
      go.hidden = false;
      stop.hidden = true;
      card.classList.remove('is-busy');
      goText.textContent = c ? 'Again' : 'Brief me';
      if (!c) {
        meta.textContent = 'A short briefing for today';
        fill(U.h('p', { class: 'ai-hint', text: 'Four short lines, made from your own numbers and notes.' }), preview());
        return;
      }
      meta.textContent = 'Made today at ' + clock(c.at) + (c.by ? ' · ' + c.by : '');
      const el = brief(c.data);
      if (fresh) el.classList.add('is-new');
      fill(el);
    }
    function show(node) {
      const c = saved();
      noteUp = true;
      fill(node, c ? brief(c.data) : preview());
    }

    async function run(again) {
      if (!card || ctl) return;
      const m = model();
      if (!m || loading()) { show(infoLine('Your progress is still loading. Try again in a moment.')); return; }
      if (!canAsk()) { show(offLine()); return; }
      const my = ctl = new AbortController();
      noteUp = false;
      go.hidden = true;
      stop.hidden = false;
      card.classList.add('is-busy');
      meta.textContent = 'Reading your numbers and notes';
      fill(thinking('Writing your briefing. ' + WAIT));
      let out = null, err = null;
      try { out = await AI.json(wording(m), { signal: my.signal, fresh: !!again }); } catch (e) { err = e; }
      if (ctl !== my) return;
      ctl = null;
      const data = err ? null : shape(out);
      if (data) {
        mem = { day: U.today(), at: Date.now(), by: AI.status().label, data: data };
        setLS(KEY.coach, mem);
        rest(true);
        return;
      }
      rest(false);
      if (!stopped(err)) show(errorLine(err || unclear(), function () { run(again); }));
    }

    function mount() {
      const slot = document.getElementById('coach-slot'), ticket = document.getElementById('ticket');
      if (card || (!slot && !ticket)) return;
      goText = U.h('span', { text: 'Brief me' });
      go = U.h('button', { class: 'btn small', type: 'button', id: 'ai-coach-go', onclick: function () { run(!!saved()); } }, ico('spark'), goText);
      stop = U.h('button', { class: 'btn small', type: 'button', id: 'ai-coach-stop', hidden: true, onclick: function () { if (ctl) ctl.abort(); } }, ico('stop'), 'Stop');
      meta = U.h('p', { class: 'ai-coach-meta', id: 'ai-coach-meta' });
      body = U.h('div', { class: 'ai-coach-body', id: 'ai-coach-body', 'aria-live': 'polite' });
      card = U.h('article', { class: 'ai-coach card spot', id: 'ai-coach', 'aria-label': 'Coach' },
        U.h('header', { class: 'ai-coach-head' },
          U.h('span', { class: 'ai-orb', 'aria-hidden': 'true' }, ico('spark', 18)),
          U.h('div', { class: 'ai-coach-title' }, U.h('p', { class: 'label', text: 'Coach' }), meta),
          go, stop),
        body);
      if (slot) { slot.textContent = ''; slot.append(card); }
      else { card.classList.add('is-inline'); ticket.insertAdjacentElement('afterend', card); }
      rest(false);
    }
    function sync(why) {
      if (!card || ctl) return;
      if (shownDay !== U.today() || (why === 'ai' && noteUp)) rest(false);
    }
    return { mount: mount, sync: sync, run: function () { if (card) run(!!saved()); }, el: function () { return card; } };
  })();

  /* ============================== 2. the tutor drawer (topic rows) ============================== */
  const tutor = (function () {
    const ACTS = [['explain', 'Explain simply'], ['why', 'Why it matters for ML'], ['quiz', 'Quiz me (3 questions)'], ['task', 'Give me a practice task']];
    const NAME = { explain: 'Explain simply', why: 'Why it matters for ML', quiz: 'Quiz me (3 questions)', task: 'Give me a practice task', answers: 'Show the answers' };
    let dlg = null, head = null, sub = null, quick = null, feed = null, form = null, box = null, send = null, stop = null;
    let ctl = null, topic = null, opener = null, last = null, hist = null;

    function shape(o, act) {
      if (!o || typeof o !== 'object') return null;
      const d = { title: plain(o.title, 90), points: plainList(o.points, 8, 280), code: act === 'task' || act === 'quiz' ? '' : plainCode(o.code), questions: plainList(o.questions, 5, 260) };
      if (act === 'quiz' && !d.questions.length) d.questions = d.points.splice(0, 5);        // a model that put the questions under "points"
      return d.points.length || d.questions.length || d.code ? d : null;
    }
    /* answers of this visit, a few per topic */
    function history() {
      if (hist) return hist;
      hist = {};
      const raw = getSS(KEY.tutor);
      if (raw && typeof raw === 'object') Object.keys(raw).slice(0, 30).forEach(function (id) {
        if (!find(id) || !Array.isArray(raw[id])) return;
        const items = raw[id].map(function (it) {
          if (!it || typeof it !== 'object') return null;
          const act = typeof it.act === 'string' && (NAME[it.act] || it.act === 'ask') ? it.act : 'ask';
          const data = shape(it.data, act);
          return data ? { act: act, q: plain(it.q, 420), data: data } : null;
        }).filter(Boolean).slice(-6);
        if (items.length) hist[id] = items;
      });
      return hist;
    }
    function remember(id, item) {
      const h = history();
      (h[id] = h[id] || []).push(item);
      if (h[id].length > 6) h[id].shift();
      const ids = Object.keys(h);
      if (ids.length > 30) delete h[ids[0]];
      setSS(KEY.tutor, h);
    }

    function wording(t, act, text, extra) {
      const s = t.skill, p = [
        'You are a patient tutor for one learner who is becoming a machine learning engineer.',
        'The learner is new to IT and English is not their first language.',
        'Skill: ' + s.name + '. Topic: "' + t.name + '".',
        s.core ? 'This skill is asked about in interviews, so be exact.' : 'For this skill the goal is to know enough to use it at work, so stay practical.',
        ''
      ];
      if (act === 'explain') p.push(
        'Task: explain this topic simply. Say what it is, how it works, and give one small example.', '', ONLY,
        '{"title": "...", "points": ["..."], "code": "..."}', '', 'Rules:',
        '- "title": at most 8 words.',
        '- "points": 4 to 6 points. Each point is one short sentence of at most 22 words.',
        '- One point compares the idea with something from daily life.',
        '- "code": one tiny example of at most 8 lines, only if this topic is about code or commands. Otherwise an empty string.');
      else if (act === 'why') p.push(
        'Task: say why this topic matters for a machine learning engineer.', '', ONLY,
        '{"title": "...", "points": ["..."]}', '', 'Rules:',
        '- "title": at most 8 words.',
        '- "points": 3 to 5 points. Each point is one short sentence of at most 22 words.',
        '- Name real places in machine learning work where this is used.',
        '- The last point says what goes wrong without it.');
      else if (act === 'quiz') p.push(
        'Task: write 3 short questions that check if the learner understood this topic.', '', ONLY,
        '{"title": "Quick quiz", "questions": ["...", "...", "..."]}', '', 'Rules:',
        '- Exactly 3 questions. One asks to recall a fact, one asks "why", one asks "what happens if".',
        '- Each question is one sentence that can be answered in one or two sentences.',
        '- Do not give the answers.');
      else if (act === 'answers') p.push(
        'Task: give the correct answers to these questions about the topic.',
        'Questions:',
        (extra && extra.questions ? extra.questions : []).map(function (q, i) { return (i + 1) + '. ' + quote(q, 260); }).join('\n'), '', ONLY,
        '{"title": "Answers", "points": ["...", "...", "..."]}', '', 'Rules:',
        '- One point for each question, in the same order.',
        '- Each answer is one or two short sentences.');
      else if (act === 'task') p.push(
        'Task: give one small practice task for this topic. It should take 10 to 20 minutes.', '', ONLY,
        '{"title": "...", "points": ["...", "...", "..."]}', '', 'Rules:',
        '- "title": at most 8 words.',
        '- "points": 3 or 4 points. The first says what to make. The next ones say what it must do. The last one says how to check that it worked.',
        '- Give only the task. No solution, no code, no commands and no hints.');
      else {
        p.push('The learner asks:', '"""', text, '"""');
        if (last && last.data) p.push('The last answer they read was "' + quote(last.data.title, 90) + '": ' + quote(last.data.points.concat(last.data.questions).join(' '), 600));
        p.push('',
          'Task: answer the question for this topic.', '', ONLY,
          '{"title": "...", "points": ["..."], "code": "..."}', '', 'Rules:',
          '- "title": at most 8 words.',
          '- "points": 2 to 5 points. Each point is one short sentence of at most 22 words. Start with the direct answer.',
          '- "code": one tiny example of at most 8 lines, only if the answer needs it. Otherwise an empty string.',
          '- If the question goes deeper than a beginner needs right now, give the short answer and make the last point exactly: "This is enough for now. You will learn the rest by using it."',
          '- If the question is not about this topic or about learning it, say in one point that you can only help with this topic.');
      }
      p.push(STYLE);
      return p.join('\n');
    }

    function block(item, fresh, answered) {
      const d = item.data, numbered = item.act === 'answers';
      const el = U.h('article', { class: 'ai-block' + (fresh ? ' is-new' : '') },
        U.h('p', { class: 'ai-block-q' }, U.h('span', { class: 'ai-tag', text: item.act === 'ask' ? 'You asked' : 'You picked' }), U.h('span', { text: item.q })),
        d.title ? U.h('h4', { class: 'ai-block-title', text: d.title }) : null,
        d.points.length ? U.h(numbered ? 'ol' : 'ul', { class: numbered ? 'ai-questions' : 'ai-points' }, d.points.map(function (t, i) { return U.h('li', { style: { '--i': i }, text: t }); })) : null,
        d.code ? U.h('pre', { class: 'ai-code', tabindex: '0', 'aria-label': 'Example' }, U.h('code', { text: d.code })) : null,
        d.questions.length ? U.h('ol', { class: 'ai-questions' }, d.questions.map(function (t, i) { return U.h('li', { style: { '--i': i }, text: t }); })) : null);
      if (item.act === 'quiz' && d.questions.length && !answered) {
        const b = U.h('button', { class: 'btn small', type: 'button', text: 'Show the answers', onclick: function () { run('answers', '', { questions: d.questions, button: b }); } });
        el.append(U.h('div', { class: 'ai-block-actions' }, b));
      }
      return el;
    }
    function clearNotes() { U.$$('.ai-off, .ai-err, .ai-empty, .ai-scan', feed).forEach(function (n) { n.remove(); }); }
    function emptyHint() {
      if (!feed.firstChild) feed.append(U.h('p', { class: 'ai-empty', text: 'Pick a button above, or type your own question below.' }));
    }
    function drawFeed() {
      feed.textContent = '';
      const items = history()[topic.id] || [];
      items.forEach(function (it, i) { feed.append(block(it, false, !!(items[i + 1] && items[i + 1].act === 'answers'))); });
      last = items.length ? items[items.length - 1] : null;
      emptyHint();
    }
    function busy(on) {
      dlg.classList.toggle('is-busy', on);
      feed.setAttribute('aria-busy', String(on));
      U.$$('button', quick).forEach(function (b) { b.disabled = on; });
      U.$$('.ai-block-actions button', feed).forEach(function (b) { b.disabled = on; });
      send.hidden = on;
      stop.hidden = !on;
    }

    async function run(act, text, extra) {
      if (!dlg || !topic || ctl) return;
      const t = topic;
      clearNotes();
      if (!canAsk()) { feed.append(offLine()); feed.scrollTop = feed.scrollHeight; return; }
      const my = ctl = new AbortController();
      const wait = thinking('Thinking. ' + WAIT);
      feed.append(wait);
      feed.scrollTop = feed.scrollHeight;
      busy(true);
      let out = null, err = null;
      try { out = await AI.json(wording(t, act, text, extra), { signal: my.signal, fresh: act === 'quiz' || act === 'task' }); } catch (e) { err = e; }
      if (ctl !== my) return;                                   // the drawer was closed meanwhile: drop the answer
      ctl = null;
      wait.remove();
      busy(false);
      const data = err ? null : shape(out, act);
      if (!data) {
        if (stopped(err)) emptyHint();
        else feed.append(errorLine(err || unclear(), function () { run(act, text, extra); }));
        feed.scrollTop = feed.scrollHeight;
        return;
      }
      const item = { act: act, q: act === 'ask' ? text : NAME[act], data: data };
      remember(t.id, item);
      last = item;
      if (extra && extra.button && extra.button.parentNode) extra.button.parentNode.remove();
      if (act === 'ask') box.value = '';
      const el = block(item, true, false);
      feed.append(el);
      el.scrollIntoView({ block: 'start', behavior: U.reduced() ? 'auto' : 'smooth' });
    }

    function make() {
      if (dlg) return;
      head = U.h('h3', { id: 'ai-tutor-h' });
      sub = U.h('p', { class: 'ai-kicker' });
      quick = U.h('div', { class: 'ai-quick', role: 'group', 'aria-label': 'Quick questions' },
        ACTS.map(function (a) { return U.h('button', { type: 'button', data: { act: a[0] }, text: a[1] }); }));
      feed = U.h('div', { class: 'ai-feed', id: 'ai-tutor-feed', 'aria-live': 'polite', 'aria-busy': 'false' });
      box = U.h('textarea', { id: 'ai-tutor-q', rows: '1', maxlength: '400', placeholder: 'Ask your own question about this topic' });
      send = U.h('button', { class: 'btn small primary', type: 'submit', id: 'ai-tutor-send' }, 'Ask');
      stop = U.h('button', { class: 'btn small', type: 'button', id: 'ai-tutor-stop', hidden: true, onclick: function () { if (ctl) ctl.abort(); } }, ico('stop'), 'Stop');
      form = U.h('form', { class: 'ai-tutor-form', id: 'ai-tutor-form', novalidate: true },
        U.h('label', { class: 'vh', for: 'ai-tutor-q', text: 'Your question' }), box, send, stop);
      dlg = U.h('dialog', { class: 'ai-drawer', id: 'ai-tutor', 'aria-labelledby': 'ai-tutor-h' },
        U.h('div', { class: 'ai-drawer-in' },
          U.h('header', { class: 'ai-drawer-head' },
            U.h('div', { class: 'ai-drawer-title' }, sub, head),
            U.h('button', { class: 'tool', type: 'button', id: 'ai-tutor-close', 'aria-label': 'Close the tutor', onclick: function () { dlg.close(); } }, ico('x', 20))),
          quick, feed,
          U.h('div', { class: 'ai-drawer-foot' }, form, U.h('p', { class: 'ai-fine', text: 'AI can be wrong. Check the answer with your notes.' }))));
      document.body.append(dlg);
      keepKeys(dlg);
      closeOnBackdrop(dlg);
      quick.addEventListener('click', function (e) { const b = e.target.closest('button[data-act]'); if (b && !b.disabled) run(b.dataset.act, ''); });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        const q = box.value.replace(CTRL, '').replace(/"{3,}/g, "'").replace(/\s+/g, ' ').trim().slice(0, 400);
        if (q.length < 3) { box.focus(); return; }
        run('ask', q);
      });
      box.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
        e.preventDefault();
        if (!ctl) send.click();
      });
      dlg.addEventListener('close', function () {
        if (ctl) { ctl.abort(); ctl = null; }
        busy(false);
        const id = topic ? topic.id : '';
        const row = id ? U.$$('.ai-ask').find(function (b) { return b.dataset.topic === id; }) : null;
        const back = row || opener;
        topic = null;
        opener = null;
        if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true });
      });
    }
    function open(id, fromEl) {
      const t = find(id);
      if (!t) return;
      make();
      if (ctl) { ctl.abort(); ctl = null; busy(false); }
      topic = t;
      opener = fromEl || null;
      head.textContent = t.name;
      sub.textContent = 'Tutor · ' + t.skill.short + ' · topic ' + U.pad2(t.n);
      box.value = '';
      drawFeed();
      if (!dlg.open) dlg.showModal();
      if (!canAsk()) feed.append(offLine());
      feed.scrollTop = feed.scrollHeight;
      const first = U.$('button', quick);
      if (first) first.focus({ preventScroll: true });
    }

    /* every topic row gets a small Ask button. It sits beside the row's label, so it never ticks the box. */
    function decorate() {
      U.$$('#topics > li:not(.ai-has-ask)').forEach(function (li) {
        const input = U.$('input[data-topic]', li), t = input ? find(input.dataset.topic) : null;
        if (!t) return;
        li.classList.add('ai-has-ask');
        li.append(U.h('button', { class: 'ai-ask', type: 'button', data: { topic: t.id }, 'aria-label': 'Ask the tutor about: ' + t.name }, ico('spark', 13), U.h('span', { text: 'Ask' })));
      });
    }
    function mount() {
      const panel = document.getElementById('panel'), body = document.getElementById('panel-body');
      if (!panel || !body) return;
      panel.addEventListener('click', function (e) {
        const b = e.target.closest && e.target.closest('.ai-ask');
        if (!b) return;
        e.preventDefault();
        open(b.dataset.topic, b);
      });
      if ('MutationObserver' in window) {
        let queued = false;
        new MutationObserver(function () {
          if (queued) return;
          queued = true;
          Promise.resolve().then(function () { queued = false; decorate(); });
        }).observe(body, { childList: true, subtree: true });
      }
      decorate();
    }
    function sync(why) {
      if (why !== 'ai' || !dlg || !dlg.open || ctl || !canAsk()) return;
      U.$$('.ai-off', feed).forEach(function (n) { n.remove(); });        // AI came on while the note was up
      emptyHint();
    }
    return { mount: mount, open: open, sync: sync };
  })();

  /* ============================== 3. the mock interview (Cards) ============================== */
  const mock = (function () {
    let row = null, openBtn = null, openText = null, line = null, note = null;
    let dlg = null, steps = null, body = null, ctl = null, ses = null, opener = null;

    function past() {
      const raw = getLS(KEY.mock);
      return (Array.isArray(raw) ? raw : []).filter(function (r) { return r && Number.isFinite(Number(r.avg)) && Number.isFinite(Number(r.at)); })
        .slice(-10).map(function (r) { return { at: Number(r.at), avg: U.clamp(Number(r.avg), 0, 10), n: Number(r.n) || 0, of: Number(r.of) || 0, weak: plain(r.weak, 200), advice: plain(r.advice, 240) }; });
    }
    function band(score) { return score >= 8 ? 'good' : score >= 5 ? 'warning' : 'critical'; }
    function shuffle(a) {
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    }
    /* up to five cards from the decks of finished skills: the ones that are due come first */
    function pick(m) {
      const done = m.decks.filter(function (d) { return m.byId[d.skill] && m.byId[d.skill].complete; });
      const due = [], rest = [];
      (done.length ? done : m.decks).forEach(function (d) {
        const short = (m.byId[d.skill] || {}).short || d.name;
        d.cards.forEach(function (c) {
          (c.due ? due : rest).push({ id: c.id, q: String(c.q), a: (c.a || []).map(String), line: String(c.line || ''), short: short, answer: '', state: 'todo', res: null });
        });
      });
      return shuffle(due).concat(shuffle(rest)).slice(0, 5);
    }

    function gradeWording(it, answer) {
      return [
        'You are a fair interviewer for a junior machine learning engineer job. You are checking one spoken answer.',
        'The learner is new to this topic and English is not their first language.',
        'Judge the meaning, not grammar or spelling. Voice typing may have changed some words.',
        '',
        'Question:',
        it.q,
        '',
        'The correct answer (the learner\'s own notes):',
        it.a.map(function (t) { return '- ' + t; }).join('\n'),
        'In one line: ' + it.line,
        '',
        'The learner\'s answer:',
        '"""',
        answer.replace(/"{3,}/g, "'").slice(0, 1500),
        '"""',
        '',
        ONLY,
        '{"score": 0, "verdict": "...", "right": ["..."], "fix": ["..."], "model_answer": "..."}',
        '',
        'Rules:',
        '- "score": a whole number from 0 to 10. 0 means nothing is right. 5 means half of the key ideas. 8 means every key idea, with small gaps. 10 means complete and clear.',
        '- "verdict": one short sentence that says how this answer would land in an interview.',
        '- "right": up to 3 short points the learner got right. An empty list if none.',
        '- "fix": up to 3 short points. Each one names the exact mistake or the missing point, and gives the correct version in one sentence. An empty list if there is nothing to fix.',
        '- "model_answer": what a strong candidate would say, in 2 to 4 short sentences.',
        '- Use simple everyday words and short sentences. No praise words, no emojis, no markdown.'
      ].join('\n');
    }
    function gradeShape(o) {
      if (!o || typeof o !== 'object') return null;
      const raw = typeof o.score === 'number' ? o.score : typeof o.score === 'string' ? parseFloat(o.score) : NaN;
      if (!Number.isFinite(raw)) return null;
      return { score: U.clamp(Math.round(raw), 0, 10), verdict: plain(o.verdict, 240), right: plainList(o.right, 3, 320), fix: plainList(o.fix, 3, 320), model: plain(o.model_answer, 900) };
    }
    function debriefWording(s) {
      const graded = s.items.filter(function (it) { return it.state === 'graded'; });
      return [
        'A learner just finished a short mock interview for a junior machine learning engineer job.',
        'The learner is new to IT and English is not their first language.',
        '',
        'Their results:',
        graded.map(function (it) { return '- ' + it.res.score + ' out of 10. Question: "' + quote(it.q, 200) + '"' + (it.res.fix.length ? ' To fix: ' + quote(it.res.fix.join(' '), 300) : ''); }).join('\n'),
        '',
        ONLY,
        '{"advice": "..."}',
        '',
        'Rules:',
        '- "advice": one sentence of at most 22 words. It names the one thing to practise next, and how.',
        '- Use only the results above. Use simple everyday words. No praise words, no emojis, no markdown.'
      ].join('\n');
    }
    function localAdvice(s) {
      return s.weak ? 'Go over this one again: "' + cut(s.weak.q, 90) + '" Then say the answer out loud without your notes.' : 'Try again when you have a few minutes.';
    }

    /* ---- the row under the Flip / Test me switch ---- */
    function setNote(node) { note.textContent = ''; if (node) note.append(node); }
    function rowSync() {
      if (!row) return;
      const h = past(), lastRun = h[h.length - 1];
      openText.textContent = ses && !ses.done ? 'Continue the interview' : 'Mock interview';
      line.textContent = ses && !ses.done ? 'You are on question ' + (ses.i + 1) + ' of ' + ses.items.length + '.'
        : lastRun ? 'Last time: ' + one(lastRun.avg) + ' out of 10, on ' + U.fmt(U.iso(new Date(lastRun.at)), 'short') + '.'
        : 'Five questions from skills you finished. Each answer gets a score.';
    }

    /* ---- the dialog ---- */
    function drawSteps() {
      steps.textContent = '';
      ses.items.forEach(function (it, i) {
        const cls = it.state === 'graded' ? 'is-' + band(it.res.score) : it.state === 'skipped' ? 'is-skip' : !ses.done && i === ses.i ? 'is-now' : null;
        steps.append(U.h('li', { class: cls }));
      });
      const doneN = ses.items.filter(function (it) { return it.state !== 'todo'; }).length;
      steps.setAttribute('aria-label', ses.done ? 'All ' + ses.items.length + ' questions are finished' : 'Question ' + (ses.i + 1) + ' of ' + ses.items.length + ', ' + doneN + ' finished');
    }
    function gradeView(res) {
      const bars = [];
      for (let i = 0; i < 10; i++) bars.push(U.h('i', { class: i < res.score ? 'on' : null, style: { '--i': i } }));
      return U.h('div', { class: 'ai-grade is-' + band(res.score) },
        U.h('div', { class: 'ai-score', role: 'img', 'aria-label': 'Score: ' + res.score + ' out of 10' },
          U.h('b', { class: 'dot-num', text: String(res.score) }), U.h('span', { text: 'out of 10' }),
          U.h('span', { class: 'ai-score-bar', 'aria-hidden': 'true' }, bars)),
        res.verdict ? U.h('p', { class: 'ai-verdict', text: res.verdict }) : null,
        res.right.length ? U.h('div', { class: 'ai-grade-block' }, U.h('p', { class: 'label', text: 'You got right' }), U.h('ul', { class: 'ai-points' }, res.right.map(function (t) { return U.h('li', { text: t }); }))) : null,
        res.fix.length ? U.h('div', { class: 'ai-grade-block' }, U.h('p', { class: 'label', text: 'Fix this' }), U.h('ul', { class: 'ai-points' }, res.fix.map(function (t) { return U.h('li', { text: t }); }))) : null,
        res.model ? U.h('div', { class: 'ai-grade-block' }, U.h('p', { class: 'label', text: 'A strong answer' }), U.h('p', { class: 'ai-model', text: res.model })) : null);
    }

    function drawQuestion() {
      const it = ses.items[ses.i], n = ses.items.length, lastOne = !ses.items.some(function (x) { return x.state === 'todo' && x !== it; }), graded = it.state === 'graded';
      const hasMic = document.body.classList.contains('has-mic');
      const answer = U.h('textarea', { id: 'ai-mock-answer', rows: graded ? '2' : '5', maxlength: '1500', placeholder: hasMic ? 'Type your answer, or press Speak and say it.' : 'Type your answer the way you would say it.' });
      const interim = U.h('p', { class: 'interim', id: 'ai-mock-interim', 'aria-live': 'off' });
      const msg = U.h('div', { class: 'ai-mock-msg', 'aria-live': 'polite' });
      const say = function (node) { msg.textContent = ''; if (node) msg.append(node); };
      answer.value = it.answer;
      answer.disabled = graded;
      answer.addEventListener('input', function () { it.answer = answer.value; });

      const actions = U.h('div', { class: 'ai-mock-actions' + (graded ? ' is-next' : '') });
      if (graded) {
        const nextBtn = U.h('button', { class: 'btn small primary', type: 'button', id: 'ai-mock-next', onclick: next }, lastOne ? 'See the result' : 'Next question', ico('right'));
        actions.append(U.h('span', { class: 'grow' }), nextBtn);
        say(gradeView(it.res));
        setTimeout(function () { if (dlg.open && nextBtn.isConnected) nextBtn.focus({ preventScroll: true }); }, 0);
      } else {
        const check = U.h('button', { class: 'btn small primary', type: 'button', id: 'ai-mock-check' }, 'Check');
        const skip = U.h('button', { class: 'btn small ghost', type: 'button', id: 'ai-mock-skip', onclick: function () { if (ctl) return; it.state = 'skipped'; next(); } }, 'Skip');
        const stop = U.h('button', { class: 'btn small', type: 'button', id: 'ai-mock-stop', hidden: true, onclick: function () { if (ctl) ctl.abort(); } }, ico('stop'), 'Stop');
        const mic = U.h('button', { class: 'btn small mic', type: 'button', 'aria-pressed': 'false', onclick: function (e) { if (J.mic && !answer.readOnly) J.mic.toggle(e.currentTarget, answer, interim); } }, ico('mic'), 'Speak');
        const busy = function (on) { check.hidden = on; skip.hidden = on; stop.hidden = !on; answer.readOnly = on; dlg.classList.toggle('is-busy', on); };
        const grade = async function () {
          if (ctl) return;
          const text = it.answer.trim();
          if (text.length < 3) { say(infoLine('Type or say your answer first.')); answer.focus(); return; }
          if (!canAsk()) { say(offLine()); return; }
          const my = ctl = new AbortController(), s = ses;
          busy(true);
          say(thinking('Checking your answer. ' + WAIT));
          let out = null, err = null;
          try { out = await AI.json(gradeWording(it, text), { signal: my.signal }); } catch (e) { err = e; }
          if (ctl !== my) return;
          ctl = null;
          if (ses !== s || s.items[s.i] !== it) return;
          busy(false);
          const res = err ? null : gradeShape(out);
          if (!res) { say(stopped(err) ? null : errorLine(err || unclear(), grade)); return; }
          it.state = 'graded';
          it.res = res;
          if (J.fx && J.fx.sound) J.fx.sound(res.score >= 8 ? 'good' : 'soft');
          draw();
        };
        check.addEventListener('click', grade);
        answer.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); grade(); } });
        actions.append(mic, U.h('span', { class: 'grow' }), skip, stop, check);
      }
      body.append(
        U.h('p', { class: 'ai-mock-count' }, U.h('span', { class: 'label', text: 'Question ' + (ses.i + 1) + ' of ' + n }), U.h('span', { class: 'chip quiet', text: it.short })),
        U.h('h4', { class: 'ai-mock-q', id: 'ai-mock-q', text: it.q }),
        U.h('div', { class: 'field' }, U.h('label', { class: 'label', for: 'ai-mock-answer', text: 'Your answer' }), answer, interim));
      /* after the check the score comes first, and the way on stays in view under it */
      if (graded) body.append(msg, actions); else body.append(actions, msg);
      if (!graded) setTimeout(function () { if (dlg.open && answer.isConnected) answer.focus({ preventScroll: true }); }, 0);
    }

    function adviceView() {
      const s = ses, host = U.h('div', { class: 'ai-advice', id: 'ai-mock-advice', 'aria-live': 'polite' });
      host.append(U.h('p', { class: 'label', text: 'One thing to do next' }));
      if (s.adviceState === 'wait') {
        host.append(thinking('Writing one line of advice.'),
          U.h('button', { class: 'link-btn', type: 'button', id: 'ai-mock-advice-stop', text: 'Stop', onclick: function () { if (ctl) ctl.abort(); } }));
      } else host.append(U.h('p', { class: 'ai-advice-text', text: s.advice }));
      return host;
    }
    function drawEnd() {
      const s = ses, graded = s.items.filter(function (it) { return it.state === 'graded'; });
      const again = U.h('button', { class: 'btn small primary', type: 'button', id: 'ai-mock-again', onclick: function () { if (!start(true)) dlg.close(); } }, 'Go again');
      const done = U.h('button', { class: 'btn small', type: 'button', id: 'ai-mock-done', onclick: function () { dlg.close(); } }, 'Close');
      if (!graded.length) {
        body.append(U.h('p', { class: 'ai-mock-none', text: 'No answer was checked this time, so there is no score.' }),
          U.h('div', { class: 'ai-mock-actions' }, U.h('span', { class: 'grow' }), done, again));
        return;
      }
      const h = past();
      body.append(
        U.h('div', { class: 'ai-end is-' + band(s.avg) },
          U.h('div', { class: 'ai-end-score', role: 'img', 'aria-label': 'Average score: ' + one(s.avg) + ' out of 10' },
            U.h('p', { class: 'label', text: 'Average score' }),
            U.h('p', { class: 'ai-end-num' }, U.h('b', { class: 'dot-num', text: one(s.avg) }), U.h('span', { text: 'out of 10' })),
            U.h('p', { class: 'ai-end-sub', text: U.plural(graded.length, 'answer') + ' checked' + (graded.length < s.items.length ? ', ' + (s.items.length - graded.length) + ' skipped' : '') })),
          h.length > 1 ? U.h('div', { class: 'ai-trend' },
            U.h('p', { class: 'label', text: 'Your last ' + h.length + ' rounds' }),
            U.h('div', { class: 'ai-trend-bars', role: 'img', 'aria-label': 'Average scores, oldest first: ' + h.map(function (r) { return one(r.avg); }).join(', ') },
              h.map(function (r, i) { return U.h('i', { class: 'is-' + band(r.avg) + (i === h.length - 1 ? ' is-last' : ''), style: { '--h': Math.max(6, Math.round(r.avg * 10)) + '%', '--i': i }, title: U.fmt(U.iso(new Date(r.at)), 'short') + ': ' + one(r.avg) }); }))) : null),
        U.h('div', { class: 'ai-weak' },
          U.h('p', { class: 'label', text: 'Weakest question' }),
          U.h('p', { class: 'ai-weak-q', text: s.weak.q }),
          U.h('p', { class: 'ai-weak-s', text: s.weak.res.score + ' out of 10' + (s.weak.res.fix[0] ? ' · ' + s.weak.res.fix[0] : '') })),
        adviceView(),
        U.h('div', { class: 'ai-mock-actions' }, U.h('span', { class: 'grow' }), done, again));
      setTimeout(function () { if (dlg.open && again.isConnected) again.focus({ preventScroll: true }); }, 0);
    }
    function draw() {
      if (!ses || !dlg) return;
      drawSteps();
      body.textContent = '';
      if (ses.done) drawEnd(); else drawQuestion();
      rowSync();
    }

    async function debrief() {
      const s = ses;
      if (!canAsk()) { s.advice = localAdvice(s); s.adviceState = 'local'; return; }
      s.adviceState = 'wait';
      const my = ctl = new AbortController();
      let out = null;
      try { out = await AI.json(debriefWording(s), { signal: my.signal }); } catch (e) { /* the local line stands in */ }
      if (ctl === my) ctl = null;
      if (ses !== s) return;
      const text = out && typeof out === 'object' ? plain(out.advice, 240) : '';
      s.advice = text || localAdvice(s);
      s.adviceState = text ? 'ai' : 'local';
      const h = past();
      if (h.length && h[h.length - 1].at === s.at) { h[h.length - 1].advice = s.advice; setLS(KEY.mock, h); }
      const old = document.getElementById('ai-mock-advice');
      if (old && dlg.open) old.replaceWith(adviceView());
    }
    function finish() {
      const s = ses, graded = s.items.filter(function (it) { return it.state === 'graded'; });
      s.done = true;
      if (graded.length) {
        s.avg = Math.round(graded.reduce(function (a, it) { return a + it.res.score; }, 0) / graded.length * 10) / 10;
        s.weak = graded.reduce(function (a, it) { return it.res.score < a.res.score ? it : a; }, graded[0]);
        s.at = Date.now();
        const h = past();
        h.push({ at: s.at, avg: s.avg, n: graded.length, of: s.items.length, weak: cut(s.weak.q, 160), advice: '' });
        setLS(KEY.mock, h.slice(-10));
        if (J.fx && J.fx.sound) J.fx.sound(s.avg >= 8 ? 'win' : 'good');
        debrief();
      }
      draw();
    }
    function next() {
      if (!ses || ctl) return;
      const at = ses.items.findIndex(function (it) { return it.state === 'todo'; });
      if (at === -1) { finish(); return; }
      ses.i = at;
      draw();
    }
    function start(fresh) {
      const m = model();
      if (ctl) { ctl.abort(); ctl = null; }
      if (fresh || !ses || ses.done) {
        const items = m ? pick(m) : [];
        if (!items.length) { ses = null; return false; }
        ses = { items: items, i: 0, done: false, avg: 0, weak: null, at: 0, advice: '', adviceState: '' };
      }
      draw();
      return true;
    }

    function make() {
      if (dlg) return;
      steps = U.h('ol', { class: 'ai-steps', id: 'ai-mock-steps' });
      body = U.h('div', { class: 'ai-mock-body', id: 'ai-mock-body' });
      dlg = U.h('dialog', { class: 'dlg ai-mock', id: 'ai-mock', 'aria-labelledby': 'ai-mock-h' },
        U.h('header', { class: 'dlg-head' },
          U.h('div', { class: 'ai-mock-title' }, U.h('p', { class: 'ai-kicker', text: 'Practice · AI gives each answer a score' }), U.h('h3', { id: 'ai-mock-h', text: 'Mock interview' })),
          U.h('button', { class: 'tool', type: 'button', id: 'ai-mock-close', 'aria-label': 'Close the mock interview', onclick: function () { dlg.close(); } }, ico('x', 20))),
        steps, body);
      document.body.append(dlg);
      keepKeys(dlg);
      closeOnBackdrop(dlg);
      dlg.addEventListener('close', function () {
        if (ctl) { ctl.abort(); ctl = null; }
        dlg.classList.remove('is-busy');
        if (ses && ses.done) ses = null;                 // a finished round is over; an unfinished one can be picked up again
        rowSync();
        const back = opener && document.contains(opener) ? opener : openBtn;
        opener = null;
        if (back && back.focus) back.focus({ preventScroll: true });
      });
    }
    function open(fromEl) {
      if (!row) return;
      setNote(null);
      const m = model();
      if (!m || loading()) { setNote(infoLine('Your progress is still loading. Try again in a moment.')); return; }
      if (!canAsk()) { setNote(offLine()); return; }
      make();
      if (!start(false)) { setNote(infoLine('There are no interview cards yet. They arrive when you finish a skill.')); return; }
      opener = fromEl || openBtn;
      if (!dlg.open) dlg.showModal();
    }
    function mount() {
      const side = U.$('#cards .deck-side') || U.$('.deck-side'), after = document.getElementById('mode-note') || document.getElementById('card-mode');
      if (row || !side) return;
      openText = U.h('span', { text: 'Mock interview' });
      openBtn = U.h('button', { class: 'btn small', type: 'button', id: 'ai-mock-open', onclick: function (e) { open(e.currentTarget); } }, ico('chat'), openText);
      line = U.h('p', { class: 'ai-mock-line' });
      note = U.h('div', { class: 'ai-mock-note', 'aria-live': 'polite' });
      row = U.h('div', { class: 'ai-mock-row', id: 'ai-mock-row' }, U.h('p', { class: 'label', text: 'Interview practice' }), openBtn, line, note);
      if (after && after.parentNode === side) after.insertAdjacentElement('afterend', row); else side.append(row);
      rowSync();
    }
    function sync(why) {
      if (!row) return;
      if (why === 'ai' && note.firstChild && canAsk()) setNote(null);
      rowSync();
    }
    return { mount: mount, open: open, sync: sync };
  })();

  /* ============================== 4. "Tidy it" in the study-day dialog ============================== */
  const tidy = (function () {
    let row = null, go = null, stop = null, msg = null, ctl = null, before = null;
    const noteEl = function () { return document.getElementById('log-note'); };
    const skillEl = function () { return document.getElementById('log-skill'); };

    function say(node) { msg.textContent = ''; if (node) msg.append(node); }
    function busy(on) { go.hidden = on; stop.hidden = !on; row.classList.toggle('is-busy', on); }
    function reset() {
      if (ctl) { ctl.abort(); ctl = null; }
      before = null;
      if (row) { busy(false); say(null); }
    }
    function wording(text) {
      const m = model(), cur = m && m.current ? m.current.id : '';
      return [
        'A learner wrote a rough note about what they studied. Turn it into one clean log line.',
        'The note may come from voice typing, so some words may be wrong.',
        '',
        'Their note:',
        '"""',
        text,
        '"""',
        '',
        'The skills in their plan, as id: name',
        J.data.skills.map(function (s) { return s.id + ': ' + s.name; }).join('\n'),
        cur ? 'The skill they are on now: ' + cur : '',
        '',
        ONLY,
        '{"note": "...", "skill": "..."}',
        '',
        'Rules:',
        '- "note": one line of at most 140 characters that says what they did. Keep their meaning and their facts. Add nothing they did not say.',
        '- Write it like a log line, for example: "Python: functions and 3 practice tasks". Fix the spelling.',
        '- "skill": the one id from the list that fits the note best. If nothing fits, use the skill they are on now.',
        '- Use simple everyday words. No praise words, no emojis, no markdown.'
      ].join('\n');
    }
    /* one line, at most 140 characters, cut at a word */
    function line140(v) {
      const s = plain(v, 4000).replace(/…$/, '');
      if (s.length <= 140) return s;
      const part = s.slice(0, 140), sp = part.lastIndexOf(' ');
      return (sp > 80 ? part.slice(0, sp) : part).replace(/[\s,;:\-]+$/, '');
    }
    async function run() {
      const note = noteEl(), skill = skillEl();
      if (!row || !note || ctl) return;
      if (!J.store || !J.store.canWrite()) { say(infoLine('View only: the log cannot be changed here.')); return; }
      const text = note.value.replace(CTRL, '').replace(/"{3,}/g, "'").replace(/\s+/g, ' ').trim().slice(0, 400);
      if (text.length < 3) { say(infoLine('Write or say a few words first.')); note.focus(); return; }
      if (!canAsk()) { say(offLine()); return; }
      const my = ctl = new AbortController();
      busy(true);
      say(thinking('Tidying your note.'));
      let out = null, err = null;
      try { out = await AI.json(wording(text), { signal: my.signal }); } catch (e) { err = e; }
      if (ctl !== my) return;
      ctl = null;
      busy(false);
      const clean = err || !out || typeof out !== 'object' ? '' : line140(out.note);
      if (!clean) { say(stopped(err) ? null : errorLine(err || unclear(), run)); return; }
      const id = typeof out.skill === 'string' && J.data.skills.some(function (s) { return s.id === out.skill.trim(); }) ? out.skill.trim() : '';
      const was = { note: note.value, skill: skill ? skill.value : '' };
      if (clean === was.note.trim() && (!id || id === was.skill)) { say(infoLine('It already reads well. Nothing was changed.')); return; }
      before = was;
      note.value = clean;
      if (skill && id) skill.value = id;
      note.dispatchEvent(new Event('input', { bubbles: true }));
      const p = U.h('p', { class: 'ai-ok' }, ico('check'), U.h('span', { text: 'Changed. Check it, then save.' }));
      p.append(U.h('button', { class: 'link-btn', type: 'button', id: 'ai-tidy-undo', text: 'Undo', onclick: undo }));
      say(p);
    }
    function undo() {
      const note = noteEl(), skill = skillEl();
      if (!before || !note) return;
      note.value = before.note;
      if (skill && before.skill) skill.value = before.skill;
      note.dispatchEvent(new Event('input', { bubbles: true }));
      before = null;
      say(infoLine('Your own words are back.'));
      note.focus();
    }
    function mount() {
      const note = noteEl(), dlg = document.getElementById('dlg-log');
      if (row || !note) return;
      go = U.h('button', { class: 'btn small', type: 'button', id: 'ai-tidy-go', onclick: run }, ico('spark'), 'Tidy it');
      stop = U.h('button', { class: 'btn small', type: 'button', id: 'ai-tidy-stop', hidden: true, onclick: function () { if (ctl) ctl.abort(); } }, ico('stop'), 'Stop');
      msg = U.h('div', { class: 'ai-tidy-msg', id: 'ai-tidy-msg', 'aria-live': 'polite' });
      row = U.h('div', { class: 'ai-tidy', id: 'ai-tidy' },
        U.h('div', { class: 'ai-tidy-row' },
          U.h('p', { class: 'ai-tidy-text' }, U.h('b', { text: 'Say it in your own words' }), U.h('span', { text: 'AI makes it one clean line and picks the skill.' })),
          go, stop),
        msg);
      (note.closest('.field') || note).insertAdjacentElement('afterend', row);
      if (dlg) dlg.addEventListener('close', reset);
      const date = document.getElementById('log-date');
      if (date) date.addEventListener('change', reset);
      sync();
    }
    function sync(why) {
      if (!row) return;
      row.hidden = !(J.store && J.store.canWrite());       // people who only look cannot change the log
      if (why === 'ai' && !ctl && canAsk() && U.$('.ai-off', msg)) say(null);
    }
    return { mount: mount, sync: sync };
  })();

  /* ============================== 5. the AI block in Settings ============================== */
  const builds = typeof WeakMap === 'function' ? new WeakMap() : null;
  const KIND_TEXT = {
    chrome: ['Chrome built-in', 'Runs on this computer. No key and no cost.'],
    gemini: ['Gemini', 'From Google. Needs a key from Google AI Studio.'],
    anthropic: ['Claude', 'From Anthropic. Needs a key from the Claude Console.'],
    openai: ['OpenAI-compatible', 'Any service with that kind of address. Also a local Ollama.']
  };
  /* Safe to call again and again on the same container: it is emptied and built new each time. */
  aiui.settings = function (container) {
    if (!container || !ready()) return;
    const old = builds && builds.get(container);
    if (old) old();
    container.textContent = '';

    const uid = 'ai-set-' + (++seq);
    let ctl = null, kind = '';
    const led = U.h('span', { class: 'led', 'aria-hidden': 'true' }), stWord = U.h('b'), stBy = U.h('span', { class: 'ai-set-by' });
    const statusEl = U.h('p', { class: 'ai-set-status', role: 'status' }, led, stWord, stBy);
    const root = U.h('div', { class: 'ai-set' }, statusEl);
    container.append(root);

    function paintStatus() {
      const s = AI.status();
      led.className = 'led' + (s.ready ? ' on' : '');
      stWord.textContent = s.ready ? 'AI is on' : s.starting ? 'AI is starting' : 'AI is off';
      stBy.textContent = s.ready ? s.label : '';
    }

    /* ---- hosted page: nothing to set up ---- */
    if (AI.status().hosted) {
      const text = U.h('p', { class: 'set-note' });
      const paint = function () {
        const s = AI.status();
        paintStatus();
        text.textContent = s.ready ? 'AI is built in here. There is no key to add.'
          : s.starting ? 'AI is built in here. It is still starting.'
          : 'AI is built in here, but it is not available in this view.';
      };
      root.append(text);
      paint();
      const off = AI.on(paint);
      if (builds) builds.set(container, off);
      return;
    }

    /* ---- as a plain website: pick where the answers come from ---- */
    const msg = U.h('div', { class: 'ai-set-msg', role: 'status' });
    function say(text, tone) {
      msg.textContent = '';
      if (!text) return;
      msg.append(U.h('p', { class: tone === 'bad' ? 'ai-err' : tone === 'good' ? 'ai-ok' : 'ai-off' }, ico(tone === 'bad' ? 'warn' : tone === 'good' ? 'check' : 'info'), U.h('span', { text: text })));
    }

    const conf0 = AI.config();
    kind = conf0.provider || (AI.status().chrome === 'available' ? 'chrome' : 'gemini');
    const kinds = U.h('div', { class: 'ai-kinds', role: 'radiogroup', 'aria-label': 'Where the answers come from' });
    Object.keys(KIND_TEXT).forEach(function (k) {
      const input = U.h('input', { type: 'radio', name: uid + '-kind', id: uid + '-' + k, value: k });
      input.checked = k === kind;
      kinds.append(U.h('label', { class: 'ai-kind', for: uid + '-' + k }, input,
        U.h('span', { class: 'ai-kind-in' }, U.h('b', { text: KIND_TEXT[k][0] }), U.h('small', { text: KIND_TEXT[k][1] }))));
    });

    const keyIn = U.h('input', { type: 'password', id: uid + '-key', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: '400' });
    const keyLabel = U.h('label', { class: 'label', for: uid + '-key' });
    const keyField = U.h('div', { class: 'field' }, keyLabel, keyIn);
    const modelList = U.h('datalist', { id: uid + '-models' });
    const modelIn = U.h('input', { type: 'text', id: uid + '-model', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: '120', list: uid + '-models' });
    const modelField = U.h('div', { class: 'field' }, U.h('label', { class: 'label', for: uid + '-model', text: 'Model' }), modelIn, modelList);
    const urlIn = U.h('input', { type: 'url', id: uid + '-url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: '300', placeholder: 'https://… or http://localhost:11434/v1' });
    const urlField = U.h('div', { class: 'field' }, U.h('label', { class: 'label', for: uid + '-url', text: 'Address' }), urlIn);

    const cText = U.h('p', { class: 'ai-chrome-text' });
    const cMeter = U.h('span', { class: 'meter thin', role: 'img' }, U.h('i'));
    const cBtn = U.h('button', { class: 'btn small', type: 'button', text: 'Download the model' });
    const chromeRow = U.h('div', { class: 'ai-chrome' }, cText, cMeter, cBtn);

    const saveBtn = U.h('button', { class: 'btn small primary', type: 'button', text: 'Save' });
    const testText = U.h('span', { text: 'Test' });
    const testBtn = U.h('button', { class: 'btn small', type: 'button' }, testText);
    const removeBtn = U.h('button', { class: 'btn small ghost danger', type: 'button', text: 'Remove' });
    const fine = U.h('p', { class: 'set-note ai-fine' });

    function paintChrome() {
      const s = AI.status(), pct = Math.round((s.progress || 0) * 100);
      cText.textContent = s.chrome === 'available' ? 'Ready on this computer.'
        : s.chrome === 'downloadable' ? 'This browser can run AI on this computer. It needs one large download first.'
        : s.chrome === 'downloading' ? 'Downloading the model: ' + pct + '%'
        : s.chrome === 'unknown' ? 'Checking this browser.'
        : 'This browser has no built-in AI. Pick one of the others.';
      cBtn.hidden = s.chrome !== 'downloadable';
      cMeter.hidden = s.chrome !== 'downloading';
      cMeter.firstChild.style.width = pct + '%';
      cMeter.setAttribute('aria-label', pct + ' percent downloaded');
    }
    function paintFields() {
      const c = AI.config(), same = c.provider === kind, k = AI.kinds[kind] || null;
      chromeRow.hidden = kind !== 'chrome';
      keyField.hidden = !k;
      modelField.hidden = !k;
      urlField.hidden = !(k && k.url);
      if (k) {
        keyLabel.textContent = 'Key';
        if (!k.key) keyLabel.append(U.h('i', { text: 'leave empty for Ollama' }));
        keyIn.placeholder = same && c.hasKey ? 'Saved' + (c.keyTail ? ', ends in ' + c.keyTail : '') + '. Type a new one to change it.' : 'Paste your key here';
        modelIn.placeholder = k.model || 'The model name, for example llama3.2';
        modelIn.value = same ? c.model : '';
        urlIn.value = same ? c.baseUrl : '';
        modelList.textContent = '';
        k.models.forEach(function (m) { modelList.append(U.h('option', { value: m })); });
      }
      removeBtn.hidden = !c.provider;
      fine.textContent = kind === 'chrome'
        ? 'With Chrome built-in, your questions never leave this computer.'
        : 'The key stays in this browser only. It goes straight from here to the service you picked, and nowhere else. Using your own key can cost money there. Do not save a key on a shared computer.';
    }
    function changed() {
      const c = AI.config();
      if (c.provider !== kind) return kind !== 'chrome' || !!c.provider;
      if (kind === 'chrome') return false;
      return !!keyIn.value.trim() || modelIn.value.trim() !== c.model || (AI.kinds[kind].url && urlIn.value.trim().replace(/\/+$/, '') !== c.baseUrl);
    }
    function save() {
      const hadKey = AI.config().hasKey;
      try { AI.configure({ provider: kind, key: keyIn.value, model: modelIn.value, baseUrl: urlIn.value }); }
      catch (e) { say(isAi(e) && e.message ? e.message : 'That could not be saved.', 'bad'); return; }
      keyIn.value = '';
      paintFields();
      const c = AI.config();
      if (kind === 'chrome') {
        const ok = AI.status().chrome === 'available';
        say((hadKey ? 'Saved. The key was removed from this browser.' : 'Saved.') + (ok ? '' : ' The built-in AI is not ready on this computer yet.'), ok ? 'good' : '');
      } else say(c.stored ? 'Saved in this browser. Press Test to check it.' : 'Saved for this visit only: this browser does not keep it.', 'good');
    }
    async function test() {
      if (ctl) { ctl.abort(); return; }
      if (changed()) { say('Press Save first, then Test.'); return; }
      const s = AI.status();
      if (!s.ready) { say(kind === 'chrome' ? 'The built-in AI is not ready on this computer.' : 'Save a key first, then test it.', 'bad'); return; }
      const my = ctl = new AbortController();
      testText.textContent = 'Stop';
      say('Asking ' + s.label + ' for one word.');
      let err = null;
      try { await AI.text('Reply with only the one word: ready', { signal: my.signal, fresh: true }); } catch (e) { err = e; }
      if (ctl !== my) return;
      ctl = null;
      testText.textContent = 'Test';
      if (stopped(err)) say('Stopped.');
      else if (err) say(isAi(err) && err.message ? err.message : 'The AI did not answer. Try again.', 'bad');
      else say('It works. ' + AI.status().label + ' answered.', 'good');
    }

    kinds.addEventListener('change', function (e) {
      if (!e.target || e.target.name !== uid + '-kind') return;
      kind = e.target.value;
      keyIn.value = '';
      paintFields();
      say('');
    });
    saveBtn.addEventListener('click', save);
    testBtn.addEventListener('click', test);
    removeBtn.addEventListener('click', function () {
      if (ctl) { ctl.abort(); ctl = null; testText.textContent = 'Test'; }
      AI.clear();
      keyIn.value = '';
      paintFields();
      say('Removed from this browser.', 'good');
    });
    [keyIn, modelIn, urlIn].forEach(function (el) {
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); } });
    });
    /* the download starts only here, straight from this click */
    cBtn.addEventListener('click', function () {
      AI.chromeDownload().then(function () { say('The model is ready on this computer.', 'good'); },
        function (e) { if (!stopped(e)) say(isAi(e) && e.message ? e.message : 'The download did not finish. Try again.', 'bad'); });
    });

    root.append(kinds, U.h('div', { class: 'ai-set-fields' }, chromeRow, urlField, keyField, modelField), msg,
      U.h('div', { class: 'set-actions' }, saveBtn, testBtn, removeBtn), fine);
    paintStatus();
    paintChrome();
    paintFields();
    const off = AI.on(function () { paintStatus(); paintChrome(); removeBtn.hidden = !AI.config().provider; });
    if (builds) builds.set(container, function () { off(); if (ctl) { ctl.abort(); ctl = null; } });
    if (typeof AI.refresh === 'function') AI.refresh().catch(function () { /* the last known state stays */ });
  };

  /* ---------- opening Settings from a feature ---------- */
  let ownDlg = null, ownHost = null;
  function ownSettings() {
    if (!ownDlg) {
      ownHost = U.h('div', { id: 'ai-own-settings' });
      ownDlg = U.h('dialog', { class: 'dlg ai-setdlg', id: 'ai-setdlg', 'aria-labelledby': 'ai-setdlg-h' },
        U.h('header', { class: 'dlg-head' },
          U.h('h3', { id: 'ai-setdlg-h', text: 'AI helper' }),
          U.h('button', { class: 'tool', type: 'button', 'aria-label': 'Close', onclick: function () { ownDlg.close(); } }, ico('x', 20))),
        ownHost);
      document.body.append(ownDlg);
      keepKeys(ownDlg);
      closeOnBackdrop(ownDlg);
    }
    aiui.settings(ownHost);
    if (!ownDlg.open) ownDlg.showModal();
  }
  /* The page can take this over: set J.aiui.onOpenSettings = function (fromEl) { ... }. */
  aiui.onOpenSettings = aiui.onOpenSettings || null;
  aiui.openSettings = function (fromEl) {
    if (!ready()) return;
    let done = false;
    if (typeof aiui.onOpenSettings === 'function') {
      try { aiui.onOpenSettings(fromEl || null); done = true; } catch (e) { console.error(e); }
    }
    if (!done && J.deck && typeof J.deck.openSettings === 'function' && document.getElementById('ai-settings')) {
      try { J.deck.openSettings(); done = true; } catch (e) { console.error(e); }
    }
    if (!done) { ownSettings(); return; }
    setTimeout(function () {                              // bring the AI part of the page's own Settings into view
      const host = document.getElementById('ai-settings');
      if (!host || !host.closest('dialog[open]')) return;
      host.scrollIntoView({ block: 'center' });
      const first = U.$('input:checked, input, button', host);
      if (first) first.focus({ preventScroll: true });
    }, 80);
  };

  /* ---------- for the page's search box: [{ text, run }] ---------- */
  function goTo(el) { if (el) el.scrollIntoView({ block: 'center', behavior: U && U.reduced() ? 'auto' : 'smooth' }); }
  aiui.commands = function () {
    return [
      { text: 'Coach: brief me on today', run: function () { aiui.init(); goTo(coach.el()); coach.run(); } },
      { text: 'Mock interview: 5 questions', run: function () { aiui.init(); goTo(document.getElementById('ai-mock-row')); mock.open(); } },
      { text: 'Ask the tutor about the next topic', run: function () {
        aiui.init();
        const m = model();
        if (!m || !m.nextTopic || !m.current) return;
        if (J.app.openSkill) J.app.openSkill(m.current.id);
        setTimeout(function () { tutor.open(m.nextTopic.id); }, 320);
      } },
      { text: 'AI settings: turn AI on or off', run: function () { aiui.openSettings(); } }
    ];
  };

  /* ---------- start (safe to call more than once) ---------- */
  let queued = '', waiting = false;
  function sync(why) {
    if (why === 'ai') queued = 'ai'; else if (!queued) queued = 'data';
    if (waiting) return;
    waiting = true;
    Promise.resolve().then(function () {
      const w = queued;
      waiting = false;
      queued = '';
      [coach, tutor, mock, tidy].forEach(function (f) { try { f.sync(w); } catch (e) { console.error(e); } });
    });
  }
  aiui.init = function () {
    if (started || !ready()) return;
    started = true;
    [coach.mount, tutor.mount, mock.mount, tidy.mount].forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    AI.on(function () { sync('ai'); });
    if (J.store && typeof J.store.on === 'function') J.store.on(function () { sync('data'); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) sync('data'); });
    sync('data');
  };
  aiui.brief = function () { aiui.init(); coach.run(); };
  aiui.ask = function (topicId, fromEl) { aiui.init(); tutor.open(topicId, fromEl); };
  aiui.mock = function (fromEl) { aiui.init(); mock.open(fromEl); };
})();
