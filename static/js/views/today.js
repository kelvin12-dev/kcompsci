import { api, closeModal, escHtml, navigate, openModal, openQuestionInSolve, refreshBootstrap, resolveKmathsUrl, state, toast, trackLabel } from '../app.js';
import { computeMasteryTier, renderPlumiWeeklyCalendarHtml, wirePlumiWeeklyCalendar } from '../plumi_widgets.js';

let _csStyleHandler = null;

function greetingForHour() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export async function renderTodayView(container) {
  const [daily, wrongRes, analytics] = await Promise.all([
    api('/api/today'),
    api('/api/wrong-queue'),
    api('/api/analytics').catch(() => ({ topic_stats: [] })),
  ]);
  const counts = state.bootstrap?.counts || {};
  const wrongDue = wrongRes.counts?.due_now || 0;
  const wrongTotal = wrongRes.counts?.active || 0;
  const pct = daily.total ? Math.round((100 * daily.done) / daily.total) : 0;
  const topicStats = analytics.topic_stats || [];
  const weakest = topicStats.slice().sort((a, b) => {
    const ta = computeMasteryTier(a.attempted_q, a.avg_pct);
    const tb = computeMasteryTier(b.attempted_q, b.avg_pct);
    if (ta.order !== tb.order) return ta.order - tb.order;
    return (a.attempted_q || 0) - (b.attempted_q || 0);
  })[0];

  const renderCard = (q) => `
    <div class="card card-hover ${q.track === 'comp_01' ? 'plumi-stripe-blue' : 'plumi-stripe-teal'}" data-open-qid="${escHtml(q.id)}" style="cursor:pointer;display:flex;flex-direction:column;gap:8px;${q.slot_status === 'done' ? 'opacity:0.72;' : ''}">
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

  const isPlumi = document.body.dataset.style === 'scenic' || document.body.dataset.style === 'plumi';
  const userName = (state.bootstrap?.account?.display_name || 'Kelvin').split(' ')[0];
  const nextDaily = [...c1, ...c2].find((q) => q.slot_status !== 'done') || c1[0] || c2[0];

  const plumiHubHtml = isPlumi ? `
    <div class="plumi-scenic-hub">
      <div class="plumi-scenic-greeting">
        <h1>${greetingForHour()}, ${escHtml(userName)}!</h1>
        <p>Pick a subject and keep going.</p>
      </div>
      <button type="button" class="plumi-daily-cta" id="plumi-daily-btn">
        <span style="display:flex;align-items:center;gap:12px;">
          <span class="plumi-daily-icon">🎯</span>
          <span>
            <div style="font-weight:800;font-size:15.5px;">Daily ${daily.total}${daily.done ? ` (${daily.done}/${daily.total})` : ''}</div>
            <div style="font-size:12px;opacity:0.86;">Quick OCR exam questions, just tap</div>
          </span>
        </span>
        <span style="font-size:18px;font-weight:800;">→</span>
      </button>
      <div class="plumi-subjects-section">
        <div class="plumi-subjects-head"><span>Your subjects</span></div>
        <div class="plumi-subjects-grid">
          <button type="button" class="plumi-subject-card" data-ps-track="comp_01">
            <span class="plumi-subj-book blue">C1</span>
            <span><div style="font-weight:800;font-size:13.5px;">Computer Systems</div><div class="muted" style="font-size:11.5px;">OCR · H446/01</div></span>
          </button>
          <button type="button" class="plumi-subject-card" data-ps-track="comp_02">
            <span class="plumi-subj-book purple">C2</span>
            <span><div style="font-weight:800;font-size:13.5px;">Algorithms &amp; Prog.</div><div class="muted" style="font-size:11.5px;">OCR · H446/02</div></span>
          </button>
          <button type="button" class="plumi-subject-card" id="ps-notes-card">
            <span class="plumi-subj-book green">✎</span>
            <span><div style="font-weight:800;font-size:13.5px;">Spec Notes &amp; Cards</div><div class="muted" style="font-size:11.5px;">24 Units · 657 Cards</div></span>
          </button>
          <a class="plumi-subject-card dashed" href="${resolveKmathsUrl()}">
            <span>+ Open kmaths ↗</span>
          </a>
        </div>
      </div>
      ${renderPlumiWeeklyCalendarHtml('kcompsci')}
    </div>
  ` : '';

  container.innerHTML = `
    ${plumiHubHtml}
    ${wrongTotal > 0 ? `
      <div class="card mb-3" style="border-left:4px solid var(--warn, #b45309);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-weight:650;">Wrong Queue: ${wrongDue > 0 ? `${wrongDue} due now` : `${wrongTotal} scheduled for future Sundays`}</div>
          <div class="muted" style="font-size:12.5px;">Missed OCR CS questions return 4 weeks later on a Sunday so you retry fresh.</div>
        </div>
        <button class="btn-primary btn-sm" id="open-wrong-btn">Open Wrong Bank (${wrongTotal})</button>
      </div>
    ` : ''}

    ${!isPlumi ? `
    <div class="card hero-strip plumi-spiral-card mb-3" style="padding:26px 22px 20px;">
      <div class="flex items-center justify-between wrap gap-3">
        <div>
          <div class="muted" style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.06em;">${escHtml(daily.date || '')}</div>
          <h2 style="margin:4px 0 4px;font-size:23px;">Today's notebook, <em>ready to mark.</em> (${daily.done}/${daily.total})</h2>
          <div class="muted" style="font-size:13px;">2 Component 01 + 2 Component 02 · ${counts.spec_notes_reviewed || 0}/${counts.spec_notes_total || 24} spec notes reviewed · ${counts.flashcards_due || 0} flashcards due</div>
        </div>
        <div class="flex gap-2 wrap">
          <button class="btn" id="td-notes-btn">Spec Notes</button>
          <button class="btn" id="td-fc-btn">Flashcards (${counts.flashcards_due || 0})</button>
          <button class="btn-primary" id="td-start-btn">${daily.total ? 'Start First Question →' : 'Explore Questions'}</button>
        </div>
      </div>
      <div class="deck-progress-bar mt-3"><div class="deck-progress-fill" style="width:${pct}%;"></div></div>
    </div>
    ` : ''}

    ${weakest ? `
      <div class="plumi-targeted-banner">
        <div>
          <div style="font-weight:800;font-size:14px;">⚡ 10-Minute Targeted Session — ${escHtml(weakest.spec_code)} ${escHtml(weakest.short_name || weakest.name)}</div>
          <div class="muted" style="font-size:12.5px;">${weakest.attempted_q ? `Current average: ${weakest.avg_pct}% (${weakest.attempted_q}/${weakest.total_q} attempted)` : `Unattempted topic · ${weakest.total_q} OCR past-paper questions waiting`}</div>
        </div>
        <div class="flex gap-2 wrap">
          <button class="btn btn-sm" id="td-target-notes" data-topic="${escHtml(weakest.id)}">Notes</button>
          <button class="btn-primary btn-sm" id="td-target-go" data-topic="${escHtml(weakest.id)}">Practise Topic →</button>
        </div>
      </div>
    ` : ''}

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

    ${topicStats.length ? `
      <div class="card mb-3">
        <div class="flex items-center justify-between wrap gap-2 mb-2">
          <div>
            <div style="font-weight:750;font-size:15px;">OCR H446 Specification Mastery Map</div>
            <div class="muted" style="font-size:12px;">Click any unit to drill past-paper questions on that spec point.</div>
          </div>
          <div class="plumi-mastery-legend">
            <span><i class="plumi-mastery-dot plumi-tier-needs"></i>Needs work</span>
            <span><i class="plumi-mastery-dot plumi-tier-rusty"></i>Rusty</span>
            <span><i class="plumi-mastery-dot plumi-tier-dev"></i>Developing</span>
            <span><i class="plumi-mastery-dot plumi-tier-strong"></i>Strong</span>
            <span><i class="plumi-mastery-dot plumi-tier-unseen"></i>Unseen</span>
          </div>
        </div>
        <div class="plumi-mastery-grid" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:7px;">
          ${topicStats.map((t) => {
            const tier = computeMasteryTier(t.attempted_q, t.avg_pct);
            return `
              <button type="button" class="plumi-mastery-tile ${tier.cls}" data-map-topic="${escHtml(t.id)}" title="${escHtml(t.name)} — ${tier.label}">
                <span class="pmt-code">${escHtml(t.spec_code)}</span>
                <span class="pmt-name">${escHtml(t.short_name || t.name.replace(/^\d+\.\d+\.\d+[a-b]?\s*/, ''))}</span>
                <span class="pmt-meta">${t.attempted_q ? `${t.avg_pct}% · ${t.attempted_q}/${t.total_q}` : `0/${t.total_q}`}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}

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
  container.querySelector('#plumi-daily-btn')?.addEventListener('click', () => {
    if (nextDaily) openQuestionInSolve(nextDaily.id, { sourceMode: 'daily' });
    else navigate('explore');
  });
  container.querySelectorAll('[data-ps-track]').forEach((b) => b.addEventListener('click', () => navigate('explore', { track: b.dataset.psTrack })));
  container.querySelector('#ps-notes-card')?.addEventListener('click', () => navigate('notes'));
  if (isPlumi) {
    wirePlumiWeeklyCalendar(container, 'kcompsci', openModal, closeModal, () => renderTodayView(container), [
      'Comp 01 Daily', 'Flashcards (Ch 1–10)', 'Comp 02 Algorithms', 'SQL & Normalisation', 'Past Paper Qs', 'Weak Topic Drill', 'Sunday Wrong Bank',
    ]);
  }
  if (_csStyleHandler) window.removeEventListener('kstudio:stylechange', _csStyleHandler);
  _csStyleHandler = () => { if (state.currentView === 'today') renderTodayView(container); };
  window.addEventListener('kstudio:stylechange', _csStyleHandler);
  container.querySelector('#td-target-notes')?.addEventListener('click', (e) => navigate('notes', { topicId: e.currentTarget.dataset.topic }));
  container.querySelector('#td-target-go')?.addEventListener('click', (e) => navigate('explore', { topic: e.currentTarget.dataset.topic }));
  container.querySelectorAll('[data-map-topic]').forEach((b) => b.addEventListener('click', () => navigate('explore', { topic: b.dataset.mapTopic })));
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
