import { api, closeModal, downloadBlobFile, escHtml, formatMarkdownMath, openModal, refreshBootstrap, renderMathIn, toast } from '../app.js';

let fcKeyHandler = null;

export async function renderFlashcardsView(container, params = {}) {
  if (fcKeyHandler) { document.removeEventListener('keydown', fcKeyHandler); fcKeyHandler = null; }
  let tab = (params.chapter || params.topic) ? 'study' : 'decks';
  let activeChapter = params.chapter || null;
  let activeTopic = params.topic || '';
  let practiceAll = false;
  let deckSearch = '';
  let dueQueue = [];
  let sessionHistory = [];
  let flipped = false;

  const decksRes = await api('/api/flashcards/decks');
  const sections = decksRes.sections || [];
  const totalCards = sections.reduce((a, s) => a + (s.total || 0), 0) + (decksRes.custom_count || 0);
  const totalDue = sections.reduce((a, s) => a + (s.due || 0), 0);

  const loadStudyQueue = async () => {
    const qs = new URLSearchParams();
    if (activeChapter) qs.set('chapter', String(activeChapter));
    if (activeTopic) qs.set('topic', activeTopic);
    if (practiceAll) qs.set('all', '1');
    qs.set('limit', '80');
    const res = await api(`/api/flashcards/due?${qs.toString()}`);
    dueQueue = res.items || [];
    sessionHistory = [];
    flipped = false;
  };

  if (tab === 'study') await loadStudyQueue();

  const render = () => {
    const cur = dueQueue[0];
    const deckLabel = activeChapter
      ? `Chapter ${activeChapter}`
      : (activeTopic ? `Topic ${activeTopic}` : 'All Due Decks');

    const ql = deckSearch.trim().toLowerCase();

    container.innerHTML = `
      <div class="flex items-center justify-between wrap gap-2 mb-3">
        <div class="tabs">
          <button class="tab-btn ${tab === 'decks' ? 'active' : ''}" data-tab="decks">64 Chapter Decks (${totalCards})</button>
          <button class="tab-btn ${tab === 'study' ? 'active' : ''}" data-tab="study">Study (${dueQueue.length || totalDue})</button>
          <button class="tab-btn ${tab === 'browse' ? 'active' : ''}" data-tab="browse">Search All Cards</button>
        </div>
        <div class="flex gap-2 wrap">
          <button class="btn btn-sm" id="imp-exp-fc-btn">⇄ Import / Export</button>
          <button class="btn-primary btn-sm" id="new-fc-btn">+ New Card</button>
        </div>
      </div>

      ${tab === 'decks' ? `
        <div class="card mb-3" style="padding:14px 18px;">
          <div class="flex items-center justify-between wrap gap-2">
            <div>
              <div style="font-weight:650;">PG Online OCR CS — 12 Sections &amp; 64 Subtopic Chapter Decks</div>
              <div class="muted" style="font-size:12.5px;">Written directly from official OCR mark-scheme wording + examiner traps. FSRS-4.5 schedules every review.</div>
            </div>
            <div class="flex gap-2 wrap">
              <input id="deck-search-inp" type="text" placeholder="Filter chapter or spec code..." value="${escHtml(deckSearch)}" style="width:220px;" />
              <button class="btn-primary btn-sm" id="study-all-due-btn">Study Due (${totalDue})</button>
            </div>
          </div>
        </div>
        ${sections.map((sec) => {
          const chs = (sec.chapters || []).filter((ch) => !ql || `${ch.chapter_num} ${ch.title} ${ch.spec_code} ${sec.title}`.toLowerCase().includes(ql));
          if (!chs.length) return '';
          return `
            <div class="mb-3">
              <div class="flex items-center justify-between mb-2">
                <h3 style="margin:0;font-size:15.5px;">Section ${sec.section_num}: ${escHtml(sec.title)}</h3>
                <span class="muted" style="font-size:12px;">${sec.total} cards · ${sec.due} due · ${sec.mastered} mastered</span>
              </div>
              <div class="deck-grid">
                ${chs.map((ch) => {
                  const pct = ch.total ? Math.round((100 * ch.mastered) / ch.total) : 0;
                  return `
                    <button type="button" class="deck-card" data-open-ch="${ch.chapter_num}">
                      <div class="flex items-center justify-between gap-2">
                        <span class="badge blue">Ch ${ch.chapter_num} · ${escHtml(ch.spec_code)}</span>
                        ${ch.a_level_only ? '<span class="badge ext-badge" style="font-size:10px;">A-Level</span>' : ''}
                      </div>
                      <div style="font-weight:650;font-size:14px;">${escHtml(ch.title)}</div>
                      <div class="muted" style="font-size:12px;">${ch.total} cards · <strong>${ch.due} due</strong> · ${pct}% mastered</div>
                      <div class="deck-progress-bar"><div class="deck-progress-fill" style="width:${pct}%;"></div></div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}
      ` : tab === 'study' ? `
        <div class="flex items-center justify-between wrap gap-2 mb-2">
          <div class="badge-row">
            <span class="badge blue">${escHtml(deckLabel)}</span>
            <span class="badge">${dueQueue.length} remaining</span>
            ${activeChapter || activeTopic ? `<button class="btn-ghost btn-sm" id="fc-reset-scope">All Decks</button>` : ''}
          </div>
          <label style="font-size:12.5px;display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="fc-practice-all" ${practiceAll ? 'checked' : ''} /> Practice all cards (ignore due date)
          </label>
        </div>
        ${!cur ? `
          <div class="card" style="text-align:center;padding:40px 24px;">
            <div style="font-size:17px;font-weight:650;">Deck complete!</div>
            <div class="muted mt-1">All due cards in this deck are reviewed. Toggle "Practice all cards" to drill again or pick another chapter.</div>
            <button class="btn-primary btn-sm mt-3" id="fc-back-decks">← Back to 64 Decks</button>
          </div>
        ` : `
          <div class="flashcard-stage">
            <div class="plumi-progress-squares" title="Session progress squares (red=Again, amber=Hard, teal=Good, blue=Easy)">
              ${sessionHistory.slice(-24).map((h, i) => `<span class="plumi-psq g${h.grade}">${i + 1}</span>`).join('')}
              <span class="plumi-psq current">${sessionHistory.length + 1}</span>
              ${Array.from({ length: Math.min(18, Math.max(0, dueQueue.length - 1)) }, (_, i) => `<span class="plumi-psq">${sessionHistory.length + i + 2}</span>`).join('')}
            </div>
            <div class="flashcard-face plumi-index-card" style="padding:26px;">
              <div class="flex items-center justify-between wrap gap-2 mb-2">
                <div class="badge-row">
                  <span class="badge blue">Ch ${cur.chapter_num || '—'} · ${escHtml(cur.spec_code || '')}</span>
                  ${cur.chapter_title ? `<span class="badge">${escHtml(cur.chapter_title)}</span>` : ''}
                  ${cur.source_tag ? `<span class="badge">${escHtml(cur.source_tag)}</span>` : ''}
                </div>
                <span class="muted" style="font-size:12px;">${escHtml(cur.state || 'new')} · Reps: ${cur.reps || 0}</span>
              </div>
              <div class="muted mb-2" style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;">Front</div>
              <div class="notes-prose" style="font-size:16px;">${formatMarkdownMath(cur.front_content)}</div>
              ${flipped ? `
                <hr style="border:none;border-top:1px solid var(--border);margin:18px 0;" />
                <div class="muted mb-2" style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;">Back — Official Mark-Scheme Answer</div>
                <div class="notes-prose">${formatMarkdownMath(cur.back_content)}</div>
                <div class="mt-3">
                  <textarea id="study-fc-notes" rows="2" placeholder="Personal card note...">${escHtml(cur.notes || '')}</textarea>
                  <div class="flex justify-end mt-1"><button class="btn btn-sm" id="save-study-fc-note">Save Note</button></div>
                </div>
              ` : ''}
            </div>
            <div class="mt-3">
              ${!flipped ? `<button class="btn-primary full-width" id="fc-flip-btn">Show Answer (Space)</button>` : `
                <div class="grid-4 full-width">
                  <button class="btn" data-grade="1" style="border-color:var(--danger);color:var(--danger);">Again (${cur.interval_previews?.[1] || '10m'})</button>
                  <button class="btn" data-grade="2">Hard (${cur.interval_previews?.[2] || '1d'})</button>
                  <button class="btn-primary" data-grade="3">Good (${cur.interval_previews?.[3] || '3d'})</button>
                  <button class="btn" data-grade="4" style="border-color:var(--ok);color:var(--ok);">Easy (${cur.interval_previews?.[4] || '7d'})</button>
                </div>
              `}
            </div>
          </div>
        `}
      ` : `
        <div class="card mb-2"><input id="fc-browse-search" type="text" placeholder="Search all ${totalCards} flashcards..." style="width:100%;" /></div>
        <div id="fc-browse-results" class="grid-2"></div>
      `}
    `;

    renderMathIn(container);

    container.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', async () => {
      tab = b.dataset.tab;
      if (tab === 'study' && !dueQueue.length) await loadStudyQueue();
      render();
      if (tab === 'browse') loadBrowse('');
    }));
    container.querySelector('#deck-search-inp')?.addEventListener('input', (e) => {
      deckSearch = e.target.value;
      const p = e.target.selectionStart;
      render();
      const el = container.querySelector('#deck-search-inp');
      if (el) { el.focus(); try { el.setSelectionRange(p, p); } catch (_) {} }
    });
    container.querySelector('#study-all-due-btn')?.addEventListener('click', async () => {
      activeChapter = null; activeTopic = ''; practiceAll = false; tab = 'study';
      await loadStudyQueue();
      render();
    });
    container.querySelectorAll('[data-open-ch]').forEach((b) => b.addEventListener('click', async () => {
      activeChapter = Number(b.dataset.openCh); activeTopic = ''; practiceAll = true; tab = 'study';
      await loadStudyQueue();
      render();
    }));
    container.querySelector('#fc-reset-scope')?.addEventListener('click', async () => {
      activeChapter = null; activeTopic = ''; tab = 'decks';
      render();
    });
    container.querySelector('#fc-back-decks')?.addEventListener('click', () => { tab = 'decks'; render(); });
    container.querySelector('#fc-practice-all')?.addEventListener('change', async (e) => {
      practiceAll = e.target.checked;
      await loadStudyQueue();
      render();
    });
    container.querySelector('#fc-flip-btn')?.addEventListener('click', () => { flipped = true; render(); });
    container.querySelectorAll('[data-grade]').forEach((b) => b.addEventListener('click', async () => {
      const grade = Number(b.dataset.grade);
      await api(`/api/flashcards/${encodeURIComponent(cur.id)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grade }),
      });
      sessionHistory.push({ id: cur.id, grade });
      dueQueue.shift();
      flipped = false;
      await refreshBootstrap();
      render();
    }));
    container.querySelector('#save-study-fc-note')?.addEventListener('click', async () => {
      const notes = container.querySelector('#study-fc-notes').value;
      await api(`/api/flashcards/${encodeURIComponent(cur.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes }),
      });
      cur.notes = notes;
      toast('Card note saved.');
    });

    const loadBrowse = async (q) => {
      const host = container.querySelector('#fc-browse-results');
      if (!host) return;
      const r = await api(`/api/flashcards?search=${encodeURIComponent(q)}`);
      host.innerHTML = (r.items || []).slice(0, 60).map((c) => `
        <div class="card">
          <div class="badge-row mb-1">
            <span class="badge blue">Ch ${c.chapter_num || '—'}</span>
            <span class="badge">${escHtml(c.spec_code || '')}</span>
          </div>
          <div style="font-weight:600;font-size:13.5px;">${formatMarkdownMath(c.front_content)}</div>
          <div class="muted mt-1" style="font-size:12.5px;">${formatMarkdownMath(c.back_content)}</div>
        </div>
      `).join('') || '<div class="muted">No matching cards.</div>';
      renderMathIn(host);
    };
    if (tab === 'browse') {
      loadBrowse('');
      container.querySelector('#fc-browse-search')?.addEventListener('input', (e) => loadBrowse(e.target.value));
    }

    if (fcKeyHandler) { document.removeEventListener('keydown', fcKeyHandler); fcKeyHandler = null; }
    fcKeyHandler = (e) => {
      if (tab !== 'study' || !dueQueue.length) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space' && !flipped) {
        e.preventDefault();
        container.querySelector('#fc-flip-btn')?.click();
      } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        container.querySelector(`[data-grade="${e.key}"]`)?.click();
      }
    };
    document.addEventListener('keydown', fcKeyHandler);

    container.querySelector('#imp-exp-fc-btn')?.addEventListener('click', () => {
      openModal('Import / Export Flashcards (Quizlet · Anki TSV · CSV)', `
        <div class="mb-3">
          <div style="font-weight:700;font-size:13.5px;margin-bottom:4px;">Import cards (one card per line)</div>
          <div class="muted" style="font-size:12px;margin-bottom:6px;">Supports Quizlet / Anki tab-separated (<code>front⇥back</code>), semicolon, pipe (<code>|</code>), or CSV.</div>
          <div class="grid-2 mb-2" style="gap:8px;">
            <input id="imp-ch" type="number" min="1" max="64" value="${activeChapter || 1}" placeholder="Chapter (1-64)" />
            <input id="imp-topic" type="text" value="${escHtml(activeTopic || 'cs_1_1_1')}" placeholder="Topic ID (e.g. cs_1_1_1)" />
          </div>
          <textarea id="imp-raw" rows="6" style="width:100%;font-family:ui-monospace,Consolas,monospace;font-size:12px;" placeholder="What is the Program Counter?\tHolds the memory address of the next instruction to be fetched."></textarea>
          <div class="flex justify-between items-center mt-2">
            <span class="muted" id="imp-preview" style="font-size:12px;">0 cards detected</span>
            <button type="button" class="btn-primary btn-sm" id="imp-do-btn">Import Cards</button>
          </div>
        </div>
        <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;" />
        <div class="flex items-center justify-between wrap gap-2">
          <span style="font-weight:700;font-size:13px;">Export deck backup</span>
          <div class="flex gap-2">
            <button type="button" class="btn btn-sm" id="exp-tsv-btn">⬇ Export TSV (Anki/Quizlet)</button>
            <button type="button" class="btn btn-sm" id="exp-json-btn">⬇ Export JSON</button>
          </div>
        </div>
      `);
      const parseLines = (txt) => txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
        for (const sep of ['\t', '|', ';', ',']) {
          if (line.includes(sep)) {
            const idx = line.indexOf(sep);
            return { front: line.slice(0, idx).trim(), back: line.slice(idx + 1).trim() };
          }
        }
        return null;
      }).filter((x) => x && x.front && x.back);

      document.getElementById('imp-raw')?.addEventListener('input', (e) => {
        const cnt = parseLines(e.target.value).length;
        const p = document.getElementById('imp-preview');
        if (p) p.textContent = `${cnt} card${cnt === 1 ? '' : 's'} detected`;
      });
      document.getElementById('imp-do-btn')?.addEventListener('click', async () => {
        const items = parseLines(document.getElementById('imp-raw').value);
        if (!items.length) { toast('Paste at least 1 valid front/back line.', true); return; }
        const ch = Number(document.getElementById('imp-ch').value || 1);
        const tp = document.getElementById('imp-topic').value || 'cs_1_1_1';
        for (const it of items.slice(0, 120)) {
          await api('/api/flashcards', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chapter_num: ch, topic: tp, front_content: it.front, back_content: it.back }),
          });
        }
        closeModal();
        await refreshBootstrap();
        toast(`Imported ${items.length} flashcard${items.length === 1 ? '' : 's'}!`);
        renderFlashcardsView(container, params);
      });
      document.getElementById('exp-tsv-btn')?.addEventListener('click', async () => {
        const all = await api('/api/flashcards');
        const tsv = (all.items || []).map((c) => `${String(c.front_content || '').replace(/[\t\r\n]+/g, ' ')}\t${String(c.back_content || '').replace(/[\t\r\n]+/g, ' ')}`).join('\n');
        downloadBlobFile(new Blob([tsv], { type: 'text/tab-separated-values;charset=utf-8' }), 'kcompsci_flashcards.tsv');
      });
      document.getElementById('exp-json-btn')?.addEventListener('click', async () => {
        const all = await api('/api/flashcards');
        downloadBlobFile(new Blob([JSON.stringify(all.items || [], null, 2)], { type: 'application/json' }), 'kcompsci_flashcards.json');
      });
    });

    container.querySelector('#new-fc-btn')?.addEventListener('click', () => {
      openModal('New Custom Flashcard', `
        <div class="grid-2" style="gap:8px;margin-bottom:8px;">
          <div>
            <label style="font-size:12px;font-weight:600;">Chapter (1–64)</label>
            <input id="nfc-ch" type="number" min="1" max="64" value="1" style="width:100%;" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:600;">Topic ID</label>
            <input id="nfc-topic" type="text" value="cs_1_1_1" style="width:100%;" />
          </div>
        </div>
        <label style="font-size:12px;font-weight:600;">Front</label>
        <textarea id="nfc-front" rows="3" style="width:100%;" placeholder="Question prompt..."></textarea>
        <label style="font-size:12px;font-weight:600;display:block;margin-top:8px;">Back (Mark-Scheme Points)</label>
        <textarea id="nfc-back" rows="4" style="width:100%;" placeholder="- Point 1 [1]\n- Point 2 [1]"></textarea>
        <div class="flex justify-end mt-3"><button class="btn-primary" id="nfc-save">Create Card</button></div>
      `);
      document.getElementById('nfc-save')?.addEventListener('click', async () => {
        await api('/api/flashcards', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chapter_num: Number(document.getElementById('nfc-ch').value || 0),
            topic: document.getElementById('nfc-topic').value || 'cs_1_1_1',
            front_content: document.getElementById('nfc-front').value,
            back_content: document.getElementById('nfc-back').value,
          }),
        });
        closeModal();
        await refreshBootstrap();
        toast('Custom flashcard created!');
        renderFlashcardsView(container, params);
      });
    });
  };

  render();
}
