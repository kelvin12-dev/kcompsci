// kcompsci — Main SPA router, global state, Markdown/Code/KaTeX renderer, and UI helpers

import { initOfflineEngine, isStaticOrigin } from './offline_engine.js';
import { renderTodayView } from './views/today.js';
import { renderSolveView } from './views/solve.js';
import { renderSundayView } from './views/sunday.js';
import { renderCompletedView } from './views/completed.js';
import { renderFlashcardsView } from './views/flashcards.js';
import { renderExploreView } from './views/explore.js';
import { renderNotesView } from './views/notes.js';
import { renderTextbooksView } from './views/textbooks.js';
import { renderPapersView } from './views/papers.js';
import { renderTimedExamView } from './views/timed_exam.js';
import { renderAnalyticsView } from './views/analytics.js';
import { renderToolsView } from './views/tools.js';
import { initPlumiShell } from './plumi_widgets.js';

export const state = {
  bootstrap: null,
  currentView: 'today',
  viewParams: {},
  historyStack: [],
  exploreState: null,
  papersState: null,
  notesState: null,
  textbooksState: null,
  flashcardsState: null,
};

const VIEW_STATE_KEY_PREFIX = 'kcompsci_view_states_v1';
const THEME_STORAGE_KEY = 'kcompsci_theme_v1';

export function resolveKmathsUrl() {
  if (isStaticOrigin() || location.hostname.endsWith('github.io')) {
    return 'https://kelvin12-dev.github.io/kmaths/';
  }
  const host = location.hostname || '127.0.0.1';
  return `http://${host}:5050/`;
}

export const ICONS = {
  book: '📖',
  code: '💻',
  check: '✓',
  warn: '⚠',
  star: '★',
};

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function trackLabel(trackId) {
  if (trackId === 'comp_01') return 'Component 01';
  if (trackId === 'comp_02') return 'Component 02';
  return trackId || 'OCR CS';
}

export function resolveScanUrl(rel = '') {
  const raw = String(rel || '').trim();
  if (!raw) return '';
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  const r = raw.replace(/^\/+/, '');
  const staticBase = isStaticOrigin() ? new URL('../../', import.meta.url).toString() : '';
  if (r.startsWith('api/crops/')) {
    return staticBase ? `${staticBase}data/crops/${r.slice('api/crops/'.length)}` : `/${r}`;
  }
  if (r.startsWith('api/solution-crop-img/')) {
    return staticBase ? `${staticBase}data/solution_crops/${r.slice('api/solution-crop-img/'.length)}` : `/${r}`;
  }
  if (r.startsWith('api/topic-pdf/')) {
    return staticBase ? `${staticBase}data/topic_pdfs/${r.slice('api/topic-pdf/'.length)}` : `/${r}`;
  }
  if (r.startsWith('crops/')) {
    return staticBase ? `${staticBase}data/${r}` : `/api/crops/${r.slice('crops/'.length)}`;
  }
  if (r.startsWith('solution_crops/')) {
    return staticBase ? `${staticBase}data/${r}` : `/api/solution-crop-img/${r.slice('solution_crops/'.length)}`;
  }
  if (r.startsWith('topic_pdfs/')) {
    return staticBase ? `${staticBase}data/${r}` : `/api/topic-pdf/${r.slice('topic_pdfs/'.length)}`;
  }
  return staticBase ? `${staticBase}data/${r}` : `/${r}`;
}

export function getQuestionScans(q) {
  return q?.full_scan_images || q?.crop_images || [];
}

export function saveViewStates() {
  try {
    const out = {};
    for (const k of ['exploreState', 'papersState', 'notesState', 'textbooksState', 'flashcardsState']) {
      if (state[k] != null) out[k] = state[k];
    }
    sessionStorage.setItem(VIEW_STATE_KEY_PREFIX, JSON.stringify(out));
  } catch (_) {}
}

export function loadViewStates() {
  try {
    const raw = sessionStorage.getItem(VIEW_STATE_KEY_PREFIX);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    for (const k of ['exploreState', 'papersState', 'notesState', 'textbooksState', 'flashcardsState']) {
      if (parsed?.[k] != null) state[k] = parsed[k];
    }
  } catch (_) {}
}

export async function api(url, options = {}) {
  const res = await fetch(url, options);
  const ct = res.headers.get('Content-Type') || '';
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    if (ct.includes('json')) {
      try { const j = await res.json(); msg = j.error || msg; } catch (_) {}
    }
    throw new Error(msg);
  }
  if (ct.includes('application/pdf') || ct.includes('octet-stream')) {
    return res.blob();
  }
  return res.json();
}

