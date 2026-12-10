/* ==========================================================================
   quiz.js – one question at a time. Each question is checked on its own,
   with feedback for missing, invalid, correct, partial and wrong answers.
   On finishing, every question is reported to the LMS as an interaction,
   the score and pass/fail status are saved, and a summary is shown.
   ========================================================================== */

/* results: the latest check (drives feedback and progress).
   scored: the FIRST check of each question, which sets the score and is reported to the LMS,
   so changing an answer after seeing the feedback helps learning but not the grade. */
const quizState = { results: {}, scored: {}, current: 1, submitted: false, answers: {}, final: null, best: null };

/* Auto-save: what was chosen or typed, what was checked, and the summary once submitted */
function saveQuiz() {
  UnitState.set('quiz', {
    current: quizState.current,
    answers: quizState.answers,
    results: quizState.results,
    scored: quizState.scored,
    submitted: quizState.submitted,
    final: quizState.final,
    best: quizState.best
  });
}

function readAnswer(n) {
  const fs = document.getElementById(`q${n}`);
  if (n === 3) return document.getElementById('q3-input').value;
  if (n === 2) return [...fs.querySelectorAll('input:checked')].map(i => i.value);
  return fs.querySelector('input:checked')?.value || '';
}

function writeAnswer(n, value) {
  const fs = document.getElementById(`q${n}`);
  if (n === 3) { document.getElementById('q3-input').value = typeof value === 'string' ? value.slice(0, 10) : ''; return; }
  const values = Array.isArray(value) ? value : [value];
  fs.querySelectorAll('input').forEach(input => { input.checked = values.includes(input.value); });
}

/* The correct answer of each question, in the SCORM 1.2 pattern format */
const CORRECT_PATTERN = {
  [QUIZ.q1.id]: QUIZ.q1.correct,
  [QUIZ.q2.id]: QUIZ.q2.options.filter(o => o.correct).map(o => o.id).join(','),
  [QUIZ.q3.id]: String(QUIZ.q3.correct),
  [QUIZ.q4.id]: QUIZ.q4.correct
};

function renderQuizOptions(containerId, name, type, options) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  options.forEach(option => {
    const label = el('label', 'option');
    const input = document.createElement('input');
    input.type = type;
    input.name = name;
    input.value = option.id;
    label.append(input, el('span', '', option.text));
    container.appendChild(label);
  });
}

function quizFeedback(fieldset, type, message) {
  const box = fieldset.querySelector('.feedback');
  const icon = { correct: '✔', partial: '!', wrong: '✗', missing: 'i' }[type];
  box.className = `feedback fb-${type}`;
  box.textContent = `${icon} ${message}`;
}

function markOptions(fieldset, isCorrect) {
  fieldset.querySelectorAll('.option').forEach(label => {
    const input = label.querySelector('input');
    label.classList.remove('is-correct', 'is-wrong');
    if (input.checked) label.classList.add(isCorrect(input.value) ? 'is-correct' : 'is-wrong');
  });
}

