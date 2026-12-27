/* The detail panel beside the map: one skill, its topics, its time cap.
   On a narrow screen the same panel slides up as a sheet. */
(function () {
  const J = window.J, U = J.u;
  const panel = J.panel = {};
  let shown = null, lastFocus = null;

  const narrow = () => window.matchMedia('(max-width: 979px)').matches;

  function topicRow(t) {
    return U.h('li', null, U.h('label', { class: 'topic', for: 'tick-' + t.id },
      U.h('input', { type: 'checkbox', id: 'tick-' + t.id, data: { topic: t.id } }),
      U.h('span', { class: 'box', 'aria-hidden': 'true' }, U.icon('check', 16)),
      U.h('span', { class: 't-n', text: U.pad2(t.n) }),
      U.h('span', { class: 't-name', text: t.name }),
      U.h('span', { class: 't-at' })));
  }

  function build(s) {
    const body = U.$('#panel-body');
    body.textContent = '';
    U.$('#panel').scrollTop = 0;
    body.append(
      U.h('header', { class: 'p-head' },
        U.h('p', { class: 'eyebrow', text: 'Step ' + U.pad2(s.n) + ' · ' + (s.track === 'side' ? 'Runs beside the path' : 'Main path') }),
        U.h('h3', { class: 'p-title', id: 'p-title', tabindex: '-1', text: s.name }),
        U.h('p', { class: 'p-why', text: s.why }),
        U.h('div', { class: 'p-chips' },
          U.h('span', { class: 'chip', id: 'p-state' }),
          U.h('span', { class: 'chip quiet', text: s.core ? 'Go deep: interview core' : 'Enough to use' }))),
      U.h('div', { class: 'p-meter' },
        U.h('div', { class: 'meter', id: 'p-meter', role: 'img' }, U.h('i')),
        U.h('div', { class: 'p-meter-row' }, U.h('span', { id: 'p-count' }), U.h('b', null, U.h('span', { id: 'p-pct' }), U.h('i', { text: '%' })))),
      U.h('dl', { class: 'p-plan' },
        U.h('div', { class: 'p-cell' }, U.h('dt', { text: 'Window' }), U.h('dd', { id: 'p-window' }), U.h('dd', { class: 'p-sub', id: 'p-window-sub' })),
        U.h('div', { class: 'p-cell', id: 'p-cap-cell' },
          U.h('dt', null, U.h('label', { for: 'cap-range', text: 'Time cap' })),
          U.h('dd', { id: 'p-cap' }),
          U.h('dd', null, U.h('input', { type: 'range', id: 'cap-range', min: '1', max: '70', step: '1' }))),
        U.h('div', { class: 'p-cell', id: 'p-start-cell' },
          U.h('dt', null, U.h('label', { for: 'cap-start', text: 'Planned start' })),
          U.h('dd', null, U.h('input', { type: 'date', id: 'cap-start' })))),
      U.h('p', { class: 'label p-topics-h', text: 'Topics' }),
      U.h('ol', { class: 'topics', id: 'topics' }, s.topics.map(topicRow)),
      U.h('div', { class: 'p-foot', id: 'p-foot' }));
    shown = s.id;
  }

  function capText(days) { return U.plural(days, 'day') + (days >= 7 ? ' · ' + (days % 7 === 0 ? days / 7 : (days / 7).toFixed(1)) + ' wk' : ''); }

  panel.update = function (m) {
    const id = J.ui.sel && m.byId[J.ui.sel] ? J.ui.sel : (m.current || m.skills[m.skills.length - 1]).id;
    J.ui.sel = id;
    const s = m.byId[id], row = s.row, can = J.store.canWrite();
    if (shown !== id) build(s);

    const stateEl = U.$('#p-state');
    stateEl.textContent = { done: 'Done', now: 'Now', next: 'Next', later: 'Later', side: 'Runs beside' }[s.state];
    stateEl.className = 'chip st-' + s.state;
    U.$('#p-meter i').style.width = (s.pct * 100).toFixed(1) + '%';
    U.$('#p-meter').setAttribute('aria-label', s.done + ' of ' + s.total + ' topics done');
    U.$('#p-count').textContent = s.done + ' of ' + s.total + ' topics';
    U.$('#p-pct').textContent = String(Math.round(s.pct * 100));

    U.$('#p-window').textContent = U.fmt(row.start, 'short') + ' – ' + U.fmt(row.end, 'short');
    U.$('#p-window-sub').textContent =
      row.kind === 'done' ? 'Took ' + U.plural(row.days, 'day')
      : row.kind === 'side' ? 'Beside steps ' + m.byId[s.beside[0]].n + ' to ' + m.byId[s.beside[1]].n
      : row.kind === 'now' && row.late > 0 ? U.plural(row.late, 'day') + ' over the cap'
      : row.kind === 'now' && row.start > m.today ? 'Starts in ' + U.plural(U.diff(row.start, m.today), 'day')
      : U.plural(row.days, 'day');

    const capCell = U.$('#p-cap-cell'), startCell = U.$('#p-start-cell');
    const showCap = s.track !== 'side' && !s.complete;
    capCell.hidden = !showCap;
    startCell.hidden = !(showCap && s.state === 'now') || !!s.fixedStart;      // a start fixed in the plan cannot be moved here
    if (showCap) {
      const range = U.$('#cap-range');
      if (document.activeElement !== range || !range.dataset.live) {
        range.max = String(Math.max(70, row.cap));
        range.value = String(row.cap);
        U.$('#p-cap').textContent = capText(row.cap);
      }
      range.disabled = !can;
      const st = U.$('#cap-start');
      if (document.activeElement !== st) st.value = row.kind === 'now' ? row.start : '';
      st.disabled = !can;
    }

    s.topics.forEach(function (t) {
      const input = U.$('#tick-' + t.id);
      if (!input) return;
      if (input.checked !== t.done) input.checked = t.done;
      input.disabled = !can;
      const li = input.closest('li');
      li.classList.toggle('is-done', t.done);
      U.$('.t-at', li).textContent = t.done && t.at ? U.fmt(t.at, 'short') : '';
    });

    const foot = U.$('#p-foot');
    const deck = m.decks.find(d => d.skill === s.id);
    foot.textContent = '';
    if (deck) {
      foot.append(U.h('button', { class: 'btn small', type: 'button', onclick: function () { J.app.openDeck(deck.id); } }, U.icon('cards', 16), 'Practise ' + U.plural(deck.total, 'card') + (deck.due ? ' · ' + deck.due + ' due' : '')));
    } else if (!s.complete) {
      foot.append(U.h('p', { class: 'p-note', text: 'Its interview cards appear here after the final test.' }));
    }
  };

  panel.open = function (fromEl) {
    if (!narrow()) return;
    lastFocus = fromEl || document.activeElement;
    document.body.classList.add('sheet-open');
    const title = U.$('#p-title');
    if (title) setTimeout(() => title.focus({ preventScroll: true }), 60);
  };
  panel.close = function () {
    if (!document.body.classList.contains('sheet-open')) return;
    document.body.classList.remove('sheet-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };
  /* scroll one topic into view and flash it (used by search) */
  panel.flash = function (topicId) {
    const input = U.$('#tick-' + topicId);
    if (!input) return;
    const li = input.closest('li');
    li.scrollIntoView({ block: 'nearest', behavior: U.reduced() ? 'auto' : 'smooth' });
    li.classList.remove('flash');
    void li.offsetWidth;
    li.classList.add('flash');
  };

  function saveError(err) {
    if (err && err.code === 'read_only') return 'View only: changes are not saved here.';
    if (err && err.code === 'quota_exceeded') return 'Storage is full, so this could not be saved.';
    return 'That did not save. Check your connection and try again.';
  }
  J.saveError = saveError;

  function onTick(input) {
    const id = input.dataset.topic, on = input.checked;
    const before = J.app.model();
    const skill = before.skills.find(s => s.topics.some(t => t.id === id));
    J.store.setTick(id, on).catch(function (err) { J.fx.toast(saveError(err), 'bad'); });
    const after = J.compute(J.store.state);
    const now = after.byId[skill.id], box = input.nextElementSibling;
    if (on && now.topics.find(t => t.id === id).done) {
      J.fx.sound('tick');
      J.fx.burstAt(box, 18, { speed: 5.5 });
      J.fx.rise(box, '+20 XP');
      if (!skill.complete && now.complete) J.app.skillDone(now, after);
    } else if (!on) J.fx.sound('untick');
  }

  panel.init = function () {
    const root = U.$('#panel');
    root.addEventListener('change', function (e) {
      const t = e.target;
      if (t.matches('.topic input')) onTick(t);
      else if (t.id === 'cap-range') {
        delete t.dataset.live;
        J.app.preview(null);
        J.store.saveCap(J.ui.sel, { days: Number(t.value) }).catch(function (err) { J.fx.toast(saveError(err), 'bad'); });
        J.fx.sound('soft');
      } else if (t.id === 'cap-start') {
        if (t.value && !U.isISO(t.value)) return;
        J.store.saveCap(J.ui.sel, { start: t.value || null }).catch(function (err) { J.fx.toast(saveError(err), 'bad'); });
      }
    });
    /* dragging the cap shows the new plan live; it is saved once, on release */
    root.addEventListener('input', function (e) {
      const t = e.target;
      if (t.id !== 'cap-range') return;
      t.dataset.live = '1';
      U.$('#p-cap').textContent = capText(Number(t.value));
      J.app.preview({ id: J.ui.sel, days: Number(t.value) });
    });
    U.$('#panel-close').addEventListener('click', panel.close);
    U.$('#sheet-back').addEventListener('click', panel.close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') panel.close(); });
  };
})();
