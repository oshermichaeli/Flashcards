/* ==========================================================================
   companion.js – the stage host stays with the learner in the corner of the
   screen and reacts to what they do. It repeats feedback that is already on
   the page, so its bubble is not a live region (no double announcements).
   ========================================================================== */

const Companion = (() => {
  let dock, face, img, bubble, nameEl, textEl;
  let currentHost = null;
  let hideTimer = null;
  let inHero = true;
  let muted = false;   /* quiet while saved progress is being put back on screen */

  const pick = list => Array.isArray(list) ? list[Math.floor(Math.random() * list.length)] : list;

  function setHost(hostId) {
    if (!dock || hostId === currentHost) return;
    currentHost = hostId;
    const host = HOSTS[hostId];
    img.src = host.img;
    face.setAttribute('aria-label', `${host.name}: להציג את ההודעה האחרונה`);
    nameEl.textContent = host.name;
    textEl.textContent = '';
    hideBubble();
    face.classList.remove('is-swap');
    void face.offsetWidth;
    face.classList.add('is-swap');
  }

  /* Feedback and other speech bubbles come first: if the bubble would cover one,
     the companion only reacts with its face (tap it to read the message). */
  const PROTECTED = '.feedback:not(:empty), .hint:not(:empty), .dx-result, .host-say, .guide-say, .lms-result, .score-ring, .score-breakdown, .takeaway > *, #quiz-summary p';
  const overlaps = (a, b) => !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
  function coversContent() {
    const box = bubble.getBoundingClientRect();
    return [...document.querySelectorAll(PROTECTED)].some(node => {
      const r = node.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < innerHeight && overlaps(box, r);
    });
  }

  function showBubble(ms, force = false) {
    if (!textEl.textContent) return;
    bubble.hidden = false;
    if (!force && coversContent()) { bubble.hidden = true; return; }
    face.setAttribute('aria-expanded', 'true');
    clearTimeout(hideTimer);
    if (ms) hideTimer = setTimeout(hideBubble, ms);
  }

  function hideBubble() {
    bubble.hidden = true;
    face.setAttribute('aria-expanded', 'false');
  }

  /* stage: whose turn it is; message: text or list to pick from; mood: happy | think */
  function say(stage, message, mood = 'happy') {
    if (muted) return;
    if (!dock) return;
    setHost(STAGE_HOST[stage]);
    textEl.textContent = pick(message);
    face.dataset.mood = mood;
    face.classList.remove('is-react');
    void face.offsetWidth;
    if (!prefersReducedMotion()) face.classList.add('is-react');
    if (!inHero) dock.hidden = false;
    /* longer messages stay a little longer */
    showBubble(Math.min(3000 + textEl.textContent.length * 35, 6000));
  }

  function setup() {
    dock = document.getElementById('companion');
    face = document.getElementById('companion-face');
    img = document.getElementById('companion-img');
    bubble = document.getElementById('companion-say');
    nameEl = document.getElementById('companion-name');
    textEl = document.getElementById('companion-text');

    face.addEventListener('click', () => (bubble.hidden ? showBubble(0, true) : hideBubble()));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hideBubble(); });
    /* the bubble is a short reaction: once the learner scrolls on, it gets out of the way */
    let shownAt = 0;
    new MutationObserver(() => { if (!bubble.hidden) shownAt = Date.now(); }).observe(bubble, { attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('scroll', () => { if (!bubble.hidden && Date.now() - shownAt > 600) hideBubble(); }, { passive: true });

    /* the host follows the stage on screen */
    const stageObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) setHost(STAGE_HOST[entry.target.dataset.stageSection]); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('[data-stage-section]').forEach(s => stageObserver.observe(s));

    /* the whole team is already in the hero, so the dock waits until it is left */
    new IntersectionObserver(([entry]) => {
      inHero = entry.isIntersecting;
      dock.hidden = inHero;
    }, { threshold: 0.25 }).observe(document.getElementById('top'));
  }

  function mute(value) { muted = value; }

  return { setup, say, mute };
})();
