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
  let genTitle = 'Practice Paper – Computer systems';
  let genQual = 'A Level Computer Science';
  let genPaperCode = 'H446/01';
  let genDuration = '';
  let genTrack = 'comp_01';
  let genTopics = new Set();
  let genCount = 8;
  let genIncludeMs = true;
  let genWorkSpace = true;
  let previewItems = [];
  let selectedPreviewIds = new Set();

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
          <div style="font-weight:650;font-size:16px;margin-bottom:4px;">Build Authentic OCR H446 / H046 Practice Paper</div>
          <div class="muted" style="font-size:12.5px;margin-bottom:12px;">Vector 1:1 OCR exam layout with authentic cover page, original dotted writing lines, boxes, tables, diagrams, ADDITIONAL ANSWER SPACE lined page &amp; landscape mark scheme appendix.</div>
          <div class="grid-3" style="gap:10px;">
            <div>
              <label style="font-size:12px;font-weight:600;">Paper Title / Session</label>
              <input id="gen-title" type="text" value="${escHtml(genTitle)}" style="width:100%;margin-top:4px;" />
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;">Qualification</label>
              <select id="gen-qual" style="width:100%;margin-top:4px;">
                <option value="A Level Computer Science" ${genQual === 'A Level Computer Science' ? 'selected' : ''}>A Level Computer Science</option>
                <option value="AS Level Computer Science" ${genQual === 'AS Level Computer Science' ? 'selected' : ''}>AS Level Computer Science</option>
              </select>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;">Paper Code</label>
              <input id="gen-code" type="text" value="${escHtml(genPaperCode)}" placeholder="H446/01" style="width:100%;margin-top:4px;" />
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;">Component</label>
              <select id="gen-track" style="width:100%;margin-top:4px;">
                <option value="comp_01" ${genTrack === 'comp_01' ? 'selected' : ''}>Component 01: Computer Systems</option>
                <option value="comp_02" ${genTrack === 'comp_02' ? 'selected' : ''}>Component 02: Algorithms &amp; Programming</option>
              </select>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;">Time Allowed (blank = auto from marks)</label>
              <input id="gen-dur" type="text" value="${escHtml(genDuration)}" placeholder="e.g. 1 hour 30 minutes" style="width:100%;margin-top:4px;" />
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;">Questions</label>
              <input id="gen-count" type="number" min="1" max="30" value="${genCount}" style="width:100%;margin-top:4px;" />
            </div>
          </div>
          <div class="mt-3">
            <div class="flex items-center justify-between wrap gap-2 mb-1">
              <div style="font-size:12px;font-weight:600;">Select Spec Subtopics (${genTopics.size ? `${genTopics.size} selected` : 'all topics'}):</div>
              <div class="flex gap-1">
                <button type="button" class="btn-ghost btn-sm" id="gen-topics-all">Select All</button>
                <button type="button" class="btn-ghost btn-sm" id="gen-topics-clear">Clear</button>
              </div>
            </div>
            <div class="flex wrap gap-1">
              ${allTopics.filter((t) => t.track === genTrack).map((t) => `
                <button type="button" class="btn btn-sm ${genTopics.has(t.id) ? 'btn-primary' : ''}" data-gt="${escHtml(t.id)}" title="${escHtml(t.name)}">${escHtml(t.spec_code)}</button>
              `).join('')}
            </div>
          </div>
          <div class="flex items-center justify-between wrap gap-2 mt-3">
            <div class="flex gap-3 wrap" style="font-size:12.5px;">
              <label><input type="checkbox" id="gen-ws" ${genWorkSpace ? 'checked' : ''} /> Original Exam Writing Space (Exact OG Question Layout, Dotted Lines &amp; Boxes)</label>
              <label><input type="checkbox" id="gen-ms" ${genIncludeMs ? 'checked' : ''} /> Append Landscape Official Mark Scheme</label>
            </div>
            <div class="flex gap-2">
              <button class="btn" id="gen-preview-btn">Preview Questions</button>
              <button class="btn-primary" id="gen-pdf-btn">Download Authentic OCR PDF</button>
              ${previewItems.length ? `<button class="btn" id="gen-sit-btn">Sit Selected Online</button>` : ''}
            </div>
          </div>
        </div>
        ${previewItems.length ? `
          <div class="card">
            <div class="flex items-center justify-between wrap gap-2 mb-2">
              <div style="font-weight:650;">Preview (${selectedPreviewIds.size}/${previewItems.length} included · ${previewItems.filter((x) => selectedPreviewIds.has(x.id)).reduce((a, q) => a + (q.marks || 0), 0)} marks)</div>
              <div class="flex gap-1">
                <button class="btn-ghost btn-sm" id="prev-sel-all">Select All</button>
                <button class="btn-ghost btn-sm" id="prev-sel-none">Deselect All</button>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${previewItems.map((q, idx) => `
                <div class="flex items-center justify-between gap-2" style="padding:7px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-alt,#faf9f6);font-size:13px;">
                  <label class="flex items-center gap-2" style="cursor:pointer;flex:1;">
                    <input type="checkbox" data-prev-chk="${escHtml(q.id)}" ${selectedPreviewIds.has(q.id) ? 'checked' : ''} />
                    <span><strong>Q${idx + 1}${q.is_extended_response ? '*' : ''}.</strong> ${escHtml(q.title)} — <span class="badge">${escHtml(q.spec_code)}</span> <span class="muted">(${q.marks}m)</span></span>
                  </label>
                  <div class="flex gap-1">
                    <button type="button" class="btn-ghost btn-sm" data-prev-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                    <button type="button" class="btn-ghost btn-sm" data-prev-dn="${idx}" ${idx === previewItems.length - 1 ? 'disabled' : ''}>↓</button>
                    <button type="button" class="btn-ghost btn-sm" data-prev-rm="${idx}">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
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
    container.querySelector('#gen-qual')?.addEventListener('change', (e) => {
      genQual = e.target.value;
      genPaperCode = genQual.startsWith('AS') ? (genTrack === 'comp_02' ? 'H046/02' : 'H046/01') : (genTrack === 'comp_02' ? 'H446/02' : 'H446/01');
      render();
    });
    container.querySelector('#gen-code')?.addEventListener('input', (e) => { genPaperCode = e.target.value; });
    container.querySelector('#gen-dur')?.addEventListener('input', (e) => { genDuration = e.target.value; });
    container.querySelector('#gen-track')?.addEventListener('change', (e) => {
      genTrack = e.target.value;
      genTopics.clear();
      genPaperCode = genQual.startsWith('AS') ? (genTrack === 'comp_02' ? 'H046/02' : 'H046/01') : (genTrack === 'comp_02' ? 'H446/02' : 'H446/01');
      genTitle = genTrack === 'comp_02' ? 'Practice Paper – Algorithms & programming' : 'Practice Paper – Computer systems';
      render();
    });
    container.querySelector('#gen-count')?.addEventListener('input', (e) => { genCount = Number(e.target.value || 8); });
    container.querySelector('#gen-ms')?.addEventListener('change', (e) => { genIncludeMs = e.target.checked; });
    container.querySelector('#gen-ws')?.addEventListener('change', (e) => { genWorkSpace = e.target.checked; });
    container.querySelector('#gen-topics-all')?.addEventListener('click', () => {
      allTopics.filter((t) => t.track === genTrack).forEach((t) => genTopics.add(t.id));
      render();
    });
    container.querySelector('#gen-topics-clear')?.addEventListener('click', () => { genTopics.clear(); render(); });
    container.querySelectorAll('[data-gt]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.gt;
      if (genTopics.has(id)) genTopics.delete(id); else genTopics.add(id);
      render();
    }));
    container.querySelector('#prev-sel-all')?.addEventListener('click', () => { previewItems.forEach((x) => selectedPreviewIds.add(x.id)); render(); });
    container.querySelector('#prev-sel-none')?.addEventListener('click', () => { selectedPreviewIds.clear(); render(); });
    container.querySelectorAll('[data-prev-chk]').forEach((cb) => cb.addEventListener('change', () => {
      if (cb.checked) selectedPreviewIds.add(cb.dataset.prevChk); else selectedPreviewIds.delete(cb.dataset.prevChk);
      render();
    }));
    container.querySelectorAll('[data-prev-up]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.prevUp);
      if (i > 0) { [previewItems[i - 1], previewItems[i]] = [previewItems[i], previewItems[i - 1]]; render(); }
    }));
    container.querySelectorAll('[data-prev-dn]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.prevDn);
      if (i < previewItems.length - 1) { [previewItems[i + 1], previewItems[i]] = [previewItems[i], previewItems[i + 1]]; render(); }
    }));
    container.querySelectorAll('[data-prev-rm]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.prevRm);
      selectedPreviewIds.delete(previewItems[i].id);
      previewItems.splice(i, 1);
      render();
    }));
    container.querySelector('#gen-preview-btn')?.addEventListener('click', async () => {
      const r = await api('/api/generate-pdf/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track: genTrack, topics: [...genTopics], count: genCount }),
      });
      previewItems = r.items || [];
      selectedPreviewIds = new Set(previewItems.map((x) => x.id));
      render();
    });
    container.querySelector('#gen-pdf-btn')?.addEventListener('click', async () => {
      let qids = previewItems.filter((x) => selectedPreviewIds.has(x.id)).map((x) => x.id);
      if (!previewItems.length) {
        const r = await api('/api/generate-pdf/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ track: genTrack, topics: [...genTopics], count: genCount }),
        });
        previewItems = r.items || [];
        selectedPreviewIds = new Set(previewItems.map((x) => x.id));
        qids = previewItems.map((x) => x.id);
      }
      if (!qids.length) { toast('No questions selected.', true); return; }
      toast('Building authentic 1:1 OCR vector PDF...');
      const blob = await api('/api/generate-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: genTitle,
          qualification: genQual,
          paper_code: genPaperCode,
          subtitle: genTrack === 'comp_02' ? 'Algorithms and programming' : 'Computer systems',
          duration_label: genDuration,
          question_ids: qids,
          preserve_order: true,
          include_solutions: genIncludeMs,
          working_space: genWorkSpace,
        }),
      });
      downloadBlobFile(blob, `${genTitle.replace(/[^a-z0-9_-]+/gi, '_')}.pdf`);
    });
    container.querySelector('#gen-sit-btn')?.addEventListener('click', () => {
      const qids = previewItems.filter((x) => selectedPreviewIds.has(x.id)).map((x) => x.id);
      navigate('timed_exam', { questionIds: qids, title: genTitle, paperType: genTrack });
    });
  };

  render();
}
