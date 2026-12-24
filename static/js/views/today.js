import { api, escHtml, navigate, openQuestionInSolve, refreshBootstrap, state, toast, trackLabel } from '../app.js';

export async function renderTodayView(container) {
  const [daily, wrongRes] = await Promise.all([
    api('/api/today'),
    api('/api/wrong-queue'),
  ]);
  const counts = state.bootstrap?.counts || {};
  const wrongDue = wrongRes.counts?.due_now || 0;
  const wrongTotal = wrongRes.counts?.active || 0;
  const pct = daily.total ? Math.round((100 * daily.done) / daily.total) : 0;

  const renderCard = (q) => `
    <div class="card" data-open-qid="${escHtml(q.id)}" style="cursor:pointer;display:flex;flex-direction:column;gap:8px;${q.slot_status === 'done' ? 'opacity:0.7;' : ''}">
      <div class="flex items-center justify-between gap-2">
        <div class="badge-row">
          <span class="badge blue">${escHtml(q.paper || trackLabel(q.track))}</span>
          <span class="badge">${escHtml(q.slot_label || '')}</span>
          ${q.is_extended_response ? '<span class="badge ext-badge">★ Extended Response</span>' : ''}
          ${q.slot_status === 'done' ? '<span class="badge ok">Done ✓</span>' : ''}
        </div>
        <button class="btn-ghost btn-sm" data-swap-track="${escHtml(q.track)}" data-swap-slot="${q.slot_index}" title="Swap question">↻</button>
      </div>
      <div style="font-weight:650;font-size:15px;">${escHtml(q.title)}</div>
      <div class="muted" style="font-size:12.5px;">${q.marks || 0} marks · ~${q.est_minutes || 8}m · Spec &amp; topic hidden (Spoiler-Safe)</div>
      <div class="flex items-center justify-between mt-1" style="font-size:12.5px;color:var(--accent);font-weight:600;">
        <span>${q.is_as ? 'AS H046' : 'A-Level H446'} · Official Scan</span>
        <span>Solve →</span>
      </div>
    </div>
  `;

  const c1 = daily.groups?.comp_01 || [];
  const c2 = daily.groups?.comp_02 || [];

  container.innerHTML = `
    ${wrongTotal > 0 ? `
      <div class="card mb-3" style="border-left:4px solid var(--warn, #b45309);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-weight:650;">Wrong Queue: ${wrongDue > 0 ? `${wrongDue} due now` : `${wrongTotal} scheduled for future Sundays`}</div>
          <div class="muted" style="font-size:12.5px;">Missed OCR CS questions return 4 weeks later on a Sunday so you retry fresh.</div>
        </div>
        <button class="btn-primary btn-sm" id="open-wrong-btn">Open Wrong Bank (${wrongTotal})</button>
      </div>
    ` : ''}

    <div class="card hero-strip mb-3" style="padding:20px 22px;">
      <div class="flex items-center justify-between wrap gap-3">
        <div>
          <div class="muted" style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.06em;">${escHtml(daily.date || '')}</div>
          <h2 style="margin:4px 0 4px;font-size:21px;">kcompsci Daily Studio · ${daily.done} of ${daily.total} done</h2>
          <div class="muted" style="font-size:13px;">2 Component 01 (Computer Systems) + 2 Component 02 (Algorithms &amp; Programming) · ${counts.spec_notes_reviewed || 0}/${counts.spec_notes_total || 24} spec notes reviewed · ${counts.flashcards_due || 0} flashcards due</div>
        </div>
        <div class="flex gap-2 wrap">
          <button class="btn" id="td-notes-btn">Spec Notes</button>
          <button class="btn" id="td-fc-btn">Flashcards (${counts.flashcards_due || 0})</button>
          <button class="btn-primary" id="td-start-btn">${daily.total ? 'Start First Question →' : 'Explore Questions'}</button>
        </div>
      </div>
      <div class="deck-progress-bar mt-3"><div class="deck-progress-fill" style="width:${pct}%;"></div></div>
    </div>

    <div class="mb-2 flex items-center justify-between">
      <div>
        <h3 style="margin:0;font-size:16px;">Component 01 — Computer Systems (H446/01 · H046/01)</h3>
        <div class="muted" style="font-size:12.5px;">Processors, OS, Software, Databases, Networks, Data Types, Structures, Boolean Logic &amp; Ethics.</div>
      </div>
    </div>
    <div class="grid-2 mb-3">${c1.map(renderCard).join('')}</div>

    <div class="mb-2 flex items-center justify-between">
      <div>
        <h3 style="margin:0;font-size:16px;">Component 02 — Algorithms &amp; Programming (H446/02 · H046/02)</h3>
        <div class="muted" style="font-size:12.5px;">Computational Thinking, Programming, Big-O, Searching, Sorting, Tree Traversals, Dijkstra &amp; A*.</div>
      </div>
    </div>
    <div class="grid-2 mb-3">${c2.map(renderCard).join('')}</div>

    <div class="card">
      <div style="font-weight:650;margin-bottom:8px;">Quick Launch</div>
      <div class="flex wrap gap-2">
        <button class="btn btn-sm" id="ql-explore">Questions by Topic (${state.bootstrap?.facets?.total_questions || 0})</button>
        <button class="btn btn-sm" id="ql-papers">All ${state.bootstrap?.facets?.total_papers || 40} OCR Past Papers</button>
        <button class="btn btn-sm" id="ql-tb">PG Online Textbook (12 Sections / 64 Chapters)</button>
        <button class="btn btn-sm" id="ql-matrix">Progress &amp; Paper Matrix</button>
        <button class="btn btn-sm" id="ql-regen">↻ New Daily Set</button>
      </div>
    </div>
  `;

  container.querySelector('#open-wrong-btn')?.addEventListener('click', () => navigate('sunday'));
  container.querySelector('#td-notes-btn')?.addEventListener('click', () => navigate('notes'));
  container.querySelector('#td-fc-btn')?.addEventListener('click', () => navigate('flashcards'));
  container.querySelector('#ql-explore')?.addEventListener('click', () => navigate('explore'));
  container.querySelector('#ql-papers')?.addEventListener('click', () => navigate('papers'));
  container.querySelector('#ql-tb')?.addEventListener('click', () => navigate('textbooks'));
  container.querySelector('#ql-matrix')?.addEventListener('click', () => navigate('analytics'));
  container.querySelector('#td-start-btn')?.addEventListener('click', () => {
    const first = [...c1, ...c2].find((q) => q.slot_status !== 'done') || c1[0] || c2[0];
    if (first) openQuestionInSolve(first.id, { sourceMode: 'daily' });
    else navigate('explore');
  });
  container.querySelector('#ql-regen')?.addEventListener('click', async () => {
    await api('/api/today?regen=1');
    toast('Generated a fresh daily OCR CS set.');
    renderTodayView(container);
  });
  container.querySelectorAll('[data-open-qid]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-swap-slot]')) return;
      openQuestionInSolve(card.dataset.openQid, { sourceMode: 'daily' });
    });
  });
  container.querySelectorAll('[data-swap-slot]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await api('/api/today/swap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: daily.date, track: btn.dataset.swapTrack, slot_index: Number(btn.dataset.swapSlot) }),
      });
      await refreshBootstrap();
      renderTodayView(container);
    });
  });
}
