import { api, downloadBlobFile, escHtml, navigate, state, toast } from '../app.js';

export async function renderPapersView(container) {
  const papersRes = await api('/api/papers');
  const papers = papersRes.items || [];
  const tracks = state.bootstrap?.facets?.tracks || {};
  const allTopics = [
    ...(tracks.comp_01?.topics || []).map((t) => ({ ...t, track: 'comp_01' })),
    ...(tracks.comp_02?.topics || []).map((t) => ({ ...t, track: 'comp_02' })),
  ];

  let tab = 'index';
  let viewMode = 'table';
  let pTrack = '';
  let pSearch = '';
  let genTitle = 'OCR H446 Custom Practice Paper';
  let genTrack = 'comp_01';
  let genTopics = new Set();
  let genCount = 8;
  let genIncludeMs = true;
  let genWorkSpace = true;
  let previewItems = [];

  const render = () => {
    const filteredPapers = papers.filter((p) => {
      if (pTrack && p.track !== pTrack) return false;
      if (pSearch && !`${p.title} ${p.paper} ${p.year} ${p.session}`.toLowerCase().includes(pSearch.toLowerCase())) return false;
      return true;
    });

    container.innerHTML = `
      <div class="tabs mb-3">
        <button class="tab-btn ${tab === 'index' ? 'active' : ''}" data-ptab="index">All OCR Past Papers (${papers.length})</button>
        <button class="tab-btn ${tab === 'builder' ? 'active' : ''}" data-ptab="builder">Custom Paper Builder</button>
      </div>

      ${tab === 'index' ? `
        <div class="card mb-3">
          <div class="flex items-center justify-between wrap gap-2 mb-3">
            <div class="flex gap-2 wrap">
              <input id="idx-search" type="text" placeholder="Search (e.g. H446/02, 2024, Sample)..." value="${escHtml(pSearch)}" style="width:240px;" />
              <select id="idx-track">
                <option value="">All Components (${papers.length})</option>
                <option value="comp_01" ${pTrack === 'comp_01' ? 'selected' : ''}>Component 01 (H446/01 · H046/01)</option>
                <option value="comp_02" ${pTrack === 'comp_02' ? 'selected' : ''}>Component 02 (H446/02 · H046/02)</option>
              </select>
            </div>
            <div class="tabs">
              <button class="tab-btn ${viewMode === 'table' ? 'active' : ''}" data-pview="table">Table</button>
              <button class="tab-btn ${viewMode === 'cards' ? 'active' : ''}" data-pview="cards">Cards</button>
            </div>
          </div>

          ${viewMode === 'table' ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Paper</th><th>Year</th><th>Qs</th><th>PDFs</th><th>Practice</th></tr></thead>
                <tbody id="idx-tbody">
                  ${filteredPapers.map((p) => `
                    <tr>
                      <td style="font-weight:600;">${escHtml(p.title)}</td>
                      <td>${p.year}</td>
                      <td>${(p.question_ids || []).length}</td>
                      <td>
                        <div class="flex gap-2 wrap">
                          <a class="btn-ghost btn-sm" href="/api/source-pdf?rel=${encodeURIComponent(p.pdf_rel)}" target="_blank" rel="noopener">Paper PDF ↗</a>
                          ${(p.aux_pdfs || []).map((a) => `<a class="btn-ghost btn-sm" href="/api/source-pdf?rel=${encodeURIComponent(a.pdf_rel)}" target="_blank" rel="noopener">${escHtml(a.label)} ↗</a>`).join('')}
                        </div>
                      </td>
                      <td><button class="btn-primary btn-sm" data-sit-pid="${escHtml(p.id)}">Sit Online</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="grid-3" style="gap:12px;">
              ${filteredPapers.map((p) => `
                <div class="card paper-progress-card">
                  <div class="badge-row mb-1">
                    <span class="badge blue">${escHtml(p.paper)}</span>
                    <span class="badge">${p.year}</span>
                  </div>
                  <div style="font-weight:650;font-size:14px;">${escHtml(p.title)}</div>
                  <div class="muted" style="font-size:12px;">${(p.question_ids || []).length} questions</div>
                  <div class="flex gap-2 mt-2">
                    <a class="btn btn-sm" href="/api/source-pdf?rel=${encodeURIComponent(p.pdf_rel)}" target="_blank" rel="noopener">PDF ↗</a>
                    <button class="btn-primary btn-sm" data-sit-pid="${escHtml(p.id)}">Sit Online</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      ` : `
        <div class="card mb-3">
          <div style="font-weight:650;font-size:16px;margin-bottom:10px;">Build Custom OCR CS Topic Paper</div>
          <div class="grid-3" style="gap:10px;">
            <div>
              <label style="font-size:12px;font-weight:600;">Paper Title</label>
              <input id="gen-title" type="text" value="${escHtml(genTitle)}" style="width:100%;margin-top:4px;" />
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;">Component</label>
              <select id="gen-track" style="width:100%;margin-top:4px;">
                <option value="comp_01" ${genTrack === 'comp_01' ? 'selected' : ''}>Component 01: Computer Systems</option>
                <option value="comp_02" ${genTrack === 'comp_02' ? 'selected' : ''}>Component 02: Algorithms &amp; Programming</option>
              </select>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;">Questions</label>
              <input id="gen-count" type="number" min="1" max="30" value="${genCount}" style="width:100%;margin-top:4px;" />
            </div>
          </div>
          <div class="mt-3">
            <div style="font-size:12px;font-weight:600;margin-bottom:6px;">Select Spec Subtopics (leave empty for all):</div>
            <div class="flex wrap gap-1">
              ${allTopics.filter((t) => t.track === genTrack).map((t) => `
                <button type="button" class="btn btn-sm ${genTopics.has(t.id) ? 'btn-primary' : ''}" data-gt="${escHtml(t.id)}">${escHtml(t.spec_code)}</button>
              `).join('')}
            </div>
          </div>
          <div class="flex items-center justify-between wrap gap-2 mt-3">
            <div class="flex gap-3 wrap" style="font-size:12.5px;">
              <label><input type="checkbox" id="gen-ms" ${genIncludeMs ? 'checked' : ''} /> Append Official Mark Scheme</label>
              <label><input type="checkbox" id="gen-ws" ${genWorkSpace ? 'checked' : ''} /> OCR Dotted Working Lines</label>
            </div>
            <div class="flex gap-2">
              <button class="btn" id="gen-preview-btn">Preview Questions</button>
              <button class="btn-primary" id="gen-pdf-btn">Download PDF</button>
              ${previewItems.length ? `<button class="btn" id="gen-sit-btn">Sit Preview Online</button>` : ''}
            </div>
          </div>
        </div>
        ${previewItems.length ? `
          <div class="card">
            <div style="font-weight:650;margin-bottom:8px;">Preview (${previewItems.length} questions · ${previewItems.reduce((a, q) => a + (q.marks || 0), 0)} marks)</div>
            <ol style="margin:0 0 0 18px;font-size:13.5px;line-height:1.7;">
              ${previewItems.map((q) => `<li><strong>${escHtml(q.title)}</strong> — ${escHtml(q.spec_code)} (${q.marks}m)</li>`).join('')}
            </ol>
          </div>
        ` : ''}
      `}
    `;

    container.querySelectorAll('[data-ptab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.ptab; render(); }));
    container.querySelectorAll('[data-pview]').forEach((b) => b.addEventListener('click', () => { viewMode = b.dataset.pview; render(); }));
    container.querySelector('#idx-track')?.addEventListener('change', (e) => { pTrack = e.target.value; render(); });
    container.querySelector('#idx-search')?.addEventListener('input', (e) => {
      pSearch = e.target.value;
      const p = e.target.selectionStart;
      render();
      const el = container.querySelector('#idx-search');
      if (el) { el.focus(); try { el.setSelectionRange(p, p); } catch (_) {} }
    });
    container.querySelectorAll('[data-sit-pid]').forEach((b) => b.addEventListener('click', () => navigate('timed_exam', { paperId: b.dataset.sitPid })));

    container.querySelector('#gen-title')?.addEventListener('input', (e) => { genTitle = e.target.value; });
    container.querySelector('#gen-track')?.addEventListener('change', (e) => { genTrack = e.target.value; genTopics.clear(); render(); });
    container.querySelector('#gen-count')?.addEventListener('input', (e) => { genCount = Number(e.target.value || 8); });
    container.querySelector('#gen-ms')?.addEventListener('change', (e) => { genIncludeMs = e.target.checked; });
    container.querySelector('#gen-ws')?.addEventListener('change', (e) => { genWorkSpace = e.target.checked; });
    container.querySelectorAll('[data-gt]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.gt;
      if (genTopics.has(id)) genTopics.delete(id); else genTopics.add(id);
      render();
    }));
    container.querySelector('#gen-preview-btn')?.addEventListener('click', async () => {
      const r = await api('/api/generate-pdf/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track: genTrack, topics: [...genTopics], count: genCount }),
      });
      previewItems = r.items || [];
      render();
    });
    container.querySelector('#gen-pdf-btn')?.addEventListener('click', async () => {
      let qids = previewItems.map((x) => x.id);
      if (!qids.length) {
        const r = await api('/api/generate-pdf/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ track: genTrack, topics: [...genTopics], count: genCount }),
        });
        previewItems = r.items || [];
        qids = previewItems.map((x) => x.id);
      }
      if (!qids.length) { toast('No questions matched.', true); return; }
      toast('Building OCR CS PDF...');
      const blob = await api('/api/generate-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: genTitle, question_ids: qids, preserve_order: true, include_solutions: genIncludeMs, working_space: genWorkSpace }),
      });
      downloadBlobFile(blob, `${genTitle.replace(/[^a-z0-9_-]+/gi, '_')}.pdf`);
    });
    container.querySelector('#gen-sit-btn')?.addEventListener('click', () => {
      navigate('timed_exam', { questionIds: previewItems.map((x) => x.id), title: genTitle, paperType: genTrack });
    });
  };

  render();
}
