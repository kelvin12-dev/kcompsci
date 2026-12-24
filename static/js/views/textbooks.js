import { api, escHtml, navigate, openImageLightbox, resolveScanUrl } from '../app.js';

export async function renderTextbooksView(container, params = {}) {
  const res = await api('/api/textbooks');
  const sections = res.sections || [];
  const chapters = res.chapters || [];
  let secFilter = '';
  let searchQ = params.chapter ? String(params.chapter) : '';

  const render = () => {
    const ql = searchQ.trim().toLowerCase();
    const filteredSecs = sections.filter((s) => !secFilter || String(s.section_num) === secFilter);

    container.innerHTML = `
      <div class="card mb-3">
        <div class="flex items-center justify-between wrap gap-2">
          <div>
            <h2 style="margin:0;font-size:19px;">OCR AS &amp; A Level Computer Science — PG Online Textbook</h2>
            <div class="muted" style="font-size:13px;">Heathcote &amp; Heathcote · 12 compact Section PDFs (open right in browser), 64 Chapter objective summaries, Exercise scans &amp; direct links to Notes &amp; Flashcards.</div>
          </div>
          <div class="flex gap-2 wrap">
            <select id="tb-sec-filter">
              <option value="">All 12 Sections</option>
              ${sections.map((s) => `<option value="${s.section_num}" ${secFilter === String(s.section_num) ? 'selected' : ''}>Section ${s.section_num}: ${escHtml(s.title)}</option>`).join('')}
            </select>
            <input id="tb-search" type="text" placeholder="Search chapter or spec (e.g. 42, K-map)..." value="${escHtml(searchQ)}" style="width:230px;" />
          </div>
        </div>
      </div>

      ${filteredSecs.map((sec) => {
        const chs = chapters.filter((ch) => ch.section_num === sec.section_num && (!ql || `${ch.chapter_num} ${ch.title} ${ch.spec_code} ${(ch.objectives || []).join(' ')}`.toLowerCase().includes(ql)));
        if (!chs.length) return '';
        return `
          <div class="card mb-3">
            <div class="flex items-center justify-between wrap gap-2 mb-3">
              <div>
                <h3 style="margin:0;font-size:16.5px;">Section ${sec.section_num}: ${escHtml(sec.title)}</h3>
                <div class="muted" style="font-size:12px;">pp. ${sec.start_page}–${sec.end_page} (${sec.page_count} pages · ${sec.size_mb} MB)</div>
              </div>
              <a class="btn-primary btn-sm" href="${resolveScanUrl(sec.pdf_rel)}" target="_blank" rel="noopener">Open Section ${sec.section_num} PDF ↗</a>
            </div>
            <div class="grid-2" style="gap:12px;">
              ${chs.map((ch) => `
                <div style="border:1px solid var(--border);border-radius:10px;padding:13px 15px;background:var(--surface-alt,#faf9f6);">
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <div class="badge-row">
                      <span class="badge blue">Ch ${ch.chapter_num}</span>
                      <span class="badge">${escHtml(ch.spec_code)}</span>
                      ${ch.a_level_only ? '<span class="badge ext-badge">A-Level</span>' : '<span class="badge ok">AS &amp; AL</span>'}
                    </div>
                    <span class="muted" style="font-size:11.5px;">pp. ${ch.start_page}–${ch.end_page}</span>
                  </div>
                  <div style="font-weight:650;font-size:14.5px;margin-bottom:5px;">${escHtml(ch.title)}</div>
                  ${(ch.objectives || []).length ? `
                    <ul style="margin:4px 0 8px 17px;font-size:12.5px;color:var(--text-muted,#555);line-height:1.45;">
                      ${ch.objectives.slice(0, 4).map((o) => `<li>${escHtml(o)}</li>`).join('')}
                    </ul>
                  ` : ''}
                  <div class="flex wrap gap-1 mt-2">
                    <button class="btn btn-sm" data-tb-notes="${escHtml(ch.topic)}">Notes</button>
                    <button class="btn btn-sm" data-tb-fc="${ch.chapter_num}">Flashcards</button>
                    <button class="btn btn-sm" data-tb-qs="${escHtml(ch.topic)}">Past Qs</button>
                    ${(ch.exercise_images || []).map((rel, i) => `<button class="btn-ghost btn-sm" data-tb-ex="${resolveScanUrl(rel)}" data-tb-title="Ch ${ch.chapter_num}: ${escHtml(ch.title)} — Exercises">Exercises${i > 0 ? ` ${i + 1}` : ''}</button>`).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }).join('')}
    `;

    container.querySelector('#tb-sec-filter')?.addEventListener('change', (e) => { secFilter = e.target.value; render(); });
    container.querySelector('#tb-search')?.addEventListener('input', (e) => {
      searchQ = e.target.value;
      const p = e.target.selectionStart;
      render();
      const el = container.querySelector('#tb-search');
      if (el) { el.focus(); try { el.setSelectionRange(p, p); } catch (_) {} }
    });
    container.querySelectorAll('[data-tb-notes]').forEach((b) => b.addEventListener('click', () => navigate('notes', { topicId: b.dataset.tbNotes })));
    container.querySelectorAll('[data-tb-fc]').forEach((b) => b.addEventListener('click', () => navigate('flashcards', { chapter: Number(b.dataset.tbFc) })));
    container.querySelectorAll('[data-tb-qs]').forEach((b) => b.addEventListener('click', () => navigate('explore', { topic: b.dataset.tbQs })));
    container.querySelectorAll('[data-tb-ex]').forEach((b) => b.addEventListener('click', () => openImageLightbox(b.dataset.tbEx, b.dataset.tbTitle)));
  };

  render();
}
