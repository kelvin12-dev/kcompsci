import { api, escHtml, navigate, openQuestionInSolve } from '../app.js';
import { computeMasteryTier } from '../plumi_widgets.js';

export async function renderAnalyticsView(container) {
  const data = await api('/api/analytics');
  const papers = data.paper_matrix || [];
  let selPaperId = papers[0]?.id || '';

  const render = () => {
    const selPaper = papers.find((p) => p.id === selPaperId) || papers[0];
    container.innerHTML = `
      <div class="grid-4 mb-3">
        <div class="card"><div class="muted" style="font-size:12px;">Questions Attempted</div><div style="font-size:24px;font-weight:700;">${data.unique_attempted} / ${data.total_questions}</div></div>
        <div class="card"><div class="muted" style="font-size:12px;">Spec Notes Reviewed</div><div style="font-size:24px;font-weight:700;">${data.spec_notes_reviewed} / ${data.spec_notes_total}</div></div>
        <div class="card"><div class="muted" style="font-size:12px;">Flashcards Due</div><div style="font-size:24px;font-weight:700;">${data.flashcards_due} / ${data.flashcards_total}</div></div>
        <div class="card"><div class="muted" style="font-size:12px;">Streak</div><div style="font-size:24px;font-weight:700;">${data.streak_days}d</div></div>
      </div>

      <div class="card mb-3">
        <div class="flex items-center justify-between wrap gap-2 mb-2">
          <div>
            <div style="font-weight:650;font-size:16px;">OCR Past Paper Tracker (${papers.length} Papers)</div>
            <div class="muted" style="font-size:12.5px;">Select any H446 / H046 past paper to inspect completion and jump straight to any question.</div>
          </div>
          <select id="an-paper-select" style="min-width:290px;">
            ${papers.map((p) => `<option value="${escHtml(p.id)}" ${p.id === selPaper?.id ? 'selected' : ''}>${escHtml(p.title)} — ${p.done}/${p.total} done</option>`).join('')}
          </select>
        </div>
        ${selPaper ? `
          <div class="flex wrap gap-2 mt-2">
            ${(selPaper.cells || []).map((c) => `
              <button class="btn btn-sm ${c.attempted ? (c.pct >= 70 ? '' : '') : ''}" style="${c.attempted ? (c.pct >= 70 ? 'border-color:var(--ok);background:var(--ok-soft,#e8f5e9);' : 'border-color:var(--warn);background:var(--warn-soft,#fef3c7);') : ''}" data-open-qid="${escHtml(c.qid)}">
                Q${c.qnum}: ${c.attempted ? `${c.score}/${c.marks}` : `${c.marks}m`}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <div class="card mb-3">
        <div class="flex items-center justify-between wrap gap-2 mb-3">
          <div>
            <div style="font-weight:750;font-size:16px;">4-Tier Specification Mastery Map (All 24 Subtopics)</div>
            <div class="muted" style="font-size:12.5px;">Click any topic tile to practise past-paper questions on that OCR unit.</div>
          </div>
          <div class="plumi-mastery-legend">
            <span><i class="plumi-mastery-dot plumi-tier-needs"></i>Needs work (&lt;50%)</span>
            <span><i class="plumi-mastery-dot plumi-tier-rusty"></i>Rusty (50–69%)</span>
            <span><i class="plumi-mastery-dot plumi-tier-dev"></i>Developing (70–84%)</span>
            <span><i class="plumi-mastery-dot plumi-tier-strong"></i>Strong (85%+)</span>
            <span><i class="plumi-mastery-dot plumi-tier-unseen"></i>Unseen</span>
          </div>
        </div>
        <div class="plumi-mastery-grid mb-3">
          ${(data.topic_stats || []).map((t) => {
            const tier = computeMasteryTier(t.attempted_q, t.avg_pct);
            return `
              <button type="button" class="plumi-mastery-tile ${tier.cls}" data-open-exp-topic="${escHtml(t.id)}">
                <span class="pmt-code">${escHtml(t.spec_code)} · ${t.track === 'comp_01' ? 'C1' : 'C2'}</span>
                <span class="pmt-name">${escHtml(t.short_name || t.name.replace(/^\d+\.\d+\.\d+[a-b]?\s*/, ''))}</span>
                <span class="pmt-meta">${t.attempted_q ? `${t.avg_pct}% · ${t.attempted_q}/${t.total_q}` : `Unseen · ${t.total_q} Qs`}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <div style="font-weight:650;font-size:16px;margin-bottom:10px;">Detailed Subtopic Breakdown</div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Spec</th><th>Subtopic</th><th>Component</th><th>Progress</th><th>Avg Score</th><th></th></tr></thead>
            <tbody>
              ${(data.topic_stats || []).map((t) => `
                <tr>
                  <td><span class="badge blue">${escHtml(t.spec_code)}</span></td>
                  <td style="font-weight:600;">${escHtml(t.name.replace(/^\d+\.\d+\.\d+[a-b]?\s*/, ''))}</td>
                  <td class="muted">${t.track === 'comp_01' ? 'Comp 01' : 'Comp 02'}</td>
                  <td>${t.attempted_q} / ${t.total_q}</td>
                  <td><strong>${t.attempted_q ? `${t.avg_pct}%` : '—'}</strong></td>
                  <td><button class="btn-ghost btn-sm" data-open-note="${escHtml(t.id)}">Notes →</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector('#an-paper-select')?.addEventListener('change', (e) => { selPaperId = e.target.value; render(); });
    container.querySelectorAll('[data-open-qid]').forEach((b) => b.addEventListener('click', () => openQuestionInSolve(b.dataset.openQid, { sourceMode: 'matrix' })));
    container.querySelectorAll('[data-open-note]').forEach((b) => b.addEventListener('click', () => navigate('notes', { topicId: b.dataset.openNote })));
    container.querySelectorAll('[data-open-exp-topic]').forEach((b) => b.addEventListener('click', () => navigate('explore', { topic: b.dataset.openExpTopic })));
  };
  render();
}
