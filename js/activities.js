/* ==========================================================================
   activities.js – stages 1–4:
   1. poll + familiarity vs retrieval comparison
   2. "fix the card" for each principle
   3. card diagnosis (decide → name the problem → see the diagnosis)
   4. animated demo: sentence → highlight → question → finished card
   ========================================================================== */

/* ---------- Stage 1: why flashcards work ---------- */
function setupWhy() {
  const poll = document.getElementById('poll');
  const result = document.getElementById('why-result');
  const say = document.getElementById('why-guide-say');
  const list = document.getElementById('utility-list');

  function renderUtility(chosen) {
    list.innerHTML = '';
    UTILITY.forEach(item => {
      const li = el('li', item.method === chosen ? 'is-mine' : '');
      const name = el('span', '', item.name);
      if (item.method === chosen) name.appendChild(el('span', 'small-note', ' (השיטה שלך)'));
      li.append(name, el('span', `tag tag-${item.rating}`, RATING_LABEL[item.rating]));
      list.appendChild(li);
    });
  }

  function choose(method, chip) {
    poll.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', 'false'));
    chip.setAttribute('aria-pressed', 'true');
    say.textContent = method.reply;
    renderUtility(method.id);
    result.hidden = false;
    Progress.markDone('why');
    UnitState.set('why', method.id);
  }

  STUDY_METHODS.forEach(method => {
    const chip = el('button', 'chip', method.label);
    chip.type = 'button';
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', () => choose(method, chip));
    poll.appendChild(chip);
  });

  /* saved answer from an earlier visit */
  const savedIndex = STUDY_METHODS.findIndex(method => method.id === UnitState.get('why'));
  if (savedIndex >= 0) choose(STUDY_METHODS[savedIndex], poll.children[savedIndex]);
}