const checkers = {
  1() {
    const fs = document.getElementById('q1');
    const picked = fs.querySelector('input:checked');
    if (!picked) { quizFeedback(fs, 'missing', QUIZ.missing); return null; }
    const ok = picked.value === QUIZ.q1.correct;
    markOptions(fs, id => id === QUIZ.q1.correct);
    quizFeedback(fs, ok ? 'correct' : 'wrong', ok ? QUIZ.q1.feedback.correct : QUIZ.q1.feedback.wrong[picked.value]);
    return { status: ok ? 'correct' : 'wrong', score: ok ? 1 : 0, response: picked.value, type: 'choice', id: QUIZ.q1.id };
  },
  2() {
    const fs = document.getElementById('q2');
    const picked = [...fs.querySelectorAll('input:checked')].map(i => i.value);
    if (!picked.length) { quizFeedback(fs, 'missing', QUIZ.missing); return null; }
    const right = QUIZ.q2.options.filter(o => o.correct).map(o => o.id);
    const hits = picked.filter(id => right.includes(id)).length;
    const misses = picked.length - hits;
    /* Full points: both helpful actions and nothing else.
       Half points: more helpful picks than unhelpful ones. */
    let status = 'wrong';
    let score = 0;
    if (hits === right.length && misses === 0) { status = 'correct'; score = 1; }
    else if (hits > misses) { status = 'partial'; score = 0.5; }
    markOptions(fs, id => right.includes(id));
    quizFeedback(fs, status, QUIZ.q2.feedback[status]);
    return { status, score, response: picked.join(','), type: 'choice', id: QUIZ.q2.id };
  },
  3() {
    const fs = document.getElementById('q3');
    const input = document.getElementById('q3-input');
    const raw = input.value.trim();
    if (!raw) { input.setAttribute('aria-invalid', 'true'); quizFeedback(fs, 'missing', QUIZ.q3.feedback.missing); return null; }
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > 10) {
      input.setAttribute('aria-invalid', 'true');
      quizFeedback(fs, 'wrong', QUIZ.q3.feedback.invalid);
      return null;
    }
    input.removeAttribute('aria-invalid');
    const ok = value === QUIZ.q3.correct;
    quizFeedback(fs, ok ? 'correct' : 'wrong', ok ? QUIZ.q3.feedback.correct : QUIZ.q3.feedback.wrong);
    return { status: ok ? 'correct' : 'wrong', score: ok ? 1 : 0, response: String(value), type: 'numeric', id: QUIZ.q3.id };
  },
  4() {
    const fs = document.getElementById('q4');
    const picked = fs.querySelector('input:checked');
    if (!picked) { quizFeedback(fs, 'missing', QUIZ.missing); return null; }
    const ok = picked.value === QUIZ.q4.correct;
    markOptions(fs, id => id === QUIZ.q4.correct);
    quizFeedback(fs, ok ? 'correct' : 'wrong', ok ? QUIZ.q4.feedback.correct : QUIZ.q4.feedback.wrong[picked.value]);
    return { status: ok ? 'correct' : 'wrong', score: ok ? 1 : 0, response: picked.value, type: 'choice', id: QUIZ.q4.id };
  }
};

const QUESTION_NUMBERS = [1, 2, 3, 4];
const POINTS_PER_QUESTION = 100 / QUESTION_NUMBERS.length;

function showQuestion(n, moveFocus = true) {
  quizState.current = n;
  saveQuiz();
  QUESTION_NUMBERS.forEach(i => { document.getElementById(`q${i}`).hidden = i !== n; });
  document.querySelectorAll('#quiz-progress i').forEach((bar, i) => {
    bar.className = quizState.results[i + 1] ? 'is-done' : (i + 1 === n ? 'is-current' : '');
  });
  const first = document.querySelector(`#q${n} input`);
  if (first && moveFocus) first.focus({ preventScroll: true });
}

function finishQuiz() {
  /* One report per attempt, even after a fast double click on "לסיכום" */
  if (quizState.submitted) return;
  quizState.submitted = true;
  const results = QUESTION_NUMBERS.map(n => quizState.scored[n]);
  /* Interactions are sent only here, on submit: one clean set that matches the score.
     SCORM 1.2 result vocabulary: correct / wrong / neutral (used for partial credit) */
  results.forEach(r => ScormBridge.recordInteraction({
    id: r.id,
    type: r.type,
    response: r.response,
    correctPattern: CORRECT_PATTERN[r.id],
    result: r.status === 'partial' ? 'neutral' : r.status
  }));
  const percent = Math.round((results.reduce((sum, r) => sum + r.score, 0) / results.length) * 100);
  const passed = percent >= QUIZ.passingScore;
  const lms = ScormBridge.finish(percent, passed);
  let kept = lms.keptScore;
  /* outside the LMS the best score is kept in this browser, the same way */
  if (!ScormBridge.isConnected() && quizState.best !== null && quizState.best > percent) kept = quizState.best;
  quizState.best = Math.max(percent, quizState.best ?? 0);
  quizState.final = { percent, kept, lms: lmsStatus(lms) };
  saveQuiz();
  UnitState.flush();   /* the summary is saved together with the grade */
  renderSummary(false);
}

