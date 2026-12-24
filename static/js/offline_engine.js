// kcompsci Standalone Offline Engine (GitHub Pages / iPad PWA)
// Uses strictly isolated `kcompsci_*` storage keys so it NEVER collides with `kmaths`
// on the shared https://kelvin12-dev.github.io origin.

const DB_NAME = 'kcompsci_standalone_v1';
const DB_VERSION = 1;
const BASE_URL = new URL('../../', import.meta.url).toString();
const rawFetch = window.fetch.bind(window);

export function isStaticOrigin() {
  return Boolean(window.KMATHS_STATIC_HOST) || location.hostname.endsWith('github.io') || location.protocol === 'file:';
}

const mem = {
  loaded: false,
  catalog: [],
  qMap: new Map(),
  papers: [],
  similarity: {},
  specNotes: [],
  masterFc: [],
  textbooks: { sections: [], chapters: [] },
  user: {
    attempts: [],
    wrong_queue: [],
    daily_sets: [],
    question_notes: [],
    spec_notes_progress: {},
    flashcards: {}, // master_id or custom_id -> card state
    custom_flashcards: [],
    timed_exams: [],
    settings: { theme: 'light', spoiler_safe: 'false', target_retention: '0.90' },
  },
};

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function sundayIn4WeeksStr() {
  const d = new Date();
  d.setDate(d.getDate() + 28);
  const delta = (7 - d.getDay()) % 7;
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('user')) req.result.createObjectStore('user');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveUser() {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('user', 'readwrite');
      tx.objectStore('user').put(mem.user, 'state_v1');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {}
}

async function loadUser() {
  try {
    const db = await openDb();
    const val = await new Promise((resolve) => {
      const tx = db.transaction('user', 'readonly');
      const r = tx.objectStore('user').get('state_v1');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    });
    if (val && typeof val === 'object') {
      mem.user = { ...mem.user, ...val, settings: { ...mem.user.settings, ...(val.settings || {}) } };
    }
  } catch (_) {}
}

async function ensureLoaded() {
  if (mem.loaded) return;
  const getJ = async (fn, fallback) => {
    try {
      const r = await rawFetch(`${BASE_URL}data/${fn}`);
      return r.ok ? await r.json() : fallback;
    } catch (_) {
      return fallback;
    }
  };
  const [cat, papers, sim, notes, fcs, tbs] = await Promise.all([
    getJ('catalog.json', []),
    getJ('papers_index.json', []),
    getJ('similarity.json', {}),
    getJ('spec_notes.json', []),
    getJ('flashcards_master.json', []),
    getJ('textbooks_index.json', { sections: [], chapters: [] }),
  ]);
  mem.catalog = cat;
  mem.qMap = new Map(cat.map((q) => [q.id, q]));
  mem.papers = papers;
  mem.similarity = sim;
  mem.specNotes = notes;
  mem.masterFc = fcs;
  mem.textbooks = tbs;
  // Seed any new master flashcards cleanly
  const now = nowIso();
  for (const mc of fcs) {
    if (!mem.user.flashcards[mc.master_id]) {
      mem.user.flashcards[mc.master_id] = {
        id: mc.master_id,
        master_id: mc.master_id,
        track: mc.track,
        topic: mc.topic,
        section_num: mc.section_num,
        chapter_num: mc.chapter_num,
        source_tag: mc.source_tag || '',
        a_level_only: Boolean(mc.a_level_only),
        front_content: mc.front_content,
        back_content: mc.back_content,
        notes: '',
        stability: 0,
        difficulty: 5,
        elapsed_days: 0,
        scheduled_days: 0,
        reps: 0,
        lapses: 0,
        state: 'new',
        due_date: now,
        last_review: null,
      };
    }
  }
  mem.loaded = true;
}

