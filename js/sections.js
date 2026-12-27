/* The sections around the map: Today, Plan, Rhythm, More, and the study-day dialog. */
(function () {
  const J = window.J, U = J.u, D = J.data;
  const fail = err => J.fx.toast(J.saveError(err), 'bad');

  /* ============================== TODAY ============================== */
  J.today = (function () {
    const segs = [];
    let played = false;

    function buildDial() {
      const svg = U.$('#dial-svg'), cx = 120, cy = 120, R = 100, sweep = 292, a0 = 124, gapTopic = 0.7, gapSkill = 2.6;
      const T = D.skills.reduce((a, s) => a + s.topics.length, 0), K = D.skills.length;
      const each = (sweep - (K - 1) * gapSkill - (T - K) * gapTopic) / T;
      const pt = deg => { const r = deg * Math.PI / 180; return (cx + R * Math.cos(r)).toFixed(2) + ' ' + (cy + R * Math.sin(r)).toFixed(2); };
      let a = a0, k = 0;
      D.skills.forEach(function (s) {
        s.topics.forEach(function (name, i) {
          const el = U.s('path', { class: 'dseg', d: 'M' + pt(a) + 'A' + R + ' ' + R + ' 0 0 1 ' + pt(a + each), data: { topic: s.id + '-' + (i + 1), skill: s.id, tip: s.short + ' · ' + name }, style: { '--k': k } });
          svg.append(el);
          segs.push(el);
          a += each + gapTopic;
          k++;
        });
        a += gapSkill - gapTopic;
      });
    }

    function buildFocus() {
      const row = U.$('#focus-row');
      D.focus.forEach(function (r) {
        row.append(U.h('label', { class: 'pillcheck', for: 'focus-' + r.id },
          U.h('input', { type: 'checkbox', id: 'focus-' + r.id, data: { focus: r.id } }),
          U.h('span', { class: 'pc-box', 'aria-hidden': 'true' }, U.icon('check', 14)),
          U.h('span', { class: 'pc-text' }, U.h('b', { text: r.name }), U.h('i', { text: r.hint }))));
      });
      /* the last seven days as a small grid: one row per rule, one column per day */
      const week = U.$('#focus-week');
      week.append(U.h('p', { class: 'fw-head' }, U.h('span', { class: 'label', text: 'Last 7 days' }), U.h('b', { id: 'fw-count' })));
      const grid = U.h('div', { class: 'fw-grid', id: 'fw-grid' });
      D.focus.forEach(function (r) {
        grid.append(U.h('span', { class: 'fw-rule', text: r.short || r.name }));
        for (let i = 0; i < 7; i++) grid.append(U.h('i', { class: 'fwc', tabindex: '0', data: { rule: r.id, day: String(i) } }));
      });
      grid.append(U.h('span'));
      for (let i = 0; i < 7; i++) grid.append(U.h('b', { class: 'fw-day', data: { day: String(i) } }));
      week.append(grid);
      U.tips(week, '.fwc', el => el.dataset.tip);
    }

    /* one span per word, so the words can rise in one after the other */
    function setWords(el, text) {
      if (el.dataset.text === text) return;
      el.dataset.text = text;
      el.textContent = '';
      text.split(' ').forEach(function (w, i) { if (i) el.append(' '); el.append(U.h('span', { class: 'w', style: { '--w': i }, text: w })); });
    }

    function headline(m) {
      if (J.app.loading()) return ['One moment.', 'Loading your saved progress.'];
      if (m.allDone) return ['You made it.', 'All 14 skills are done. Time to apply.'];
      const cur = m.current, row = cur.row;
      if (m.logged) return ['Done for today.', 'That makes ' + U.plural(m.studied.length, 'morning') + '. See you tomorrow at 6:00.'];
      if (row.start > m.today) {
        const prev = m.main[m.curIdx - 1];
        return ['Rest well.', (prev ? prev.short + ' is done. ' : '') + cur.short + ' starts on ' + U.fmt(row.start, 'long') + '.'];
      }
      return ['One task today.', cur.short + ', topic ' + (m.nextTopic ? m.nextTopic.n : cur.total) + ' of ' + cur.total + '. Morning slot: 6:00 to 9:30.'];
    }

    function render(m) {
      const can = J.store.canWrite();
      U.$('#today-date').textContent = U.fmt(m.today, 'med') + ' · Day ' + m.dayNo;
      const streak = U.$('#streak');
      streak.hidden = m.streak.current < 2;
      U.$('#streak-n').textContent = m.streak.current + '-day streak';

      const hl = headline(m);
      setWords(U.$('#today-h'), hl[0]);
      U.$('#today-sub').textContent = hl[1];

      /* the ticket */
      const cur = m.current, ticket = U.$('#ticket');
      ticket.classList.toggle('is-logged', m.logged);
      if (J.app.loading()) {
        U.$('#ticket-n').textContent = '··';
        U.$('#ticket-short').textContent = 'Loading';
        U.$('#ticket-label').textContent = "Today's one task";
        U.$('#ticket-task').textContent = 'Getting your progress…';
        U.$('#ticket-meta').textContent = '';
      } else if (cur) {
        const waiting = cur.row.start > m.today;
        U.$('#ticket-n').textContent = U.pad2(cur.n);
        U.$('#ticket-short').textContent = cur.short;
        U.$('#ticket-label').textContent = m.todayPlan ? 'Your one task, written last night' : waiting ? 'Next up' : "Today's one task";
        U.$('#ticket-task').textContent = m.todayPlan || (m.nextTopic ? m.nextTopic.name : cur.name);
        U.$('#ticket-meta').textContent = m.todayPlan
          ? 'Next topic: ' + cur.short + ' · ' + (m.nextTopic ? m.nextTopic.name : '')
          : cur.name + ' · topic ' + (m.nextTopic ? m.nextTopic.n : cur.total) + ' of ' + cur.total + (waiting ? ' · starts ' + U.fmt(cur.row.start, 'dm') : '');
      } else {
        U.$('#ticket-n').textContent = '14';
        U.$('#ticket-short').textContent = 'Done';
        U.$('#ticket-label').textContent = 'All skills finished';
        U.$('#ticket-task').textContent = 'Apply, interview, repeat.';
        U.$('#ticket-meta').textContent = '';
      }
      J.checkin.paint(m, can);
      const nx = U.$('#ticket-next'), up = J.dayplan.upcoming(m);
      nx.textContent = '';
      nx.hidden = !up.length;
      up.forEach(function (r) {
        nx.append(U.h('li', { class: 'tk-' + (r.kind === 'today' ? 'today' : 'next') },
          U.h('b', { text: r.date === m.today ? 'Today' : r.date === m.tomorrow ? 'Tomorrow' : U.fmt(r.date, 'dm') }),
          U.h('span', { class: 'tk-day', text: 'Day ' + r.d + ' · Ch ' + r.ch.n + ' ' + r.ch.name }),
          U.h('span', { class: 'tk-topics' }, r.carried.length ? U.h('em', { class: 'tk-carry', text: 'Carried over: ' + r.carried.join(' · ') }) : null, r.carried.length && r.own.length ? U.h('br') : null, r.own.join(' · '))));
      });
      const logBtn = U.$('#btn-log'), tickBtn = U.$('#btn-tick-task');
      logBtn.textContent = m.logged ? "Edit today's log" : 'I studied today';
      logBtn.classList.toggle('primary', !m.logged);
      logBtn.disabled = !can;
      tickBtn.hidden = !m.nextTopic;
      tickBtn.disabled = !can;
      U.$('#ticket-logged').hidden = !m.logged;
      U.$('#ticket-note').textContent = m.logged ? (m.todayNote || 'Logged for today.') : '';

      /* tomorrow's task: never overwrite what is being typed */
      const tm = U.$('#in-tomorrow');
      if (document.activeElement !== tm && !tm.dataset.dirty) tm.value = m.tomorrowPlan;
      tm.disabled = !can;
      U.$('#btn-tomorrow').disabled = !can;

      D.focus.forEach(function (r) {
        const box = U.$('#focus-' + r.id);
        box.checked = m.focusToday[r.id] === true;
        box.disabled = !can;
      });
      let keptAll = 0;
      U.$$('#fw-grid .fwc').forEach(function (el) {
        const f = m.focusWeek[Number(el.dataset.day)], rule = D.focus.find(r => r.id === el.dataset.rule), on = !!(f.kept && f.kept[rule.id] === true);
        if (on) keptAll++;
        el.classList.toggle('on', on);
        el.classList.toggle('today', f.date === m.today);
        el.dataset.tip = U.fmt(f.date, 'dm') + ' · ' + rule.name + ': ' + (on ? 'kept' : 'not ticked');
        el.setAttribute('aria-label', el.dataset.tip);
      });
      U.$$('#fw-grid .fw-day').forEach(function (el) {
        const f = m.focusWeek[Number(el.dataset.day)];
        el.textContent = U.DAY[U.dow(f.date)][0];
        el.classList.toggle('today', f.date === m.today);
      });
      U.$('#fw-count').textContent = keptAll + ' of ' + (D.focus.length * 7) + ' kept';

      /* the ring: one block per topic */
      const ticks = J.store.state.ticks || {};
      segs.forEach(function (el) {
        const t = ticks[el.dataset.topic];
        el.classList.toggle('on', !!(t && t.done));
        el.classList.toggle('cur', !!cur && el.dataset.skill === cur.id);
      });
      if (!played && (J.store.meta.ready || J.store.meta.stale)) { played = true; U.$('#dial').classList.add('play'); }
      J.fx.count(U.$('#dial-pct'), m.pct * 100, { fmt: v => String(Math.round(v)) });
      U.$('#dial-cap').textContent = m.done + ' of ' + m.total + ' topics';

      J.fx.count(U.$('#tile-topics'), m.done);
      U.$('#tile-topics-of').textContent = 'of ' + m.total;
      J.fx.count(U.$('#tile-skills'), m.skillsDone);
      U.$('#tile-skills-of').textContent = 'of ' + m.skills.length;
      J.fx.count(U.$('#tile-days'), m.studied.length);
      U.$('#tile-days-note').textContent = m.thisWeek + ' this week';
      const cardsAll = m.decks.reduce((n, d) => n + d.total, 0);
      J.fx.count(U.$('#tile-cards'), m.cardsLearned);
      U.$('#tile-cards-of').textContent = 'of ' + cardsAll;

      U.$('#level-n').textContent = 'Level ' + m.level;
      U.$('#level-xp').textContent = m.xpIn + ' / 100 XP';
      U.$('#level-meter i').style.width = m.xpIn + '%';
      U.$('#level-meter').setAttribute('aria-label', m.xpIn + ' of 100 XP in level ' + m.level);
    }

    function init() {
      buildDial();
      buildFocus();
      U.tips(U.$('#dial'), '.dseg', el => el.dataset.tip);
      U.$('#btn-log').addEventListener('click', function () { J.log.open(U.today()); });
      U.$('#btn-checkin').addEventListener('click', function () { J.checkin.press(); });
      U.$('#btn-tick-task').addEventListener('click', function (e) {
        const m = J.app.model();
        if (!m || !m.nextTopic) return;
        const skill = m.current;
        J.store.setTick(m.nextTopic.id, true).catch(fail);
        const after = J.compute(J.store.state);
        if (after.done > m.done) {
          J.fx.sound('tick');
          J.fx.burstAt(e.currentTarget, 26, { speed: 7 });
          J.fx.rise(e.currentTarget, '+20 XP');
          if (after.byId[skill.id].complete) J.app.skillDone(after.byId[skill.id], after);
        }
      });
      const tm = U.$('#in-tomorrow');
      tm.addEventListener('input', function () { tm.dataset.dirty = '1'; J.ui.drafts.tomorrow = tm.value; J.app.touch(); });
      if (J.ui.drafts.tomorrow) { tm.value = J.ui.drafts.tomorrow; tm.dataset.dirty = '1'; }
      U.$('#form-tomorrow').addEventListener('submit', function (e) {
        e.preventDefault();
        const m = J.app.model();
        if (!m) return;
        const text = tm.value.trim().slice(0, 160);
        J.store.saveDay(m.tomorrow, { plan: text }).then(function () {
          J.fx.toast(text ? 'Saved. It will be on top tomorrow morning.' : "Tomorrow's task cleared.");
        }, fail);
        delete tm.dataset.dirty;
        delete J.ui.drafts.tomorrow;
        J.app.touch();
        J.fx.sound('soft');
      });
      U.$('#focus').addEventListener('change', function (e) {
        const id = e.target.dataset && e.target.dataset.focus;
        if (!id) return;
        const m = J.app.model();
        const next = Object.assign({}, m ? m.focusToday : {});
        next[id] = e.target.checked;
        J.store.saveDay(U.today(), { focus: next }).catch(fail);
        if (e.target.checked) { J.fx.sound('soft'); J.fx.burstAt(e.target.nextElementSibling, 8, { speed: 3.5 }); }
      });
    }
    return { init: init, render: render };
  })();

  /* ============================== PLAN ============================== */
  J.plan = (function () {
    const rowEls = {};
    let built = false;

    function build(m) {
      const host = U.$('#g-rows');
      m.skills.forEach(function (s) {
        const li = U.h('li', { class: 'g-row', data: { skill: s.id } },
          U.h('div', { class: 'g-lab' }, U.h('span', { class: 'g-n', text: U.pad2(s.n) }), U.h('span', { class: 'g-name', text: s.short }), U.h('span', { class: 'g-dates' })),
          U.h('div', { class: 'g-track' }, U.h('button', { type: 'button', class: 'g-bar', data: { skill: s.id } }, U.h('i', { class: 'g-fill' }), U.h('i', { class: 'g-late' }))));
        host.append(li);
        rowEls[s.id] = li;
      });
      host.addEventListener('click', function (e) { const b = e.target.closest('.g-bar'); if (b) J.app.openSkill(b.dataset.skill, b); });
      U.tips(host, '.g-bar', el => el.dataset.tip);
      U.$('#plan-view').addEventListener('click', function (e) {
        const b = e.target.closest('button[data-view]');
        if (!b) return;
        J.ui.planView = b.dataset.view;
        J.app.touch();
        view();
      });
      built = true;
    }
    function view() {
      const v = J.ui.planView === 'table' ? 'table' : 'chart';
      U.$('#gantt').hidden = v !== 'chart';
      U.$('#curve').hidden = v !== 'chart';
      U.$('#g-legend').hidden = v !== 'chart';
      U.$('#plan-table').hidden = v !== 'table';
      U.$$('#plan-view button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    }

    function render(m) {
      if (!built) build(m);
      view();
      const t0 = D.start, t1 = U.addDays(U.maxISO(D.target, m.finish), 8), span = U.diff(t1, t0);
      const x = iso => U.clamp(U.diff(iso, t0) / span * 100, 0, 100);

      /* forecast sentence */
      const st = U.$('#fc-status');
      st.className = 'status ' + m.forecast.level;
      st.textContent = '';
      st.append(U.icon(m.forecast.level === 'good' ? 'check' : 'warn', 16), m.forecast.label);
      const b = m.buffer;
      U.$('#fc-text').textContent = m.allDone
        ? 'Every skill is finished. The last one ended on ' + U.fmt(m.finish, 'med') + '.'
        : 'At the planned pace you finish on ' + U.fmt(m.finish, 'med') + '. ' +
          (b > 0 ? 'That is ' + U.plural(b, 'day') + ' before the target.' : b === 0 ? 'That is right on the target.' : 'That is ' + U.plural(-b, 'day') + ' after the target of ' + U.fmt(D.target, 'short') + '.');
      U.$('#fc-pace').textContent = m.allDone ? '' : m.topicsLeft + ' topics left. About ' + (Math.round(m.perWeek * 10) / 10) + ' a week keeps you on time.';

      /* rows */
      m.skills.forEach(function (s) {
        const li = rowEls[s.id], row = s.row, bar = U.$('.g-bar', li);
        li.className = 'g-row k-' + row.kind;
        const left = x(row.start), right = x(U.addDays(row.end, 1));
        bar.style.left = left.toFixed(2) + '%';
        bar.style.width = Math.max(0.6, right - left).toFixed(2) + '%';
        U.$('.g-fill', bar).style.width = (row.kind === 'done' ? 100 : s.pct * 100).toFixed(1) + '%';
        U.$('.g-late', bar).style.width = (row.late > 0 ? row.late / row.days * 100 : 0).toFixed(1) + '%';
        const dates = U.fmt(row.start, 'short') + ' – ' + U.fmt(row.end, 'short');
        U.$('.g-dates', li).textContent = dates;
        const tip = s.name + ' · ' + dates + ' · ' + (row.kind === 'side' ? 'runs beside the main path' : U.plural(row.days, 'day')) + ' · ' + s.done + ' of ' + s.total + ' topics' + (row.late > 0 ? ' · ' + U.plural(row.late, 'day') + ' over the cap' : '');
        bar.dataset.tip = tip;
        bar.setAttribute('aria-label', tip);
      });

      /* month marks, today, target */
      const scale = U.$('#g-scale'), over = U.$('#g-over');
      scale.textContent = '';
      over.textContent = '';
      const d = U.date(t0);
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      while (U.iso(d) < t1) {
        const iso = U.iso(d), px = x(iso).toFixed(2) + '%';
        if (x(iso) < 93) scale.append(U.h('span', { class: 'g-month', style: { left: px } }, U.MON[d.getMonth()], d.getMonth() === 0 ? U.h('i', { class: 'g-yr', text: ' ' + d.getFullYear() }) : null));
        over.append(U.h('i', { class: 'g-mline', style: { left: px } }));
        d.setMonth(d.getMonth() + 1);
      }
      if (m.today >= t0 && m.today <= t1) over.append(U.h('i', { class: 'g-today', style: { left: x(m.today).toFixed(2) + '%' } }, U.h('b', { text: 'Today' })));
      over.append(U.h('i', { class: 'g-target', style: { left: x(D.target).toFixed(2) + '%' } }, U.h('b', { text: 'Target ' + U.fmt(D.target, 'short') })));

      /* the same plan as a table */
      const tb = U.$('#plan-tbody');
      tb.textContent = '';
      m.skills.forEach(function (s) {
        const row = s.row;
        tb.append(U.h('tr', { class: s.state === 'now' ? 'is-now' : null },
          U.h('td', { class: 'mono', text: U.pad2(s.n) }),
          U.h('th', { scope: 'row', text: s.name }),
          U.h('td', { text: U.fmt(row.start, 'med') }),
          U.h('td', { text: U.fmt(row.end, 'med') }),
          U.h('td', { class: 'num', text: String(row.days) }),
          U.h('td', { class: 'num', text: s.done + ' / ' + s.total }),
          U.h('td', { text: { done: 'Done', now: 'Now', next: 'Next', later: 'Later', side: 'Runs beside' }[s.state] })));
      });
      J.dayplan.render(m);
    }
    return { render: render };
  })();

  /* ============================== DAY BY DAY ============================== */
  /* The current skill's plan, one row per study day. Logged days of that skill are plan days 1, 2, 3...
     in order; the days still ahead follow one a day from your next study day (a missed day moves them all by one).
     A skill without a day plan yet shows the days you logged for it. */
  J.dayplan = (function () {
    let built = false, sel = null, chosen = false, showAll = false;      // chosen: you picked a skill here; until then it follows the current skill

    /* Topics you did not pick on a logged day move to the top of the next study day ("carried over").
       A log without picked topics (older logs) counts as the whole day done. */
    function planOf(sk, m) {
      const loggedDays = m.studied.filter(d => (m.days[d] || {}).skill === sk.id);
      const steps = [];
      (sk.chapters || []).forEach(c => c.days.forEach(x => steps.push({ d: x.d, ch: c, own: x.topics })));
      steps.sort((a, b) => a.d - b.d);
      const row = (m.byId[sk.id] || {}).row || {};
      const todayDone = loggedDays.includes(m.today);
      let next = todayDone ? m.tomorrow : m.today;
      if (row.start && row.start > next) next = row.start;
      const covered = new Set();
      loggedDays.forEach(function (d) { const t = (m.days[d] || {}).topics; if (Array.isArray(t)) t.forEach(x => covered.add(x)); });
      let carry = [], carryFrom = 0;
      const out = steps.map(function (st, i) {
        const carried = carry.slice(), from = carryFrom;
        const own = st.own.filter(t => !carried.includes(t));
        if (i < loggedDays.length) {
          const log = m.days[loggedDays[i]] || {}, picked = Array.isArray(log.topics) && log.topics.length ? log.topics : null;
          const planned = carried.concat(own);
          const did = picked ? planned.filter(t => picked.includes(t)) : planned;
          const left = planned.filter(t => !did.includes(t) && !covered.has(t));
          carry = left; carryFrom = st.d;
          return { d: st.d, ch: st.ch, date: loggedDays[i], kind: 'done', log: log, carried: carried, carriedFrom: from, own: own, planned: planned, did: did, left: left, topics: planned };
        }
        const k = i - loggedDays.length, date = U.addDays(next, k);
        const todo = carried.concat(own.filter(t => !covered.has(t)));
        carry = []; carryFrom = 0;
        return { d: st.d, ch: st.ch, date: date, kind: date === m.today ? 'today' : k === 0 ? 'next' : 'plan', carried: carried, carriedFrom: from, own: own.filter(t => !covered.has(t)), topics: todo };
      });
      loggedDays.slice(steps.length).forEach(d => out.push({ d: 0, date: d, kind: 'done', extra: true, log: m.days[d], topics: [], carried: [], own: [] }));
      return out;
    }
    /* for the Today card: the plan day for today (if not logged yet) and the next one */
    function upcoming(m) {
      const sk = m.current;
      if (!sk || !sk.chapters) return [];
      return planOf(sk, m).filter(r => r.kind !== 'done').slice(0, 2);
    }

    function build(m) {
      const pick = U.$('#dp-skill');
      D.skills.forEach(s => pick.append(U.h('option', { value: s.id, text: U.pad2(s.n) + ' · ' + s.name })));
      pick.addEventListener('change', function () { sel = pick.value; chosen = true; showAll = false; const mm = J.app.model(); if (mm) render(mm); });
      U.$('#dp-more').addEventListener('click', function () { showAll = !showAll; const mm = J.app.model(); if (mm) render(mm); });
      U.$('#dp-list').addEventListener('click', function (e) {
        const b = e.target.closest('button[data-date]');
        if (b) J.log.open(b.dataset.date);
      });
      built = true;
    }
    function topicLine(list) { return U.h('ul', { class: 'dp-topics' }, list.map(t => U.h('li', { text: t }))); }
    function dateCell(iso, m) {
      const dt = U.date(iso);
      return U.h('div', { class: 'dp-date' }, U.h('b', { text: String(dt.getDate()) }), U.h('span', { text: U.MON[dt.getMonth()] + ' · ' + (iso === m.today ? 'today' : iso === m.tomorrow ? 'tmrw' : U.DAY[U.dow(iso)]) }));
    }
    function loggedBody(day, sk) {
      const parts = [];
      const tags = [];
      const mins = Math.round(Number(day.mins)) || 0;
      if (mins > 0) tags.push(J.fmtMins(mins));
      if (J.hm.ok(day.in)) tags.push(J.hm.span(day.in, day.out));
      if (tags.length) parts.push(U.h('div', { class: 'log-tags' }, tags.map(t => U.h('span', { class: 'chip quiet', text: t }))));
      if (Array.isArray(day.topics) && day.topics.length) parts.push(topicLine(day.topics));
      const note = String(day.note || '');
      if (note) parts.push(U.h('p', { class: 'dp-note', text: note }));
      return parts;
    }

    function chipList(items, cls) { return items.map(t => U.h('li', { class: cls || null, text: t })); }
    function planBody(r) {
      const ul = U.h('ul', { class: 'dp-topics' }, chipList(r.carried, 'dp-carry'), chipList(r.own));
      return [r.carried.length ? U.h('p', { class: 'dp-moved', text: U.plural(r.carried.length, 'topic') + ' carried over from Day ' + r.carriedFrom + ', first' }) : null, ul];
    }
    function doneBody(r, sk) {
      if (r.extra) return loggedBody(r.log || {}, sk);
      const parts = loggedBody(Object.assign({}, r.log, { topics: null }), sk);
      const picked = Array.isArray(r.log && r.log.topics) && r.log.topics.length;
      const ul = U.h('ul', { class: 'dp-topics' }, chipList(r.did.filter(t => r.carried.includes(t)), 'dp-carry'), chipList(r.did.filter(t => !r.carried.includes(t))), chipList(r.left, 'dp-miss'));
      parts.unshift(ul);
      if (picked) parts.unshift(U.h('p', { class: 'dp-moved' + (r.left.length ? ' dp-has-left' : '') },
        'Planned ' + r.planned.length + ' · covered ' + r.did.length + (r.left.length ? ' · ' + r.left.length + ' moved to Day ' + (r.d + 1) : ' · all done')));
      return parts;
    }

    function render(m) {
      if (!built) build(m);
      if (!chosen || !sel || !m.byId[sel]) sel = (m.current || m.skills[0]).id;
      const pick = U.$('#dp-skill');
      if (pick.value !== sel) pick.value = sel;
      const sk = m.byId[sel], list = U.$('#dp-list'), more = U.$('#dp-more'), can = J.store.canWrite();
      list.textContent = '';
      let rows = [], total = 0;
      if (sk.chapters && sk.chapters.length) {
        const plan = planOf(sk, m), done = plan.filter(r => r.kind === 'done').length;
        total = plan.length;
        U.$('#dp-h').textContent = sk.name + ': ' + total + ' study days';
        U.$('#dp-sub').textContent = done + ' done · ' + (total - done) + ' to go' + (total > done ? ' · last day ' + U.fmt(plan[plan.length - 1].date, 'med') : '') + '. A missed day moves the rest by one.';
        /* around now: one done day before, then the next 6 */
        const at = Math.max(0, plan.findIndex(r => r.kind !== 'done'));
        const from = Math.max(0, (at === 0 && plan[0].kind === 'done' ? plan.length : at) - 1);
        rows = showAll ? plan : plan.slice(from, from + 7);
        rows.forEach(function (r) {
          const body = r.kind === 'done' ? doneBody(r, sk) : planBody(r);
          list.append(U.h('li', { class: 'dp-row dp-' + r.kind },
            dateCell(r.date, m),
            U.h('div', { class: 'dp-body' },
              U.h('p', { class: 'dp-what' },
                U.h('b', { text: r.extra ? 'Extra day' : 'Day ' + r.d }),
                r.extra ? null : U.h('span', { text: 'Ch ' + r.ch.n + ' · ' + r.ch.name }),
                U.h('i', { class: 'dp-state', text: { done: 'done', today: 'today', next: 'next', plan: '' }[r.kind] })),
              body),
            r.kind === 'done' && can ? U.h('button', { class: 'tool', type: 'button', 'aria-label': 'Edit ' + U.fmt(r.date, 'dm'), data: { date: r.date } }, U.icon('edit', 16)) : null));
        });
      } else {
        const logged = m.studied.filter(d => (m.days[d] || {}).skill === sk.id).reverse();
        total = logged.length;
        U.$('#dp-h').textContent = sk.name + ': ' + U.plural(total, 'day') + ' logged';
        U.$('#dp-sub').textContent = sk.state === 'done' || total ? 'What you did on each day, newest first.'
          : 'The day-by-day plan for this skill is written when you reach it. Its topics so far: ' + sk.topics.map(t => t.name).join(', ') + '.';
        rows = showAll ? logged : logged.slice(0, 7);
        rows.forEach(function (d) {
          list.append(U.h('li', { class: 'dp-row dp-done' }, dateCell(d, m), U.h('div', { class: 'dp-body' }, loggedBody(m.days[d] || {}, sk)),
            can ? U.h('button', { class: 'tool', type: 'button', 'aria-label': 'Edit ' + U.fmt(d, 'dm'), data: { date: d } }, U.icon('edit', 16)) : null));
        });
      }
      more.hidden = total <= rows.length && !showAll;
      more.textContent = showAll ? 'Show fewer' : 'Show all ' + total + ' days';
    }
    /* for the log dialog: the topics carried into the plan day that a log on this date belongs to */
    function carriedFor(sk, m, iso) {
      if (!sk.chapters || !m) return { list: [], from: 0 };
      const plan = planOf(sk, m), r = plan.find(x => x.kind === 'done' && x.date === iso) || plan.find(x => x.kind !== 'done');
      return r ? { list: r.carried || [], from: r.carriedFrom || 0 } : { list: [], from: 0 };
    }
    return { render: render, upcoming: upcoming, carriedFor: carriedFor };
  })();

  /* ============================== RHYTHM ============================== */
  J.rhythm = (function () {
    const cells = {};
    let built = false, first = '', weeks = 0, showAll = false, fitKey = '';

    /* The size of a square, from the width the calendar has (its box's inner width; the day names take a part of it).
       It is set here and not by a CSS container rule: that rule made every change anywhere on the page slow. */
    function fit(w) {
      const host = U.$('#heat');
      if (!host || !weeks || !(w > 0)) return;
      const dayw = parseFloat(getComputedStyle(host).getPropertyValue('--dayw')) || 34, room = w - dayw;
      const gap = U.clamp(w * 0.0062, 2, 5), cell = U.clamp((room - (weeks - 1) * gap) / weeks, 6, 40);
      const key = gap.toFixed(2) + '/' + cell.toFixed(2);
      if (key === fitKey) return;
      fitKey = key;
      host.style.setProperty('--gap', gap.toFixed(2) + 'px');
      host.style.setProperty('--cell', cell.toFixed(2) + 'px');
    }

    function build() {
      const host = U.$('#heat');
      first = U.monday(D.start);
      weeks = U.diff(U.monday(D.target), first) / 7 + 1;
      host.style.setProperty('--weeks', weeks);
      const months = U.h('div', { class: 'heat-months', 'aria-hidden': 'true' });
      const labels = [];
      const grid = U.h('div', { class: 'heat-grid', id: 'heat-grid', role: 'group', 'aria-label': 'Study calendar. Arrow keys move between days.' });
      for (let w = 0; w < weeks; w++) {
        const mon = U.addDays(first, w * 7);
        let label = w === 0 ? U.MON[U.date(mon).getMonth()] : '';
        for (let d = 0; d < 7; d++) {
          const iso = U.addDays(mon, d);
          if (w > 0 && U.date(iso).getDate() === 1) label = U.MON[U.date(iso).getMonth()];
          const c = U.h('button', { type: 'button', class: 'cell', tabindex: '-1', data: { date: iso } });
          grid.append(c);
          cells[iso] = c;
        }
        labels.push(w === weeks - 1 ? '' : label);
      }
      /* a first month with only a week or two gets no room for its name on a phone */
      const second = labels.findIndex((t, i) => i > 0 && t);
      labels.forEach((t, i) => months.append(U.h('span', { class: i === 0 && second > 0 && second < 4 ? 'tight' : null, text: t })));
      const days = U.h('div', { class: 'heat-days', 'aria-hidden': 'true' }, ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map(t => U.h('span', { text: t })));
      /* a ruler with no height: always as wide as the room the calendar has, whatever size the squares are.
         So what is measured never depends on what is set, and the calendar can never push its box wider. */
      const rule = U.h('div', { class: 'heat-rule', 'aria-hidden': 'true' });
      host.append(rule, U.h('div', { class: 'heat-scroll' }, months, U.h('div', { class: 'heat-body' }, days, grid)));
      if ('ResizeObserver' in window) new ResizeObserver(function (list) { fit(list[list.length - 1].contentRect.width); }).observe(rule);
      else { const size = function () { fit(rule.clientWidth); }; window.addEventListener('resize', size); requestAnimationFrame(size); }

      grid.addEventListener('click', function (e) {
        const c = e.target.closest('.cell');
        if (!c) return;
        const iso = c.dataset.date;
        if (iso > U.today() || iso < D.start) return;
        if (!J.store.canWrite()) { J.fx.toast('View only: changes are not saved here.', 'bad'); return; }
        J.log.open(iso);
      });
      grid.addEventListener('keydown', function (e) {
        const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
        const c = e.target.closest('.cell');
        if (!step || !c) return;
        const next = cells[U.addDays(c.dataset.date, step)];
        if (!next) return;
        e.preventDefault();
        c.tabIndex = -1; next.tabIndex = 0; next.focus();
      });
      U.tips(grid, '.cell', el => el.dataset.tip);

      const wb = U.$('#weekbars');
      U.DAY.forEach(function (name, i) {
        wb.append(U.h('div', { class: 'wb', tabindex: '0', data: { i: i } }, U.h('span', { class: 'wb-val' }), U.h('span', { class: 'wb-track' }, U.h('i', { class: 'wb-bar' })), U.h('span', { class: 'wb-day', text: name })));
      });
      U.tips(wb, '.wb', el => el.dataset.tip);

      U.$('#btn-add-day').addEventListener('click', function () { J.log.open(U.today()); });
      U.$('#log-more').addEventListener('click', function () { showAll = !showAll; const m = J.app.model(); if (m) renderLog(m); });
      U.$('#log-list').addEventListener('click', function (e) { const b = e.target.closest('button[data-date]'); if (b) J.log.open(b.dataset.date); });
      built = true;
    }

    function plannedOn(m, iso) {
      const s = m.main.find(k => k.row.start <= iso && iso <= k.row.end);
      return s ? s.short : '';
    }

    function renderLog(m) {
      const list = U.$('#log-list'), can = J.store.canWrite();
      U.$('#btn-add-day').disabled = !can;
      const all = m.studied.slice().reverse(), shown = showAll ? all : all.slice(0, 5);
      list.textContent = '';
      if (!all.length) list.append(U.h('li', { class: 'log-empty', text: 'No study days logged yet. Press "I studied today" after your first morning.' }));
      shown.forEach(function (iso) {
        const day = m.days[iso] || {}, dt = U.date(iso), sk = m.byId[day.skill];
        list.append(U.h('li', { class: 'log-item' },
          U.h('div', { class: 'log-date' }, U.h('b', { text: String(dt.getDate()) }), U.h('span', { text: U.MON[dt.getMonth()] + ' · ' + U.DAY[U.dow(iso)] })),
          U.h('div', { class: 'log-body' },
            U.h('div', { class: 'log-tags' }, sk ? U.h('span', { class: 'chip quiet', text: sk.short }) : null,
              sk && day.chapter && sk.chapters ? U.h('span', { class: 'chip quiet', text: 'Ch ' + day.chapter }) : null,
              m.minsOf(iso) ? U.h('span', { class: 'chip quiet', text: J.fmtMins(m.minsOf(iso)) }) : null,
              J.hm.ok(day.in) ? U.h('span', { class: 'chip quiet', text: J.hm.span(day.in, day.out) }) : null),
            U.h('p', { text: String(day.note || 'Studied.') })),
          can ? U.h('button', { class: 'tool', type: 'button', 'aria-label': 'Edit ' + U.fmt(iso, 'dm'), data: { date: iso } }, U.icon('edit', 16)) : null));
      });
      const more = U.$('#log-more');
      more.hidden = all.length <= 5;
      more.textContent = showAll ? 'Show fewer' : 'Show all ' + all.length + ' days';
    }

    function render(m) {
      if (!built) build();
      let focusable = cells[m.today] || cells[D.start];
      Object.keys(cells).forEach(function (iso) {
        const c = cells[iso], on = m.studiedSet.has(iso), future = iso > m.today, pre = iso < D.start;
        const mins = m.minsOf(iso);
        c.className = 'cell' + (on ? ' on' : '') + (on && mins && mins < 45 ? ' m1' : on && mins && mins < 120 ? ' m2' : '') + (future ? ' future' : '') + (pre ? ' pre' : '') + (iso === m.today ? ' today' : '');
        let tip = U.fmt(iso, 'med') + ' · ';
        if (on) { const dd = m.days[iso] || {}, note = String(dd.note || ''); tip += 'studied' + (mins ? ' ' + J.fmtMins(mins) : '') + (J.hm.ok(dd.in) ? ' · ' + J.hm.span(dd.in, dd.out) : '') + (note ? ' · ' + (note.length > 110 ? note.slice(0, 110) + '…' : note) : ''); }
        else if (pre) tip += 'before the start';
        else if (future) { const p = plannedOn(m, iso); tip += p ? 'planned: ' + p : 'after the plan'; }
        else tip += iso === m.today ? 'today, not logged yet' : 'no study logged';
        c.dataset.tip = tip;
        c.setAttribute('aria-label', tip);
        if (c.tabIndex === 0 && c !== focusable && document.activeElement === c) focusable = c;
      });
      Object.keys(cells).forEach(function (iso) { cells[iso].tabIndex = cells[iso] === focusable ? 0 : -1; });

      J.fx.count(U.$('#r-week'), m.thisWeek);
      J.fx.count(U.$('#r-14'), m.last14);
      J.fx.count(U.$('#r-streak'), m.streak.current);
      J.fx.count(U.$('#r-best'), m.streak.best);
      U.$('#r-streak-u').textContent = m.streak.current === 1 ? 'day' : 'days';
      U.$('#r-best-u').textContent = m.streak.best === 1 ? 'day' : 'days';
      J.fx.count(U.$('#r-hours'), m.minsTotal / 60, { fmt: v => (Math.round(v * 10) / 10).toFixed(m.minsTotal % 60 === 0 || m.minsTotal >= 6000 ? 0 : 1) });
      U.$('#r-hours-u').textContent = m.minsTotal === 60 ? 'hour' : 'hours';
      J.fx.count(U.$('#r-avg'), m.minsDays ? m.minsTotal / m.minsDays : 0);
      U.$('#r-avg-u').textContent = m.minsDays ? 'min · ' + U.plural(m.minsDays, 'day') : 'min';

      const max = Math.max(1, Math.max.apply(null, m.weekday));
      U.$$('#weekbars .wb').forEach(function (el, i) {
        const n = m.weekday[i];
        U.$('.wb-val', el).textContent = String(n);
        U.$('.wb-bar', el).style.height = (n / max * 100).toFixed(1) + '%';
        el.classList.toggle('is-top', n === max && n > 0);
        el.dataset.tip = U.DAYL[i] + ': ' + U.plural(n, 'morning');
        el.setAttribute('aria-label', el.dataset.tip);
      });
      const best = m.weekday.indexOf(max);
      U.$('#wb-note').textContent = m.studied.length ? 'Your strongest day so far: ' + U.DAYL[best] + '.' : 'Bars fill in as you log mornings.';
      renderLog(m);
    }
    return { render: render };
  })();

  /* ============================== MORE ============================== */
  J.more = (function () {
    let built = false;
    function build() {
      const rules = U.$('#rules');
      const rows = Math.ceil(D.rules.length / 2);
      rules.style.setProperty('--rows', String(rows));
      D.rules.forEach((r, i) => rules.append(U.h('li', { class: i === rows - 1 || i === D.rules.length - 1 ? 'end' : null }, U.h('b', { text: r[0] }), U.h('span', { text: r[1] }))));
      const later = U.$('#later');
      D.later.forEach(function (g, i) {
        later.append(U.h('details', { class: 'later', open: i === 0 },
          U.h('summary', null, U.h('b', { text: g.title }), U.h('span', { class: 'count', text: String(g.items.length) }), U.h('i', { text: g.note })),
          U.h('ul', null, g.items.map(it => U.h('li', null, U.h('b', { text: it[0] }), it[1] ? U.h('span', { text: it[1] }) : null)))));
      });
      U.$('#howto-save').textContent = J.store.meta.mode === 'local'
        ? 'Everything saves in this browser. Settings has a copy button to move it to another device.'
        : 'Everything saves to your account. People you share with can only look.';
      U.$('#foot-start').textContent = U.fmt(D.start, 'full');
      U.$('#foot-target').textContent = U.fmt(D.target, 'full');
      built = true;
    }
    function render(m) {
      if (!built) build();
      const host = U.$('#badges');
      host.textContent = '';
      m.badges.forEach(function (b) {
        host.append(U.h('li', { class: 'badge' + (b.got ? ' got' : '') },
          U.h('span', { class: 'badge-ico' }, U.icon(b.got ? 'spark' : 'lock', 20)),
          U.h('b', { text: b.name }),
          U.h('span', { class: 'badge-hint', text: b.got ? 'Earned' : b.hint + ' · ' + b.have + ' of ' + b.need }),
          U.h('span', { class: 'meter thin', role: 'img', 'aria-label': b.have + ' of ' + b.need }, U.h('i', { style: { width: (b.have / b.need * 100).toFixed(0) + '%' } }))));
      });
    }
    return { render: render };
  })();

  /* ============================== CLOCK TIMES ("HH:MM", local time) ============================== */
  J.hm = {
    ok: v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
    now: function () { const d = new Date(); return U.pad2(d.getHours()) + ':' + U.pad2(d.getMinutes()); },
    mins: v => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)),
    /* "06:05" -> "6:05 am" */
    say: function (v) { const h = Number(v.slice(0, 2)); return ((h % 12) || 12) + ':' + v.slice(3, 5) + ' ' + (h < 12 ? 'am' : 'pm'); },
    span: function (a, b) {
      if (!J.hm.ok(b)) return J.hm.say(a);
      const x = J.hm.say(a), y = J.hm.say(b);
      return x.slice(-2) === y.slice(-2) ? x.slice(0, -3) + '–' + y : x + '–' + y;      // 6:02–8:45 am
    }
  };

  /* ============================== CHECK IN ============================== */
  /* One press saves the time you sat down (days/{today}.in). "I studied today" later fills the check-out time.
     Starting the study-session timer also checks you in, so there is only one clock. */
  J.checkin = (function () {
    function day() { return J.store.state.days[U.today()] || {}; }
    function mark(quiet) {
      if (!J.store.canWrite()) return false;
      const d = day();
      if (J.hm.ok(d.in)) return false;
      const t = J.hm.now();
      J.store.saveDay(U.today(), { in: t }).catch(fail);
      if (!quiet) {
        J.fx.sound('soft');
        J.fx.toast('Checked in at ' + J.hm.say(t) + '. Press "I studied today" when you finish.', 'win');
      }
      return true;
    }
    function press() {
      if (!J.store.canWrite()) { J.fx.toast('View only: changes are not saved here.', 'bad'); return; }
      if (J.hm.ok(day().in)) { J.log.open(U.today()); return; }        // already in: the button now opens the log to check out
      if (mark(false)) { const b = U.$('#btn-checkin'); J.fx.burstAt(b, 18, { speed: 6 }); }
    }
    function paint(m, can) {
      const b = U.$('#btn-checkin'), txt = U.$('#ck-in-text'), d = (m.days && m.days[m.today]) || {};
      const isIn = J.hm.ok(d.in), out = isIn && d.studied === true && J.hm.ok(d.out);
      b.classList.toggle('ck-is-in', isIn && !out);
      b.classList.toggle('ck-is-out', out);
      b.disabled = !can;
      txt.textContent = !isIn ? 'Check in' : out ? J.hm.span(d.in, d.out) : 'In since ' + J.hm.say(d.in);
      b.setAttribute('aria-label', !isIn ? 'Check in now'
        : out ? 'Studied ' + J.hm.span(d.in, d.out) + '. Open today\'s log.'
        : 'Checked in at ' + J.hm.say(d.in) + '. Open the log to check out.');
      b.title = !isIn ? 'Save the time you start' : 'Open today\'s log';
    }
    return { mark: mark, press: press, paint: paint };
  })();

  /* ============================== STUDY-DAY DIALOG ============================== */
  J.log = (function () {
    let dlg, dateEl, skillEl, noteEl, minsEl, inEl, outEl, spanEl, chapEl, chapField, topicsEl, topicsH, removeEl, confirmEl, errEl, opener = null;
    let picked = new Set(), autoLine = '', minsByHand = false;

    const skillOf = id => D.skills.find(s => s.id === id) || D.skills[0];
    const isToday = () => dateEl.value === U.today();
    function chapterOf(sk, n) { return (sk.chapters || []).find(c => c.n === n) || null; }

    /* which chapter a new log probably belongs to: the next study day of that skill in its plan */
    function guessDay(sk, iso) {
      const days = J.store.state.days || {};
      const done = Object.keys(days).filter(d => d < iso && days[d] && days[d].studied === true && days[d].skill === sk.id).length;
      return done + 1;
    }
    function chapterForDay(sk, dn) {
      const all = sk.chapters || [];
      return all.find(c => c.days.some(x => x.d === dn)) || all[all.length - 1] || null;
    }

    /* ---------- check-in, check-out and minutes ---------- */
    function limitTimes() {
      const max = isToday() ? J.hm.now() : '';
      [inEl, outEl].forEach(function (el) { if (max) el.max = max; else el.removeAttribute('max'); });
    }
    function readSpan() {
      const a = inEl.value, b = outEl.value;
      if (!J.hm.ok(a) || !J.hm.ok(b)) return { mins: null, why: '' };
      const now = isToday() ? J.hm.now() : '23:59';
      if (a > now || b > now) return { mins: null, why: 'A time cannot be later than now.' };
      if (b === a) return { mins: null, why: '' };                              // just checked in: no warning yet
      if (b < a) return { mins: null, why: 'Check out must be after check in.' };
      return { mins: J.hm.mins(b) - J.hm.mins(a), why: '' };
    }
    function timesChanged() {
      const r = readSpan();
      spanEl.textContent = r.why || (r.mins ? '= ' + J.fmtMins(r.mins) : '');
      spanEl.classList.toggle('ck-bad', !!r.why);
      if (r.mins && !minsByHand) minsEl.value = String(Math.min(900, r.mins));
      U.$('#log-mins-hint').textContent = r.mins && !minsByHand ? 'auto' : '';
      sum();
    }
    /* a future time on today is pulled back to now */
    function clampNow(el) {
      if (isToday() && J.hm.ok(el.value) && el.value > J.hm.now()) el.value = J.hm.now();
    }

    /* ---------- chapter and topics ---------- */
    function fillChapters(sk, chosen) {
      chapEl.textContent = '';
      const has = !!(sk.chapters && sk.chapters.length);
      chapField.hidden = !has;
      topicsH.firstChild.textContent = has ? 'Topics you did ' : 'Topics of this skill ';
      if (!has) return;
      sk.chapters.forEach(c => chapEl.append(U.h('option', { value: String(c.n), text: 'Ch ' + c.n + ' · ' + c.name })));
      chapEl.value = String(chosen && chapterOf(sk, chosen) ? chosen : sk.chapters[0].n);
    }
    let carried = { list: [], from: 0 };
    function groupsOf(sk) {
      if (!(sk.chapters && sk.chapters.length)) return [{ d: 0, topics: sk.topics.slice() }];      // no chapters yet: its topic list
      const c = chapterOf(sk, Number(chapEl.value));
      const own = c ? c.days.map(x => ({ d: x.d, topics: x.topics.filter(t => !carried.list.includes(t)) })).filter(x => x.topics.length) : [];
      return carried.list.length ? [{ d: 0, carry: carried.from, topics: carried.list.slice() }].concat(own) : own;
    }
    /* only the planned day, the carried topics and days with picks stay open; the rest of the chapter folds away */
    let opened = new Set();
    function drawTopics() {
      const sk = skillOf(skillEl.value), plan = sk.chapters ? guessDay(sk, dateEl.value) : 0;
      const groups = groupsOf(sk), hasPlan = groups.some(g => g.d && g.d === plan);
      topicsEl.textContent = '';
      let firstOwn = true;
      groups.forEach(function (g) {
        const chips = g.topics.map(t => U.h('button', { type: 'button', class: 'ck-chip', 'aria-pressed': picked.has(t) ? 'true' : 'false', data: { topic: t }, text: t }));
        const allOn = g.topics.every(t => picked.has(t)), nPicked = g.topics.filter(t => picked.has(t)).length;
        const key = g.carry ? 'carry' : String(g.d);
        const open = !g.d || g.carry || opened.has(key) || g.d === plan || nPicked > 0 || (!hasPlan && firstOwn);
        if (g.d && !g.carry) firstOwn = false;
        if (open) opened.add(key);
        const label = g.carry ? 'Carried over from Day ' + g.carry : 'Day ' + g.d;
        const head = g.d || g.carry ? U.h('div', { class: 'ck-day' },
          g.carry ? U.h('b', { text: label }) : U.h('button', { type: 'button', class: 'ck-fold', 'aria-expanded': open ? 'true' : 'false', data: { key: key } },
            U.h('i', { class: 'ck-chev', 'aria-hidden': 'true' }), U.h('b', { text: label }),
            U.h('span', { class: 'ck-count', text: g.topics.length + ' topics' + (nPicked ? ' · ' + nPicked + ' picked' : '') })),
          g.d === plan && !g.carry ? U.h('span', { class: 'ck-plan', text: 'your plan' }) : null,
          U.h('button', { type: 'button', class: 'ck-all', text: allOn ? 'Clear' : 'Pick all' })) : null;
        topicsEl.append(U.h('div', { class: 'ck-group' + (g.carry ? ' ck-carry' : g.d && g.d === plan ? ' ck-next' : '') + (open ? '' : ' ck-shut') }, head, U.h('div', { class: 'ck-chips' }, chips)));
      });
      sum();
    }
    function countIn(g) {
      const c = g && U.$('.ck-count', g);
      if (c) { const all = U.$$('.ck-chip', g), k = all.filter(x => x.getAttribute('aria-pressed') === 'true').length; c.textContent = all.length + ' topics' + (k ? ' · ' + k + ' picked' : ''); }
      sum();
    }
    /* the line beside Save: what will be saved */
    function sum() {
      const el = U.$('#log-sum');
      if (!el) return;
      const n = parseInt(minsEl.value, 10) || 0, k = picked.size;
      el.textContent = [n > 0 ? J.fmtMins(Math.min(900, n)) : '', k ? U.plural(k, 'topic') : ''].filter(Boolean).join(' · ');
    }
    function lineFor() {
      const sk = skillOf(skillEl.value), list = [];
      groupsOf(sk).forEach(g => g.topics.forEach(t => { if (picked.has(t) && !list.includes(t)) list.push(t); }));
      picked.forEach(t => { if (!list.includes(t)) list.push(t); });
      if (!list.length) return '';
      if (!(sk.chapters && sk.chapters.length)) return sk.short + ': ' + list.join('; ');
      const c = chapterOf(sk, Number(chapEl.value));
      return sk.short + ' ch ' + c.n + ' · ' + c.name + ': ' + list.join('; ');
    }
    /* the first line of the message follows your picks; anything you typed below it stays */
    function syncNote() {
      const next = lineFor(), v = noteEl.value;
      let rest = v;
      if (autoLine && v.startsWith(autoLine)) rest = v.slice(autoLine.length).replace(/^\n/, '');
      noteEl.value = next ? next + (rest ? '\n' + rest : '') : rest;
      autoLine = next;
    }

    function fill(iso) {
      const day = J.store.state.days[iso] || {}, m = J.app.model();
      const has = day.studied === true;
      dateEl.value = iso;
      noteEl.value = has ? String(day.note || '') : '';
      /* a past day defaults to the skill that was running then */
      const then = m && m.main.find(x => x.row.start <= iso && iso <= x.row.end);
      skillEl.value = has && day.skill && m && m.byId[day.skill] ? day.skill : then ? then.id : (m && m.current ? m.current.id : D.skills[0].id);
      const sk = skillOf(skillEl.value);
      /* times: check-in from the Check in press, check-out = now (today only) */
      limitTimes();
      inEl.value = J.hm.ok(day.in) ? day.in : '';
      outEl.value = has && J.hm.ok(day.out) ? day.out : (iso === U.today() && !has ? J.hm.now() : '');
      if (iso === U.today() && outEl.value && inEl.value && outEl.value <= inEl.value) outEl.value = J.hm.now();
      const saved = Number(day.mins) > 0 ? Math.round(Number(day.mins)) : 0, span = readSpan();
      minsByHand = has && saved > 0 && span.mins !== saved;          // an older log with its own minutes keeps them
      minsEl.value = saved && (has || !span.mins) ? String(saved) : '';
      timesChanged();
      /* chapter and topics */
      picked = new Set(has && Array.isArray(day.topics) ? day.topics : []);
      carried = J.dayplan.carriedFor(sk, m, iso);
      opened = new Set();
      const guess = sk.chapters ? chapterForDay(sk, guessDay(sk, iso)) : null;
      fillChapters(sk, has && day.chapter ? Number(day.chapter) : guess && guess.n);
      drawTopics();
      autoLine = has ? lineFor() : '';
      if (autoLine && !noteEl.value.startsWith(autoLine)) autoLine = '';
      removeEl.hidden = !has;
      confirmEl.hidden = true;
      errEl.hidden = true;
      U.$('#log-h').textContent = has ? 'Edit ' + U.fmt(iso, 'dm') : 'Log a study day';
    }
    function open(iso) {
      if (!J.store.canWrite()) { J.fx.toast('View only: changes are not saved here.', 'bad'); return; }
      opener = document.activeElement;
      dateEl.max = U.today();
      dateEl.min = D.start;
      fill(U.isISO(iso) ? iso : U.today());
      if (!dlg.open) dlg.showModal();
      noteEl.focus({ preventScroll: true });
      U.$('#log-scroll').scrollTop = 0;                    // start at the top: day, times, chapter
    }
    function close() {
      if (dlg.open) dlg.close();
      if (opener && opener.focus && document.contains(opener)) opener.focus({ preventScroll: true });
    }
    function showError(text) { errEl.textContent = text; errEl.hidden = false; }
    function init() {
      dlg = U.$('#dlg-log'); dateEl = U.$('#log-date'); skillEl = U.$('#log-skill'); noteEl = U.$('#log-note'); minsEl = U.$('#log-mins');
      inEl = U.$('#log-in'); outEl = U.$('#log-out'); spanEl = U.$('#log-span');
      chapEl = U.$('#log-chapter'); chapField = U.$('#log-chapter-field'); topicsEl = U.$('#log-topics'); topicsH = U.$('#log-topics-h');
      minsEl.addEventListener('input', function () {
        const v = minsEl.value.replace(/\D/g, '').slice(0, 3);
        if (v !== minsEl.value) minsEl.value = v;
        minsByHand = !!v;
        U.$('#log-mins-hint').textContent = '';
        sum();
      });
      removeEl = U.$('#log-remove'); confirmEl = U.$('#log-confirm'); errEl = U.$('#log-error');
      D.skills.forEach(s => skillEl.append(U.h('option', { value: s.id, text: U.pad2(s.n) + ' · ' + s.name })));
      U.$('#log-close').addEventListener('click', close);
      dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
      dateEl.addEventListener('change', function () { if (U.isISO(dateEl.value)) fill(dateEl.value); });
      [inEl, outEl].forEach(function (el) {
        el.addEventListener('input', timesChanged);
        el.addEventListener('change', function () { clampNow(el); timesChanged(); errEl.hidden = true; });
      });
      skillEl.addEventListener('change', function () {
        const sk = skillOf(skillEl.value), guess = sk.chapters ? chapterForDay(sk, guessDay(sk, dateEl.value)) : null;
        picked = new Set();
        opened = new Set();
        carried = J.dayplan.carriedFor(sk, J.app.model(), dateEl.value);
        fillChapters(sk, guess && guess.n);
        drawTopics();
        syncNote();
      });
      chapEl.addEventListener('change', function () { picked = new Set([...picked].filter(t => carried.list.includes(t))); opened = new Set(); drawTopics(); syncNote(); });
      topicsEl.addEventListener('click', function (e) {
        const chip = e.target.closest('.ck-chip'), all = e.target.closest('.ck-all'), fold = e.target.closest('.ck-fold');
        if (fold) {
          const g = fold.closest('.ck-group'), open = fold.getAttribute('aria-expanded') !== 'true';
          fold.setAttribute('aria-expanded', open ? 'true' : 'false');
          g.classList.toggle('ck-shut', !open);
          if (open) opened.add(fold.dataset.key); else opened.delete(fold.dataset.key);
          return;
        }
        if (chip) {
          const t = chip.dataset.topic, on = !picked.has(t);
          if (on) picked.add(t); else picked.delete(t);
          chip.setAttribute('aria-pressed', on ? 'true' : 'false');
          const g = chip.closest('.ck-group'), btn = g && U.$('.ck-all', g);
          if (btn) btn.textContent = U.$$('.ck-chip', g).every(c => c.getAttribute('aria-pressed') === 'true') ? 'Clear' : 'Pick all';
          countIn(g);
          syncNote();
        } else if (all) {
          const g = all.closest('.ck-group'), chips = U.$$('.ck-chip', g), clear = chips.every(c => picked.has(c.dataset.topic));
          chips.forEach(function (c) { if (clear) picked.delete(c.dataset.topic); else picked.add(c.dataset.topic); c.setAttribute('aria-pressed', clear ? 'false' : 'true'); });
          all.textContent = clear ? 'Pick all' : 'Clear';
          countIn(g);
          syncNote();
        }
      });
      noteEl.addEventListener('input', function () { if (autoLine && !noteEl.value.startsWith(autoLine)) autoLine = ''; });
      removeEl.addEventListener('click', function () {
        U.$('#log-confirm-text').textContent = 'Remove the log for ' + U.fmt(dateEl.value, 'dm') + '?';
        confirmEl.hidden = false;
      });
      U.$('#log-remove-no').addEventListener('click', function () { confirmEl.hidden = true; });
      U.$('#log-remove-yes').addEventListener('click', function () {
        J.store.saveDay(dateEl.value, { studied: false, mins: null, in: null, out: null }).then(function () { J.fx.toast('Removed.'); }, fail);
        close();
      });
      U.$('#log-mic').addEventListener('click', function (e) { J.mic.toggle(e.currentTarget, noteEl, U.$('#log-interim')); });
      U.$('#form-log').addEventListener('submit', function (e) {
        e.preventDefault();
        const iso = dateEl.value, today = U.today();
        if (!U.isISO(iso) || iso > today || iso < D.start) { showError('Pick a day between ' + U.fmt(D.start, 'short') + ' and today.'); return; }
        const a = inEl.value, b = outEl.value;
        if ((a && !J.hm.ok(a)) || (b && !J.hm.ok(b))) { showError('Write the times like 06:00.'); return; }
        if (iso === today && ((a && a > J.hm.now()) || (b && b > J.hm.now()))) { showError('A time cannot be later than now.'); return; }
        if (a && b && b <= a) { showError('Check out must be after check in.'); return; }
        const was = (J.store.state.days[iso] || {}).studied === true;
        const before = J.app.model();
        const mins = Math.min(900, parseInt(minsEl.value, 10) || 0);
        const sk = skillOf(skillEl.value), withCh = !!(sk.chapters && sk.chapters.length);
        const list = [];
        groupsOf(sk).forEach(g => g.topics.forEach(t => { if (picked.has(t) && !list.includes(t)) list.push(t); }));
        J.store.saveDay(iso, {
          studied: true, note: noteEl.value.trim().slice(0, 600), skill: sk.id, mins: mins > 0 ? mins : null, at: new Date().toISOString(),
          in: a || null, out: b || null, chapter: withCh ? Number(chapEl.value) : null, topics: list.length ? list : null
        }).catch(fail);
        const after = J.compute(J.store.state);
        close();
        if (!was && after.studied.length > (before ? before.studied.length : 0)) {
          J.fx.sound('good');
          J.fx.burst(window.innerWidth / 2, window.innerHeight * 0.4, 60, { speed: 9 });
          if (J.path) J.path.pulse();
          J.fx.toast('Logged. ' + U.plural(after.studied.length, 'morning') + ' so far' + (after.streak.current > 1 ? ', ' + after.streak.current + ' in a row.' : '.'), 'win');
        } else if (was) J.fx.toast('Saved.');
      });
    }
    return { init: init, open: open };
  })();
})();