export function toast(msg, isError = false) {
  const host = document.getElementById('toast-container');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'error' : ''}`;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => { el.remove(); }, 3400);
}

export function downloadBlobFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'kcompsci.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function openModal(title, htmlContent) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = htmlContent;
  document.getElementById('modal-backdrop').classList.remove('hidden');
  renderMathIn(document.getElementById('modal-body'));
}

export function closeModal() {
  document.getElementById('modal-backdrop')?.classList.add('hidden');
}

export function openImageLightbox(src, title = 'Scan') {
  openModal(title, `<div style="text-align:center;background:#fff;padding:10px;border-radius:8px;"><img src="${escHtml(src)}" style="max-width:100%;height:auto;" alt="${escHtml(title)}" /></div>`);
}

function inlineFormat(raw) {
  let s = escHtml(raw);
  // Markdown inline images (rare; block images handled separately)
  s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => `<img src="${escHtml(resolveScanUrl(src))}" alt="${escHtml(alt)}" class="question-crop-img q-inline-img" />`);
  // Inline code
  s = s.replace(/`([^`]+)`/g, (_, code) => `<code class="cs-inline-code">${code}</code>`);
  // Bold & italic (protect literal A* so it never opens an italic span across prose)
  s = s.replace(/\bA\*(?![A-Za-z0-9])/g, 'A@@AST@@');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/A@@AST@@/g, 'A*');
  return s;
}

const CODE_LANG_LABELS = {
  pseudocode: 'OCR Pseudocode (ERL)',
  sql: 'SQL (Appendix 5d)',
  lmc: 'LMC Assembly',
  html: 'HTML / CSS / JS',
  css: 'CSS (Appendix 5d)',
  js: 'JavaScript (Appendix 5d)',
  javascript: 'JavaScript (Appendix 5d)',
  python: 'Python',
  text: 'Trace / Reference',
};

