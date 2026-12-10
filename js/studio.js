/* ==========================================================================
   studio.js – the Flashcard Studio:
   live preview, soft rule-based suggestions, add / edit / delete,
   localStorage persistence, practice mode and PDF export (print dialog).
   ========================================================================== */

const STORAGE_KEY = 'revive-summaries-cards';
let deck = [];
let editingIndex = -1;
let storageWorks = true;

/* ---------- storage ---------- */
const validCard = c => c && typeof c.question === 'string' && typeof c.answer === 'string';

function loadDeck() {
  /* Inside Moodle the browser storage can be blocked, so the LMS copy comes first */
  const fromLms = UnitState.inLms() ? UnitState.get('deck', null) : null;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    deck = saved ? JSON.parse(saved) : [];
    if (!Array.isArray(deck)) deck = [];
  } catch (error) {
    deck = [];
    storageWorks = false;
  }
  if (Array.isArray(fromLms) && fromLms.length) deck = fromLms;
  deck = deck.filter(validCard);
}

function saveDeck() {
  if (UnitState.inLms()) UnitState.set('deck', deck);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deck));
  } catch (error) {
    storageWorks = false;
    document.getElementById('storage-text').textContent = UnitState.inLms()
      ? 'הכרטיסיות נשמרות ב-Moodle יחד עם ההתקדמות. כדי לקחת אותן איתך, אפשר לשמור אותן כ-PDF.'
      : 'הדפדפן לא מאפשר שמירה כאן. הכרטיסיות יישארו עד סגירת הדף, ולכן כדאי לשמור אותן כ-PDF.';
  }
}

/* ---------- suggestions (rules, phrased as suggestions, not grades) ---------- */
function questionTips(raw) {
  const q = raw.trim();
  if (!q) return null;
  const marks = (q.match(/\?/g) || []).length;
  if (marks > 1 || STUDIO.multiIdeaHints.some(h => q.includes(h))) return { type: 'tip', text: STUDIO.tips.multi };
  if (STUDIO.generalStarts.some(start => q.startsWith(start))) return { type: 'tip', text: STUDIO.tips.general };
  if (raw.length >= STUDIO.maxQuestion) return { type: 'tip', text: STUDIO.tips.long };
  if (!q.includes('?') && q.length > 12) return { type: 'info', text: STUDIO.tips.noMark };
  /* Rules can only check form, not meaning, so the 'fine' message stays neutral */
  if (q.length >= 8) return { type: 'info', text: STUDIO.tips.good };
  return null;
}

function setHint(node, hint) {
  if (!hint) { node.className = 'hint'; node.textContent = ''; return; }
  const icon = { ok: '✔', tip: '!', bad: '✗', info: 'i' }[hint.type];
  node.className = `hint hint-${hint.type}`;
  node.textContent = `${icon} ${hint.text}`;
}

/* The fields can't go past max (maxlength), so the counter warns when it is reached */
function updateCounter(node, length, max) {
  node.textContent = `${length}/${max}`;
  node.classList.toggle('is-over', length >= max);
}

/* ---------- a card in the deck ---------- */
function renderDeck() {
  const list = document.getElementById('deck');
  const empty = document.getElementById('deck-empty');
  document.getElementById('deck-count').textContent = deck.length;
  document.getElementById('practice-open').disabled = deck.length === 0;
  empty.hidden = deck.length > 0;
  list.innerHTML = '';
  const tilts = ['tilt-a', 'tilt-b', 'tilt-c'];

  deck.forEach((card, index) => {
    const item = el('li');
    const note = el('div', `note ${tilts[index % 3]}${index === editingIndex ? ' is-editing' : ''}`);
    note.appendChild(el('span', 'note-label', `כרטיסייה ${index + 1}`));
    note.appendChild(el('span', 'note-text', card.question));
    const answer = el('span', 'small-note', `תשובה: ${card.answer}`);
    note.appendChild(answer);

    const actions = el('div', 'deck-actions');
    const edit = el('button', 'btn btn-text', 'עריכה');
    edit.type = 'button';
    edit.setAttribute('aria-label', `עריכת כרטיסייה ${index + 1}`);
    edit.addEventListener('click', () => startEdit(index));
    const remove = el('button', 'btn btn-text', 'מחיקה');
    remove.type = 'button';
    remove.setAttribute('aria-label', `מחיקת כרטיסייה ${index + 1}`);
    remove.addEventListener('click', () => {
      deck.splice(index, 1);
      if (editingIndex === index) cancelEdit();
      else if (editingIndex > index) editingIndex--;
      saveDeck();
      renderDeck();
      announceDeck(`כרטיסייה ${index + 1} נמחקה.`);
      (document.querySelector('#deck .btn-text') || document.getElementById('card-question')).focus();
    });
    actions.append(edit, remove);
    note.appendChild(actions);
    item.appendChild(note);
    list.appendChild(item);
  });
  if (deck.length > 0) Progress.markDone('studio');
}

