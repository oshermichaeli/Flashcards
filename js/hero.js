/* ==========================================================================
   hero.js – the tear-off pad. The top sheet can be dragged to the right
   (torn off from the left edge, like a real pad) or torn with the button /
   keyboard. The sheet underneath is revealed in dark blue.
   ========================================================================== */

function setupPad() {
  const pad = document.getElementById('pad');
  const status = document.getElementById('pad-status');
  const tearButton = document.getElementById('pad-tear');
  let sheets = [];

  function buildSheet(data, index) {
    const sheet = el('div', `pad-sheet ${data.type === 'cover' ? 'is-cover' : 'is-card'}`);
    sheet.style.zIndex = String(20 - index);
    sheet.style.transform = `translateY(${index * 4}px) scale(${1 - index * 0.012})`;
    sheet.setAttribute('aria-hidden', index === 0 ? 'false' : 'true');
    sheet.appendChild(el('span', 'perforation'));
    sheet.appendChild(el('span', 'sheet-label', data.label));
    sheet.appendChild(el('span', 'sheet-text', data.text));
    if (data.type === 'cover') {
      const lines = el('span', 'summary-lines');
      for (let i = 0; i < 7; i++) lines.appendChild(el('span'));
      sheet.appendChild(lines);
    } else {
      sheet.appendChild(el('span', 'sheet-answer', `התשובה בגב: ${data.answer}`));
    }
    return sheet;
  }

  function build() {
    pad.querySelectorAll('.pad-sheet').forEach(s => s.remove());
    sheets = PAD_SHEETS.map(buildSheet);
    sheets.forEach(s => pad.appendChild(s));
    markTop();
    tearButton.textContent = 'לתלוש דף';
  }

  function markTop() {
    const top = sheets.find(s => !s.classList.contains('is-torn'));
    sheets.forEach(s => s.classList.remove('is-top'));
    if (top) {
      top.classList.add('is-top');
      top.setAttribute('aria-hidden', 'false');
      top.style.transform = 'none';
    }
    return top;
  }

  /* The team behind the counter hops when a page is torn */
  const team = document.getElementById('hero-team');
  function cheer() {
    if (!team || prefersReducedMotion()) return;
    team.classList.remove('is-cheer');
    void team.offsetWidth;            /* restart the animation */
    team.classList.add('is-cheer');
  }

  function tear() {
    const top = markTop();
    const remaining = sheets.filter(s => !s.classList.contains('is-torn'));
    if (!top || remaining.length <= 1) {
      build();
      status.textContent = 'הפנקס חזר להתחלה.';
      return;
    }
    top.style.transform = '';
    top.classList.add('is-torn');
    cheer();
    top.setAttribute('aria-hidden', 'true');
    const next = markTop();
    const nextData = PAD_SHEETS[sheets.indexOf(next)];
    status.textContent = `נחשפה ${nextData.label}: ${nextData.text}`;
    if (sheets.filter(s => !s.classList.contains('is-torn')).length === 1) {
      tearButton.textContent = 'להתחיל מחדש';
    }
  }

  /* Drag to the right to tear (pointer events: mouse, touch and pen) */
  let startX = 0;
  let dragging = null;
  pad.addEventListener('pointerdown', event => {
    const top = event.target.closest('.pad-sheet.is-top');
    if (!top || sheets.filter(s => !s.classList.contains('is-torn')).length <= 1) return;
    dragging = top;
    startX = event.clientX;
    top.classList.add('is-dragging');
    top.setPointerCapture(event.pointerId);
  });
  pad.addEventListener('pointermove', event => {
    if (!dragging) return;
    const dx = Math.max(0, event.clientX - startX);
    dragging.style.transform = `translateX(${dx}px) rotate(${Math.min(dx / 12, 18)}deg)`;
  });
  function endDrag(event) {
    if (!dragging) return;
    const dx = event.clientX - startX;
    dragging.classList.remove('is-dragging');
    const sheet = dragging;
    dragging = null;
    if (dx > 90) tear();
    else sheet.style.transform = 'none';
  }
  pad.addEventListener('pointerup', endDrag);
  pad.addEventListener('pointercancel', endDrag);

  tearButton.addEventListener('click', tear);
  build();
}