export function formatMarkdownMath(src = '') {
  const text = String(src || '');
  if (!text.trim()) return '';
  // Extract fenced code blocks AND trusted inline SVG diagrams before escHtml
  const codeBlocks = [];
  const svgBlocks = [];
  let work = text.replace(/^[ \t]*```([a-zA-Z0-9_-]*)[ \t]*\r?\n([\s\S]*?)^[ \t]*```[ \t]*$/gm, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: (lang || 'pseudocode').toLowerCase(), code: code.replace(/\r?\n$/, '') });
    return `\n@@CS_CODE_${idx}@@\n`;
  });
  work = work.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, (svgHtml) => {
    const idx = svgBlocks.length;
    svgBlocks.push(svgHtml);
    return `\n@@CS_SVG_${idx}@@\n`;
  });

  const lines = work.split(/\r?\n/);
  const out = [];
  let inList = null; // 'ul' | 'ol'
  let inTable = false;

  const closeList = () => {
    if (inList) { out.push(`</${inList}>`); inList = null; }
  };
  const closeTable = () => {
    if (inTable) { out.push('</tbody></table></div>'); inTable = false; }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    const codeM = /^@@CS_CODE_(\d+)@@$/.exec(trimmed);
    if (codeM) {
      closeList();
      closeTable();
      const cb = codeBlocks[Number(codeM[1])];
      const lbl = CODE_LANG_LABELS[cb.lang] || cb.lang.toUpperCase();
      out.push(
        `<div class="cs-code-wrap"><div class="cs-code-hdr"><span>${escHtml(lbl)}</span><button type="button" class="copy-code-btn">Copy</button></div><pre class="cs-code-block" data-lang="${escHtml(cb.lang)}"><code>${escHtml(cb.code)}</code></pre></div>`
      );
      continue;
    }

    const svgM = /^@@CS_SVG_(\d+)@@$/.exec(trimmed);
    if (svgM) {
      closeList();
      closeTable();
      out.push(`<div class="note-diagram-wrap">${svgBlocks[Number(svgM[1])]}</div>`);
      continue;
    }

    const imgM = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
    if (imgM) {
      closeList();
      closeTable();
      out.push(`<div class="q-inline-diagram"><img src="${escHtml(resolveScanUrl(imgM[2]))}" alt="${escHtml(imgM[1])}" class="question-crop-img q-inline-img" /></div>`);
      continue;
    }

    if (!trimmed) {
      closeList();
      closeTable();
      continue;
    }

    // Markdown tables
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      closeList();
      const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
      if (!inTable) {
        const nextTrim = (lines[i + 1] || '').trim();
        const isHdr = nextTrim.startsWith('|') && /^\|[\s:|\-]+\|$/.test(nextTrim);
        out.push('<div class="table-wrap"><table>');
        if (isHdr) {
          out.push(`<thead><tr>${cells.map((c) => `<th>${inlineFormat(c)}</th>`).join('')}</tr></thead><tbody>`);
        } else {
          out.push(`<tbody><tr>${cells.map((c) => `<td>${inlineFormat(c)}</td>`).join('')}</tr>`);
        }
        inTable = true;
      } else {
        out.push(`<tr>${cells.map((c) => `<td>${inlineFormat(c)}</td>`).join('')}</tr>`);
      }
      continue;
    } else {
      closeTable();
    }

    // Callout boxes: Examiner Trap / Worked Example / Mark Scheme
    // Recursively render inner markdown so tables, code blocks, and lists inside callouts look crisp!
    if (trimmed.startsWith('>')) {
      closeList();
      const callLines = [trimmed.replace(/^>\s?/, '')];
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('>')) {
        i += 1;
        callLines.push(lines[i].trim().replace(/^>\s?/, ''));
      }
      const fullBody = callLines.join('\n');
      const head = fullBody.slice(0, 90);
      const isTrap = /examiner trap|do not accept|avoid|common error|misconception|warning/i.test(head);
      const isEx = /worked example|worked trace|step-by-step|dry-run|trace:|walkthrough/i.test(head);
      const cls = isTrap ? 'trap-callout' : (isEx ? 'example-callout' : 'ms-callout');
      const innerHtml = fullBody.trim() ? formatMarkdownMath(fullBody) : '';
      out.push(`<div class="${cls}">${innerHtml}</div>`);
      continue;
    }

    // Headings
    const hm = /^(#{1,4})\s+(.*)$/.exec(trimmed);
    if (hm) {
      closeList();
      const lvl = Math.min(4, Math.max(3, hm[1].length + 1));
      out.push(`<h${lvl}>${inlineFormat(hm[2])}</h${lvl}>`);
      continue;
    }

    // Lists
    const ulM = /^[-*•]\s+(.*)$/.exec(trimmed);
    if (ulM) {
      if (inList !== 'ul') { closeList(); out.push('<ul>'); inList = 'ul'; }
      out.push(`<li>${inlineFormat(ulM[1])}</li>`);
      continue;
    }
    const olM = /^\d+\.\s+(.*)$/.exec(trimmed);
    if (olM) {
      if (inList !== 'ol') { closeList(); out.push('<ol>'); inList = 'ol'; }
      out.push(`<li>${inlineFormat(olM[1])}</li>`);
      continue;
    }

    closeList();
    out.push(`<p>${inlineFormat(trimmed)}</p>`);
  }
  closeList();
  closeTable();
  return out.join('\n');
}

export function wireCodeCopyButtons(root) {
  if (!root) return;
  root.querySelectorAll('.copy-code-btn').forEach((btn) => {
    if (btn.dataset.wired) return;
    btn.dataset.wired = '1';
    btn.addEventListener('click', async () => {
      const codeEl = btn.closest('.cs-code-wrap')?.querySelector('code');
      if (!codeEl) return;
      try {
        await navigator.clipboard.writeText(codeEl.textContent || '');
        btn.textContent = 'Copied ✓';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
      } catch (_) {
        toast('Could not copy code.', true);
      }
    });
  });
}

export function renderMathIn(el) {
  if (!el || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
      ],
      throwOnError: false,
      ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'],
    });
  } catch (_) {}
}

export async function refreshBootstrap() {
  const b = await api('/api/bootstrap');
  state.bootstrap = b;
  const c = b.counts || {};
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val); };
  setText('nav-today-badge', `${c.today_total || 4}`);
  setText('nav-wrong-badge', `${c.wrong_active || 0}`);
  setText('nav-fc-badge', `${c.flashcards_due || 0}`);
  setText('nav-notes-badge', `${c.spec_notes_total || 24}`);
  setText('sidebar-streak', `${c.streak_days || 0} day${c.streak_days === 1 ? '' : 's'}`);
  setText('topbar-bank-count', `${b.facets?.total_questions || 0} Qs · ${b.facets?.total_papers || 0} papers`);
  const acct = b.account || { display_name: 'Kelvin' };
  setText('account-btn-label', acct.display_name || acct.username || 'Kelvin');
  setText('account-btn-avatar', (acct.display_name || 'K')[0].toUpperCase());
  return b;
}