/* ---------- Stage 2: fix the card ---------- */
function setupPrinciples() {
  const tabs = document.getElementById('principle-tabs');
  const panel = document.getElementById('principle-panel');
  const saved = UnitState.get('principles', {});
  const valid = i => Number.isInteger(i) && i >= 0 && i < PRINCIPLES.length;
  const solved = new Set((saved.solved || []).filter(valid));
  const wrong = {};   /* principle index -> option indexes already tried and wrong */
  Object.entries(saved.wrong || {}).forEach(([i, list]) => { if (valid(Number(i)) && Array.isArray(list)) wrong[i] = list; });
  let currentTab = valid(saved.tab) ? saved.tab : 0;

  function persist() {
    UnitState.set('principles', { solved: [...solved], wrong, tab: currentTab });
  }

  function render(index) {
    const p = PRINCIPLES[index];
    currentTab = index;
    persist();
    tabs.querySelectorAll('[role="tab"]').forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', `ptab-${index}`);
    panel.innerHTML = '';

    const layout = el('div', 'fix-layout');
    const cardWrap = el('div', 'fix-card-wrap');
    const card = el('div', 'note fix-card tilt-a');
    const label = el('span', 'note-label', 'הכרטיסייה לפני');
    const text = el('span', 'note-text', p.broken);
    card.append(label, text);
    cardWrap.appendChild(card);

    const side = el('div');
    side.appendChild(el('h3', 'mb-2', p.title));
    side.appendChild(el('p', 'muted', p.why));
    side.appendChild(el('p', 'fw-bold mb-1', 'מה כדאי לעשות כדי לשפר אותה?'));
    const options = el('div', 'fix-options');
    const feedback = el('p', 'hint');
    feedback.setAttribute('aria-live', 'polite');

    function showFixed() {
      card.classList.add('is-revealed', 'is-fixed');
      label.textContent = 'הכרטיסייה אחרי ✔';
      text.textContent = p.fixed;
      feedback.className = 'hint hint-ok';
      feedback.textContent = '✔ נכון. כך היא נראית אחרי הטיפול.';
      solved.add(index);
      persist();
      tabs.children[index].classList.add('is-done');
      if (solved.size === PRINCIPLES.length) {
        Progress.markDone('principles');
        Companion.say('principles', COMPANION.principlesDone);
      } else {
        Companion.say('principles', COMPANION.principleRight);
      }
      if (index < PRINCIPLES.length - 1) {
        const next = el('button', 'btn btn-navy mt-3', 'לעיקרון הבא ←');
        next.type = 'button';
        next.addEventListener('click', () => { render(index + 1); tabs.children[index + 1].focus(); });
        side.appendChild(next);
      }
    }

    p.options.forEach((option, optionIndex) => {
      const chip = el('button', 'chip', option.text);
      chip.type = 'button';
      if ((wrong[index] || []).includes(optionIndex)) { chip.classList.add('is-wrong'); chip.disabled = true; }
      chip.addEventListener('click', () => {
        if (option.correct) {
          options.querySelectorAll('.chip').forEach(c => { c.disabled = true; });
          chip.classList.add('is-correct');
          showFixed();
        } else {
          chip.classList.add('is-wrong');
          chip.disabled = true;
          wrong[index] = [...new Set([...(wrong[index] || []), optionIndex])];
          persist();
          feedback.className = 'hint hint-tip';
          feedback.textContent = `! ${p.wrongNote} אפשר לנסות את האפשרות השנייה.`;
          Companion.say('principles', COMPANION.principleWrong, 'think');
        }
      });
      options.appendChild(chip);
    });
    side.append(options, feedback);
    layout.append(cardWrap, side);
    panel.appendChild(layout);
    if (solved.has(index)) {
      options.querySelectorAll('.chip').forEach((c, i) => { c.disabled = true; if (p.options[i].correct) c.classList.add('is-correct'); });
      card.classList.add('is-revealed');
      label.textContent = 'הכרטיסייה אחרי ✔';
      text.textContent = p.fixed;
    }
  }

  PRINCIPLES.forEach((p, i) => {
    const tab = el('button', '', `${i + 1}. ${p.tab}`);
    tab.type = 'button';
    tab.id = `ptab-${i}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', 'principle-panel');
    tab.addEventListener('click', () => render(i));
    tab.addEventListener('keydown', event => {
      /* Arrow keys move between tabs (RTL: left = next) */
      const step = event.key === 'ArrowLeft' ? 1 : event.key === 'ArrowRight' ? -1 : 0;
      if (!step) return;
      const next = (i + step + PRINCIPLES.length) % PRINCIPLES.length;
      render(next);
      tabs.children[next].focus();
    });
    tabs.appendChild(tab);
  });
  solved.forEach(i => tabs.children[i].classList.add('is-done'));
  if (solved.size === PRINCIPLES.length) Progress.markDone('principles');
  render(currentTab);
}

/* ---------- Stage 3: card diagnosis ---------- */
function setupDiagnosis() {
  const chart = document.getElementById('dx-chart');
  const saved = UnitState.get('dx', {});
  /* answers[i] = { h: said "healthy", p: problem chosen } ; { s: 1 } = chose "needs treatment", problem not picked yet */
  let answers = Array.isArray(saved.answers) ? saved.answers.slice(0, DIAGNOSIS_CARDS.length) : [];
  let current = Number.isInteger(saved.current) ? Math.min(Math.max(saved.current, 0), DIAGNOSIS_CARDS.length) : 0;
  if (current > answers.length) current = answers.length;

  const isRight = (card, answer) => card.healthy ? answer.h === true : (answer.h === false && answer.p === card.problem);
  const correctCount = () => answers.filter((a, i) => a && 'h' in a && isRight(DIAGNOSIS_CARDS[i], a)).length;
  function persist() { UnitState.set('dx', { current, answers }); }

  function header() {
    const head = el('div', 'dx-chart-head');
    head.appendChild(el('span', '', current < DIAGNOSIS_CARDS.length ? `כרטיסייה ${current + 1} מתוך ${DIAGNOSIS_CARDS.length}` : 'סיכום האבחון'));
    const dots = el('span', 'dx-dots');
    dots.setAttribute('aria-hidden', 'true');
    DIAGNOSIS_CARDS.forEach((_, i) => dots.appendChild(el('i', i < current ? 'is-done' : i === current ? 'is-current' : '')));
    head.appendChild(dots);
    return head;
  }

  function render(silent = false) {
    chart.innerHTML = '';
    chart.appendChild(header());
    const body = el('div', 'dx-body');
    chart.appendChild(body);

    if (current >= DIAGNOSIS_CARDS.length) {
      const done = el('div', 'dx-done');
      done.appendChild(el('h3', 'mb-2', `אבחנות נכונות: ${correctCount()} מתוך ${DIAGNOSIS_CARDS.length}`));
      done.appendChild(el('p', 'muted', 'כדאי לשים לב לדפוס: הבעיות הכי נפוצות הן כרטיסייה עמוסה ושאלה כללית מדי.'));
      const again = el('button', 'btn btn-line', 'לאבחן שוב');
      again.type = 'button';
      again.addEventListener('click', () => { current = 0; answers = []; persist(); render(); });
      done.appendChild(again);
      body.appendChild(done);
      Progress.markDone('diagnosis');
      Companion.say('diagnosis', COMPANION.dxDone(correctCount(), DIAGNOSIS_CARDS.length));
      return;
    }

    const card = DIAGNOSIS_CARDS[current];
    const note = el('div', 'note tilt-b');
    note.append(el('span', 'note-label', 'שאלה'), el('span', 'note-text', card.question), el('span', 'small-note', `בגב: ${card.answer}`));
    body.appendChild(note);

    const step1 = el('div');
    step1.appendChild(el('p', 'dx-step-title', 'מה האבחנה שלך?'));
    const choices = el('div', 'dx-choices');
    step1.appendChild(choices);
    body.appendChild(step1);

    const verdictArea = el('div');
    body.appendChild(verdictArea);

    function reveal(learnerSaysHealthy, chosenProblem, restoring = false) {
      choices.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const answer = learnerSaysHealthy ? { h: true } : { h: false, p: chosenProblem };
      const wasRight = isRight(card, answer);
      if (!restoring) { answers[current] = answer; persist(); }
      Companion.say('diagnosis', wasRight ? COMPANION.dxRight : COMPANION.dxWrong, wasRight ? 'happy' : 'think');

      /* colour follows the learner's diagnosis (right = green), not the card's health */
      const result = el('div', `dx-result reveal ${wasRight ? 'is-ok' : 'is-bad'}`);
      result.appendChild(el('strong', '', `${wasRight ? '✔' : '✗'} האבחנה: ${card.verdict}`));
      let lead = '';
      if (wasRight) lead = 'צדקת. ';
      else if (!card.healthy && !learnerSaysHealthy) lead = 'נכון שהיא צריכה טיפול, אבל הבעיה העיקרית אחרת. ';
      else lead = 'לא בדיוק. ';
      result.appendChild(el('span', '', lead + card.explain));
      verdictArea.appendChild(result);

      if (!card.healthy) {
        const fixed = el('div', 'note is-revealed dx-fixed reveal tilt-c');
        fixed.append(el('span', 'note-label', 'אחרי הטיפול'), el('span', 'note-text', card.fixedQuestion), el('span', '', `תשובה: ${card.fixedAnswer}`));
        verdictArea.appendChild(fixed);
      }
      const next = el('button', 'btn btn-navy mt-3', current === DIAGNOSIS_CARDS.length - 1 ? 'לסיכום האבחון' : 'לכרטיסייה הבאה ←');
      next.type = 'button';
      next.addEventListener('click', () => {
        current++;
        persist();
        render();
        /* bring the new card into view (it can be above a short window, e.g. inside Moodle) */
        chart.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        chart.querySelector('button')?.focus({ preventScroll: true });
      });
      verdictArea.appendChild(next);
      if (!restoring) next.focus();
    }

    function askProblem(restoring = false) {
      choices.querySelectorAll('button').forEach(b => { b.disabled = true; });
      if (!restoring) { answers[current] = { s: 1 }; persist(); }
      const step2 = el('div', 'reveal');
      step2.appendChild(el('p', 'dx-step-title', 'מה הבעיה העיקרית?'));
      const problemChoices = el('div', 'dx-choices');
      Object.entries(PROBLEMS).forEach(([key, text]) => {
        const chip = el('button', 'chip', text);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          chip.classList.add('is-selected');
          problemChoices.querySelectorAll('button').forEach(b => { b.disabled = true; });
          reveal(false, key);
        });
        problemChoices.appendChild(chip);
      });
      step2.appendChild(problemChoices);
      verdictArea.before(step2);
      if (!restoring) problemChoices.querySelector('button').focus();
      return problemChoices;
    }

    const healthy = el('button', 'chip', '✔ בריאה, מוכנה ללמידה');
    healthy.type = 'button';
    healthy.addEventListener('click', () => { healthy.classList.add('is-selected'); reveal(true); });
    const sick = el('button', 'chip', '✗ צריכה טיפול');
    sick.type = 'button';
    sick.addEventListener('click', () => { sick.classList.add('is-selected'); askProblem(); });
    choices.append(healthy, sick);

    /* put back an answer saved for this card */
    const answer = answers[current];
    if (silent && answer) {
      if (answer.h === true) { healthy.classList.add('is-selected'); reveal(true, undefined, true); }
      else {
        sick.classList.add('is-selected');
        const problemChoices = askProblem(true);
        const keys = Object.keys(PROBLEMS);
        if (answer.h === false && keys.includes(answer.p)) {
          problemChoices.children[keys.indexOf(answer.p)].classList.add('is-selected');
          problemChoices.querySelectorAll('button').forEach(b => { b.disabled = true; });
          reveal(false, answer.p, true);
        }
      }
    }
  }

  render(true);
}

/* ---------- Stage 4: animated demo ---------- */
function setupDemo() {
  const savedStep = UnitState.get('demo', 0);
  let step = Number.isInteger(savedStep) && savedStep >= 0 && savedStep < DEMO_STEPS.length ? savedStep : 0;
  let typingTimer = null;
  const summary = document.getElementById('demo-summary');
  const card = document.getElementById('demo-card');
  const question = document.getElementById('demo-question');
  const caption = document.getElementById('demo-caption');
  const track = document.querySelectorAll('#demo-track li');
  const prev = document.getElementById('demo-prev');
  const next = document.getElementById('demo-next');

  function typeQuestion() {
    clearInterval(typingTimer);
    if (prefersReducedMotion()) { question.textContent = DEMO_QUESTION; return; }
    let i = 0;
    question.textContent = '';
    question.classList.add('typed');
    typingTimer = setInterval(() => {
      i++;
      question.textContent = DEMO_QUESTION.slice(0, i);
      if (i >= DEMO_QUESTION.length) { clearInterval(typingTimer); question.classList.remove('typed'); }
    }, 28);
  }

  function render() {
    UnitState.set('demo', step);
    summary.className = `demo-summary step-${step}`;
    caption.textContent = `${step + 1}/${DEMO_STEPS.length} · ${DEMO_STEPS[step].caption}`;
    track.forEach((li, i) => {
      li.classList.toggle('is-past', i < step);
      if (i === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    card.classList.toggle('is-on', step >= 2);
    card.classList.remove('is-flipped');
    if (step < 2) { clearInterval(typingTimer); question.textContent = '...'; question.classList.remove('typed'); }
    if (step === 2) typeQuestion();
    if (step === 3) {
      clearInterval(typingTimer);
      question.textContent = DEMO_QUESTION;
      question.classList.remove('typed');
      setTimeout(() => card.classList.add('is-flipped'), prefersReducedMotion() ? 0 : 450);
      Progress.markDone('demo');
      Companion.say('demo', COMPANION.demoDone);
    }
    prev.disabled = step === 0;
    next.textContent = step === DEMO_STEPS.length - 1 ? 'לצפות שוב ↺' : 'הבא ←';
  }

  /* After the last step the finished card can be flipped (mouse or keyboard) */
  card.setAttribute('role', 'button');
  card.setAttribute('tabindex', '0');
  card.setAttribute('aria-label', 'הכרטיסייה שנבנתה. לחיצה הופכת אותה');
  const flip = () => { if (step === 3) card.classList.toggle('is-flipped'); };
  card.addEventListener('click', flip);
  card.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); flip(); }
  });
  prev.addEventListener('click', () => { if (step > 0) { step--; render(); } });
  next.addEventListener('click', () => { step = step === DEMO_STEPS.length - 1 ? 0 : step + 1; render(); });
  render();
}
