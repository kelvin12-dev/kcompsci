import { api, downloadBlobFile, escHtml, navigate, openQuestionInSolve, state, toast } from '../app.js';

export async function renderExploreView(container, params = {}) {
  const tracks = state.bootstrap?.facets?.tracks || {};
  const years = state.bootstrap?.facets?.years || [];
  if (!state.exploreState) {
    state.exploreState = { track: '', topic: '', level: '', year: '', extOnly: false, search: '', selected: [] };
  }
  const st = state.exploreState;
  if (params.topic !== undefined) st.topic = params.topic;
  if (params.track !== undefined) st.track = params.track;
  const selected = new Set(st.selected || []);

  const allTopics = [
    ...((tracks.comp_01?.topics || []).map((t) => ({ ...t, track: 'comp_01' }))),
    ...((tracks.comp_02?.topics || []).map((t) => ({ ...t, track: 'comp_02' }))),
  ];

  const loadList = async () => {
    const qs = new URLSearchParams();
    if (st.track) qs.set('track', st.track);
    if (st.topic) qs.set('topic', st.topic);
    if (st.level) qs.set('level', st.level);
    if (st.year) qs.set('year', st.year);
    if (st.extOnly) qs.set('extended_only', '1');
    if (st.search) qs.set('search', st.search);
    qs.set('limit', '120');
    const res = await api(`/api/questions?${qs.toString()}`);
    const listEl = container.querySelector('#exp-results');
    const cntEl = container.querySelector('#exp-count');
    if (cntEl) cntEl.textContent = `${res.total} matching questions`;
    if (!listEl) return;
    listEl.innerHTML = (res.items || []).map((q) => `
      <div class="card" style="display:flex;flex-direction:column;gap:7px;">
        <div class="flex items-center justify-between gap-2">
          <div class="badge-row">
            <input type="checkbox" data-sel-qid="${escHtml(q.id)}" ${selected.has(q.id) ? 'checked' : ''} />
            <span class="badge blue">${escHtml(q.paper)}</span>
            <span class="badge">${escHtml(q.spec_code || '')}</span>
            ${q.is_extended_response ? '<span class="badge ext-badge">★ LoR</span>' : ''}
            <span class="badge">${q.marks || 0}m</span>
          </div>
          <button class="btn-primary btn-sm" data-open-qid="${escHtml(q.id)}">Solve →</button>
        </div>
        <div style="font-weight:650;font-size:14.5px;">${escHtml(q.title)}</div>
        <div class="muted" style="font-size:12.5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escHtml((q.plain_text || '').slice(0, 220))}</div>
      </div>
    `).join('') || '<div class="card muted">No matching questions. Try clearing a filter.</div>';

    listEl.querySelectorAll('[data-open-qid]').forEach((b) => b.addEventListener('click', () => openQuestionInSolve(b.dataset.openQid, { sourceMode: 'explore' })));
    listEl.querySelectorAll('[data-sel-qid]').forEach((cb) => cb.addEventListener('change', () => {
      if (cb.checked) selected.add(cb.dataset.selQid); else selected.delete(cb.dataset.selQid);
      st.selected = [...selected];
      const pdfBtn = container.querySelector('#exp-make-pdf');
      if (pdfBtn) pdfBtn.textContent = `Build PDF (${selected.size})`;
    }));
  };

  container.innerHTML = `
    <div class="card mb-3">
      <div class="flex items-center justify-between wrap gap-2 mb-2">
        <div>
          <div style="font-weight:650;font-size:15.5px;">OCR Computer Science — Questions by Topic</div>
          <div class="muted" style="font-size:12.5px;" id="exp-count">Loading...</div>
        </div>
        <div class="flex gap-2 wrap">
          ${st.topic ? `<button class="btn btn-sm" id="exp-jump-notes">Read Spec Notes →</button>` : ''}
          <button class="btn-primary btn-sm" id="exp-make-pdf">Build PDF (${selected.size})</button>
        </div>
      </div>
      <div class="grid-4" style="gap:8px;">
        <select id="exp-track">
          <option value="">All Components</option>
          <option value="comp_01" ${st.track === 'comp_01' ? 'selected' : ''}>Component 01 (H446/01 · H046/01)</option>
          <option value="comp_02" ${st.track === 'comp_02' ? 'selected' : ''}>Component 02 (H446/02 · H046/02)</option>
        </select>
        <select id="exp-topic">
          <option value="">All 24 Spec Subtopics</option>
          ${allTopics.filter((t) => !st.track || t.track === st.track).map((t) => `<option value="${escHtml(t.id)}" ${st.topic === t.id ? 'selected' : ''}>${escHtml(t.name)}</option>`).join('')}
        </select>
        <select id="exp-level">
          <option value="">A-Level &amp; AS</option>
          <option value="a_level" ${st.level === 'a_level' ? 'selected' : ''}>A-Level (H446) Only</option>
          <option value="as" ${st.level === 'as' ? 'selected' : ''}>AS-Level (H046) Only</option>
        </select>
        <select id="exp-year">
          <option value="">All Years</option>
          ${years.map((y) => `<option value="${y}" ${String(st.year) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
      </div>
      <div class="flex items-center wrap gap-2 mt-2">
        <input id="exp-search" type="text" placeholder="Search question & mark-scheme wording (e.g. Dijkstra, thrashing, 3NF, LMC)..." value="${escHtml(st.search)}" style="flex:1;min-width:220px;" />
        <label style="font-size:12.5px;display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="exp-ext" ${st.extOnly ? 'checked' : ''} /> ★ Extended Response (9/12m) only
        </label>
        <button class="btn-ghost btn-sm" id="exp-clear">Clear</button>
      </div>
    </div>
    <div id="exp-results" class="grid-2"></div>
  `;

  container.querySelector('#exp-track')?.addEventListener('change', (e) => { st.track = e.target.value; st.topic = ''; renderExploreView(container, {}); });
  container.querySelector('#exp-topic')?.addEventListener('change', (e) => { st.topic = e.target.value; loadList(); });
  container.querySelector('#exp-level')?.addEventListener('change', (e) => { st.level = e.target.value; loadList(); });
  container.querySelector('#exp-year')?.addEventListener('change', (e) => { st.year = e.target.value; loadList(); });
  container.querySelector('#exp-ext')?.addEventListener('change', (e) => { st.extOnly = e.target.checked; loadList(); });
  let timer = null;
  container.querySelector('#exp-search')?.addEventListener('input', (e) => { st.search = e.target.value; clearTimeout(timer); timer = setTimeout(loadList, 200); });
  container.querySelector('#exp-clear')?.addEventListener('click', () => { state.exploreState = { track: '', topic: '', level: '', year: '', extOnly: false, search: '', selected: [] }; renderExploreView(container, {}); });
  container.querySelector('#exp-jump-notes')?.addEventListener('click', () => navigate('notes', { topicId: st.topic }));
  container.querySelector('#exp-make-pdf')?.addEventListener('click', async () => {
    if (!selected.size) { toast('Tick at least 1 question checkbox first.', true); return; }
    toast('Generating OCR CS worksheet PDF...');
    const blob = await api('/api/generate-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'kcompsci Custom Worksheet', question_ids: [...selected], preserve_order: true, include_solutions: true, working_space: true }),
    });
    downloadBlobFile(blob, 'kcompsci_worksheet.pdf');
  });

  await loadList();
}