const VIEW_TITLES = {
  today: 'Today',
  solve: 'Solve Question',
  sunday: 'Wrong Bank',
  completed: 'Done & Notes',
  flashcards: 'Flashcards (64 Chapters)',
  explore: 'Questions by Topic',
  notes: 'OCR H446 Spec Notes',
  textbooks: 'PG Online Textbook',
  papers: 'Paper Builder & Past Papers',
  timed_exam: 'Online Mocks',
  analytics: 'Progress & Matrix',
  tools: 'Studio & Backup',
};

const VIEW_RENDERERS = {
  today: renderTodayView,
  solve: renderSolveView,
  sunday: renderSundayView,
  completed: renderCompletedView,
  flashcards: renderFlashcardsView,
  explore: renderExploreView,
  notes: renderNotesView,
  textbooks: renderTextbooksView,
  papers: renderPapersView,
  timed_exam: renderTimedExamView,
  analytics: renderAnalyticsView,
  tools: renderToolsView,
};

export async function navigate(view, params = {}, opts = {}) {
  if (!opts.isBack && state.currentView && state.currentView !== view) {
    state.historyStack.push({ view: state.currentView, params: state.viewParams });
    if (state.historyStack.length > 30) state.historyStack.shift();
  }
  document.body.classList.remove('q-fullscreen-mode');
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('open');
  state.currentView = view;
  state.viewParams = params || {};
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  const titleEl = document.getElementById('topbar-title');
  if (titleEl) titleEl.textContent = VIEW_TITLES[view] || 'kcompsci';
  const host = document.getElementById('app-content');
  if (!host) return;
  host.innerHTML = '<div class="loading-state">Loading...</div>';
  try {
    const wrapper = document.createElement('div');
    host.innerHTML = '';
    host.appendChild(wrapper);
    const fn = VIEW_RENDERERS[view] || renderTodayView;
    await fn(wrapper, state.viewParams);
    renderMathIn(wrapper);
    window.scrollTo({ top: 0, behavior: 'instant' });
  } catch (err) {
    console.error('View error:', view, err);
    host.innerHTML = `<div class="card" style="padding:24px;color:var(--danger);"><strong>Error loading view:</strong> ${escHtml(err.message)}</div>`;
  }
}

export function goBack() {
  const prev = state.historyStack.pop();
  if (prev) navigate(prev.view, prev.params, { isBack: true });
  else navigate('today', {}, { isBack: true });
}

export function openQuestionInSolve(qid, opts = {}) {
  navigate('solve', { questionId: qid, ...opts });
}

function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.body.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#10141c' : '#F7F6F2');
  const sideBtn = document.getElementById('theme-toggle-btn');
  if (sideBtn) sideBtn.textContent = t === 'dark' ? 'Light Mode' : 'Dark Mode';
  try { localStorage.setItem(THEME_STORAGE_KEY, t); } catch (_) {}
}

