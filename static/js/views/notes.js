import { api, escHtml, formatMarkdownMath, navigate, openQuestionInSolve, refreshBootstrap, renderMathIn, toast } from '../app.js';

export async function renderNotesView(container, params = {}) {
  const res = await api('/api/spec-notes');
  const notes = res.items || [];
  let activeId = params.topicId || (notes[0]?.id || '');
  let compFilter = '';
  let searchQ = '';

  const render = () => {
    const ql = searchQ.trim().toLowerCase();
    const filtered = notes.filter((n) => {
      if (compFilter && n.track !== compFilter) return false;
      if (ql) {
        const hay = `${n.spec_code} ${n.title} ${n.module} ${(n.spec_checklist || []).join(' ')} ${(n.sections || []).map((s) => `${s.heading} ${s.markdown}`).join(' ')}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
    const current = filtered.find((n) => n.id === activeId) || notes.find((n) => n.id === activeId) || filtered[0] || notes[0];
    if (current) activeId = current.id;

    const revCount = notes.filter((n) => n.reviewed).length;
    container.innerHTML = `
      <div class="card mb-3" style="padding:16px 20px;">
        <div class="flex items-center justify-between wrap gap-2">
          <div>
            <h2 style="margin:0;font-size:19px;">OCR A-Level Computer Science (H446) Specification Notes</h2>
            <div class="muted" style="font-size:13px;">Written directly from official OCR mark schemes, examiner guidance &amp; PG Online textbook — zero fluff, only assessable marks. · <strong>${revCount}/${notes.length}</strong> reviewed</div>
          </div>
          <div class="flex gap-2 wrap">
            <select id="notes-comp-filter">
              <option value="" ${compFilter === '' ? 'selected' : ''}>All Components</option>
              <option value="comp_01" ${compFilter === 'comp_01' ? 'selected' : ''}>Component 01 (1.1–1.5)</option>
              <option value="comp_02" ${compFilter === 'comp_02' ? 'selected' : ''}>Component 02 (2.1–2.3)</option>
            </select>
            <input id="notes-search" type="text" placeholder="Search notes (e.g. paging, 3NF, A*)..." value="${escHtml(searchQ)}" style="width:240px;" />
          </div>
        </div>
      </div>

      <div class="notes-layout">
        <aside class="card notes-toc-panel">
          <div class="muted" style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;padding:4px 8px 6px;">Specification (${filtered.length})</div>
          ${filtered.map((n) => `
            <button type="button" class="notes-toc-item ${current?.id === n.id ? 'active' : ''}" data-note-id="${escHtml(n.id)}">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(n.spec_code)} · ${escHtml(n.title.replace(/^\d+\.\d+\.\d+[a-b]?\s*/, ''))}</span>
              ${n.reviewed ? '<span class="badge ok" style="padding:1px 6px;font-size:10px;">✓</span>' : `<span class="muted" style="font-size:10.5px;">${n.question_count || 0}q</span>`}
            </button>
          `).join('')}
        </aside>

        <div>
          ${!current ? '<div class="card muted">No matching notes found.</div>' : `
            <div class="card notes-section-card">
              <div class="flex items-center justify-between wrap gap-2 mb-2">
                <div class="badge-row">
                  <span class="badge blue">${current.track === 'comp_01' ? 'Component 01' : 'Component 02'}</span>
                  <span class="badge">${escHtml(current.spec_code)}</span>
                  <span class="badge">${escHtml(current.module)}</span>
                  ${current.chapters?.length ? `<span class="badge">Textbook Ch ${current.chapters.join(', ')}</span>` : ''}
                </div>
                <button class="btn ${current.reviewed ? 'btn-primary' : ''} btn-sm" id="toggle-note-reviewed-btn">${current.reviewed ? 'Reviewed ✓' : 'Mark Reviewed'}</button>
              </div>
              <h2 style="margin:6px 0 10px;font-size:21px;">${escHtml(current.title)}</h2>
              <div class="flex wrap gap-2 mb-3">
                <button class="btn btn-sm" id="note-open-qs">Practice ${current.question_count || 0} Past-Paper Questions →</button>
                ${current.chapters?.[0] ? `<button class="btn btn-sm" id="note-open-fc">Study ${current.flashcard_count || 0} Subtopic Flashcards →</button>` : ''}
                ${current.chapters?.[0] ? `<button class="btn btn-sm" id="note-open-tb">Open Textbook Ch ${current.chapters[0]} →</button>` : ''}
              </div>

              ${(current.spec_checklist || []).length ? `
                <div class="ms-callout" style="margin-bottom:14px;">
                  <strong>OCR H446 Specification Checklist:</strong>
                  <ul style="margin:6px 0 0 18px;">
                    ${current.spec_checklist.map((item) => `<li>${escHtml(item)}</li>`).join('')}
                  </ul>
                </div>
              ` : ''}
            </div>

            ${(current.sections || []).map((sec) => `
              <div class="card notes-section-card">
                <h3 style="margin:0 0 10px;font-size:16.5px;">${escHtml(sec.heading)}</h3>
                <div class="notes-prose">${formatMarkdownMath(sec.markdown)}</div>
              </div>
            `).join('')}

            ${(current.past_paper_examples || []).length ? `
              <div class="card notes-section-card">
                <h3 style="margin:0 0 8px;font-size:16.5px;">Real OCR Past-Paper Questions &amp; Mark-Scheme Wording</h3>
                <div class="muted" style="font-size:12.5px;margin-bottom:8px;">Taken directly from the official OCR H446 / H046 papers &amp; mark schemes in your bank.</div>
                ${current.past_paper_examples.map((ex) => `
                  <div class="pp-excerpt-box">
                    <div class="flex items-center justify-between gap-2 mb-1">
                      <strong>${escHtml(ex.title)} (${ex.marks || 0} marks)</strong>
                      <button class="btn-ghost btn-sm" data-open-pp="${escHtml(ex.id)}">Open Full Question →</button>
                    </div>
                    <div style="font-size:13px;margin-bottom:6px;"><strong>Q:</strong> ${escHtml(ex.question_excerpt)}</div>
                    <div class="muted" style="font-size:12.5px;white-space:pre-wrap;"><strong>Mark Scheme:</strong> ${escHtml(ex.ms_excerpt)}</div>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <div class="card notes-section-card">
              <div style="font-weight:650;margin-bottom:6px;">My Personal Revision Notes (${escHtml(current.spec_code)})</div>
              <textarea id="personal-spec-note" rows="3" placeholder="Add mnemonics, tricky exam points, or teacher tips...">${escHtml(current.personal_note || '')}</textarea>
              <div class="flex justify-end mt-2">
                <button class="btn-primary btn-sm" id="save-personal-spec-note-btn">Save Personal Note</button>
              </div>
            </div>
          `}
        </div>
      </div>
    `;

    renderMathIn(container);

    container.querySelector('#notes-comp-filter')?.addEventListener('change', (e) => { compFilter = e.target.value; render(); });
    container.querySelector('#notes-search')?.addEventListener('input', (e) => {
      searchQ = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const inp = container.querySelector('#notes-search');
      if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (_) {} }
    });
    container.querySelectorAll('[data-note-id]').forEach((b) => b.addEventListener('click', () => {
      activeId = b.dataset.noteId;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    container.querySelector('#note-open-qs')?.addEventListener('click', () => navigate('explore', { topic: current.id }));
    container.querySelector('#note-open-fc')?.addEventListener('click', () => navigate('flashcards', { topic: current.id }));
    container.querySelector('#note-open-tb')?.addEventListener('click', () => navigate('textbooks', { chapter: current.chapters[0] }));
    container.querySelectorAll('[data-open-pp]').forEach((b) => b.addEventListener('click', () => openQuestionInSolve(b.dataset.openPp, { sourceMode: 'notes' })));
    container.querySelector('#toggle-note-reviewed-btn')?.addEventListener('click', async () => {
      const next = !current.reviewed;
      await api(`/api/spec-notes/${encodeURIComponent(current.id)}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewed: next }),
      });
      current.reviewed = next;
      await refreshBootstrap();
      toast(next ? 'Marked as reviewed!' : 'Unmarked.');
      render();
    });
    container.querySelector('#save-personal-spec-note-btn')?.addEventListener('click', async () => {
      const val = container.querySelector('#personal-spec-note').value;
      await api(`/api/spec-notes/${encodeURIComponent(current.id)}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personal_note: val }),
      });
      current.personal_note = val;
      toast('Personal note saved.');
    });
  };

  render();
}
