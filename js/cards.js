/* Interview cards. Two ways to practise:
   Flip    : read the question, say the answer, flip, rate yourself.
   Test me : type or speak the answer; the AI helper checks it against the notes (when one is ready).
   Ratings move a card between five boxes; higher boxes come back later. */
(function () {
  const J = window.J, U = J.u;
  const cards = J.cards = {};
  let order = [], orderDeck = null, flipped = false, shownCard = null;
  let ctl = null, checking = false, result = null, suggest = null;

  const BOX_NAME = ['New', 'Learning', 'Getting there', 'Known', 'Known well', 'Solid'];
  const deckOf = m => m.decks.find(d => d.id === J.ui.deck) || m.decks[0];
  function ensureOrder(d) {
    if (orderDeck === d.id && order.length === d.cards.length) return;
    const due = [], rest = [];
    d.cards.forEach((c, i) => (c.due ? due : rest).push(i));     // cards that are due come first
    order = due.concat(rest);
    orderDeck = d.id;
  }
  function current(m) {
    const d = deckOf(m);
    ensureOrder(d);
    J.ui.card = U.clamp(J.ui.card | 0, 0, order.length - 1);
    return d.cards[order[J.ui.card]];
  }
  function canCheck() { try { return !!(J.ai && J.ai.status().ready); } catch (e) { return false; } }

  function renderResult() {
    const host = U.$('#check');
    host.textContent = '';
    if (checking) {
      host.hidden = false;
      host.append(U.h('p', { class: 'checking' }, U.h('span', { class: 'dots', 'aria-hidden': 'true' }, U.h('i'), U.h('i'), U.h('i')), 'Reading your answer. This can take up to a minute.'));
      return;
    }
    if (!result) { host.hidden = true; return; }
    host.hidden = false;
    if (result.error) { host.append(U.h('p', { class: 'check-error' }, U.icon('warn', 16), result.error)); return; }
    const look = { correct: ['good', 'check', 'Correct'], partly: ['warning', 'warn', 'Partly right'], wrong: ['critical', 'x', 'Not yet'] }[result.verdict];
    host.append(U.h('p', { class: 'status ' + look[0] }, U.icon(look[1], 16), look[2]));
    if (result.right.length) host.append(U.h('div', { class: 'check-block' }, U.h('p', { class: 'label', text: 'You got right' }), U.h('ul', null, result.right.map(t => U.h('li', { text: t })))));
    if (result.fix.length) host.append(U.h('div', { class: 'check-block' }, U.h('p', { class: 'label', text: 'Fix this' }), U.h('ul', null, result.fix.map(t => U.h('li', { text: t })))));
    if (result.clean) host.append(U.h('div', { class: 'check-block' }, U.h('p', { class: 'label', text: 'Clean answer for your notes' }), U.h('p', { class: 'clean', text: result.clean })));
  }

  cards.update = function (m) {
    const d = deckOf(m), c = current(m), can = J.store.canWrite(), test = J.ui.mode === 'test';

    const list = U.$('#deck-list');
    list.textContent = '';
    m.decks.forEach(function (k) {
      list.append(U.h('button', { type: 'button', class: 'deck', 'aria-pressed': String(k.id === d.id), data: { deck: k.id } },
        U.h('b', { text: k.name }), U.h('span', { text: U.plural(k.total, 'card') + (k.due ? ' · ' + k.due + ' due' : ' · none due') })));
    });
    if (m.decks.length < 2) list.append(U.h('p', { class: 'deck-next', text: 'Next deck: ' + (m.current ? m.current.short : 'none') + ', after its final test.' }));

    const boxes = U.$('#deck-boxes');
    boxes.textContent = '';
    for (let b = 0; b <= 5; b++) boxes.append(U.h('span', { class: 'bx b' + b, style: { flexGrow: String(d.boxes[b]) }, title: BOX_NAME[b] + ': ' + d.boxes[b] }, d.boxes[b] ? String(d.boxes[b]) : ''));
    boxes.setAttribute('aria-label', d.boxes.map((n, b) => BOX_NAME[b] + ' ' + n).join(', '));
    U.$('#deck-line').textContent = d.due + ' due today · ' + d.learned + ' of ' + d.total + ' known';

    U.$$('#card-mode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === J.ui.mode)));
    const hasMic = document.body.classList.contains('has-mic');
    U.$('#answer').placeholder = hasMic ? 'Type your answer, or press the microphone and say it.' : 'Type your answer here.';
    U.$('#mode-note').textContent = !test ? 'Read the question, say the answer out loud, then flip.'
      : canCheck() ? (hasMic ? 'Type or speak your answer. The AI helper checks it against your notes.' : 'Type your answer. The AI helper checks it against your notes.')
      : 'Type your answer, then compare it with your notes.';

    /* the card itself: only rebuilt when the card changes, so typing is never disturbed */
    if (shownCard !== c.id) {
      shownCard = c.id;
      U.$('#card-q').textContent = c.q;
      const a = U.$('#card-a');
      a.textContent = '';
      c.a.forEach(t => a.append(U.h('li', { text: t })));
      U.$('#card-line').textContent = c.line;
      const ans = U.$('#answer');
      ans.value = J.ui.drafts.answerFor === c.id ? (J.ui.drafts.answer || '') : '';
    }
    U.$('#card-pos').textContent = 'Card ' + (J.ui.card + 1) + ' of ' + order.length;
    const chip = U.$('#card-box');
    chip.textContent = BOX_NAME[c.box] + (c.due && c.box ? ' · due' : '');
    chip.className = 'chip' + (c.box >= 3 ? ' st-done' : c.box ? ' st-next' : ' quiet');

    const flip = U.$('#flip');
    flip.classList.toggle('is-flipped', flipped);
    const front = U.$('#card-front'), back = U.$('#card-back');
    front.inert = flipped; back.inert = !flipped;
    front.setAttribute('aria-hidden', String(flipped));
    back.setAttribute('aria-hidden', String(!flipped));

    U.$('#test').hidden = !test;
    U.$('#btn-check').hidden = !canCheck();
    U.$('#btn-check').disabled = checking;
    U.$('#btn-check').textContent = checking ? 'Checking…' : 'Check my answer';
    U.$('#btn-stop').hidden = !checking;
    U.$('#card-flip').lastChild.textContent = flipped ? 'Question' : 'Flip';

    const rate = U.$('#rate');
    const ready = flipped || !!(result && !result.error);
    rate.hidden = !can;
    rate.classList.toggle('is-ready', ready);
    U.$$('#rate button').forEach(function (b) { b.disabled = !ready; b.classList.toggle('suggest', suggest === b.dataset.rate); });
    renderResult();
  };

  function rerender() { const m = J.app.model(); if (m) cards.update(m); }
  function reset() { flipped = false; result = null; suggest = null; if (ctl) ctl.abort(); checking = false; }
  function go(delta) {
    const n = order.length || 1;
    J.ui.card = ((J.ui.card | 0) + delta + n) % n;
    reset();
    delete J.ui.drafts.answer; delete J.ui.drafts.answerFor;
    J.app.touch();
    const flip = U.$('#flip');
    flip.classList.remove('swap');
    void flip.offsetWidth;
    flip.classList.add('swap');
    rerender();
  }
  function doFlip() { flipped = !flipped; J.fx.sound('flip'); rerender(); }

  function rateCard(kind, btn) {
    const m = J.app.model();
    if (!m) return;
    const c = current(m), rec = J.store.state.cards[c.id] || {}, today = U.today();
    const was = c.box || 0;
    const box = kind === 'miss' ? 1 : kind === 'shaky' ? Math.max(1, was) : Math.min(5, Math.max(1, was) + 1);
    J.store.saveCard(c.id, { box: box, seen: (Number(rec.seen) || 0) + 1, last: today, due: U.addDays(today, J.BOX_DAYS[box]) })
      .catch(function (err) { J.fx.toast(J.saveError(err), 'bad'); });
    if (kind === 'got') { J.fx.sound('good'); J.fx.burstAt(btn, 20, { speed: 6 }); }
    else J.fx.sound('soft');
    J.fx.rise(btn, kind === 'miss' ? 'Back tomorrow' : 'Back in ' + U.plural(J.BOX_DAYS[box], 'day'));
    setTimeout(function () { go(1); }, U.reduced() ? 0 : 480);
  }

  /* ---- the AI helper checks the typed answer against the notes ---- */
  function clean(list) { return (Array.isArray(list) ? list : []).filter(t => typeof t === 'string' && t.trim()).slice(0, 3).map(t => t.trim().slice(0, 320)); }
  function checkPrompt(c, answer) {
    return [
      'You are checking one interview answer. The learner is new to this topic and English is not their first language.',
      'Judge the meaning, not grammar or spelling. Voice typing may have changed some words (for example "squish" for "squash", or "revote" for "revert").',
      '',
      'Question:',
      c.q,
      '',
      'The correct answer (the learner\'s own notes):',
      c.a.map(t => '- ' + t).join('\n'),
      'In one line: ' + c.line,
      '',
      'The learner\'s answer:',
      '"""',
      answer.slice(0, 1500),
      '"""',
      '',
      'Reply with only one JSON object and no other text:',
      '{"verdict": "correct" | "partly" | "wrong", "right": ["..."], "fix": ["..."], "clean": "..."}',
      '',
      'Rules:',
      '- "correct": every key idea is right. "partly": some key ideas are right, but one is missing or wrong. "wrong": the main idea is wrong or missing.',
      '- "right": up to 3 short points the learner got right. Empty list if none.',
      '- "fix": up to 3 short points. Each names the exact mistake or the missing point and gives the correct version in one sentence. Empty list if nothing to fix.',
      '- "clean": the full correct answer in 2 to 4 short sentences, ready to copy into notes.',
      '- Use simple everyday English and short sentences. No praise, no markdown.'
    ].join('\n');
  }
  function errorText(e) {
    const code = e && e.code;
    if (code === 'no_provider' || code === 'not_allowed') return 'The AI check is not available here. Flip the card and compare with your notes.';
    if (code === 'rate_limited') return 'Too many checks just now. Try again in a little while.';
    if (code === 'bad_reply') return 'The AI could not check this answer. Try wording it differently.';
    return 'The check did not come through. Try again, or flip the card and compare.';
  }
  async function check() {
    const m = J.app.model();
    if (!m || !canCheck() || checking) return;
    const c = current(m), answer = U.$('#answer').value.trim();
    if (answer.length < 3) { J.fx.toast('Type or say your answer first.'); U.$('#answer').focus(); return; }
    checking = true; result = null; suggest = null;
    ctl = new AbortController();
    rerender();
    try {
      const out = await J.ai.json(checkPrompt(c, answer), { signal: ctl.signal });
      const verdict = out && (out.verdict === 'correct' || out.verdict === 'partly' || out.verdict === 'wrong') ? out.verdict : 'partly';
      result = { verdict: verdict, right: clean(out && out.right), fix: clean(out && out.fix), clean: out && typeof out.clean === 'string' ? out.clean.trim().slice(0, 900) : '' };
      suggest = verdict === 'correct' ? 'got' : verdict === 'partly' ? 'shaky' : 'miss';
      J.fx.sound(verdict === 'correct' ? 'good' : 'soft');
      if (verdict === 'correct') J.fx.burstAt(U.$('#btn-check'), 24, { speed: 6 });
    } catch (e) {
      const code = e && e.code;
      if (code === 'stopped' || (e && e.name === 'AbortError')) result = null;
      else result = { error: errorText(e) };
    } finally {
      checking = false;
      rerender();
    }
  }

  cards.init = function () {
    U.$('#deck-list').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-deck]');
      if (!b || b.dataset.deck === J.ui.deck) return;
      J.ui.deck = b.dataset.deck; J.ui.card = 0; reset(); J.app.touch(); rerender();
    });
    U.$('#card-mode').addEventListener('click', function (e) {
      const b = e.target.closest('button[data-mode]');
      if (!b) return;
      J.ui.mode = b.dataset.mode; reset(); J.app.touch(); rerender();
    });
    U.$('#btn-show').addEventListener('click', doFlip);
    U.$('#card-flip').addEventListener('click', doFlip);
    U.$('#card-prev').addEventListener('click', function () { go(-1); });
    U.$('#card-next').addEventListener('click', function () { go(1); });
    U.$('#card-shuffle').addEventListener('click', function () {
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
      J.ui.card = 0; reset(); J.fx.sound('flip'); go(0);
    });
    U.$('#rate').addEventListener('click', function (e) { const b = e.target.closest('button[data-rate]'); if (b && !b.disabled) rateCard(b.dataset.rate, b); });
    U.$('#btn-check').addEventListener('click', check);
    U.$('#btn-stop').addEventListener('click', function () { if (ctl) ctl.abort(); });
    const ans = U.$('#answer');
    ans.addEventListener('input', function () { J.ui.drafts.answer = ans.value; J.ui.drafts.answerFor = shownCard; J.app.touch(); });
    U.$('#answer-mic').addEventListener('click', function (e) { J.mic.toggle(e.currentTarget, ans, U.$('#answer-interim')); });
    /* keys: arrows change card, F or space flips, 1 2 3 rate */
    U.$('#card-stage').addEventListener('keydown', function (e) {
      if (e.target.closest('textarea, input, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); doFlip(); }
      else if (e.key === '1' || e.key === '2' || e.key === '3') {
        const b = U.$$('#rate button')[Number(e.key) - 1];
        if (b && !b.disabled && !U.$('#rate').hidden) rateCard(b.dataset.rate, b);
      }
    });
  };
  cards.capsChanged = rerender;
})();