function announceDeck(text) {
  const status = document.getElementById('deck-status');
  status.className = text ? 'hint hint-info' : 'hint';
  status.textContent = text;
}

/* ---------- form & preview ---------- */
const form = () => document.getElementById('studio-form');
const fields = () => ({
  q: document.getElementById('card-question'),
  a: document.getElementById('card-answer'),
  s: document.getElementById('card-source'),
  v: document.getElementById('card-verified')
});

function updatePreview() {
  const { q, a, s } = fields();
  const pq = document.getElementById('preview-q');
  const pa = document.getElementById('preview-a');
  pq.innerHTML = '';
  pa.innerHTML = '';
  if (q.value.trim()) pq.textContent = q.value.trim(); else pq.appendChild(el('span', 'placeholder', 'השאלה תופיע כאן'));
  if (a.value.trim()) pa.textContent = a.value.trim(); else pa.appendChild(el('span', 'placeholder', 'והתשובה כאן'));
  document.getElementById('preview-s').textContent = s.value.trim() ? `מקור: ${s.value.trim()}` : '';
}

function startEdit(index) {
  const { q, a, s, v } = fields();
  editingIndex = index;
  v.checked = deck[index].verified !== false;
  q.value = deck[index].question;
  a.value = deck[index].answer;
  s.value = deck[index].source || '';
  document.getElementById('studio-submit').textContent = 'שמירת השינויים';
  document.getElementById('studio-cancel').hidden = false;
  q.dispatchEvent(new Event('input'));
  a.dispatchEvent(new Event('input'));
  updatePreview();
  renderDeck();
  q.focus();
  q.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

/* ---------- draft auto-save ---------- */
function saveDraft() {
  const { q, a, s, v } = fields();
  UnitState.set('draft', { q: q.value, a: a.value, s: s.value, v: v.checked, e: editingIndex });
}

function restoreDraft() {
  const draft = UnitState.get('draft', null);
  if (!draft || typeof draft !== 'object') return;
  const { q, a, s, v } = fields();
  const text = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
  if (Number.isInteger(draft.e) && draft.e >= 0 && draft.e < deck.length) {
    editingIndex = draft.e;
    document.getElementById('studio-submit').textContent = 'שמירת השינויים';
    document.getElementById('studio-cancel').hidden = false;
  }
  q.value = text(draft.q, STUDIO.maxQuestion);
  a.value = text(draft.a, STUDIO.maxAnswer);
  s.value = text(draft.s, STUDIO.maxSource);
  v.checked = draft.v === true;
  [q, a, s].forEach(field => field.dispatchEvent(new Event('input')));
}

function cancelEdit() {
  editingIndex = -1;
  form().reset();
  saveDraft();
  document.getElementById('studio-submit').textContent = 'הוספה לחפיסה';
  document.getElementById('studio-cancel').hidden = true;
  ['q-hint', 'a-hint', 's-hint', 'v-hint'].forEach(id => setHint(document.getElementById(id), null));
  updateCounter(document.getElementById('q-counter'), 0, STUDIO.maxQuestion);
  updateCounter(document.getElementById('a-counter'), 0, STUDIO.maxAnswer);
  updatePreview();
  renderDeck();
}

/* ---------- practice mode ---------- */
function openPractice() {
  if (!deck.length) return;
  const dialog = document.getElementById('practice');
  const body = document.getElementById('practice-body');
  let index = 0;
  const known = new Set();
  const order = deck.map((_, i) => i);

  function showCard() {
    body.innerHTML = '';
    if (index >= order.length) {
      const summary = el('div', 'practice-score');
      summary.appendChild(el('h3', 'mb-2', `ידעת ${known.size} מתוך ${order.length}`));
      Companion.say('studio', COMPANION.practiceDone(known.size, order.length));
      summary.appendChild(el('p', 'muted', known.size === order.length
        ? 'יפה מאוד. כדאי לחזור על החפיסה שוב בעוד כמה ימים.'
        : 'את הכרטיסיות שסומנו "צריך לחזור" כדאי לתרגל שוב מחר.'));
      const again = el('button', 'btn btn-navy', 'לתרגל שוב');
      again.type = 'button';
      again.addEventListener('click', () => { index = 0; known.clear(); showCard(); });
      summary.appendChild(again);
      body.appendChild(summary);
      again.focus();
      return;
    }
    const card = deck[order[index]];
    body.appendChild(el('p', 'small-note text-center mb-3', `כרטיסייה ${index + 1} מתוך ${order.length} · קודם נזכרים בתשובה, ואז הופכים`));
    const flip = el('button', 'practice-card w-100 border-0 bg-transparent p-0 text-start');
    flip.type = 'button';
    flip.setAttribute('aria-pressed', 'false');
    flip.setAttribute('aria-label', `שאלה: ${card.question}. לחיצה מציגה את התשובה`);
    const inner = el('span', 'preview-inner');
    const front = el('span', 'note tilt-a');
    front.append(el('span', 'note-label', 'שאלה'), el('span', 'note-text', card.question));
    const back = el('span', 'note is-revealed back');
    back.append(el('span', 'note-label', 'תשובה'), el('span', 'note-text', card.answer));
    if (card.source) back.appendChild(el('span', 'small-note', `מקור: ${card.source}`));
    inner.append(front, back);
    flip.appendChild(inner);
    body.appendChild(flip);

    const actions = el('div', 'practice-actions');
    const reveal = el('button', 'btn btn-navy', 'להפוך');
    reveal.type = 'button';
    const knew = el('button', 'btn btn-navy', '✔ ידעתי');
    knew.type = 'button';
    const again = el('button', 'btn btn-line', '↺ צריך לחזור');
    again.type = 'button';
    knew.hidden = true;
    again.hidden = true;

    function turn() {
      const flipped = inner.classList.toggle('is-flipped');
      flip.setAttribute('aria-pressed', String(flipped));
      if (flipped) { reveal.hidden = true; knew.hidden = false; again.hidden = false; knew.focus(); }
    }
    flip.addEventListener('click', turn);
    reveal.addEventListener('click', turn);
    knew.addEventListener('click', () => { known.add(order[index]); index++; showCard(); body.querySelector('button')?.focus(); });
    again.addEventListener('click', () => { index++; showCard(); body.querySelector('button')?.focus(); });
    actions.append(reveal, knew, again);
    body.appendChild(actions);
  }

  showCard();
  dialog.showModal();
  body.querySelector('button')?.focus();
}

/* ---------- PDF export through the print dialog ---------- */
function buildPrintSheet(title, cards, isAnswers, name) {
  const sheet = el('section', `print-sheet${isAnswers ? ' answers' : ''}`);
  const header = el('div', 'print-header');
  header.append(el('h2', '', `הכרטיסיות שלי · ${title}`), el('span', '', `${name ? name + ' · ' : ''}${new Date().toLocaleDateString('he-IL')}`));
  const grid = el('div', 'print-grid');
  cards.forEach(card => {
    const cell = el('div', 'print-card');
    if (card) {
      cell.append(
        el('div', 'print-card-head', `${isAnswers ? 'תשובה' : 'שאלה'} ${card.number}`),
        el('div', `print-card-body${(isAnswers ? card.answer : card.question).length > 110 ? ' is-long' : ''}`, isAnswers ? card.answer : card.question),
        el('div', 'print-card-foot', isAnswers ? `מקור: ${card.source || '____________'}` : 'חזרה: ☐ מחר  ☐ בעוד 3 ימים  ☐ בעוד שבוע')
      );
    }
    grid.appendChild(cell);
  });
  sheet.append(header, grid, el('p', 'print-footer', isAnswers
    ? 'הצד האחורי. הסדר הפוך בכל שורה, כדי שבהדפסה דו-צדדית כל תשובה תיפול מאחורי השאלה שלה.'
    : 'לגזור לאורך הקו המקווקו. בהדפסה דו-צדדית יש לבחור "היפוך בצד הארוך".'));
  return sheet;
}

function exportPdf() {
  if (!deck.length) { announceDeck('כדי לשמור PDF, צריך קודם להוסיף לפחות כרטיסייה אחת.'); return; }
  const area = document.getElementById('print-area');
  area.innerHTML = '';
  const name = ScormBridge.getLearnerFirstName();
  const numbered = deck.map((card, i) => ({ ...card, number: i + 1 }));
  for (let start = 0; start < numbered.length; start += 8) {
    const page = numbered.slice(start, start + 8);
    while (page.length < 8) page.push(null);
    const mirrored = [];
    for (let i = 0; i < 8; i += 2) mirrored.push(page[i + 1], page[i]);
    area.append(buildPrintSheet('שאלות', page, false, name), buildPrintSheet('תשובות', mirrored, true, name));
  }
  announceDeck('בחלון שנפתח יש לבחור "שמירה כ-PDF" כיעד, כדי לשמור קובץ.');
  window.print();
}

/* ---------- setup ---------- */
function setupStudio() {
  const { q, a, s, v } = fields();
  /* Hard length limits: typing or pasting past them is blocked by the browser */
  q.maxLength = STUDIO.maxQuestion;
  a.maxLength = STUDIO.maxAnswer;
  s.maxLength = STUDIO.maxSource;
  const qHint = document.getElementById('q-hint');
  const vHint = document.getElementById('v-hint');
  const aHint = document.getElementById('a-hint');
  const sHint = document.getElementById('s-hint');
  const status = document.getElementById('studio-status');
  let tipTimer = null;

  q.addEventListener('input', () => {
    q.removeAttribute('aria-invalid');
    updateCounter(document.getElementById('q-counter'), q.value.length, STUDIO.maxQuestion);
    updatePreview();
    clearTimeout(tipTimer);
    /* Wait for a short pause in typing, so suggestions don't flicker */
    tipTimer = setTimeout(() => setHint(qHint, questionTips(q.value)), 350);
  });
  a.addEventListener('input', () => {
    a.removeAttribute('aria-invalid');
    const length = a.value.length;
    updateCounter(document.getElementById('a-counter'), length, STUDIO.maxAnswer);
    setHint(aHint, length >= STUDIO.maxAnswer ? { type: 'tip', text: STUDIO.tips.longAnswer } : null);
    updatePreview();
  });
  s.addEventListener('input', updatePreview);
  v.addEventListener('change', () => { v.removeAttribute('aria-invalid'); if (v.checked) setHint(vHint, null); });
  [q, a, s].forEach(field => field.addEventListener('input', saveDraft));
  v.addEventListener('change', saveDraft);

  const preview = document.getElementById('preview');
  preview.addEventListener('click', () => {
    const flipped = document.getElementById('preview-inner').classList.toggle('is-flipped');
    preview.setAttribute('aria-pressed', String(flipped));
  });

  form().addEventListener('submit', event => {
    event.preventDefault();
    const question = q.value.trim();
    const answer = a.value.trim();
    if (!question || !answer) {
      if (!question) { q.setAttribute('aria-invalid', 'true'); setHint(qHint, { type: 'bad', text: STUDIO.tips.emptyQ }); }
      if (!answer) { a.setAttribute('aria-invalid', 'true'); setHint(aHint, { type: 'bad', text: STUDIO.tips.emptyA }); }
      (question ? a : q).focus();
      return;
    }
    /* Principle 3: an answer goes into the deck only after it was checked */
    if (!v.checked) {
      v.setAttribute('aria-invalid', 'true');
      setHint(vHint, { type: 'tip', text: STUDIO.tips.notVerified });
      Companion.say('studio', COMPANION.unverified, 'think');
      v.focus();
      return;
    }
    const card = { question, answer, source: s.value.trim(), verified: true };
    const wasEditing = editingIndex >= 0;
    if (wasEditing) deck[editingIndex] = card; else deck.push(card);
    if (!wasEditing && deck.length === 1) Companion.say('studio', COMPANION.firstCard);
    if (!wasEditing && deck.length === 3) Companion.say('studio', COMPANION.smallDeck);
    saveDeck();
    cancelEdit();
    setHint(status, { type: (wasEditing || card.source) ? 'ok' : 'info', text: wasEditing ? STUDIO.tips.updated : (card.source ? STUDIO.tips.added : STUDIO.tips.noSource) });
    setHint(sHint, null);
    q.focus();
  });

  document.getElementById('studio-cancel').addEventListener('click', () => { cancelEdit(); q.focus(); });
  document.getElementById('practice-open').addEventListener('click', openPractice);
  document.getElementById('practice-close').addEventListener('click', () => document.getElementById('practice').close());
  document.getElementById('practice').addEventListener('close', () => document.getElementById('practice-open').focus());
  document.getElementById('export-pdf').addEventListener('click', exportPdf);

  loadDeck();
  if (!storageWorks) saveDeck();
  else if (UnitState.inLms()) {
    document.getElementById('storage-text').textContent =
      'הכרטיסיות נשמרות ב-Moodle יחד עם ההתקדמות, וגם בדפדפן הזה. כדי לשמור עותק, אפשר להשתמש בכפתור "שמירה כ-PDF".';
  }
  renderDeck();
  restoreDraft();
  updatePreview();
}
