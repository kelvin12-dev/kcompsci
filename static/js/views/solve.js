import {
  api,
  escHtml,
  formatMarkdownMath,
  goBack,
  navigate,
  openImageLightbox,
  refreshBootstrap,
  renderMathIn,
  resolveScanUrl,
  toast,
  trackLabel,
  wireCodeCopyButtons,
} from '../app.js';
import { copyImageUrlScreenshot } from '../screenshot_copy.js';

let solveTimer = null;
let fsKeyHandler = null;

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export async function renderSolveView(container, params = {}) {
  if (solveTimer) clearInterval(solveTimer);
  if (fsKeyHandler) { document.removeEventListener('keydown', fsKeyHandler); fsKeyHandler = null; }

  const qid = params.questionId;
  if (!qid) { navigate('today'); return; }
  const q = await api(`/api/questions/${encodeURIComponent(qid)}`);
  const scanList = q.full_scan_images || q.crop_images || [];
  const msImgs = q.solution_images || [];
  const maxMarks = Number(q.marks || 8);

  let viewMode = scanList.length ? 'image' : 'text';
  let spoilerSafe = params.sourceMode === 'daily';
  let spoilerRevealed = !spoilerSafe;
  let solOpen = false;
  let solTab = msImgs.length ? 'scan' : 'text';
  let elapsedSec = 0;
  let paused = false;

  solveTimer = setInterval(() => {
    if (!paused) {
      elapsedSec += 1;
      const el = container.querySelector('#solve-timer');
      if (el) el.textContent = fmtClock(elapsedSec);
    }
  }, 1000);

  const renderBadgeRow = () => {
    const ch = q.chapter_info;
    return `
      <span class="badge blue">${escHtml(q.paper || trackLabel(q.track))}</span>
      ${q.is_extended_response ? '<span class="badge ext-badge">★ Extended Response (LoR)</span>' : ''}
      ${spoilerRevealed ? `
        <span class="badge">${escHtml(q.spec_code || '')} · ${escHtml(q.module || '')}</span>
        ${ch ? `<span class="badge">Ch ${ch.chapter_num}: ${escHtml(ch.title)}</span>` : ''}
      ` : `<button class="btn-ghost btn-sm" id="reveal-spoilers-btn">Reveal Topic &amp; Spec</button>`}
      <span class="badge">${maxMarks} marks · ~${q.est_minutes || 8}m</span>
    `;
  };

  container.innerHTML = `
    <div id="fs-floating-bar" class="fs-floating-bar">
      <span style="font-weight:600;">${escHtml(q.title)}</span>
      <div class="flex gap-2 items-center">
        <span class="badge" id="fs-timer">${fmtClock(elapsedSec)}</span>
        <button class="btn btn-sm" id="fs-exit-btn">Exit Full Screen (Esc / F)</button>
      </div>
    </div>

    <div class="flex items-center justify-between wrap gap-2 mb-2">
      <div class="flex items-center gap-2 wrap" id="solve-badges-wrap">
        <button class="btn btn-sm" id="solve-back-btn">← Back</button>
        ${renderBadgeRow()}
      </div>
      <div class="flex items-center gap-2 wrap">
        ${scanList.length ? `<button class="btn btn-sm" id="toggle-render-btn">${viewMode === 'image' ? 'Extracted Text' : 'Original Scan'}</button>` : ''}
        ${scanList.length ? `<button class="btn btn-sm" id="copy-png-btn">Copy PNG</button>` : ''}
        <span class="badge" id="solve-timer">00:00</span>
        <button class="btn btn-sm" id="pause-timer-btn">Pause</button>
        <button class="btn-primary btn-sm" id="fullscreen-q-btn">⛶ Full Screen</button>
      </div>
    </div>

    <div class="card mb-2" id="solve-question-card">
      <div class="flex items-center justify-between wrap gap-2 mb-2">
        <div style="font-weight:700;font-size:16px;">${escHtml(q.title)}</div>
        <div class="flex gap-2 items-center">
          <button class="btn-ghost btn-sm" id="toggle-spoiler-btn">${spoilerSafe ? 'Spoiler-Safe: ON' : 'Spoiler-Safe: OFF'}</button>
          ${q.crop_meta?.pdf_rel ? `<a class="btn-ghost btn-sm" href="/api/source-pdf?rel=${encodeURIComponent(q.crop_meta.pdf_rel)}" target="_blank" rel="noopener">Source PDF ↗</a>` : ''}
        </div>
      </div>
      <div id="question-display-wrap"></div>
    </div>

    <div class="card mb-2" id="plumi-scratch-card">
      <div class="flex items-center justify-between wrap gap-2">
        <div>
          <div style="font-weight:650;">✎ Notebook Answer Draft <span class="muted" style="font-weight:400;font-size:12px;">(typed working before revealing MS — auto-saved)</span></div>
        </div>
        <button type="button" class="btn-ghost btn-sm" id="toggle-scratch-btn">Show Draft Box</button>
      </div>
      <div id="plumi-scratch-body" class="mt-2 hidden">
        <textarea id="plumi-scratch-inp" class="plumi-scratch-textarea" placeholder="Draft your key bullet points, pseudocode, SQL, or trace table steps here before revealing the official OCR mark scheme..."></textarea>
        <div class="flex justify-between items-center mt-1 muted" style="font-size:11.5px;">
          <span id="plumi-scratch-meta">0 words</span>
          <button type="button" class="btn-ghost btn-sm" id="plumi-scratch-clr" style="font-size:11px;padding:1px 7px;">Clear Draft</button>
        </div>
      </div>
    </div>

    <div class="card mb-2">
      <div class="flex items-center justify-between wrap gap-2">
        <div>
          <div style="font-weight:650;">Official OCR Mark Scheme</div>
          <div class="muted" style="font-size:12px;">Shortcuts: S solution · F full screen</div>
        </div>
        <button class="btn-primary btn-sm" id="toggle-sol-btn">Show Solution / Mark Scheme</button>
      </div>
      <div id="solution-container" class="mt-2 hidden"></div>
    </div>

    <div class="card mb-2" id="marking-card">
      <div style="font-weight:650;margin-bottom:8px;">Self-Mark &amp; Log Progress</div>
      <div class="grid-2" style="gap:16px;">
        <div>
          <div class="flex items-center justify-between">
            <label style="font-size:13px;font-weight:600;">Marks: <span id="marks-val">${maxMarks}</span> / ${maxMarks}</label>
            <div class="flex gap-1">
              <button class="btn-ghost btn-sm" data-set-pct="1">Full</button>
              <button class="btn-ghost btn-sm" data-set-pct="0.75">75%</button>
              <button class="btn-ghost btn-sm" data-set-pct="0.5">Half</button>
              <button class="btn-ghost btn-sm" data-set-pct="0">0</button>
            </div>
          </div>
          <input type="range" id="marks-slider" min="0" max="${maxMarks}" step="1" value="${maxMarks}" style="width:100%;margin:8px 0;" />
          <div class="flex gap-2 wrap mt-2">
            <button class="btn btn-sm active" data-outcome="solved">Solved</button>
            <button class="btn btn-sm" data-outcome="partial">Partial (Queue)</button>
            <button class="btn btn-sm" data-outcome="wrong">Wrong (4-Week Sunday)</button>
          </div>
        </div>
        <div>
          <label style="font-size:13px;font-weight:600;display:block;margin-bottom:4px;">Key Idea / Mark-Scheme Wording Learned</label>
          <div class="flex flex-wrap gap-1 mb-2" id="plumi-diag-tags">
            ${['Missed MS keyword', 'Misread question', 'Logic / Trace slip', 'Ran out of time', 'Concept gap'].map((t) => `<button type="button" class="plumi-diag-chip" data-dtag="${escHtml(t)}">${escHtml(t)}</button>`).join('')}
          </div>
          <textarea id="key-idea-input" rows="3" placeholder="Copy exact OCR mark-scheme phrase you missed or want to remember...">${escHtml(q.saved_note || '')}</textarea>
          <div class="flex justify-end gap-2 mt-2">
            <button class="btn btn-sm" id="save-note-btn">Save Note</button>
            <button class="btn-primary btn-sm" id="submit-attempt-btn">Log Attempt</button>
          </div>
        </div>
      </div>
    </div>

    <div id="same-topic-area"></div>
    <div id="post-submit-area" class="mt-2"></div>
  `;

  const renderQ = () => {
    const wrap = container.querySelector('#question-display-wrap');
    if (viewMode === 'image' && scanList.length) {
      wrap.innerHTML = `<div class="question-canvas" style="display:flex;flex-direction:column;gap:12px;">${scanList.map((rel) => `<img src="${resolveScanUrl(rel)}" class="question-crop-img q-scan-img" alt="${escHtml(q.title)}" />`).join('')}</div>`;
      wrap.querySelectorAll('.q-scan-img').forEach((im) => im.addEventListener('click', () => openImageLightbox(im.src, q.title)));
    } else {
      wrap.innerHTML = `<div class="notes-prose extracted-q-prose">${formatMarkdownMath(q.structured_markdown || q.latex_question || q.plain_text || 'No extracted text available.')}</div>`;
      renderMathIn(wrap);
      wireCodeCopyButtons(wrap);
      wrap.querySelectorAll('.q-inline-img').forEach((im) => im.addEventListener('click', () => openImageLightbox(im.src, `${q.title} — Diagram`)));
    }
  };

  const renderSol = () => {
    const host = container.querySelector('#solution-container');
    if (!solOpen) { host.classList.add('hidden'); return; }
    host.classList.remove('hidden');
    host.innerHTML = `
      <div class="tabs mb-2">
        ${msImgs.length ? `<button class="tab-btn ${solTab === 'scan' ? 'active' : ''}" data-soltab="scan">Official MS Scan (${msImgs.length})</button>` : ''}
        ${q.latex_solution ? `<button class="tab-btn ${solTab === 'text' ? 'active' : ''}" data-soltab="text">Mark-Scheme Text</button>` : ''}
        ${(q.solution_pdfs || []).map((p) => `<a class="btn-ghost btn-sm" href="/api/source-pdf?rel=${encodeURIComponent(p.pdf_rel)}" target="_blank" rel="noopener">${escHtml(p.label)} ↗</a>`).join('')}
      </div>
      ${solTab === 'scan' && msImgs.length ? `
        <div style="display:flex;flex-direction:column;gap:10px;background:#fff;padding:10px;border-radius:8px;border:1px solid var(--border);">
          ${msImgs.map((rel) => `<img src="${resolveScanUrl(rel)}" class="question-crop-img ms-scan-img" style="max-width:100%;height:auto;" alt="Mark Scheme" />`).join('')}
        </div>
      ` : q.latex_solution ? `
        <div class="notes-prose" style="background:var(--surface-alt,#faf9f6);padding:14px;border-radius:8px;border:1px solid var(--border);white-space:pre-wrap;font-size:13.2px;">${escHtml(q.latex_solution)}</div>
      ` : `<div class="muted">No mark scheme attached — open the Source PDF above.</div>`}
    `;
    host.querySelectorAll('.ms-scan-img').forEach((im) => im.addEventListener('click', () => openImageLightbox(im.src, `${q.title} — Mark Scheme`)));
    host.querySelectorAll('[data-soltab]').forEach((b) => b.addEventListener('click', () => { solTab = b.dataset.soltab; renderSol(); }));
  };

  const renderSameTopic = () => {
    const area = container.querySelector('#same-topic-area');
    if (spoilerSafe && !spoilerRevealed) { area.innerHTML = ''; return; }
    const ch = q.chapter_info;
    area.innerHTML = `
      <div class="card" style="padding:12px 16px;">
        <div class="same-topic-bar">
          <span class="muted" style="font-size:12px;font-weight:600;">Same Topic Elsewhere:</span>
          <button class="crosslink-chip" id="cl-notes">Read Spec Notes (${escHtml(q.spec_code || '')}) →</button>
          ${ch ? `<button class="crosslink-chip" id="cl-fc">Ch ${ch.chapter_num} Flashcards →</button>` : ''}
          <button class="crosslink-chip" id="cl-exp">More ${escHtml(q.spec_code || '')} Questions →</button>
          ${ch ? `<button class="crosslink-chip" id="cl-tb">Textbook Ch ${ch.chapter_num} →</button>` : ''}
        </div>
      </div>
    `;
    area.querySelector('#cl-notes')?.addEventListener('click', () => navigate('notes', { topicId: q.topic }));
    area.querySelector('#cl-fc')?.addEventListener('click', () => navigate('flashcards', { chapter: ch.chapter_num }));
    area.querySelector('#cl-exp')?.addEventListener('click', () => navigate('explore', { topic: q.topic }));
    area.querySelector('#cl-tb')?.addEventListener('click', () => navigate('textbooks', { chapter: ch.chapter_num }));
  };

  renderQ();
  renderSameTopic();

  // Wire Notebook Typed Answer Draft (session-persisted per qid; NO canvas!)
  const scratchKey = `kcompsci_draft_${q.id}`;
  const scratchInp = container.querySelector('#plumi-scratch-inp');
  const scratchMeta = container.querySelector('#plumi-scratch-meta');
  const updateScratchMeta = () => {
    const wc = (scratchInp?.value || '').trim().split(/\s+/).filter(Boolean).length;
    if (scratchMeta) scratchMeta.textContent = `${wc} word${wc === 1 ? '' : 's'}`;
  };
  try { if (scratchInp) { scratchInp.value = sessionStorage.getItem(scratchKey) || ''; updateScratchMeta(); } } catch (_) {}
  scratchInp?.addEventListener('input', () => {
    updateScratchMeta();
    try { sessionStorage.setItem(scratchKey, scratchInp.value); } catch (_) {}
  });
  container.querySelector('#plumi-scratch-clr')?.addEventListener('click', () => {
    if (scratchInp) scratchInp.value = '';
    updateScratchMeta();
    try { sessionStorage.removeItem(scratchKey); } catch (_) {}
  });
  container.querySelector('#toggle-scratch-btn')?.addEventListener('click', (e) => {
    const body = container.querySelector('#plumi-scratch-body');
    const hidden = body.classList.toggle('hidden');
    e.currentTarget.textContent = hidden ? 'Show Draft Box' : 'Hide Draft Box';
  });
  container.querySelectorAll('[data-dtag]').forEach((chip) => {
    chip.addEventListener('click', () => {
      chip.classList.toggle('active');
      const noteEl = container.querySelector('#key-idea-input');
      const marker = `[${chip.dataset.dtag}]`;
      if (!noteEl) return;
      if (chip.classList.contains('active') && !noteEl.value.includes(marker)) {
        noteEl.value = noteEl.value.trim() ? `${noteEl.value.trim()} ${marker}` : `${marker} `;
      } else if (!chip.classList.contains('active')) {
        noteEl.value = noteEl.value.replace(marker, '').replace(/\s{2,}/g, ' ').trim();
      }
    });
  });

  let selectedOutcome = 'solved';
  const slider = container.querySelector('#marks-slider');
  const marksVal = container.querySelector('#marks-val');
  const setOutcome = (o) => {
    selectedOutcome = o;
    container.querySelectorAll('[data-outcome]').forEach((b) => b.classList.toggle('btn-primary', b.dataset.outcome === o));
  };
  setOutcome('solved');

  slider?.addEventListener('input', () => {
    const v = Number(slider.value);
    marksVal.textContent = String(v);
    setOutcome(v >= Math.ceil(maxMarks * 0.7) ? 'solved' : (v > 0 ? 'partial' : 'wrong'));
  });
  container.querySelectorAll('[data-set-pct]').forEach((b) => b.addEventListener('click', () => {
    const v = Math.round(maxMarks * Number(b.dataset.setPct));
    slider.value = String(v);
    marksVal.textContent = String(v);
    setOutcome(v >= Math.ceil(maxMarks * 0.7) ? 'solved' : (v > 0 ? 'partial' : 'wrong'));
  }));
  container.querySelectorAll('[data-outcome]').forEach((b) => b.addEventListener('click', () => setOutcome(b.dataset.outcome)));

  container.querySelector('#solve-back-btn')?.addEventListener('click', goBack);
  container.querySelector('#toggle-render-btn')?.addEventListener('click', () => {
    viewMode = viewMode === 'image' ? 'text' : 'image';
    container.querySelector('#toggle-render-btn').textContent = viewMode === 'image' ? 'Extracted Text' : 'Original Scan';
    renderQ();
  });
  container.querySelector('#copy-png-btn')?.addEventListener('click', async () => {
    if (!scanList.length) return;
    try {
      await copyImageUrlScreenshot(resolveScanUrl(scanList[0]));
      toast('Copied question scan PNG to clipboard.');
    } catch (_) {
      toast('Could not copy image — click the scan to open & copy.', true);
    }
  });
  container.querySelector('#pause-timer-btn')?.addEventListener('click', () => {
    paused = !paused;
    container.querySelector('#pause-timer-btn').textContent = paused ? 'Resume' : 'Pause';
  });
  const toggleFs = () => document.body.classList.toggle('q-fullscreen-mode');
  container.querySelector('#fullscreen-q-btn')?.addEventListener('click', toggleFs);
  container.querySelector('#fs-exit-btn')?.addEventListener('click', () => document.body.classList.remove('q-fullscreen-mode'));

  container.querySelector('#toggle-sol-btn')?.addEventListener('click', () => {
    solOpen = !solOpen;
    container.querySelector('#toggle-sol-btn').textContent = solOpen ? 'Hide Mark Scheme' : 'Show Solution / Mark Scheme';
    renderSol();
  });
  container.querySelector('#toggle-spoiler-btn')?.addEventListener('click', () => {
    spoilerSafe = !spoilerSafe;
    if (!spoilerSafe) spoilerRevealed = true;
    container.querySelector('#toggle-spoiler-btn').textContent = spoilerSafe ? 'Spoiler-Safe: ON' : 'Spoiler-Safe: OFF';
    renderSameTopic();
  });
  const wireReveal = () => {
    container.querySelector('#reveal-spoilers-btn')?.addEventListener('click', () => {
      spoilerRevealed = true;
      container.querySelector('#solve-badges-wrap').innerHTML = `<button class="btn btn-sm" id="solve-back-btn">← Back</button>${renderBadgeRow()}`;
      container.querySelector('#solve-back-btn')?.addEventListener('click', goBack);
      renderSameTopic();
    });
  };
  wireReveal();

  container.querySelector('#save-note-btn')?.addEventListener('click', async () => {
    const val = container.querySelector('#key-idea-input').value;
    await api(`/api/questions/${encodeURIComponent(q.id)}/note`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key_idea: val }),
    });
    toast('Note saved.');
  });

  container.querySelector('#submit-attempt-btn')?.addEventListener('click', async () => {
    const res = await api('/api/attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question_id: q.id,
        marks_awarded: Number(slider.value),
        max_marks: maxMarks,
        confidence: selectedOutcome === 'solved' ? 'solid' : 'shaky',
        outcome: selectedOutcome,
        key_idea: container.querySelector('#key-idea-input').value,
        time_taken_sec: elapsedSec,
        source_mode: params.sourceMode || 'explore',
      }),
    });
    await refreshBootstrap();
    toast(res.scheduled_sunday ? `Logged! Added to Wrong Queue for Sunday ${res.scheduled_sunday}.` : 'Attempt logged!');
    const sims = res.similar || q.similar || [];
    container.querySelector('#post-submit-area').innerHTML = `
      <div class="card">
        <div style="font-weight:650;margin-bottom:8px;">Similar Questions on ${escHtml(q.spec_code || '')}</div>
        <div class="flex wrap gap-2">
          ${sims.map((s) => `<button class="btn btn-sm" data-open-sim="${escHtml(s.id)}">${escHtml(s.title)} (${s.marks}m) →</button>`).join('') || '<span class="muted">None available</span>'}
        </div>
      </div>
    `;
    container.querySelectorAll('[data-open-sim]').forEach((b) => b.addEventListener('click', () => {
      renderSolveView(container, { questionId: b.dataset.openSim, sourceMode: 'similar' });
    }));
  });

  fsKeyHandler = (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key.toLowerCase() === 'f') toggleFs();
    else if (e.key.toLowerCase() === 's') container.querySelector('#toggle-sol-btn')?.click();
    else if (e.key === 'Escape') document.body.classList.remove('q-fullscreen-mode');
  };
  document.addEventListener('keydown', fsKeyHandler);
}