/* What to tell the learner about the LMS (stored, so a return visit shows the same line) */
function lmsStatus(lms) {
  if (ScormBridge.isReview()) return 'review';
  if (!ScormBridge.isConnected()) return 'offline';
  if (!lms.saved) return 'failed';
  return lms.keptScore !== null ? 'kept' : 'saved';
}

/* Draws the summary. restoring = a return visit: nothing is sent to the LMS again. */
function renderSummary(restoring) {
  const { percent, kept, lms: lmsState } = quizState.final;
  const results = QUESTION_NUMBERS.map(n => quizState.scored[n]);
  Progress.markDone('quiz');

  document.getElementById('quiz-form').hidden = true;
  document.getElementById('quiz-progress').hidden = true;
  const summary = document.getElementById('quiz-summary');
  summary.hidden = false;
  summary.innerHTML = '';

  const team = el('div', 'summary-team');
  team.setAttribute('aria-hidden', 'true');
  team.appendChild(document.getElementById('team-template').content.cloneNode(true));
  /* The ring shows the score that counts: after a weaker retry, the saved (higher) score,
     with this round's result underneath, so the learner is not told "0" after passing. */
  const shown = kept !== null ? kept : percent;
  const shownPassed = shown >= QUIZ.passingScore;
  const ring = el('div', 'score-ring');
  ring.style.setProperty('--p', String(shown));
  ring.setAttribute('role', 'img');
  ring.setAttribute('aria-label', kept !== null ? `הציון השמור: ${kept}. בסבב הזה: ${percent}` : `הציון שלך: ${percent}`);
  const ringInner = el('span', '');
  ringInner.appendChild(el('b', 'ring-score', String(shown)));
  if (kept !== null) ringInner.appendChild(el('small', 'ring-sub', `בסבב הזה: ${percent}`));
  ring.appendChild(ringInner);
  const title = el('h3', 'mb-2', shownPassed ? 'עברת. הסיכום חזר לחיים.' : 'עוד צעד קטן');
  title.id = 'summary-title';
  let message = shownPassed
    ? 'עכשיו הכי חשוב: לחזור על הכרטיסיות שנבנו כאן בעוד יום, ושוב בעוד כמה ימים.'
    : 'כדאי לעבור על המשוב בשאלות, לחזור לשלב "3 עקרונות" ולנסות שוב. ציון המעבר הוא 70.';
  if (kept !== null) message = 'הסבב הזה היה פחות טוב, אבל הציון הקודם נשמר. כדאי לעבור על המשוב בשאלות שהיו בהן טעויות.';
  const text = el('p', 'muted', message);

  /* How the score was built: points per question, so partial credit is clear */
  const breakdown = el('ul', 'score-breakdown');
  breakdown.setAttribute('aria-label', 'פירוט הניקוד');
  const statusText = { correct: 'נכון', partial: 'חלקי', wrong: 'לא נכון' };
  results.forEach((r, i) => {
    const item = el('li', `is-${r.status}`);
    item.append(el('span', '', `שאלה ${i + 1} · ${statusText[r.status]}`),
      el('b', '', `${Math.round(r.score * POINTS_PER_QUESTION * 10) / 10} / ${POINTS_PER_QUESTION}`));
    breakdown.appendChild(item);
  });

  const takeaway = el('div', 'takeaway');
  const stats = [
    [`${results.filter(r => r.status === 'correct').length}/${results.length}`, 'תשובות נכונות'],
    [String(deck.length), 'כרטיסיות בחפיסה שלך'],
    ['3', 'חזרות מומלצות: מחר, בעוד 3 ימים ובעוד שבוע']
  ];
  stats.forEach(([big, small]) => { const box = el('div'); box.append(el('b', '', big), el('span', '', small)); takeaway.appendChild(box); });

  const actions = el('div', 'd-flex flex-wrap gap-2 justify-content-center mt-4');
  if (deck.length) {
    const pdf = el('button', 'btn btn-navy', 'שמירת הכרטיסיות כ-PDF');
    pdf.type = 'button';
    pdf.addEventListener('click', exportPdf);
    const practice = el('button', 'btn btn-line', 'תרגול החפיסה עכשיו');
    practice.type = 'button';
    practice.addEventListener('click', openPractice);
    actions.append(pdf, practice);
  } else {
    const go = el('a', 'btn btn-navy', 'לבנות את הכרטיסייה הראשונה');
    go.href = '#studio';
    actions.appendChild(go);
  }
  const retry = el('button', 'btn btn-text', 'לנסות את הבוחן שוב');
  retry.type = 'button';
  retry.addEventListener('click', resetQuiz);
  actions.appendChild(retry);

  /* Tell the learner plainly whether the result reached the LMS */
  let lmsText = 'היחידה נפתחה מחוץ ל-Moodle, ולכן הציון לא נשמר במערכת.';
  let lmsType = 'info';
  if (restoring && ScormBridge.isReview() && (lmsState === 'saved' || lmsState === 'kept')) {
    /* reopening a finished attempt: the grade was saved back then and is still there */
    lmsText = `✔ זה הסיכום של ניסיון שכבר הושלם. הציון ${shown} שמור ב-Moodle ולא השתנה. כדי לענות מחדש, אפשר להתחיל ניסיון חדש.`;
    lmsType = 'ok';
  } else if (lmsState === 'review' || (restoring && ScormBridge.isReview())) {
    lmsText = 'זה מצב צפייה בניסיון שכבר הושלם, ולכן הציון לא נשמר. כדי לענות מחדש, אפשר להתחיל ניסיון חדש ב-Moodle.';
  } else if (lmsState === 'kept') {
    lmsText = `✔ התשובות נשמרו ב-Moodle. הציון השמור נשאר ${kept}, כי ניסיון חוזר יכול רק לשפר אותו.`;
    lmsType = 'ok';
  } else if (lmsState === 'saved') {
    lmsText = '✔ הציון והתשובות נשמרו ב-Moodle.';
    lmsType = 'ok';
  } else if (lmsState === 'failed') {
    lmsText = '! לא הצלחנו לשמור את הציון ב-Moodle. כדאי לא לסגור את החלון: ללחוץ על "לנסות את הבוחן שוב" ולהגיש שוב. אם זה חוזר, יש לפנות למנחה.';
    lmsType = 'tip';
  }
  if (restoring && lmsType === 'ok' && !ScormBridge.isReview()) lmsText += ' זה סיכום הבוחן שכבר הגשת, והציון לא השתנה.';
  const lmsLine = el('p', `hint hint-${lmsType} lms-result`, lmsText);
  lmsLine.setAttribute('role', 'status');

  summary.append(team, ring, title, text, lmsLine, breakdown, takeaway, actions);
  if (restoring) return;
  /* the companion reacts once the summary is on screen, so it can avoid covering it */
  Companion.say('quiz', shownPassed ? COMPANION.quizPassed : COMPANION.quizFailed, shownPassed ? 'happy' : 'think');
  summary.focus();
}

