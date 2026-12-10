/* ==========================================================================
   scorm.js – our SCORM 1.2 layer, built on the pipwerks wrapper
   (lib/pipwerks/SCORM_API_wrapper.js, used unchanged).
   The rest of the code only calls ScormBridge.*, so the unit works the same
   inside Moodle and when opened directly (GitHub Pages, local file).

   Session order: init (once) -> get/set -> save -> quit (once).
   pipwerks already sets lesson_status = incomplete on a first visit (init)
   and a fitting cmi.core.exit on quit, so we do not repeat that here.
   ========================================================================== */

const ScormBridge = (() => {
  const scorm = pipwerks.SCORM;
  scorm.version = '1.2';            /* only look for the SCORM 1.2 API */

  let connected = false;
  let reviewMode = false;           /* Moodle "review" of a finished attempt: nothing is saved */
  let finished = false;             /* guards against a second quit */
  let saveFailed = false;
  const startedAt = Date.now();

  function init() {
    try {
      connected = scorm.init();
    } catch (error) {
      console.warn('SCORM init failed:', error);
      connected = false;
    }
    if (connected) reviewMode = scorm.get('cmi.core.lesson_mode') === 'review';
    if (reviewMode) scorm.handleExitMode = false;   /* review writes nothing, not even cmi.core.exit */
    return connected;
  }

  function isConnected() { return connected; }
  function isReview() { return reviewMode; }
  function hasSaveFailed() { return saveFailed; }

  function get(key) {
    return connected ? scorm.get(key) : '';
  }

  /* A rejected set returns false and throws nothing, so we check every one */
  function set(key, value) {
    if (!connected || reviewMode) return false;
    const ok = scorm.set(key, String(value));
    if (!ok) {
      saveFailed = true;
      console.warn(`SCORM rejected ${key} = ${value}`);
    }
    return ok;
  }

  function save() {
    if (!connected || reviewMode) return false;
    const ok = scorm.save();
    if (!ok) saveFailed = true;
    return ok;
  }

  /* Moodle sends "Last, First". We greet by the first name only, and fall back to a
     greeting without a name whenever the value does not look like a real name. */
  function cleanFirstName(raw) {
    if (typeof raw !== 'string') return '';
    const value = raw.replace(/\s+/g, ' ').trim();
    if (!value || /^(undefined|null|unknown|n\/a)$/i.test(value)) return '';
    if (/[<>{}@\\]|^\d+$/.test(value)) return '';
    let first;
    if (value.includes(',')) {
      const [last, rest] = value.split(',');
      first = (rest || '').trim();   /* no first name after the comma -> no name */
    } else {
      first = value.split(' ')[0];
    }
    first = first.split(' ')[0];
    if (!first || first.length > 30 || /\d/.test(first)) return '';
    return first;
  }

  function getLearnerFirstName() {
    return cleanFirstName(get('cmi.core.student_name'));
  }

  /* ---------- saved progress (suspend_data + lesson_location) ---------- */
  function getSuspendData() {
    return connected ? scorm.get('cmi.suspend_data') : '';
  }

  function getLocation() {
    return connected ? scorm.get('cmi.core.lesson_location') : '';
  }

  /* Writes the state and commits. Not in review mode. Returns false when the LMS refuses. */
  function saveState(json, location) {
    if (!connected || reviewMode || finished) return false;
    let ok = set('cmi.suspend_data', json);
    if (location) ok = set('cmi.core.lesson_location', location) && ok;
    return save() && ok;
  }

  /* Last chance to save before the session closes */
  const beforeQuit = [];
  function onBeforeQuit(fn) { beforeQuit.push(fn); }

  const pad = (n, size = 2) => String(n).padStart(size, '0');

  function clockTime() {
    const now = new Date();
    return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }

  /* SCORM 1.2 timespan: HHHH:MM:SS */
  function sessionTime() {
    const total = Math.round((Date.now() - startedAt) / 1000);
    return `${pad(Math.floor(total / 3600), 4)}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
  }

  /* New interactions go at _count, so earlier ones in the same attempt are never overwritten */
  function recordInteraction({ id, type, response, correctPattern, result }) {
    if (!connected || reviewMode) return false;
    const n = parseInt(scorm.get('cmi.interactions._count'), 10) || 0;
    const prefix = `cmi.interactions.${n}`;
    let ok = set(`${prefix}.id`, id);
    ok = set(`${prefix}.type`, type) && ok;
    ok = set(`${prefix}.student_response`, String(response).slice(0, 255)) && ok;
    ok = set(`${prefix}.correct_responses.0.pattern`, correctPattern) && ok;
    ok = set(`${prefix}.result`, result) && ok;
    ok = set(`${prefix}.weighting`, 1) && ok;
    ok = set(`${prefix}.time`, clockTime()) && ok;
    return ok;
  }

  /* Score as a plain number (80, not "80%"), status from the closed list.
     A retry inside the same attempt can only raise the score: a learner who passed
     and practises again keeps "passed". Returns { saved, keptScore }. */
  function finish(scorePercent, passed) {
    if (!connected || reviewMode) return { saved: false, keptScore: null };
    const previous = parseFloat(scorm.get('cmi.core.score.raw'));
    const current = Math.round(scorePercent);
    const keep = !Number.isNaN(previous) && previous > current;
    const best = keep ? previous : current;
    let ok = set('cmi.core.score.min', 0);
    ok = set('cmi.core.score.max', 100) && ok;
    ok = set('cmi.core.score.raw', best) && ok;
    ok = set('cmi.core.lesson_status', keep ? (best >= 70 ? 'passed' : 'failed') : (passed ? 'passed' : 'failed')) && ok;
    return { saved: save() && ok, keptScore: keep ? best : null };
  }

  function quit() {
    if (!connected || finished) return;
    beforeQuit.forEach(fn => { try { fn(); } catch (error) { console.warn(error); } });
    finished = true;
    if (!reviewMode) set('cmi.core.session_time', sessionTime());
    scorm.quit();                   /* pipwerks saves, sets cmi.core.exit and closes */
  }

  /* pagehide also fires on phones, where beforeunload often does not */
  window.addEventListener('pagehide', quit);
  window.addEventListener('beforeunload', quit);

  return { init, isConnected, isReview, hasSaveFailed, getLearnerFirstName, cleanFirstName, recordInteraction, finish,
    getSuspendData, getLocation, saveState, onBeforeQuit };
})();
