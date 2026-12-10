/* ==========================================================================
   main.js – entry point.
   ========================================================================== */

function setupLms() {
  const greet = document.getElementById('hero-greet');
  const note = document.getElementById('lms-note');
  if (ScormBridge.init()) {
    const name = ScormBridge.getLearnerFirstName();
    greet.textContent = name ? `שלום ${name}, טוב שבאת.` : 'שלום, טוב שבאת.';
    if (ScormBridge.isReview()) {
      note.hidden = false;
      note.textContent = 'מצב צפייה: זה ניסיון שכבר הושלם, ולכן התשובות לא יישמרו. כדי לענות מחדש, אפשר להתחיל ניסיון חדש ב-Moodle.';
    }
  } else {
    greet.textContent = 'שלום, טוב שבאת.';
    note.hidden = false;
    note.textContent = 'מצב תרגול: היחידה נפתחה מחוץ ל-Moodle, ולכן הציון לא יישמר במערכת. ההתקדמות נשמרת בדפדפן הזה.';
  }
}

/* Return visit: "we saved your progress, continue from stage X?" (client request, option B) */
function setupResume(hadProgress, savedLocation) {
  const banner = document.getElementById('resume-banner');
  if (!hadProgress) return;
  const stages = Progress.STAGES;
  const stage = stages.includes(savedLocation) ? savedLocation : (stages.find(s => !Progress.isDone(s)) || 'quiz');
  const link = document.querySelector(`.stage-link[data-stage="${stage}"]`);
  const name = link.textContent.replace('✓', '').replace(/^\d+/, '').trim();
  document.getElementById('resume-text').textContent = `שמרנו את ההתקדמות. להמשיך משלב "${name}"?`;
  banner.hidden = false;
  document.getElementById('resume-go').addEventListener('click', () => {
    banner.hidden = true;
    const section = document.getElementById(stage);
    section.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    const heading = section.querySelector('h2');
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  });
  document.getElementById('resume-close').addEventListener('click', () => {
    banner.hidden = true;
    document.querySelector('.hero .btn-light')?.focus();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  setupLms();
  UnitState.load();     /* after the LMS connection: decides where progress is kept */
  const hadProgress = UnitState.hasProgress();
  const savedLocation = UnitState.location();
  Companion.mute(true); /* putting saved answers back should not trigger reactions */
  Progress.restore();   /* first, so later markDone calls keep earlier progress */
  setupPad();
  setupWhy();
  setupPrinciples();
  setupDiagnosis();
  setupDemo();
  setupStudio();
  setupQuiz();
  Companion.mute(false);
  UnitState.settle();
  setupResume(hadProgress, savedLocation);
  Progress.watchCurrentStage();
  Progress.watchNavOverflow();
  Companion.setup();
});