function resetQuiz() {
  quizState.results = {};
  quizState.scored = {};
  quizState.answers = {};
  quizState.submitted = false;
  quizState.final = null;   /* best stays: a retry can only improve the score */
  document.getElementById('quiz-form').reset();
  document.getElementById('quiz-form').hidden = false;
  document.getElementById('quiz-progress').hidden = false;
  document.getElementById('quiz-summary').hidden = true;
  document.querySelectorAll('#quiz .feedback').forEach(f => { f.className = 'feedback'; f.textContent = ''; });
  document.querySelectorAll('#quiz .option').forEach(o => o.classList.remove('is-correct', 'is-wrong'));
  document.querySelectorAll('[data-next], #quiz-finish').forEach(b => { b.hidden = true; });
  showQuestion(1);
}

function setupQuiz() {
  renderQuizOptions('q1-options', 'q1', 'radio', QUIZ.q1.options);
  renderQuizOptions('q2-options', 'q2', 'checkbox', QUIZ.q2.options);
  renderQuizOptions('q4-options', 'q4', 'radio', QUIZ.q4.options);
  document.getElementById('quiz-scoring').textContent = QUIZ.scoring;

  /* Changing an answer after checking hides the "next" button until re-checked */
  document.getElementById('quiz-form').addEventListener('input', event => {
    const fs = event.target.closest('fieldset');
    if (!fs) return;
    const n = Number(fs.id.slice(1));
    quizState.answers[n] = readAnswer(n);
    delete quizState.results[n];
    saveQuiz();
    fs.querySelectorAll('.option').forEach(o => o.classList.remove('is-correct', 'is-wrong'));
    const next = n === 4 ? document.getElementById('quiz-finish') : fs.querySelector('[data-next]');
    next.hidden = true;
  });

  document.querySelectorAll('[data-check]').forEach(button => {
    button.addEventListener('click', () => {
      const n = Number(button.dataset.check);
      const result = checkers[n]();
      if (!result) return;
      quizState.results[n] = result;
      quizState.answers[n] = readAnswer(n);
      if (!quizState.scored[n]) {
        quizState.scored[n] = result;
        saveQuiz();
        UnitState.flush();   /* the first check sets the score: save it right away */
      } else if (result.status !== quizState.scored[n].status) {
        const fb = document.querySelector(`#q${n} .feedback`);
        fb.appendChild(el('span', 'scored-note', ' הציון נקבע לפי הבדיקה הראשונה, אבל התיקון עוזר לזכור.'));
      }
      const reaction = { correct: COMPANION.quizRight, partial: COMPANION.quizPartial, wrong: COMPANION.quizWrong }[result.status];
      Companion.say('quiz', reaction, result.status === 'correct' ? 'happy' : 'think');
      const next = n === 4 ? document.getElementById('quiz-finish') : document.querySelector(`[data-next="${n}"]`);
      next.hidden = false;
      showQuestion(n);
      next.focus();
    });
  });
  document.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', () => showQuestion(Number(b.dataset.next) + 1)));
  document.querySelectorAll('[data-prev]').forEach(b => b.addEventListener('click', () => showQuestion(Number(b.dataset.prev) - 1)));
  document.getElementById('quiz-form').addEventListener('submit', event => {
    event.preventDefault();
    if (QUESTION_NUMBERS.every(n => quizState.results[n])) finishQuiz();
  });
  restoreQuiz();
}

