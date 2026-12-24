// kcompsci Revision Mini-Games Arena (Plumi-inspired)
// 1. Recall Rush — 60s OCR H446 Mark-Scheme Flashcard Blitz
// 2. Binary, Hex & Logic Blitz — Two's Comp, Hex, Bitwise Masks, Float & Gates
// 3. Complexity & Algorithm Sprint — Big-O, Sorts, Searches & Graph Algorithms

import { api, escHtml, formatMarkdownMath, navigate, renderMathIn } from '../app.js';

let gameTimer = null;
let keyHandler = null;

function stopActiveGame() {
  if (gameTimer) { clearInterval(gameTimer); gameTimer = null; }
  if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
}

function getBest(key) {
  try { return Number(localStorage.getItem(`kcompsci_game_best_${key}`) || 0); } catch (_) { return 0; }
}
function saveBest(key, score) {
  const prev = getBest(key);
  if (score > prev) {
    try { localStorage.setItem(`kcompsci_game_best_${key}`, String(score)); } catch (_) {}
    return score;
  }
  return prev;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function shortText(s, max = 165) {
  const clean = String(s || '').replace(/\*\*/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

function randInt(lo, hi) {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function toBin(v, bits = 8) {
  const mask = (1 << bits) - 1;
  return (v & mask).toString(2).padStart(bits, '0').replace(/(.{4})(?=.)/g, '$1 ');
}

function genBinaryQuestion() {
  const kind = randInt(0, 4);
  if (kind === 0) {
    const v = randInt(16, 250);
    const hex = `0x${v.toString(16).toUpperCase().padStart(2, '0')}`;
    const opts = new Set([hex]);
    while (opts.size < 4) opts.add(`0x${randInt(16, 254).toString(16).toUpperCase().padStart(2, '0')}`);
    return {
      tag: 'Unsigned Bin → Hex',
      prompt: `Convert 8-bit binary \`${toBin(v, 8)}\` to hexadecimal:`,
      answer: hex,
      options: shuffle([...opts]),
      explain: `Left nibble = ${v >> 4} (${(v >> 4).toString(16).toUpperCase()}), right nibble = ${v & 15} (${(v & 15).toString(16).toUpperCase()}) → ${hex}.`,
    };
  }
  if (kind === 1) {
    const v = randInt(-115, -5);
    const u = v & 0xff;
    const ans = String(v);
    const opts = new Set([ans, String(u), String(v + 1), String(-v)]);
    while (opts.size < 4) opts.add(String(randInt(-120, 120)));
    return {
      tag: "Two's Complement → Denary",
      prompt: `Interpret 8-bit Two's Complement \`${toBin(u, 8)}\` as a signed integer:`,
      answer: ans,
      options: shuffle([...opts]),
      explain: `MSB is -128. ${u} - 256 = ${v}.`,
    };
  }
  if (kind === 2) {
    // 8-bit float: 5-bit signed mantissa (0.xxxx) + 3-bit signed exponent (-4..3)
    const exp = randInt(-1, 3);
    const neg = Math.random() < 0.35;
    const mantSteps = randInt(8, 15); // 0.1000..0.1111 in 1/16ths
    const mSigned = neg ? -mantSteps : mantSteps;
    const mantBits = (mSigned & 0x1f).toString(2).padStart(5, '0');
    const expBits = (exp & 0x7).toString(2).padStart(3, '0');
    const val = (mSigned / 16) * Math.pow(2, exp);
    const fmt = (x) => Number(x.toFixed(4)).toString();
    const ans = fmt(val);
    const opts = new Set([ans, fmt(val * 2), fmt(val / 2), fmt(-val)]);
    while (opts.size < 4) opts.add(fmt((randInt(4, 15) / 8) * Math.pow(2, randInt(-1, 2))));
    return {
      tag: 'Normalised 8-bit Float',
      prompt: `Normalised float (5-bit mantissa, 3-bit exponent, both Two's Comp): \`${mantBits} ${expBits}\`. Decimal value?`,
      answer: ans,
      options: shuffle([...opts]),
      explain: `Mantissa = ${mSigned}/16 = ${mSigned / 16}, Exponent = ${exp} → ${mSigned / 16} × 2^${exp} = ${ans}.`,
    };
  }
  if (kind === 3) {
    const a = randInt(0, 255);
    const b = randInt(1, 255);
    const op = shuffle(['AND', 'OR', 'XOR'])[0];
    const r = op === 'AND' ? (a & b) : (op === 'OR' ? (a | b) : (a ^ b));
    const ans = toBin(r, 8);
    const opts = new Set([ans, toBin(a & b, 8), toBin(a | b, 8), toBin(a ^ b, 8)]);
    while (opts.size < 4) opts.add(toBin(randInt(0, 255), 8));
    return {
      tag: `Bitwise ${op}`,
      prompt: `Evaluate \`${toBin(a, 8)}\` **${op}** \`${toBin(b, 8)}\`:`,
      answer: ans,
      options: shuffle([...opts]),
      explain: `Applying ${op} bit-by-bit gives ${ans} (denary ${r}).`,
    };
  }
  const bank = [
    { p: "De Morgan's Law: `NOT (A AND B)` is logically equivalent to:", a: '(NOT A) OR (NOT B)', d: ['(NOT A) AND (NOT B)', 'A OR (NOT B)', 'NOT (A OR B)'], e: 'Break the bar, change the sign: ¬(A∧B) ≡ ¬A ∨ ¬B.' },
    { p: "De Morgan's Law: `NOT (A OR B)` is logically equivalent to:", a: '(NOT A) AND (NOT B)', d: ['(NOT A) OR (NOT B)', '(NOT A) XOR (NOT B)', 'A AND (NOT B)'], e: 'Break the bar, change the sign: ¬(A∨B) ≡ ¬A ∧ ¬B.' },
    { p: 'Boolean absorption law: `A OR (A AND B)` simplifies to:', a: 'A', d: ['B', 'A AND B', 'A OR B'], e: 'If A is true the whole OR is true; if A is false both terms are false → A.' },
    { p: 'How many distinct values can an 8-bit Two\'s Complement integer represent?', a: '256 (-128 to +127)', d: ['255 (-127 to +127)', '256 (0 to 255)', '128 (-64 to +63)'], e: '8 bits always give 2^8 = 256 states: −2^7 (−128) through 2^7−1 (+127).' },
  ];
  const item = bank[randInt(0, bank.length - 1)];
  return { tag: 'Boolean & Representation', prompt: item.p, answer: item.a, options: shuffle([item.a, ...item.d]), explain: item.e };
}

const COMPLEXITY_BANK = [
  { p: 'Worst-case time complexity of **Merge Sort**?', a: 'O(n log n)', d: ['O(n²)', 'O(log n)', 'O(n)'], e: 'Splits log₂n times and merges n elements per level → always O(n log n).' },
  { p: 'Worst-case time complexity of **Quick Sort** (bad pivot)?', a: 'O(n²)', d: ['O(n log n)', 'O(n)', 'O(log n)'], e: 'If pivot is always min/max, partitions degrade to n, n-1, ... → O(n²).' },
  { p: 'Average-case time complexity of **Quick Sort**?', a: 'O(n log n)', d: ['O(n²)', 'O(n)', 'O(2ⁿ)'], e: 'Balanced partitions give recursion depth log n with O(n) work per level.' },
  { p: 'Space complexity of **Merge Sort**?', a: 'O(n)', d: ['O(1)', 'O(log n)', 'O(n²)'], e: 'Requires auxiliary arrays to merge sorted halves.' },
  { p: 'Worst-case time complexity of **Binary Search** on a sorted array?', a: 'O(log n)', d: ['O(n)', 'O(1)', 'O(n log n)'], e: 'Halves the remaining search interval each comparison.' },
  { p: 'Best-case time complexity of **Bubble Sort** (with early-exit swap flag)?', a: 'O(n)', d: ['O(n²)', 'O(1)', 'O(n log n)'], e: 'Single pass with 0 swaps confirms list is already sorted.' },
  { p: 'Average-case lookup time complexity of a **Hash Table** (low collisions)?', a: 'O(1)', d: ['O(log n)', 'O(n)', 'O(n log n)'], e: 'Hash function computes bucket index directly in constant time.' },
  { p: 'Which traversal of a **Binary Search Tree** yields items in sorted ascending order?', a: 'In-order (L → Root → R)', d: ['Pre-order (Root → L → R)', 'Post-order (L → R → Root)', 'Breadth-first'], e: 'Visiting left subtree, then node, then right subtree outputs sorted keys.' },
  { p: 'Which heuristic property makes **A*** guaranteed to find the shortest path?', a: 'Admissible (never overestimates)', d: ['Always overestimates', 'Negative edge weights', 'Random tie-breaking'], e: 'An admissible heuristic satisfies h(n) ≤ true remaining cost.' },
  { p: 'Which data structure does **Breadth-First Search (BFS)** use?', a: 'Queue (FIFO)', d: ['Stack (LIFO)', 'Priority Queue only', 'Hash Table'], e: 'Queue visits nodes strictly in order of hop distance from start.' },
  { p: 'Which data structure does **Depth-First Search (DFS)** use?', a: 'Stack (LIFO / recursion)', d: ['Queue (FIFO)', 'Min-Heap', 'Circular Queue'], e: 'DFS dives deeply via a stack or call stack before backtracking.' },
  { p: 'Best-case time complexity of **Insertion Sort** (already sorted input)?', a: 'O(n)', d: ['O(n²)', 'O(log n)', 'O(n log n)'], e: 'Each item only compares once with its immediate predecessor.' },
  { p: 'Worst-case time complexity of **Linear Search**?', a: 'O(n)', d: ['O(log n)', 'O(1)', 'O(n²)'], e: 'Must inspect up to all n elements if target is last or absent.' },
  { p: 'Time complexity of checking whether `n` is in a **Hash Table** when every key collides into one linked list?', a: 'O(n)', d: ['O(1)', 'O(log n)', 'O(n²)'], e: 'Degenerates into linear scan of the overflow chain.' },
];

export async function renderGamesView(container) {
  stopActiveGame();

  let fcPool = [];
  let mode = 'menu'; // 'menu' | 'recall' | 'binary' | 'complexity' | 'summary'
  let fcFilter = 'all';
  let score = 0;
  let streak = 0;
  let lives = 3;
  let timeLeft = 60;
  let currentQ = null;
  let locked = false;
  let answeredCount = 0;
  let correctCount = 0;
  let missed = [];
  let lastMode = '';

  const renderMenu = () => {
    stopActiveGame();
    mode = 'menu';
    container.innerHTML = `
      <div class="card plumi-spiral-card mb-3">
        <div class="flex items-center justify-between wrap gap-3">
          <div>
            <div class="muted" style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.06em;">OCR H446 Arcade Revision</div>
            <h2 class="plumi-serif-title" style="margin:4px 0 6px;font-size:24px;">Revision <em>Mini-Games</em></h2>
            <div class="muted" style="font-size:13.5px;">Fast 60-second sprints with combo streaks, 3 lives, and instant worked explanations from the OCR spec.</div>
          </div>
          <button type="button" class="btn btn-sm" id="gm-go-fc">Open Flashcards →</button>
        </div>
      </div>

      <div class="plumi-game-cards">
        <div class="card card-hover plumi-game-card plumi-stripe-blue" data-start-game="recall">
          <div class="flex items-center justify-between">
            <span class="badge blue">657 OCR Cards</span>
            <span class="badge">Best: ${getBest('recall')}</span>
          </div>
          <h3 class="plumi-serif-title" style="margin:4px 0 0;font-size:20px;">⚡ Recall Rush</h3>
          <div class="muted" style="font-size:13px;">Rapid-fire mark-scheme prompts from all 64 chapters. Pick the exact OCR wording before time runs out!</div>
          <div style="margin-top:8px;" class="flex items-center gap-2 wrap">
            <select id="gm-fc-filter" style="font-size:12px;padding:4px 8px;">
              <option value="all" ${fcFilter === 'all' ? 'selected' : ''}>All Components</option>
              <option value="comp_01" ${fcFilter === 'comp_01' ? 'selected' : ''}>Component 01 only</option>
              <option value="comp_02" ${fcFilter === 'comp_02' ? 'selected' : ''}>Component 02 only</option>
            </select>
            <button type="button" class="btn-primary btn-sm" style="margin-left:auto;">Play →</button>
          </div>
        </div>

        <div class="card card-hover plumi-game-card plumi-stripe-teal" data-start-game="binary">
          <div class="flex items-center justify-between">
            <span class="badge blue">Procedural Drills</span>
            <span class="badge">Best: ${getBest('binary')}</span>
          </div>
          <h3 class="plumi-serif-title" style="margin:4px 0 0;font-size:20px;">🔢 Binary, Hex &amp; Logic Blitz</h3>
          <div class="muted" style="font-size:13px;">Two's Complement, Hex nibbles, normalised 8-bit floating point, bitwise masks, and De Morgan's laws.</div>
          <div style="margin-top:auto;"><button type="button" class="btn-primary btn-sm">Play →</button></div>
        </div>

        <div class="card card-hover plumi-game-card plumi-stripe-gold" data-start-game="complexity">
          <div class="flex items-center justify-between">
            <span class="badge blue">Big-O &amp; Algos</span>
            <span class="badge">Best: ${getBest('complexity')}</span>
          </div>
          <h3 class="plumi-serif-title" style="margin:4px 0 0;font-size:20px;">📈 Complexity &amp; Algo Sprint</h3>
          <div class="muted" style="font-size:13px;">Nail worst/average/best Big-O time &amp; space complexities, traversals, Dijkstra, and A* admissibility.</div>
          <div style="margin-top:auto;"><button type="button" class="btn-primary btn-sm">Play →</button></div>
        </div>
      </div>
    `;

    container.querySelector('#gm-go-fc')?.addEventListener('click', () => navigate('flashcards'));
    container.querySelector('#gm-fc-filter')?.addEventListener('click', (e) => e.stopPropagation());
    container.querySelector('#gm-fc-filter')?.addEventListener('change', (e) => { fcFilter = e.target.value; });
    container.querySelectorAll('[data-start-game]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('select')) return;
        startGame(card.dataset.startGame);
      });
    });
  };

  const nextQuestion = () => {
    locked = false;
    if (mode === 'recall') {
      const pool = fcPool.filter((c) => fcFilter === 'all' || (fcFilter === 'comp_01' ? (c.chapter_num || 1) <= 44 : (c.chapter_num || 1) > 44));
      const usePool = pool.length >= 4 ? pool : fcPool;
      const target = usePool[randInt(0, usePool.length - 1)];
      const sameGroup = usePool.filter((c) => c.id !== target.id);
      const distractors = shuffle(sameGroup).slice(0, 3).map((c) => shortText(c.back_content, 130));
      const ans = shortText(target.back_content, 130);
      currentQ = {
        tag: `Ch ${target.chapter_num || '—'} · ${target.spec_code || 'OCR'}`,
        prompt: shortText(target.front_content, 200),
        answer: ans,
        options: shuffle([ans, ...distractors]),
        explain: shortText(target.back_content, 220),
        chapter_num: target.chapter_num,
      };
    } else if (mode === 'binary') {
      currentQ = genBinaryQuestion();
    } else {
      const item = COMPLEXITY_BANK[randInt(0, COMPLEXITY_BANK.length - 1)];
      currentQ = { tag: 'Big-O & Algorithms', prompt: item.p, answer: item.a, options: shuffle([item.a, ...item.d]), explain: item.e };
    }
    renderRound();
  };

  const finishGame = () => {
    stopActiveGame();
    const best = saveBest(lastMode, score);
    const acc = answeredCount ? Math.round((correctCount / answeredCount) * 100) : 0;
    mode = 'summary';
    container.innerHTML = `
      <div class="plumi-game-arena">
        <div class="card plumi-spiral-card" style="text-align:center;padding:28px;">
          <div class="muted" style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;">Round Complete</div>
          <h2 class="plumi-serif-title" style="font-size:28px;margin:6px 0;">Score: <em>${score}</em></h2>
          <div class="flex justify-center gap-2 wrap mb-3">
            <span class="badge blue">Best: ${best}</span>
            <span class="badge ok">${correctCount} / ${answeredCount} correct (${acc}%)</span>
          </div>
          <div class="flex justify-center gap-2 wrap">
            <button type="button" class="btn-primary" id="gm-replay-btn">Play Again</button>
            <button type="button" class="btn" id="gm-menu-btn">← All Games</button>
          </div>
        </div>
        ${missed.length ? `
          <div class="card mt-3">
            <div style="font-weight:700;margin-bottom:10px;">Missed Items to Review (${missed.length})</div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${missed.map((m) => `
                <div style="padding:10px 12px;border-radius:10px;background:var(--surface-subtle);border:1.5px solid var(--border-soft,var(--border));">
                  <div style="font-size:13px;font-weight:700;">${formatMarkdownMath(m.prompt)}</div>
                  <div style="font-size:12.5px;color:var(--ok);margin-top:3px;"><strong>Answer:</strong> ${escHtml(m.answer)}</div>
                  <div class="muted" style="font-size:12px;margin-top:2px;">${escHtml(m.explain)}</div>
                  ${m.chapter_num ? `<button type="button" class="btn-ghost btn-sm mt-1" data-open-ch="${m.chapter_num}">Open Chapter ${m.chapter_num} Deck →</button>` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
    renderMathIn(container);
    container.querySelector('#gm-replay-btn')?.addEventListener('click', () => startGame(lastMode));
    container.querySelector('#gm-menu-btn')?.addEventListener('click', renderMenu);
    container.querySelectorAll('[data-open-ch]').forEach((b) => b.addEventListener('click', () => navigate('flashcards', { chapter: Number(b.dataset.openCh) })));
  };

  const renderRound = () => {
    const mult = Math.min(5, 1 + Math.floor(streak / 3));
    container.innerHTML = `
      <div class="plumi-game-arena">
        <div class="plumi-game-hud">
          <button type="button" class="btn btn-sm" id="gm-quit-btn">← Quit</button>
          <span>⏱ <span id="gm-clock">${timeLeft}s</span></span>
          <span>⭐ ${score}</span>
          <span>🔥 ${streak} (×${mult})</span>
          <span>${'❤️'.repeat(Math.max(0, lives))}${'🖤'.repeat(Math.max(0, 3 - lives))}</span>
        </div>
        <div class="card plumi-index-card">
          <div class="badge-row mb-2">
            <span class="badge blue">${escHtml(currentQ.tag)}</span>
            <span class="badge">Keys 1–4</span>
          </div>
          <div class="notes-prose" style="font-size:16.5px;font-weight:650;min-height:48px;">${formatMarkdownMath(currentQ.prompt)}</div>
          <div class="plumi-game-options">
            ${currentQ.options.map((opt, idx) => `
              <button type="button" class="plumi-game-opt" data-opt-idx="${idx}">
                <span class="plumi-game-key">${idx + 1}</span>
                <span>${escHtml(opt)}</span>
              </button>
            `).join('')}
          </div>
          <div id="gm-feedback" class="mt-3" style="font-size:13px;"></div>
        </div>
      </div>
    `;
    renderMathIn(container);
    container.querySelector('#gm-quit-btn')?.addEventListener('click', renderMenu);
    container.querySelectorAll('[data-opt-idx]').forEach((btn) => {
      btn.addEventListener('click', () => pickOption(Number(btn.dataset.optIdx)));
    });
  };

  const pickOption = (idx) => {
    if (locked || !currentQ) return;
    locked = true;
    const chosen = currentQ.options[idx];
    const ok = chosen === currentQ.answer;
    answeredCount += 1;
    const btns = container.querySelectorAll('[data-opt-idx]');
    btns.forEach((b, i) => {
      b.disabled = true;
      if (currentQ.options[i] === currentQ.answer) b.classList.add('correct');
      else if (i === idx && !ok) b.classList.add('wrong');
    });
    const fb = container.querySelector('#gm-feedback');
    if (ok) {
      correctCount += 1;
      streak += 1;
      const mult = Math.min(5, 1 + Math.floor(streak / 3));
      score += 10 * mult;
      if (fb) fb.innerHTML = `<span style="color:var(--ok);font-weight:700;">✓ Spot on! +${10 * mult} pts</span>`;
      setTimeout(() => { if (mode !== 'menu' && mode !== 'summary') nextQuestion(); }, 480);
    } else {
      streak = 0;
      lives -= 1;
      missed.push(currentQ);
      if (fb) fb.innerHTML = `<span style="color:var(--danger);font-weight:700;">✗ Not quite.</span> ${escHtml(currentQ.explain)}`;
      setTimeout(() => {
        if (lives <= 0) finishGame();
        else if (mode !== 'menu' && mode !== 'summary') nextQuestion();
      }, 1150);
    }
  };

  const startGame = async (targetMode) => {
    stopActiveGame();
    if (targetMode === 'recall' && !fcPool.length) {
      container.innerHTML = '<div class="loading-state">Loading OCR flashcard bank...</div>';
      const res = await api('/api/flashcards');
      fcPool = (res.items || []).filter((c) => c.front_content && c.back_content);
      if (fcPool.length < 4) { renderMenu(); return; }
    }
    mode = targetMode;
    lastMode = targetMode;
    score = 0;
    streak = 0;
    lives = 3;
    timeLeft = 60;
    answeredCount = 0;
    correctCount = 0;
    missed = [];
    gameTimer = setInterval(() => {
      timeLeft -= 1;
      const clk = container.querySelector('#gm-clock');
      if (clk) clk.textContent = `${timeLeft}s`;
      if (timeLeft <= 0) finishGame();
    }, 1000);
    keyHandler = (e) => {
      if (mode === 'menu' || mode === 'summary') return;
      if (['1', '2', '3', '4'].includes(e.key)) pickOption(Number(e.key) - 1);
    };
    document.addEventListener('keydown', keyHandler);
    nextQuestion();
  };

  renderMenu();
}
