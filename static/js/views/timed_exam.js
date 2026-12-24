import { api, escHtml, openImageLightbox, refreshBootstrap, resolveScanUrl, toast } from '../app.js';

let teTimer = null;

export async function renderTimedExamView(container, params = {}) {
  if (teTimer) clearInterval(teTimer);

  if (!params.paperId && !params.questionIds) {
    const [papersRes, histRes] = await Promise.all([api('/api/papers'), api('/api/timed-exam/history')]);
    const papers = papersRes.items || [];
    const hist = histRes.items || [];
    container.innerHTML = `
      <div class="card mb-3">
        <div style="font-weight:650;font-size:16px;">Online OCR H446 / H046 Timed Mocks</div>
        <div class="muted mt-1" style="font-size:13px;">Sit any official OCR Computer Science past paper online with a timer, crisp scans, and instant mark-scheme review.</div>
        <div class="grid-3 mt-3" style="gap:10px;">
          <select id="te-sel">
            ${papers.map((p) => `<option value="${escHtml(p.id)}">${escHtml(p.title)} (${(p.question_ids || []).length} Qs)</option>`).join('')}
          </select>
          <button class="btn-primary" id="te-start-btn">Start Selected Paper</button>
          <button class="btn" id="te-quick-c1">Quick Random Comp 01 Set</button>
        </div>
      </div>
      <div class="card">
        <div style="font-weight:650;margin-bottom:8px;">Past Online Submissions</div>
        ${hist.length ? `<div class="table-wrap"><table><thead><tr><th>Paper</th><th>Score</th><th>Grade</th><th>Date</th></tr></thead><tbody>${hist.map((h) => `<tr><td>${escHtml(h.title)}</td><td>${h.submitted_at ? `${h.total_score}/${h.max_marks}` : '—'}</td><td><span class="badge blue">${escHtml(h.grade || 'In progress')}</span></td><td class="muted">${escHtml((h.started_at || '').slice(0, 10))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="muted">No mock papers submitted yet.</div>'}
      </div>
    `;
    container.querySelector('#te-start-btn')?.addEventListener('click', () => renderTimedExamView(container, { paperId: container.querySelector('#te-sel').value }));
    container.querySelector('#te-quick-c1')?.addEventListener('click', () => renderTimedExamView(container, { paperType: 'comp_01', title: 'Quick Comp 01 Mock', questionIds: null, startRandom: true }));
    return;
  }

  const exam = await api('/api/timed-exam/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paper_id: params.paperId, question_ids: params.questionIds, title: params.title, paper_type: params.paperType || 'comp_01' }),
  });

  const qs = exam.questions || [];
  let activeIdx = 0;
  let elapsed = 0;
  let submitted = false;
  const scores = {};
  qs.forEach((q) => { scores[q.id] = 0; });

  const fmt = (s) => `${String(Math.floor(s / 3600)).padStart(1, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  teTimer = setInterval(() => {
    elapsed += 1;
    const el = container.querySelector('#te-clock');
    if (el) el.textContent = fmt(Math.max(0, (exam.duration_sec || 9000) - elapsed));
  }, 1000);

  const render = () => {
    const q = qs[activeIdx];
    container.innerHTML = `
      <div class="card mb-2 flex items-center justify-between wrap gap-2" style="padding:12px 16px;">
        <div><strong>${escHtml(exam.title)}</strong> <span class="muted">· ${exam.max_marks} marks</span></div>
        <div class="flex gap-2 items-center">
          <span class="badge blue" id="te-clock">${fmt(Math.max(0, (exam.duration_sec || 9000) - elapsed))}</span>
          <button class="btn-primary btn-sm" id="te-submit-btn">${submitted ? 'Update Marks' : 'Finish &amp; Mark'}</button>
        </div>
      </div>
      <div class="flex wrap gap-1 mb-2">
        ${qs.map((it, idx) => `<button class="btn btn-sm ${idx === activeIdx ? 'btn-primary' : ''}" data-qidx="${idx}">Q${it.question_number || idx + 1}</button>`).join('')}
      </div>
      ${q ? `
        <div class="card mb-2">
          <div class="flex items-center justify-between mb-2">
            <strong>${escHtml(q.title)} (${q.marks || 6} marks)</strong>
            <label style="font-size:12.5px;">Score: <input id="te-score-inp" type="number" min="0" max="${q.marks || 20}" value="${scores[q.id] || 0}" style="width:68px;" /> / ${q.marks || 6}</label>
          </div>
          <div class="question-canvas" style="display:flex;flex-direction:column;gap:10px;">
            ${(q.full_scan_images || []).map((rel) => `<img src="${resolveScanUrl(rel)}" class="question-crop-img te-img" />`).join('')}
          </div>
          ${submitted ? `
            <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;" />
            <div style="font-weight:650;margin-bottom:6px;">Official OCR Mark Scheme</div>
            <div style="display:flex;flex-direction:column;gap:8px;background:#fff;padding:10px;border-radius:8px;">
              ${(q.solution_images || []).map((rel) => `<img src="${resolveScanUrl(rel)}" class="question-crop-img te-img" />`).join('') || `<div style="white-space:pre-wrap;font-size:13px;">${escHtml(q.latex_solution || 'No MS attached')}</div>`}
            </div>
          ` : ''}
        </div>
      ` : ''}
    `;
    container.querySelectorAll('[data-qidx]').forEach((b) => b.addEventListener('click', () => { activeIdx = Number(b.dataset.qidx); render(); }));
    container.querySelectorAll('.te-img').forEach((im) => im.addEventListener('click', () => openImageLightbox(im.src, q.title)));
    container.querySelector('#te-score-inp')?.addEventListener('input', (e) => { scores[q.id] = Number(e.target.value || 0); });
    container.querySelector('#te-submit-btn')?.addEventListener('click', async () => {
      submitted = true;
      const r = await api(`/api/timed-exam/${exam.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scores, duration_sec: elapsed }),
      });
      await refreshBootstrap();
      toast(`Marked! ${r.total_score}/${r.max_marks} (${r.pct}% · Grade ${r.grade})`);
      render();
    });
  };
  render();
}