function openQuickFind() {
  openModal('Quick Find — Questions, Spec Notes & Flashcards', `
    <input id="qf-input" type="text" placeholder="Search topic, spec code (1.3.2), algorithm (A*), paper (2024)..." style="width:100%;margin-bottom:12px;" autofocus />
    <div id="qf-results" style="display:flex;flex-direction:column;gap:8px;max-height:55vh;overflow-y:auto;"></div>
  `);
  const inp = document.getElementById('qf-input');
  const out = document.getElementById('qf-results');
  let timer = null;
  const runSearch = async () => {
    const q = inp.value.trim();
    if (!q) {
      out.innerHTML = '<div class="muted" style="font-size:13px;">Try typing <code>pipelining</code>, <code>normalisation</code>, <code>Dijkstra</code>, <code>1.4.3</code>, or <code>2024</code>.</div>';
      return;
    }
    const [qsRes, notesRes] = await Promise.all([
      api(`/api/questions?search=${encodeURIComponent(q)}&limit=8`),
      api('/api/spec-notes'),
    ]);
    const ql = q.toLowerCase();
    const matchedNotes = (notesRes.items || []).filter((n) =>
      `${n.spec_code} ${n.title} ${n.module}`.toLowerCase().includes(ql)
    ).slice(0, 4);
    const matchedQs = qsRes.items || [];
    out.innerHTML = `
      ${matchedNotes.map((n) => `
        <button class="btn" style="justify-content:space-between;text-align:left;" data-qf-note="${escHtml(n.id)}">
          <span><strong>Spec Note:</strong> ${escHtml(n.title)}</span>
          <span class="badge blue">${escHtml(n.spec_code)}</span>
        </button>
      `).join('')}
      ${matchedQs.map((item) => `
        <button class="btn" style="justify-content:space-between;text-align:left;" data-qf-qid="${escHtml(item.id)}">
          <span>${escHtml(item.title)} · <span class="muted">${escHtml(item.spec_code || '')}</span></span>
          <span class="badge">${item.marks || 0}m</span>
        </button>
      `).join('')}
      ${(!matchedNotes.length && !matchedQs.length) ? '<div class="muted">No matches found.</div>' : ''}
    `;
    out.querySelectorAll('[data-qf-note]').forEach((b) => b.addEventListener('click', () => {
      closeModal();
      navigate('notes', { topicId: b.dataset.qfNote });
    }));
    out.querySelectorAll('[data-qf-qid]').forEach((b) => b.addEventListener('click', () => {
      closeModal();
      openQuestionInSolve(b.dataset.qfQid, { sourceMode: 'search' });
    }));
  };
  runSearch();
  inp?.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(runSearch, 180); });
  setTimeout(() => inp?.focus(), 60);
}

async function init() {
  if (window.__kcompsciAppBooted) return;
  window.__kcompsciAppBooted = true;
  await initOfflineEngine();
  loadViewStates();

  // Wire kmaths cross-app links (auto-switch localhost:5050 vs GitHub Pages)
  const kmUrl = resolveKmathsUrl();
  ['sidebar-kmaths-link', 'topbar-kmaths-link'].forEach((id) => {
    const a = document.getElementById(id);
    if (a) a.href = kmUrl;
  });

  // Always default to clean Light Notebook Studio unless user explicitly switched
  let savedTheme = 'light';
  try { savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'light'; } catch (_) {}
  applyTheme(savedTheme);
  initPlumiShell({ appKey: 'kcompsci', defaultCalcMode: 'basen' });

  const toggleTheme = () => {
    const next = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    api('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: next }),
    }).catch(() => {});
  };
  document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme);
  document.getElementById('topbar-theme-btn')?.addEventListener('click', toggleTheme);

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.view));
  });
  const setSidebarOpen = (on) => {
    document.getElementById('sidebar')?.classList.toggle('open', Boolean(on));
    document.getElementById('sidebar-backdrop')?.classList.toggle('open', Boolean(on));
  };
  const applySidebarCollapsed = (on) => {
    document.body.classList.toggle('sidebar-collapsed', Boolean(on));
    try { localStorage.setItem('kcompsci_sidebar_collapsed', on ? '1' : '0'); } catch (_) {}
  };
  try {
    if (localStorage.getItem('kcompsci_sidebar_collapsed') === '1') {
      document.body.classList.add('sidebar-collapsed');
    }
  } catch (_) {}

  document.getElementById('sidebar-collapse-btn')?.addEventListener('click', () => {
    applySidebarCollapsed(!document.body.classList.contains('sidebar-collapsed'));
  });
  document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
    if (window.innerWidth > 960) {
      document.body.classList.remove('plumi-lock-in');
      applySidebarCollapsed(false);
    } else {
      const isOpen = document.getElementById('sidebar')?.classList.contains('open');
      setSidebarOpen(!isOpen);
    }
  });
  document.getElementById('sidebar-close-btn')?.addEventListener('click', () => setSidebarOpen(false));
  document.getElementById('sidebar-backdrop')?.addEventListener('click', () => setSidebarOpen(false));
  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });
  document.getElementById('global-search-btn')?.addEventListener('click', openQuickFind);

  document.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openQuickFind();
    } else if (!typing && e.key === '/') {
      e.preventDefault();
      openQuickFind();
    } else if (!typing && e.key === '[') {
      document.body.classList.remove('plumi-lock-in');
      applySidebarCollapsed(!document.body.classList.contains('sidebar-collapsed'));
    } else if (e.key === 'Escape') {
      closeModal();
    }
  });

  if (isStaticOrigin() && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  await refreshBootstrap();
  await navigate('today', {}, { isBack: true });
}

init();
