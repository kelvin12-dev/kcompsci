import { api, escHtml, openQuestionInSolve, refreshBootstrap, toast } from '../app.js';

export async function renderSundayView(container) {
  const res = await api('/api/wrong-queue');
  const items = res.items || [];
  container.innerHTML = `
    <div class="card mb-3">
      <div style="font-weight:650;font-size:16px;">Wrong Bank &amp; 4-Week Sunday Queue (${items.length})</div>
      <div class="muted" style="font-size:13px;">Any OCR CS question scored below 70% automatically returns 4 weeks later on a Sunday so you retry fresh.</div>
    </div>
    ${!items.length ? '<div class="card muted" style="text-align:center;padding:36px;">No wrong questions queued right now — nice work!</div>' : `
      <div class="grid-2">
        ${items.map((q) => `
          <div class="card">
            <div class="flex items-center justify-between gap-2">
              <div class="badge-row">
                <span class="badge blue">${escHtml(q.paper || '')}</span>
                <span class="badge ${q.is_due ? 'warn' : ''}">${q.is_due ? 'Due now' : `Due ${escHtml(q.wrong_meta?.scheduled_sunday || '')}`}</span>
              </div>
              <button class="btn-ghost btn-sm" data-res-qid="${escHtml(q.id)}">Resolve ✓</button>
            </div>
            <div style="font-weight:650;margin:6px 0;">${escHtml(q.title)}</div>
            <div class="flex justify-end"><button class="btn-primary btn-sm" data-open-qid="${escHtml(q.id)}">Retry →</button></div>
          </div>
        `).join('')}
      </div>
    `}
  `;
  container.querySelectorAll('[data-open-qid]').forEach((b) => b.addEventListener('click', () => openQuestionInSolve(b.dataset.openQid, { sourceMode: 'wrong_queue' })));
  container.querySelectorAll('[data-res-qid]').forEach((b) => b.addEventListener('click', async () => {
    await api(`/api/wrong-queue/${encodeURIComponent(b.dataset.resQid)}/resolve`, { method: 'POST' });
    await refreshBootstrap();
    toast('Resolved from wrong queue.');
    renderSundayView(container);
  }));
}
