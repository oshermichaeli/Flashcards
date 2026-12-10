/* ==========================================================================
   state.js – auto-save and resume (client request, stage 4).
   One state object for the whole unit. Inside the LMS it lives in
   cmi.suspend_data (+ cmi.core.lesson_location for "where they stopped");
   outside the LMS it lives in localStorage, on the same device and browser.
   Inside the LMS the browser copy is NOT read, so a new Moodle attempt starts clean.
   See SCORM_SPEC.md, section 5א.
   ========================================================================== */

const UnitState = (() => {
  const LOCAL_KEY = 'revive-summaries-state-v1';
  const LMS_LIMIT = 4000;          /* SCORM 1.2 allows 4096; keep a little room */
  const DELAY = 800;               /* wait for a pause before saving */

  let data = {};
  let useLms = false;
  let readOnly = false;
  let timer = null;
  let location = '';
  let dirty = false;               /* only write when something changed (another tab may hold newer progress) */

  function parse(raw) {
    if (!raw || typeof raw !== 'string') return {};
    try {
      const value = JSON.parse(raw);
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (error) {
      console.warn('Saved progress could not be read, starting fresh.');
      return {};
    }
  }

  /* Call once, after ScormBridge.init() */
  function load() {
    useLms = ScormBridge.isConnected();
    readOnly = ScormBridge.isReview();
    if (useLms) {
      data = parse(ScormBridge.getSuspendData());
      location = ScormBridge.getLocation() || '';
    } else {
      try { data = parse(localStorage.getItem(LOCAL_KEY)); } catch (error) { data = {}; }
      location = data.loc || '';
    }
    ScormBridge.onBeforeQuit(flush);
    /* outside the LMS, also save when the tab is hidden or closed */
    window.addEventListener('pagehide', () => { if (!useLms) flush(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  }

  function get(key, fallback) {
    return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : fallback;
  }

  function set(key, value) {
    if (JSON.stringify(data[key]) === JSON.stringify(value)) return;   /* nothing changed */
    data[key] = value;
    schedule();
  }

  function setLocation(stage) {
    if (!stage || stage === location) return;
    location = stage;
    schedule();
  }

  function schedule() {
    if (readOnly) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(flush, DELAY);
  }

  /* The deck is the learner's own tool, not part of the assessment:
     if the state is too big for the LMS, the deck stays in the browser only. */
  function lmsPayload() {
    let json = JSON.stringify(data);
    if (json.length > LMS_LIMIT && data.deck) {
      const { deck, ...rest } = data;
      json = JSON.stringify({ ...rest, deckLocalOnly: true });
    }
    return json.length > LMS_LIMIT ? null : json;
  }

  function flush() {
    clearTimeout(timer);
    if (readOnly || !dirty) return;
    dirty = false;
    if (useLms) {
      const json = lmsPayload();
      if (json) ScormBridge.saveState(json, location || 'top');
      else console.warn('Progress is too large for the LMS and was not saved there.');
    } else {
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify({ ...data, loc: location })); } catch (error) { /* storage blocked */ }
    }
  }

  /* After the page is set up: the defaults written while drawing the page are not progress */
  function settle() {
    clearTimeout(timer);
    dirty = false;
  }

  /* Anything worth offering to continue? (checked on the state as loaded) */
  function hasProgress() {
    const d = data;
    const filled = v => typeof v === 'string' && v.trim() !== '';
    return Boolean(
      (Array.isArray(d.done) && d.done.length) ||
      d.why ||
      (d.principles && ((d.principles.solved || []).length || Object.keys(d.principles.wrong || {}).length)) ||
      (d.dx && Array.isArray(d.dx.answers) && d.dx.answers.length) ||
      d.demo > 0 ||
      (d.draft && (filled(d.draft.q) || filled(d.draft.a) || filled(d.draft.s))) ||
      (d.quiz && (d.quiz.submitted || Object.keys(d.quiz.answers || {}).length))
    );
  }

  return { load, get, set, setLocation, flush, settle, hasProgress, location: () => location, inLms: () => useLms };
})();