/* Put back a saved quiz: answers, checked feedback, or the submitted summary. Silent: no LMS calls. */
function restoreQuiz() {
  const saved = UnitState.get('quiz', null);
  const okResult = r => r && typeof r === 'object' && ['correct', 'partial', 'wrong'].includes(r.status) && typeof r.score === 'number';
  if (saved && typeof saved === 'object') {
    QUESTION_NUMBERS.forEach(n => {
      if (saved.answers && saved.answers[n] !== undefined) quizState.answers[n] = saved.answers[n];
      if (okResult(saved.scored?.[n])) quizState.scored[n] = saved.scored[n];
      if (okResult(saved.results?.[n])) quizState.results[n] = saved.results[n];
    });
    if (typeof saved.best === 'number') quizState.best = saved.best;
    QUESTION_NUMBERS.forEach(n => {
      if (quizState.answers[n] !== undefined) writeAnswer(n, quizState.answers[n]);
      if (!quizState.results[n]) return;
      checkers[n]();   /* redraws the feedback for a question that was already checked */
      if (quizState.scored[n] && quizState.scored[n].status !== quizState.results[n].status) {
        document.querySelector(`#q${n} .feedback`).appendChild(el('span', 'scored-note', ' הציון נקבע לפי הבדיקה הראשונה, אבל התיקון עוזר לזכור.'));
      }
      (n === 4 ? document.getElementById('quiz-finish') : document.querySelector(`[data-next="${n}"]`)).hidden = false;
    });
    const allScored = QUESTION_NUMBERS.every(n => quizState.scored[n]);
    if (saved.submitted && saved.final && typeof saved.final.percent === 'number' && allScored) {
      quizState.submitted = true;
      quizState.final = saved.final;
      renderSummary(true);
      return;
    }
  }
  const current = QUESTION_NUMBERS.includes(saved?.current) ? saved.current : 1;
  showQuestion(current, false);   /* no focus jump into the quiz when the page loads */
}
