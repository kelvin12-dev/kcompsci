import { api, escHtml, openQuestionInSolve } from '../app.js';

export async function renderCompletedView(container) {
  const res = await api('/api/completed');
  const items = res.items || [];
  container.innerHTML = `
    <div class="card mb-3">
      <div style="font-weight:650;font-size:16px;">Done &amp; Personal Notes (${items.length})</div>
      <div class="muted" style="font-size:13px;">Every OCR CS question you've logged with your saved mark-scheme takeaways.</div>
    </div>
    ${!items.length ? '<div class="card muted" style="text-align:center;padding:36px;">No attempts logged yet.</div>' : `
      <div class="grid-2">
        ${items.map((q) => `
          <div class="card">
            <div class="flex items-center justify-between gap-2">
              <div class="badge-row">
                <span class="badge blue">${escHtml(q.paper || '')}</span>
                <span class="badge">${q.last_attempt?.marks_awarded ?? 0}/${q.last_attempt?.max_marks ?? q.marks}</span>
              </div>
              <button class="btn btn-sm" data-open-qid="${escHtml(q.id)}">Review →</button>
            </div>
            <div style="font-weight:650;margin:6px 0;">${escHtml(q.title)}</div>
            ${q.saved_note ? `<div class="ms-callout" style="font-size:12.5px;">${escHtml(q.saved_note)}</div>` : ''}
          </div>
        `).join('')}
      </div>
    `}
  `;
  container.querySelectorAll('[data-open-qid]').forEach((b) => b.addEventListener('click', () => openQuestionInSolve(b.dataset.openQid, { sourceMode: 'completed' })));
}
