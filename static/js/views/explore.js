import { api, downloadBlobFile, escHtml, navigate, openQuestionInSolve, state, toast } from '../app.js';

export async function renderExploreView(container, params = {}) {
  const tracks = state.bootstrap?.facets?.tracks || {};
  const years = state.bootstrap?.facets?.years || [];
  if (!state.exploreState) {
    state.exploreState = { track: '', topic: '', level: '', year: '', diff: '', sort: 'spec', extOnly: false, search: '', selected: [] };
  }
  const st = state.exploreState;
  if (st.diff === undefined) st.diff = '';
  if (st.sort === undefined) st.sort = 'spec';
  if (params.topic !== undefined) st.topic = params.topic;
  if (params.track !== undefined) st.track = params.track;
  const selected = new Set(st.selected || []);
  let lastItems = [];

  const diffTierFor = (q) => {
    const m = Number(q.marks || 0);
    if (q.is_extended_response || m >= 9) return 'challenge';
    if (m >= 7) return 'stretch';
    if (m >= 5) return 'core';
    return 'warmup';
  };

  const syncSetTray = () => {
    const pdfBtn = container.querySelector('#exp-make-pdf');
    if (pdfBtn) pdfBtn.textContent = `Build PDF (${selected.size})`;
    let tray = container.querySelector('#plumi-set-tray');
    if (selected.size === 0) { tray?.remove(); return; }
    if (!tray) {
      tray = document.createElement('div');
      tray.id = 'plumi-set-tray';
      tray.className = 'plumi-set-tray';
      container.appendChild(tray);
    }
    const selItems = lastItems.filter((x) => selected.has(x.id));
    const totalMarks = selItems.reduce((a, x) => a + Number(x.marks || 0), 0);
    const estMin = Math.max(5, Math.round(totalMarks * 1.25));
    tray.innerHTML = `
      <span style="font-weight:800;font-size:13px;">${selected.size} in set${totalMarks ? ` · ${totalMarks}m · ~${estMin}m` : ''}</span>
      <button type="button" class="btn-primary btn-sm" id="pst-sit-btn">▶ Sit Timed Set</button>
      <button type="button" class="btn btn-sm" id="pst-pdf-btn">⬇ Authentic OCR PDF</button>
      <button type="button" class="btn-ghost btn-sm" id="pst-clr-btn">✕ Clear</button>
    `;
    tray.querySelector('#pst-clr-btn')?.addEventListener('click', () => {
      selected.clear();
      st.selected = [];
      container.querySelectorAll('[data-sel-qid]').forEach((cb) => { cb.checked = false; });
      syncSetTray();
    });
    tray.querySelector('#pst-sit-btn')?.addEventListener('click', () => {
      navigate('timed_exam', { questionIds: [...selected], title: 'Custom OCR CS Timed Set', paperType: st.track || 'comp_01' });
    });
    tray.querySelector('#pst-pdf-btn')?.addEventListener('click', () => container.querySelector('#exp-make-pdf')?.click());
  };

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
    let items = (res.items || []).slice();
    if (st.diff) items = items.filter((q) => diffTierFor(q) === st.diff);
    if (st.sort === 'newest') items.sort((a, b) => (Number(b.year || 0) - Number(a.year || 0)) || String(a.id).localeCompare(String(b.id)));
    else if (st.sort === 'oldest') items.sort((a, b) => (Number(a.year || 0) - Number(b.year || 0)) || String(a.id).localeCompare(String(b.id)));
    else if (st.sort === 'marks_desc') items.sort((a, b) => Number(b.marks || 0) - Number(a.marks || 0));
    else if (st.sort === 'marks_asc') items.sort((a, b) => Number(a.marks || 0) - Number(b.marks || 0));
    lastItems = items;

    const listEl = container.querySelector('#exp-results');
    const cntEl = container.querySelector('#exp-count');
    if (cntEl) cntEl.textContent = `${items.length} shown (${res.total} total matching)`;
    if (!listEl) return;
    listEl.innerHTML = items.map((q) => {
      const dt = diffTierFor(q);
      const dtLabel = dt === 'challenge' ? 'Challenge' : (dt === 'stretch' ? 'Stretch' : (dt === 'core' ? 'Core' : 'Warm-up'));
      const stripe = q.track === 'comp_01' ? 'plumi-stripe-blue' : 'plumi-stripe-teal';
      return `
      <div class="card card-hover ${stripe}" style="display:flex;flex-direction:column;gap:7px;">
        <div class="flex items-center justify-between gap-2">
          <div class="badge-row">
            <input type="checkbox" data-sel-qid="${escHtml(q.id)}" ${selected.has(q.id) ? 'checked' : ''} />
            <span class="badge blue">${escHtml(q.paper)}</span>
            <span class="badge">${escHtml(q.spec_code || '')}</span>
            <span class="badge">${dtLabel}</span>
            ${q.is_extended_response ? '<span class="badge ext-badge">★ LoR</span>' : ''}
            <span class="badge">${q.marks || 0}m</span>
          </div>
          <button class="btn-primary btn-sm" data-open-qid="${escHtml(q.id)}">Solve →</button>
        </div>
        <div style="font-weight:650;font-size:14.5px;">${escHtml(q.title)}</div>
        <div class="muted" style="font-size:12.5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escHtml((q.plain_text || '').slice(0, 220))}</div>
      </div>
    `;
    }).join('') || '<div class="card muted">No matching questions. Try clearing a filter.</div>';

    listEl.querySelectorAll('[data-open-qid]').forEach((b) => b.addEventListener('click', () => openQuestionInSolve(b.dataset.openQid, { sourceMode: 'explore' })));
    listEl.querySelectorAll('[data-sel-qid]').forEach((cb) => cb.addEventListener('change', () => {
      if (cb.checked) selected.add(cb.dataset.selQid); else selected.delete(cb.dataset.selQid);
      st.selected = [...selected];
      syncSetTray();
    }));
    syncSetTray();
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
        <input id="exp-search" type="text" placeholder="Search question & mark-scheme wording (e.g. Dijkstra, thrashing, 3NF, LMC)..." value="${escHtml(st.search)}" style="flex:1;min-width:200px;" />
        <select id="exp-diff" style="width:auto;">
          <option value="" ${!st.diff ? 'selected' : ''}>All Difficulty</option>
          <option value="warmup" ${st.diff === 'warmup' ? 'selected' : ''}>Warm-up (1–4m)</option>
          <option value="core" ${st.diff === 'core' ? 'selected' : ''}>Core (5–6m)</option>
          <option value="stretch" ${st.diff === 'stretch' ? 'selected' : ''}>Stretch (7–8m)</option>
          <option value="challenge" ${st.diff === 'challenge' ? 'selected' : ''}>Challenge / LoR (9m+)</option>
        </select>
        <select id="exp-sort" style="width:auto;">
          <option value="spec" ${st.sort === 'spec' ? 'selected' : ''}>Sort: Spec Order</option>
          <option value="newest" ${st.sort === 'newest' ? 'selected' : ''}>Newest First</option>
          <option value="oldest" ${st.sort === 'oldest' ? 'selected' : ''}>Oldest First</option>
          <option value="marks_desc" ${st.sort === 'marks_desc' ? 'selected' : ''}>Most Marks</option>
          <option value="marks_asc" ${st.sort === 'marks_asc' ? 'selected' : ''}>Fewest Marks</option>
        </select>
        <label style="font-size:12.5px;display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="exp-ext" ${st.extOnly ? 'checked' : ''} /> ★ LoR
        </label>
        <button class="btn btn-sm" id="exp-sel-all">Select All</button>
        <button class="btn btn-sm" id="exp-quick-timed" title="Launch a quick 5-question timed mock from current results">⚡ 5-Q Timed Set</button>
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
  container.querySelector('#exp-diff')?.addEventListener('change', (e) => { st.diff = e.target.value; loadList(); });
  container.querySelector('#exp-sort')?.addEventListener('change', (e) => { st.sort = e.target.value; loadList(); });
  container.querySelector('#exp-sel-all')?.addEventListener('click', () => {
    lastItems.forEach((q) => selected.add(q.id));
    st.selected = [...selected];
    container.querySelectorAll('[data-sel-qid]').forEach((cb) => { cb.checked = true; });
    syncSetTray();
  });
  container.querySelector('#exp-quick-timed')?.addEventListener('click', () => {
    const pick = lastItems.slice(0, 5).map((q) => q.id);
    if (!pick.length) { toast('No matching questions for timed set.', true); return; }
    navigate('timed_exam', { questionIds: pick, title: 'Quick 5-Q OCR CS Timed Set', paperType: st.track || 'comp_01' });
  });
  let timer = null;
  container.querySelector('#exp-search')?.addEventListener('input', (e) => { st.search = e.target.value; clearTimeout(timer); timer = setTimeout(loadList, 200); });
  container.querySelector('#exp-clear')?.addEventListener('click', () => { state.exploreState = { track: '', topic: '', level: '', year: '', diff: '', sort: 'spec', extOnly: false, search: '', selected: [] }; renderExploreView(container, {}); });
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
