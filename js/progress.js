/* ==========================================================================
   progress.js – learning-based progress: a stage is "done" when its activity
   was completed, not when it was scrolled past. Also highlights the stage
   currently on screen. Nothing is locked; learners can jump anywhere.
   ========================================================================== */

const Progress = (() => {
  const STAGES = ['why', 'principles', 'diagnosis', 'demo', 'studio', 'quiz'];
  const done = new Set();

  function markDone(stage, fromStorage = false) {
    if (done.has(stage)) return;
    done.add(stage);
    if (!fromStorage) UnitState.set('done', [...done]);
    const link = document.querySelector(`.stage-link[data-stage="${stage}"]`);
    if (link) {
      link.classList.add('is-done');
      link.querySelector('.dot').textContent = '✓';
      link.setAttribute('aria-label', `${link.textContent.replace('✓', '').trim()} (הושלם)`);
    }
    const track = document.getElementById('unit-progress');
    document.getElementById('unit-progress-fill').style.width = `${(done.size / STAGES.length) * 100}%`;
    track.setAttribute('aria-valuenow', String(done.size));
    track.setAttribute('aria-valuetext', `${done.size} מתוך ${STAGES.length} שלבים הושלמו`);
  }

  function watchCurrentStage() {
    const links = document.querySelectorAll('.stage-link');
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const stage = entry.target.dataset.stageSection;
        UnitState.setLocation(stage);
        links.forEach(link => {
          const isCurrent = link.dataset.stage === stage;
          if (isCurrent) {
            link.setAttribute('aria-current', 'step');
            const nav = link.closest('.stage-nav');
            if (nav.scrollWidth > nav.clientWidth) {
              /* scroll only the bar sideways, never the page */
              const target = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
              nav.scrollTo({ left: target, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
            }
          } else {
            link.removeAttribute('aria-current');
          }
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('[data-stage-section]').forEach(section => observer.observe(section));
  }

  /* Restore progress from the saved state (LMS or this browser) */
  function restore() {
    const saved = UnitState.get('done', []);
    if (Array.isArray(saved)) saved.filter(stage => STAGES.includes(stage)).forEach(stage => markDone(stage, true));
  }

  function isDone(stage) { return done.has(stage); }

  /* On narrow screens the stage bar scrolls sideways: fade the edge that
     has more stages hidden behind it, so learners see there is more. */
  function watchNavOverflow() {
    const nav = document.getElementById('stage-nav');
    const wrap = nav.closest('.stage-nav-wrap');
    const update = () => {
      const max = nav.scrollWidth - nav.clientWidth;
      const pos = Math.abs(nav.scrollLeft);   /* RTL: scrollLeft is 0 or negative */
      wrap.classList.toggle('fade-start', max > 2 && pos > 2);
      wrap.classList.toggle('fade-end', max > 2 && pos < max - 2);
    };
    nav.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  return { markDone, isDone, watchCurrentStage, restore, watchNavOverflow, STAGES };
})();

/* Small shared helpers */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