const FSRS_W = [0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.34, 1.26, 0.29, 2.61];
function fsrsNext(card, grade) {
  const g = Math.max(1, Math.min(4, Number(grade || 3)));
  const now = Date.now();
  let s = Number(card.stability || 0);
  let d = Number(card.difficulty || 5);
  let lapses = Number(card.lapses || 0);
  let reps = Number(card.reps || 0) + 1;
  let schedDays = 1;
  let st = 'review';
  if (card.state === 'new' || s <= 0) {
    s = FSRS_W[g - 1];
    d = Math.min(10, Math.max(1, FSRS_W[4] - FSRS_W[5] * (g - 3)));
    if (g === 1) { schedDays = 0.01; st = 'learning'; lapses++; }
    else if (g === 2) { schedDays = 1; st = 'learning'; }
    else if (g === 3) { schedDays = 3; }
    else { schedDays = 7; }
  } else {
    const elapsed = card.last_review ? Math.max(0, (now - Date.parse(card.last_review)) / 86400000) : 0;
    const r = Math.pow(1 + elapsed / (9 * Math.max(0.1, s)), -1);
    d = Math.min(10, Math.max(1, d - FSRS_W[6] * (g - 3)));
    if (g === 1) {
      s = Math.max(0.4, FSRS_W[11] * Math.pow(d, -FSRS_W[12]) * (Math.pow(s + 1, FSRS_W[13]) - 1));
      schedDays = 0.01;
      st = 'relearning';
      lapses++;
    } else {
      s = s * (1 + Math.exp(FSRS_W[8]) * (11 - d) * Math.pow(s, -FSRS_W[9]) * (Math.exp(FSRS_W[10] * (1 - r)) - 1) * (g === 2 ? FSRS_W[15] : 1) * (g === 4 ? FSRS_W[16] : 1));
      schedDays = Math.max(1, Math.round(s * 9 * (1 / 0.9 - 1) * (g === 2 ? 0.8 : 1) * 10) / 10);
    }
  }
  return {
    stability: Math.round(s * 10000) / 10000,
    difficulty: Math.round(d * 10000) / 10000,
    scheduled_days: schedDays,
    reps,
    lapses,
    state: st,
    due_date: new Date(now + schedDays * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    last_review: nowIso(),
  };
}

function fmtInt(days) {
  if (days < 0.05) return '10m';
  if (days < 1) return `${Math.max(1, Math.round(days * 24))}h`;
  if (days < 30) return `${Math.round(days)}d`;
  return `${Math.round((days / 30) * 10) / 10}mo`;
}

function enrichCard(c) {
  const ch = (mem.textbooks.chapters || []).find((x) => x.chapter_num === c.chapter_num);
  const sec = (mem.textbooks.sections || []).find((x) => x.section_num === c.section_num);
  const previews = {};
  for (const g of [1, 2, 3, 4]) previews[g] = fmtInt(fsrsNext(c, g).scheduled_days);
  return {
    ...c,
    chapter_title: ch?.title || '',
    spec_code: ch?.spec_code || '',
    section_title: sec?.title || '',
    is_due: (c.due_date || '') <= nowIso(),
    interval_previews: previews,
    topic_info: { id: c.topic, name: ch?.title || c.topic },
  };
}

function enrichQ(q) {
  if (!q) return null;
  const ch = (mem.textbooks.chapters || []).find((x) => x.chapter_num === q.chapter_num);
  return {
    ...q,
    topic_info: { id: q.topic, name: `${q.spec_code || ''} ${ch?.title || q.module || ''}`.trim() },
    chapter_info: ch || null,
  };
}

function allCards() {
  return [...Object.values(mem.user.flashcards), ...mem.user.custom_flashcards];
}

function jsonResp(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
}

function getOrBuildDaily(force = false) {
  const d = todayStr();
  let rows = mem.user.daily_sets.filter((r) => r.date_str === d);
  if (force || !rows.length) {
    mem.user.daily_sets = mem.user.daily_sets.filter((r) => r.date_str !== d);
    rows = [];
    const pick = (trk, n) => {
      const pool = mem.catalog.filter((q) => q.track === trk);
      const out = [];
      const seenT = new Set();
      let seed = 0;
      for (const ch of `${d}:${trk}`) seed = (seed * 31 + ch.charCodeAt(0)) % 1000003;
      const shuf = pool.slice().sort((a, b) => {
        const ha = Math.sin(seed + a.id.length * 17 + (a.question_number || 0) * 31);
        const hb = Math.sin(seed + b.id.length * 17 + (b.question_number || 0) * 31);
        return ha - hb;
      });
      for (const q of shuf) {
        if (out.length >= n) break;
        if (seenT.has(q.topic) && shuf.length > n) continue;
        seenT.add(q.topic);
        out.push(q);
      }
      return out;
    };
    ['comp_01', 'comp_02'].forEach((trk) => {
      pick(trk, 2).forEach((q, idx) => {
        const r = { date_str: d, track: trk, slot_index: idx, question_id: q.id, topic: q.topic, status: 'pending' };
        mem.user.daily_sets.push(r);
        rows.push(r);
      });
    });
    saveUser();
  }
  const groups = { comp_01: [], comp_02: [] };
  let done = 0;
  for (const r of rows) {
    const q = enrichQ(mem.qMap.get(r.question_id));
    if (!q) continue;
    q.slot_index = r.slot_index;
    q.slot_status = r.status;
    q.slot_label = `${r.track === 'comp_01' ? 'Comp 01' : 'Comp 02'} Q${r.slot_index + 1}`;
    if (r.status === 'done') done++;
    groups[r.track].push(q);
  }
  return { date: d, groups, total: rows.length, done };
}

function buildAnalytics() {
  const best = {};
  const daily = {};
  for (const a of mem.user.attempts) {
    const d = (a.attempted_at || '').slice(0, 10);
    if (d) daily[d] = (daily[d] || 0) + 1;
    const pct = a.max_marks ? a.marks_awarded / a.max_marks : 0;
    if (!best[a.question_id] || pct >= best[a.question_id].pct) {
      best[a.question_id] = { pct, marks: a.marks_awarded, max_marks: a.max_marks, outcome: a.outcome };
    }
  }
  const topicMap = new Map();
  for (const n of mem.specNotes) {
    topicMap.set(n.id, { id: n.id, spec_code: n.spec_code, name: n.title, short_name: n.title, module: n.module, track: n.track, total_q: 0, attempted_q: 0, pctSum: 0 });
  }
  for (const q of mem.catalog) {
    if (!topicMap.has(q.topic)) continue;
    const t = topicMap.get(q.topic);
    t.total_q++;
    if (best[q.id]) { t.attempted_q++; t.pctSum += best[q.id].pct; }
  }
  const topic_stats = Array.from(topicMap.values()).map((t) => ({ ...t, avg_pct: t.attempted_q ? Math.round((1000 * t.pctSum) / t.attempted_q) / 10 : 0 }));
  const paper_matrix = mem.papers.map((p) => {
    let done = 0;
    const cells = (p.question_ids || []).map((qid) => {
      const q = mem.qMap.get(qid);
      const st = best[qid];
      if (st) done++;
      return { qid, qnum: q?.question_number || 0, marks: q?.marks || 0, attempted: Boolean(st), pct: st ? Math.round(st.pct * 100) : null, score: st ? st.marks : null, outcome: st ? st.outcome : null };
    });
    return { id: p.id, title: p.title, paper: p.paper, track: p.track, year: p.year, is_as: p.is_as, done, total: cells.length, cells };
  });
  return {
    total_attempts: mem.user.attempts.length,
    unique_attempted: Object.keys(best).length,
    total_questions: mem.catalog.length,
    streak_days: Object.keys(daily).length ? 1 : 0,
    daily_counts: daily,
    topic_stats,
    paper_matrix,
    flashcards_total: allCards().length,
    flashcards_due: allCards().filter((c) => (c.due_date || '') <= nowIso()).length,
    spec_notes_reviewed: Object.values(mem.user.spec_notes_progress).filter((x) => x?.reviewed).length,
    spec_notes_total: mem.specNotes.length,
  };
}

async function buildClientPdf(questions, opts = {}) {
  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const SLICE_X0 = 28.0;
  const SLICE_X1 = 568.0;
  const Q_TOP_Y = 58.0;
  const Q_BOT_Y = 772.0;
  const INTER_Q_GAP = 20.0;
  const yTop = (topDownY) => PAGE_H - topDownY;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const cour = await doc.embedFont(StandardFonts.Courier);

  const title = String(opts.title || 'OCR Practice Examination Paper').trim();
  const qualification = String(opts.qualification || 'A Level Computer Science').trim();
  const paperCode = String(opts.paper_code || 'H446/01').trim();
  const subtitle = String(opts.subtitle || (paperCode.includes('02') ? 'Algorithms and programming' : 'Computer systems')).trim();
  const totalMarks = questions.reduce((a, q) => a + (Number(q.marks) || 6), 0);
  const autoMins = Math.max(15, Math.round((totalMarks * 150) / 140));
  const hrs = Math.floor(autoMins / 60);
  const mins = autoMins % 60;
  const autoDur = hrs && mins ? `${hrs} hour${hrs !== 1 ? 's' : ''} ${mins} minutes` : (hrs ? `${hrs} hour${hrs !== 1 ? 's' : ''}` : `${mins} minutes`);
  const durationLabel = String(opts.duration_label || autoDur).trim();
  const workingSpace = opts.working_space !== false;
  const includeSolutions = Boolean(opts.include_solutions);

  // Page 1 — Authentic Official OCR H446 Cover Page
  const cover = doc.addPage([PAGE_W, PAGE_H]);
  cover.drawText('OCR', { x: 95, y: yTop(82), size: 34, font: bold, color: rgb(0.14, 0.14, 0.14) });
  cover.drawText('Oxford Cambridge and RSA', { x: 96, y: yTop(95.5), size: 9.8, font, color: rgb(0.15, 0.15, 0.15) });
  cover.drawText(title.slice(0, 44), { x: 95, y: yTop(126), size: 19.5, font: bold });
  cover.drawText(qualification.slice(0, 48), { x: 95, y: yTop(152), size: 16, font: bold });
  cover.drawText(paperCode, { x: 95, y: yTop(177), size: 14, font: bold });
  const pcW = bold.widthOfTextAtSize(paperCode, 14);
  cover.drawText(subtitle.slice(0, 48), { x: 95 + pcW + 8, y: yTop(177), size: 14, font });
  cover.drawText(`Time allowed: ${durationLabel}`, { x: 95, y: yTop(199.5), size: 11, font: bold });

  // You can use / Do not use box
  cover.drawRectangle({ x: 95, y: yTop(326), width: 223, height: 116, borderColor: rgb(0, 0, 0), borderWidth: 0.8 });
  cover.drawText('You can use:', { x: 102, y: yTop(226), size: 9, font: bold });
  cover.drawText('• a ruler (cm/mm)', { x: 102, y: yTop(238), size: 9, font });
  cover.drawText('• an HB pencil', { x: 102, y: yTop(249.5), size: 9, font });
  cover.drawText('Do not use:', { x: 102, y: yTop(266), size: 9, font: bold });
  cover.drawText('• a calculator', { x: 102, y: yTop(278), size: 9, font });

  // Left vertical barcode & right horizontal barcode
  const vBars = [2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2, 2, 1, 1, 3, 1, 2, 1, 2, 1, 1, 3, 2, 1, 1, 2, 2, 1, 3, 1, 2, 1];
  let bcy = 224;
  vBars.forEach((bh, i) => {
    const st = bh * 1.65;
    if (bcy + st <= 334 && i % 2 === 0) cover.drawRectangle({ x: 21, y: yTop(bcy + st), width: 18, height: st, color: rgb(0, 0, 0) });
    bcy += st;
  });
  const hBars = [2, 1, 2, 1, 1, 3, 1, 2, 1, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 1, 2, 3, 1, 1, 2, 1, 2, 1, 1, 3, 2, 1, 1, 2, 2, 1];
  let bcx = 376;
  hBars.forEach((bw, i) => {
    const st = bw * 1.85;
    if (bcx + st <= 520 && i % 2 === 0) cover.drawRectangle({ x: bcx, y: yTop(320), width: st, height: 26, color: rgb(0, 0, 0) });
    bcx += st;
  });
  const bCode = `*${paperCode.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8)}*`.split('').join('   ');
  cover.drawText(bCode, { x: 382, y: yTop(329), size: 6.5, font: cour });

  // Candidate Details Box
  cover.drawRectangle({ x: 95, y: yTop(463), width: 443, height: 125, borderColor: rgb(0, 0, 0), borderWidth: 0.8 });
  const cMsg1 = 'Please write clearly in black ink. ';
  cover.drawText(cMsg1, { x: 103, y: yTop(359), size: 11, font });
  cover.drawText('Do not write in the barcodes.', { x: 103 + font.widthOfTextAtSize(cMsg1, 11), y: yTop(359), size: 11, font: bold });
  cover.drawText('Centre number', { x: 103, y: yTop(386.5), size: 11, font });
  for (let i = 0; i < 5; i++) cover.drawRectangle({ x: 186 + i * 24, y: yTop(394), width: 24, height: 23, borderColor: rgb(0, 0, 0), borderWidth: 0.7 });
  cover.drawText('Candidate number', { x: 326, y: yTop(386.5), size: 11, font });
  for (let i = 0; i < 4; i++) cover.drawRectangle({ x: 426 + i * 24, y: yTop(394), width: 24, height: 23, borderColor: rgb(0, 0, 0), borderWidth: 0.7 });
  cover.drawText('First name(s)', { x: 103, y: yTop(424.5), size: 11, font });
  cover.drawLine({ start: { x: 178, y: yTop(426) }, end: { x: 522, y: yTop(426) }, thickness: 0.6, color: rgb(0.35, 0.35, 0.35) });
  cover.drawText('Last name', { x: 103, y: yTop(451), size: 11, font });
  cover.drawLine({ start: { x: 178, y: yTop(452.5) }, end: { x: 522, y: yTop(452.5) }, thickness: 0.6, color: rgb(0.35, 0.35, 0.35) });

  // Instructions / Information / Advice
  let iy = 487;
  cover.drawText('INSTRUCTIONS', { x: 94.5, y: yTop(iy), size: 11, font: bold }); iy += 14;
  for (const ln of [
    '• Use black ink. You can use an HB pencil, but only for graphs and diagrams.',
    '• Write your answer to each question in the space provided. If you need extra space use',
    '   the lined pages at the end of this booklet. The question numbers must be clearly shown.',
  ]) { cover.drawText(ln, { x: 94.5, y: yTop(iy), size: 10.6, font }); iy += 13.5; }
  cover.drawText('• Answer ', { x: 94.5, y: yTop(iy), size: 10.6, font });
  const aw1 = font.widthOfTextAtSize('• Answer ', 10.6);
  cover.drawText('all', { x: 94.5 + aw1, y: yTop(iy), size: 10.6, font: bold });
  cover.drawText(' the questions.', { x: 94.5 + aw1 + bold.widthOfTextAtSize('all', 10.6), y: yTop(iy), size: 10.6, font });
  iy += 26;

  cover.drawText('INFORMATION', { x: 94.5, y: yTop(iy), size: 11, font: bold }); iy += 14;
  const drawMixed = (parts) => {
    let cx = 94.5;
    for (const [tx, fn] of parts) { cover.drawText(tx, { x: cx, y: yTop(iy), size: 10.6, font: fn }); cx += fn.widthOfTextAtSize(tx, 10.6); }
    iy += 13.5;
  };
  drawMixed([['• The total mark for this paper is ', font], [String(totalMarks), bold], ['.', font]]);
  drawMixed([['• The marks for each question are shown in brackets ', font], ['[ ]', bold], ['.', font]]);
  drawMixed([['• Quality of extended response will be assessed in questions marked with an asterisk (*).', font]]);
  const infoPagesY = iy; iy += 13.5;
  if (includeSolutions) drawMixed([['• Official OCR Mark Scheme scans are appended after the lined page.', font]]);
  iy += 13.5;
  cover.drawText('ADVICE', { x: 94.5, y: yTop(iy), size: 11, font: bold }); iy += 14;
  cover.drawText('• Read each question carefully before you start your answer.', { x: 94.5, y: yTop(iy), size: 10.6, font });

  cover.drawText('© OCR  [601/4911/5]', { x: 81.7, y: yTop(770), size: 8, font });
  cover.drawText('kcompsci Practice Paper (Official OCR H446 Vector Format)', { x: 81.7, y: yTop(780), size: 7.5, font, color: rgb(0.25, 0.25, 0.25) });
  cover.drawText('OCR is an exempt Charity', { x: 252, y: yTop(771), size: 8, font });
  cover.drawText('Turn over', { x: 488, y: yTop(779), size: 10, font: bold });

  // Cache loaded source PDFs & embedded PNGs
  const srcPdfCache = new Map();
  const loadSrcPdf = async (pdfRel) => {
    if (srcPdfCache.has(pdfRel)) return srcPdfCache.get(pdfRel);
    const r = await rawFetch(`${BASE_URL}${pdfRel.replace(/^\/+/, '')}`);
    if (!r.ok) return null;
    const loaded = await PDFDocument.load(await r.arrayBuffer());
    srcPdfCache.set(pdfRel, loaded);
    return loaded;
  };
  const embedPng = async (rel) => {
    const r = await rawFetch(`${BASE_URL}data/${rel.replace(/^\/+/, '')}`);
    if (!r.ok) return null;
    return doc.embedPng(new Uint8Array(await r.arrayBuffer()));
  };

  const qPages = [];
  const addQPage = () => { const p = doc.addPage([PAGE_W, PAGE_H]); qPages.push(p); return p; };
  let cur = addQPage();
  let curY = Q_TOP_Y;

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const isStar = Boolean(q.is_star || q.is_extended_response);
    const qLabel = `${i + 1}${isStar ? '*' : ''}`;
    const slices = q.exam_slices || [];
    const pdfRel = q.crop_meta?.pdf_rel || '';
    const srcDoc = (workingSpace && slices.length && pdfRel) ? await loadSrcPdf(pdfRel) : null;

    if (srcDoc) {
      for (let sIdx = 0; sIdx < slices.length; sIdx++) {
        const sl = slices[sIdx];
        const sliceH = sl.y1 - sl.y0;
        if (sliceH < 10) continue;
        let gap = (sIdx === 0 && curY > Q_TOP_Y + 4) ? INTER_Q_GAP : 0;
        if (curY > Q_TOP_Y + 4 && curY + gap + sliceH > Q_BOT_Y) {
          cur = addQPage();
          curY = Q_TOP_Y;
          gap = 0;
        }
        curY += gap;
        const maxAvail = Q_BOT_Y - curY;
        const scale = sliceH > maxAvail ? (maxAvail / sliceH) : 1.0;
        const destH = sliceH * scale;
        const srcPage = srcDoc.getPage(sl.page);
        const H = srcPage.getHeight();
        const bottom = H - sl.y1;
        const top = H - sl.y0;
        const emb = await doc.embedPage(srcPage, { left: SLICE_X0, bottom, right: SLICE_X1, top }, [1, 0, 0, 1, -SLICE_X0, -bottom]);
        cur.drawPage(emb, { x: SLICE_X0, y: yTop(curY + destH), xScale: scale, yScale: scale });

        if (sIdx === 0 && sl.qnum_box) {
          const [bx0, by0, bx1, by1] = sl.qnum_box;
          const mx0 = SLICE_X0 + (bx0 - SLICE_X0) * scale;
          const mx1 = SLICE_X0 + (bx1 - SLICE_X0) * scale;
          const my0 = curY + (by0 - sl.y0) * scale;
          const my1 = curY + (by1 - sl.y0) * scale;
          const rw = Math.min(70.5, mx1 + 1.5) - Math.max(SLICE_X0, mx0 - 2.0);
          cur.drawRectangle({ x: Math.max(SLICE_X0, mx0 - 2.0), y: yTop(my1 + 1.5), width: Math.max(8, rw), height: (my1 - my0) + 3.0, color: rgb(1, 1, 1) });
          cur.drawText(qLabel, { x: mx0, y: yTop(my1 - 3.0), size: 11.0 * scale, font: bold, color: rgb(0, 0, 0) });
        }
        curY += destH + (sIdx + 1 < slices.length ? 8 : 0);
      }
    } else {
      // Compact mode
      let gap = curY > Q_TOP_Y + 4 ? INTER_Q_GAP : 0;
      if (curY + gap + 48 > Q_BOT_Y) { cur = addQPage(); curY = Q_TOP_Y; gap = 0; }
      curY += gap;
      cur.drawText(qLabel, { x: 49.6, y: yTop(curY + 11), size: 11, font: bold });
      cur.drawText(`[${q.marks || 6} marks]`, { x: 72.3, y: yTop(curY + 11), size: 9.5, font: bold, color: rgb(0.35, 0.35, 0.35) });
      curY += 18;
      for (const rel of (q.full_scan_images || [])) {
        try {
          const img = await embedPng(rel);
          if (!img) continue;
          const sc = Math.min(72 / 220, (SLICE_X1 - 48) / img.width, (Q_BOT_Y - Q_TOP_Y) / img.height);
          const w = img.width * sc;
          const h = img.height * sc;
          if (curY + h > Q_BOT_Y && curY > Q_TOP_Y + 4) { cur = addQPage(); curY = Q_TOP_Y; }
          cur.drawImage(img, { x: 49.6, y: yTop(curY + h), width: w, height: h });
          curY += h + 8;
        } catch (_) {}
      }
    }
  }

  // END OF QUESTION PAPER
  if (curY + 38 > Q_BOT_Y) { cur = addQPage(); curY = Q_TOP_Y + 30; }
  const endTxt = 'END OF QUESTION PAPER';
  cur.drawText(endTxt, { x: (PAGE_W - bold.widthOfTextAtSize(endTxt, 11)) / 2, y: yTop(curY + 34), size: 11, font: bold });

  // Authentic OCR ADDITIONAL ANSWER SPACE lined page
  const lined = addQPage();
  const aasHdr = 'ADDITIONAL ANSWER SPACE';
  lined.drawText(aasHdr, { x: (PAGE_W - bold.widthOfTextAtSize(aasHdr, 11)) / 2, y: yTop(74), size: 11, font: bold });
  lined.drawText('If additional space is required, you should use the following lined page. Clearly show the question number(s).', { x: 82, y: yTop(92), size: 9.2, font, color: rgb(0.15, 0.15, 0.15) });
  for (let ly = 132; ly <= 764; ly += 26.0) {
    lined.drawLine({ start: { x: 72.3, y: yTop(ly) }, end: { x: 544.8, y: yTop(ly) }, thickness: 0.55, dashArray: [1, 2.5], color: rgb(0.3, 0.3, 0.3) });
  }

  // Stamp running page numbers, © OCR & Turn over
  const totalQpPages = 1 + qPages.length;
  qPages.forEach((qp, idx) => {
    const pStr = String(idx + 2);
    qp.drawText(pStr, { x: (PAGE_W - bold.widthOfTextAtSize(pStr, 11)) / 2, y: yTop(52), size: 11, font: bold });
    qp.drawText('© OCR', { x: 60.9, y: yTop(786), size: 6, font });
    if (idx < qPages.length - 1) qp.drawText('Turn over', { x: 484.7, y: yTop(784), size: 10, font: bold });
  });

  // Stamp exact page count on Page 1
  let px = 94.5;
  for (const [tx, fn] of [['• This document has ', font], [String(totalQpPages), bold], [' pages.', font]]) {
    cover.drawText(tx, { x: px, y: yTop(infoPagesY), size: 10.6, font: fn });
    px += fn.widthOfTextAtSize(tx, 10.6);
  }

  // Landscape A4 Official Mark Scheme Appendix
  if (includeSolutions) {
    const lw = 841.89;
    const lh = 595.28;
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      let msPg = doc.addPage([lw, lh]);
      let my = 42;
      msPg.drawText(`Question ${i + 1} — Official OCR Mark Scheme  (Source: ${q.title})  [${q.marks || 0} marks]`, { x: 40, y: lh - my, size: 11.5, font: bold });
      msPg.drawLine({ start: { x: 40, y: lh - (my + 6) }, end: { x: lw - 40, y: lh - (my + 6) }, thickness: 0.8, color: rgb(0.75, 0.75, 0.75) });
      my += 16;
      for (const rel of (q.solution_images || [])) {
        try {
          const img = await embedPng(rel);
          if (!img) continue;
          const sc = Math.min((lw - 80) / img.width, (lh - 74) / img.height);
          const w = img.width * sc;
          const h = img.height * sc;
          if (my + h > lh - 32 && my > 64) {
            msPg = doc.addPage([lw, lh]);
            msPg.drawText(`Question ${i + 1} — Official OCR Mark Scheme (cont.)`, { x: 40, y: lh - 42, size: 10.5, font: bold, color: rgb(0.25, 0.25, 0.25) });
            my = 58;
          }
          msPg.drawImage(img, { x: 40, y: lh - (my + h), width: w, height: h });
          my += h + 10;
        } catch (_) {}
      }
    }
  }
  return new Response(await doc.save(), { status: 200, headers: { 'Content-Type': 'application/pdf' } });
}

async function handleApi(urlStr, opts = {}) {
  await ensureLoaded();
  const u = new URL(urlStr, location.origin);
  const path = u.pathname;
  const sp = u.searchParams;
  const method = String(opts.method || 'GET').toUpperCase();
  const body = opts.body ? JSON.parse(opts.body) : {};

  if (path === '/api/bootstrap') {
    const daily = getOrBuildDaily(false);
    const fcs = allCards();
    const now = nowIso();
    const activeWrong = mem.user.wrong_queue.filter((x) => x.status === 'active');
    return jsonResp({
      today: todayStr(),
      settings: mem.user.settings,
      facets: {
        total_questions: mem.catalog.length,
        total_papers: mem.papers.length,
        years: [...new Set(mem.catalog.map((q) => q.year))].sort((a, b) => b - a),
        papers: [...new Set(mem.catalog.map((q) => q.paper))].sort(),
        tracks: {
          comp_01: { id: 'comp_01', name: 'Component 01: Computer Systems', topics: mem.specNotes.filter((n) => n.track === 'comp_01').map((n) => ({ id: n.id, name: n.title, module: n.module, spec_code: n.spec_code })) },
          comp_02: { id: 'comp_02', name: 'Component 02: Algorithms & Programming', topics: mem.specNotes.filter((n) => n.track === 'comp_02').map((n) => ({ id: n.id, name: n.title, module: n.module, spec_code: n.spec_code })) },
        },
        sections: mem.textbooks.sections || [],
      },
      counts: {
        today_total: daily.total,
        today_done: daily.done,
        wrong_active: activeWrong.length,
        wrong_due: activeWrong.filter((x) => !x.scheduled_sunday || x.scheduled_sunday <= todayStr()).length,
        flashcards_due: fcs.filter((c) => (c.due_date || '') <= now).length,
        flashcards_total: fcs.length,
        spec_notes_total: mem.specNotes.length,
        spec_notes_reviewed: Object.values(mem.user.spec_notes_progress).filter((x) => x?.reviewed).length,
        streak_days: mem.user.attempts.length ? 1 : 0,
      },
      account: { id: 'local', username: 'kelvin', display_name: 'Kelvin (Offline)', avatar_color: '#1d4ed8', is_owner: true },
    });
  }
  if (path === '/api/settings') {
    mem.user.settings = { ...mem.user.settings, ...body };
    await saveUser();
    return jsonResp({ ok: true, settings: mem.user.settings });
  }
  if (path === '/api/today') return jsonResp(getOrBuildDaily(sp.get('regen') === '1'));
  if (path === '/api/today/swap') {
    const d = body.date || todayStr();
    const row = mem.user.daily_sets.find((r) => r.date_str === d && r.track === body.track && r.slot_index === Number(body.slot_index));
    if (!row) return jsonResp({ error: 'Not found' }, 404);
    const cands = mem.catalog.filter((q) => q.track === row.track && q.id !== row.question_id);
    const pick = cands[Math.floor(Math.random() * cands.length)];
    row.question_id = pick.id; row.topic = pick.topic; row.status = 'pending';
    await saveUser();
    return jsonResp({ ok: true, question: enrichQ(pick) });
  }
  if (path === '/api/questions') {
    const trk = sp.get('track') || '';
    const topic = sp.get('topic') || '';
    const topicsCsv = sp.get('topics') || '';
    const tSet = new Set([...(topic ? [topic] : []), ...topicsCsv.split(',').filter(Boolean)]);
    const ch = Number(sp.get('chapter') || 0);
    const yr = sp.get('year') || '';
    const paper = (sp.get('paper') || '').toLowerCase();
    const level = (sp.get('level') || '').toLowerCase();
    const ext = sp.get('extended_only') === '1' || sp.get('extended_only') === 'true';
    const q = (sp.get('search') || '').toLowerCase().trim();
    const filtered = mem.catalog.filter((item) => {
      if (trk && item.track !== trk) return false;
      if (tSet.size && !tSet.has(item.topic) && !(item.secondary_topics || []).some((x) => tSet.has(x))) return false;
      if (ch && item.chapter_num !== ch) return false;
      if (yr && String(item.year) !== yr) return false;
      if (paper && !String(item.paper || '').toLowerCase().includes(paper)) return false;
      if (level === 'as' && !item.is_as) return false;
      if (level === 'a_level' && item.is_as) return false;
      if (ext && !item.is_extended_response) return false;
      if (q && !`${item.title} ${item.spec_code} ${item.module} ${item.plain_text} ${(item.latex_solution || '').slice(0, 500)}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => (b.year - a.year) || (a.is_as - b.is_as) || String(a.paper).localeCompare(String(b.paper)) || (a.question_number - b.question_number));
    const lim = Math.min(500, Number(sp.get('limit') || 60));
    const off = Number(sp.get('offset') || 0);
    return jsonResp({ total: filtered.length, offset: off, limit: lim, items: filtered.slice(off, off + lim).map(enrichQ), all_matching_ids: filtered.slice(0, 500).map((x) => x.id) });
  }
  if (path.startsWith('/api/questions/') && path.endsWith('/note')) {
    const qid = decodeURIComponent(path.slice('/api/questions/'.length, -'/note'.length));
    mem.user.question_notes = mem.user.question_notes.filter((x) => x.question_id !== qid);
    mem.user.question_notes.push({ question_id: qid, key_idea: body.key_idea || '', updated_at: nowIso() });
    await saveUser();
    return jsonResp({ ok: true });
  }
  if (path.startsWith('/api/questions/')) {
    const qid = decodeURIComponent(path.slice('/api/questions/'.length));
    const item = mem.qMap.get(qid);
    if (!item) return jsonResp({ error: 'Not found' }, 404);
    const note = mem.user.question_notes.find((x) => x.question_id === qid)?.key_idea || '';
    const sim = (mem.similarity[qid] || []).slice(0, 5).map((id) => enrichQ(mem.qMap.get(id))).filter(Boolean);
    return jsonResp({ ...enrichQ(item), saved_note: note, similar: sim, attempts: mem.user.attempts.filter((a) => a.question_id === qid) });
  }
  if (path === '/api/attempts' && method === 'POST') {
    const q = mem.qMap.get(body.question_id);
    if (!q) return jsonResp({ error: 'Not found' }, 404);
    const ts = nowIso();
    const rec = { ...body, track: q.track, topic: q.topic, attempted_at: ts };
    mem.user.attempts.push(rec);
    if (body.key_idea) {
      mem.user.question_notes = mem.user.question_notes.filter((x) => x.question_id !== q.id);
      mem.user.question_notes.push({ question_id: q.id, key_idea: body.key_idea, updated_at: ts });
    }
    mem.user.daily_sets.forEach((d) => { if (d.question_id === q.id && d.date_str === todayStr()) d.status = 'done'; });
    let scheduled_sunday = null;
    const pct = body.max_marks ? body.marks_awarded / body.max_marks : 0;
    if (body.outcome === 'wrong' || body.outcome === 'partial' || pct < 0.7) {
      scheduled_sunday = sundayIn4WeeksStr();
      const idx = mem.user.wrong_queue.findIndex((x) => x.question_id === q.id);
      const w = { question_id: q.id, track: q.track, topic: q.topic, added_at: ts, scheduled_sunday, status: 'active', retry_count: idx >= 0 ? (mem.user.wrong_queue[idx].retry_count || 0) + 1 : 0 };
      if (idx >= 0) mem.user.wrong_queue[idx] = w; else mem.user.wrong_queue.push(w);
    } else {
      mem.user.wrong_queue.forEach((x) => { if (x.question_id === q.id) x.status = 'resolved'; });
    }
    await saveUser();
    return jsonResp({ ok: true, scheduled_sunday, similar: (mem.similarity[q.id] || []).slice(0, 4).map((id) => enrichQ(mem.qMap.get(id))).filter(Boolean) });
  }
  if (path === '/api/wrong-queue') {
    const today = todayStr();
    const items = mem.user.wrong_queue.filter((x) => x.status === 'active').map((x) => ({ ...enrichQ(mem.qMap.get(x.question_id)), wrong_meta: x, is_due: !x.scheduled_sunday || x.scheduled_sunday <= today }));
    return jsonResp({ items, counts: { active: items.length, due_now: items.filter((i) => i.is_due).length, scheduled: items.filter((i) => !i.is_due).length } });
  }
  if (path.startsWith('/api/wrong-queue/') && path.endsWith('/resolve')) {
    const qid = decodeURIComponent(path.slice('/api/wrong-queue/'.length, -'/resolve'.length));
    mem.user.wrong_queue.forEach((x) => { if (x.question_id === qid) x.status = 'resolved'; });
    await saveUser();
    return jsonResp({ ok: true });
  }
  if (path === '/api/completed') {
    const seen = new Set();
    const items = [];
    for (const a of mem.user.attempts.slice().reverse()) {
      if (seen.has(a.question_id)) continue;
      seen.add(a.question_id);
      const q = enrichQ(mem.qMap.get(a.question_id));
      if (!q) continue;
      const note = mem.user.question_notes.find((x) => x.question_id === a.question_id)?.key_idea || a.key_idea || '';
      items.push({ ...q, last_attempt: a, saved_note: note });
    }
    return jsonResp({ items });
  }
  if (path === '/api/spec-notes') {
    const qc = {}; mem.catalog.forEach((q) => { qc[q.topic] = (qc[q.topic] || 0) + 1; });
    const fcc = {}; allCards().forEach((c) => { fcc[c.topic] = (fcc[c.topic] || 0) + 1; });
    return jsonResp({
      total: mem.specNotes.length,
      items: mem.specNotes.map((n) => ({
        ...n,
        question_count: qc[n.id] || 0,
        flashcard_count: fcc[n.id] || 0,
        reviewed: Boolean(mem.user.spec_notes_progress[n.id]?.reviewed),
        personal_note: mem.user.spec_notes_progress[n.id]?.personal_note || '',
      })),
    });
  }
  if (path.startsWith('/api/spec-notes/') && path.endsWith('/progress')) {
    const tid = decodeURIComponent(path.slice('/api/spec-notes/'.length, -'/progress'.length));
    const prev = mem.user.spec_notes_progress[tid] || {};
    mem.user.spec_notes_progress[tid] = {
      reviewed: body.reviewed !== undefined ? Boolean(body.reviewed) : Boolean(prev.reviewed),
      personal_note: body.personal_note !== undefined ? String(body.personal_note) : (prev.personal_note || ''),
      updated_at: nowIso(),
    };
    await saveUser();
    return jsonResp({ ok: true, ...mem.user.spec_notes_progress[tid] });
  }
  if (path === '/api/flashcards/decks') {
    const now = nowIso();
    const byCh = {};
    for (const c of allCards()) {
      const cn = Number(c.chapter_num || 0);
      if (cn <= 0) continue;
      if (!byCh[cn]) byCh[cn] = { total: 0, due: 0, mastered: 0 };
      byCh[cn].total++;
      if ((c.due_date || '') <= now) byCh[cn].due++;
      if (c.state === 'review' && c.reps > 0) byCh[cn].mastered++;
    }
    const sections = (mem.textbooks.sections || []).map((s) => {
      const chs = (mem.textbooks.chapters || []).filter((ch) => ch.section_num === s.section_num).map((ch) => ({ ...ch, ...(byCh[ch.chapter_num] || { total: 0, due: 0, mastered: 0 }) }));
      return { ...s, chapters: chs, total: chs.reduce((a, b) => a + b.total, 0), due: chs.reduce((a, b) => a + b.due, 0), mastered: chs.reduce((a, b) => a + b.mastered, 0) };
    });
    return jsonResp({ sections, custom_count: mem.user.custom_flashcards.length });
  }
  if (path === '/api/flashcards/due') {
    const ch = Number(sp.get('chapter') || 0);
    const sec = Number(sp.get('section') || 0);
    const topic = sp.get('topic') || '';
    const all = sp.get('all') === '1';
    const now = nowIso();
    const items = allCards().filter((c) => {
      if (!all && (c.due_date || '') > now) return false;
      if (ch && Number(c.chapter_num) !== ch) return false;
      if (sec && Number(c.section_num) !== sec) return false;
      if (topic && c.topic !== topic) return false;
      return true;
    }).slice(0, 80).map(enrichCard);
    return jsonResp({ items });
  }
  if (path === '/api/flashcards' && method === 'POST') {
    const cid = `custom_${Date.now()}`;
    const card = { id: cid, ...body, state: 'new', reps: 0, lapses: 0, stability: 0, difficulty: 5, due_date: nowIso(), last_review: null, source_tag: 'Custom' };
    mem.user.custom_flashcards.push(card);
    await saveUser();
    return jsonResp({ ok: true, card: enrichCard(card) });
  }
  if (path === '/api/flashcards') {
    const ch = Number(sp.get('chapter') || 0);
    const topic = sp.get('topic') || '';
    const s = (sp.get('search') || '').toLowerCase();
    const items = allCards().filter((c) => (!ch || c.chapter_num === ch) && (!topic || c.topic === topic) && (!s || `${c.front_content} ${c.back_content}`.toLowerCase().includes(s))).map(enrichCard);
    return jsonResp({ items, total: items.length });
  }
  if (path.startsWith('/api/flashcards/') && path.endsWith('/review')) {
    const cid = decodeURIComponent(path.slice('/api/flashcards/'.length, -'/review'.length));
    const card = mem.user.flashcards[cid] || mem.user.custom_flashcards.find((x) => String(x.id) === cid);
    if (!card) return jsonResp({ error: 'Not found' }, 404);
    Object.assign(card, fsrsNext(card, body.grade));
    await saveUser();
    return jsonResp({ ok: true, card: enrichCard(card) });
  }
  if (path.startsWith('/api/flashcards/')) {
    const cid = decodeURIComponent(path.slice('/api/flashcards/'.length));
    if (method === 'DELETE') {
      mem.user.custom_flashcards = mem.user.custom_flashcards.filter((x) => String(x.id) !== cid);
      await saveUser();
      return jsonResp({ ok: true });
    }
    const card = mem.user.flashcards[cid] || mem.user.custom_flashcards.find((x) => String(x.id) === cid);
    if (card && body.notes !== undefined) card.notes = String(body.notes);
    await saveUser();
    return jsonResp({ ok: true, card: card ? enrichCard(card) : null });
  }
  if (path === '/api/textbooks') return jsonResp(mem.textbooks);
  if (path === '/api/papers') return jsonResp({ items: mem.papers });
  if (path === '/api/generate-pdf/preview') {
    let qs = [];
    if (body.question_ids?.length) qs = body.question_ids.map((id) => mem.qMap.get(id)).filter(Boolean);
    else {
      const tSet = new Set(body.topics || []);
      qs = mem.catalog.filter((q) => (!body.track || q.track === body.track) && (!tSet.size || tSet.has(q.topic)) && (!body.extended_only || q.is_extended_response)).slice(0, Number(body.count || 8));
    }
    return jsonResp({ items: qs.map(enrichQ), total_marks: qs.reduce((a, q) => a + (q.marks || 6), 0) });
  }
  if (path === '/api/generate-pdf') {
    const qs = (body.question_ids || []).map((id) => mem.qMap.get(id)).filter(Boolean);
    return buildClientPdf(qs, body);
  }
  if (path === '/api/timed-exam/history') return jsonResp({ items: mem.user.timed_exams });
  if (path === '/api/timed-exam/start') {
    const p = body.paper_id ? mem.papers.find((x) => x.id === body.paper_id) : null;
    const qids = p ? p.question_ids : (body.question_ids || mem.catalog.filter((q) => q.track === (body.paper_type || 'comp_01')).slice(0, 8).map((q) => q.id));
    const qs = qids.map((id) => enrichQ(mem.qMap.get(id))).filter(Boolean);
    const ex = { id: Date.now(), title: p?.title || body.title || 'OCR CS Mock', paper_id: p?.id || null, paper_type: p?.track || body.paper_type || 'comp_01', duration_sec: 9000, max_marks: qs.reduce((a, q) => a + (q.marks || 6), 0), questions: qs, started_at: nowIso() };
    mem.user.timed_exams.unshift(ex);
    await saveUser();
    return jsonResp(ex);
  }
  if (path.startsWith('/api/timed-exam/') && path.endsWith('/submit')) {
    const eid = Number(path.split('/')[3]);
    const ex = mem.user.timed_exams.find((x) => x.id === eid);
    const total = Object.values(body.scores || {}).reduce((a, b) => a + Number(b || 0), 0);
    const maxM = ex?.max_marks || 100;
    const pct = (100 * total) / Math.max(1, maxM);
    const grade = pct >= 80 ? 'A*' : pct >= 70 ? 'A' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : pct >= 40 ? 'D' : pct >= 30 ? 'E' : 'U';
    if (ex) { ex.total_score = total; ex.grade = grade; ex.submitted_at = nowIso(); ex.duration_sec = body.duration_sec || 0; }
    await saveUser();
    return jsonResp({ ok: true, total_score: total, max_marks: maxM, grade, pct: Math.round(pct * 10) / 10 });
  }
  if (path === '/api/analytics') return jsonResp(buildAnalytics());
  if (path === '/api/backup/export') return jsonResp({ app: 'kcompsci', exported_at: nowIso(), user: mem.user });
  if (path === '/api/backup/import') { if (body.user) mem.user = { ...mem.user, ...body.user }; await saveUser(); return jsonResp({ ok: true }); }
  if (path === '/api/sync/status') return jsonResp({ ok: true, connected: false, mode: 'offline' });
  if (path === '/api/auth/me') return jsonResp({ account: { id: 'local', username: 'kelvin', display_name: 'Kelvin (Offline)', is_owner: true }, accounts: [] });
  return jsonResp({ error: `Unhandled static API route: ${path}` }, 404);
}

export async function initOfflineEngine() {
  if (!isStaticOrigin()) return;
  await loadUser();
  window.fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : (input?.url || '');
    const u = new URL(urlStr, location.origin);
    if (u.origin === location.origin && u.pathname.startsWith('/api/')) {
      if (u.pathname.startsWith('/api/crops/')) return rawFetch(`${BASE_URL}data/crops/${u.pathname.slice('/api/crops/'.length)}`);
      if (u.pathname.startsWith('/api/solution-crop-img/')) return rawFetch(`${BASE_URL}data/solution_crops/${u.pathname.slice('/api/solution-crop-img/'.length)}`);
      if (u.pathname.startsWith('/api/topic-pdf/')) return rawFetch(`${BASE_URL}data/topic_pdfs/${u.pathname.slice('/api/topic-pdf/'.length)}`);
      return handleApi(urlStr, init);
    }
    return rawFetch(input, init);
  };
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[href^="/api/source-pdf"], a[href^="/api/topic-pdf/"]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    const [hrefNoHash, hashPart] = href.split('#');
    const hashSuffix = hashPart ? `#${hashPart}` : '';
    if (hrefNoHash.startsWith('/api/topic-pdf/')) {
      e.preventDefault();
      window.open(`${BASE_URL}data/topic_pdfs/${hrefNoHash.slice('/api/topic-pdf/'.length)}${hashSuffix}`, '_blank', 'noopener');
    } else if (hrefNoHash.startsWith('/api/source-pdf')) {
      e.preventDefault();
      const sp = new URLSearchParams(hrefNoHash.split('?')[1] || '');
      const rel = (sp.get('rel') || '').replace(/\\/g, '/').replace(/^\/+/, '');
      if (rel.startsWith('topic_pdfs/')) {
        window.open(`${BASE_URL}data/${rel}${hashSuffix}`, '_blank', 'noopener');
      } else {
        window.open(`${BASE_URL}${rel}${hashSuffix}`, '_blank', 'noopener');
      }
    }
  });
}
