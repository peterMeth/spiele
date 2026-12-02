// Go-Regeln und Computerspieler (Monte-Carlo-Baumsuche mit RAVE). Läuft im Browser und im Web Worker.
(function (root) {
  const PASS = -1, EMPTY = 0, BLACK = 1, WHITE = 2, EDGE = 3;
  function Board(n) {
    this.n = n; this.w = n + 2; this.s = new Uint8Array(this.w * this.w); this.ko = -1; this.cap = [0, 0, 0];
    for (let i = 0; i < this.s.length; i++) { const x = i % this.w, y = (i / this.w) | 0; if (!x || !y || x === n + 1 || y === n + 1) this.s[i] = EDGE }
  }
  Board.prototype.clone = function () { const b = Object.create(Board.prototype); b.n = this.n; b.w = this.w; b.s = this.s.slice(); b.ko = this.ko; b.cap = this.cap.slice(); return b };
  Board.prototype.pos = function (x, y) { return (y + 1) * this.w + x + 1 };
  Board.prototype.xy = function (p) { return [p % this.w - 1, ((p / this.w) | 0) - 1] };

  let mark = new Int32Array(0), stack = new Int32Array(0), stamp = 1;
  const buf = [], buf2 = [], buf3 = []; let lastLib = -1;
  function ensure(len) { if (mark.length < len) { mark = new Int32Array(len); stack = new Int32Array(len) } }
  // Gruppe von p in out sammeln, Anzahl Freiheiten zurückgeben
  function group(b, p, out) {
    ensure(b.s.length); const c = b.s[p], w = b.w; stamp++; let sp = 0, n = 0, libs = 0;
    stack[sp++] = p; mark[p] = stamp;
    while (sp) {
      const q = stack[--sp]; out[n++] = q;
      for (let k = 0; k < 4; k++) {
        const r = q + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? w : -w);
        if (mark[r] === stamp) continue; const v = b.s[r];
        if (v === EMPTY) { mark[r] = stamp; libs++; lastLib = r } else if (v === c) { mark[r] = stamp; stack[sp++] = r }
      }
    }
    out.length = n; return libs;
  }
  function play(b, p, c) {
    if (p === PASS) { b.ko = -1; return true }
    if (b.s[p] !== EMPTY || p === b.ko) return false;
    const w = b.w, o = 3 - c; b.s[p] = c; let captured = 0, capPos = -1;
    for (let k = 0; k < 4; k++) {
      const r = p + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? w : -w);
      if (b.s[r] === o && group(b, r, buf) === 0) { for (let i = 0; i < buf.length; i++) b.s[buf[i]] = EMPTY; captured += buf.length; capPos = r }
    }
    const libs = group(b, p, buf2);
    if (libs === 0) { b.s[p] = EMPTY; return false }
    b.cap[c] += captured;
    b.ko = captured === 1 && buf2.length === 1 && libs === 1 ? capPos : -1;
    return true;
  }
  function legal(b, p, c) { if (p === PASS) return true; if (b.s[p] !== EMPTY || p === b.ko) return false; const t = b.clone(); return play(t, p, c) }
  // echtes Auge der Farbe c (nicht zuschütten)
  function isEye(b, p, c) {
    const w = b.w, s = b.s;
    if ((s[p + 1] !== c && s[p + 1] !== EDGE) || (s[p - 1] !== c && s[p - 1] !== EDGE) || (s[p + w] !== c && s[p + w] !== EDGE) || (s[p - w] !== c && s[p - w] !== EDGE)) return false;
    let bad = 0, edge = 0;
    for (const d of [w + 1, w - 1, -w + 1, -w - 1]) { const v = s[p + d]; if (v === EDGE) edge = 1; else if (v === 3 - c) bad++ }
    return bad + edge < 2;
  }
  // Flächenwertung (Steine + umschlossene leere Punkte); dead: Set toter Steine
  function areaScore(b, komi, dead) {
    const s = b.s.slice(); if (dead) for (const p of dead) s[p] = EMPTY;
    const w = b.w, seen = new Uint8Array(s.length); let bl = 0, wh = 0; const terr = new Int8Array(s.length);
    for (let p = 0; p < s.length; p++) {
      if (s[p] === BLACK) bl++; else if (s[p] === WHITE) wh++;
      else if (s[p] === EMPTY && !seen[p]) {
        const reg = [], st = [p]; seen[p] = 1; let tb = false, tw = false;
        while (st.length) { const q = st.pop(); reg.push(q); for (const d of [1, -1, w, -w]) { const r = q + d, v = s[r]; if (v === EMPTY && !seen[r]) { seen[r] = 1; st.push(r) } else if (v === BLACK) tb = true; else if (v === WHITE) tw = true } }
        if (tb && !tw) { bl += reg.length; reg.forEach(q => terr[q] = 1) } else if (tw && !tb) { wh += reg.length; reg.forEach(q => terr[q] = 2) }
      }
    }
    return { black: bl, white: wh + komi, diff: bl - wh - komi, terr };
  }
  function quickScore(b, komi) { // für Zufallspartien: leere Punkte zählen für den Nachbarn
    const s = b.s, w = b.w; let d = -komi;
    for (let p = 0; p < s.length; p++) {
      const v = s[p]; if (v === BLACK) d++; else if (v === WHITE) d--;
      else if (v === EMPTY) { const a = s[p + 1] === EDGE ? s[p - 1] : s[p + 1]; if (a === BLACK) d++; else if (a === WHITE) d-- }
    }
    return d;
  }
  let R = Math.random;
  function playout(b, color, amaf, komi) {
    const n2 = b.n * b.n, maxMoves = n2 * 3; let passes = 0, moves = 0;
    const E = []; for (let p = 0; p < b.s.length; p++) if (b.s[p] === EMPTY) E.push(p);
    let last = -1; const w = b.w;
    while (passes < 2 && moves < maxMoves) {
      let k = E.length, played = -1;
      // Gruppe im Atari neben dem letzten Zug sofort schlagen
      if (last >= 0) for (const d of [1, -1, w, -w]) { const r = last + d; if (b.s[r] === 3 - color && group(b, r, buf3) === 1) { const lp = lastLib; if (lp !== b.ko && play(b, lp, color)) { played = lp; k = 0; break } } }
      while (k > 0) {
        const i = (R() * k) | 0, p = E[i];
        if (b.s[p] === EMPTY && !isEye(b, p, color) && play(b, p, color)) { played = p; break }
        E[i] = E[k - 1]; E[k - 1] = p; k--;
      }
      last = played;
      if (played < 0) { passes++; b.ko = -1 }
      else {
        passes = 0; if (amaf && !amaf[played]) amaf[played] = color;
        // freie Punkte neu erfassen, falls geschlagen wurde
        if (b.cap[1] + b.cap[2] !== E.capt) { E.length = 0; for (let p = 0; p < b.s.length; p++) if (b.s[p] === EMPTY) E.push(p); E.capt = b.cap[1] + b.cap[2] }
        else { const j = E.indexOf(played); E[j] = E[E.length - 1]; E.pop() }
      }
      color = 3 - color; moves++;
    }
    return quickScore(b, komi) > 0 ? BLACK : WHITE;
  }
  function Node(parent, move, color) { this.parent = parent; this.move = move; this.color = color; this.ch = null; this.n = 0; this.w = 0; this.an = 0; this.aw = 0 }
  function expand(node, b, color) {
    node.ch = []; const empt = [];
    for (let p = 0; p < b.s.length; p++) if (b.s[p] === EMPTY && !isEye(b, p, color) && legal(b, p, color)) empt.push(p);
    for (const p of empt) node.ch.push(new Node(node, p, color));
    let free = 0; for (let p = 0; p < b.s.length; p++) if (b.s[p] === EMPTY) free++;
    // Passen nur, wenn der Gegner gerade gepasst hat oder kaum noch Platz frei ist
    if (node.move === PASS || free < b.n * b.n * .2 || !empt.length) node.ch.push(new Node(node, PASS, color));
  }
  const K = 600;
  function select(node) {
    let best = null, bv = -1; const lg = Math.log(node.n + 1);
    for (const c of node.ch) {
      const beta = Math.sqrt(K / (3 * c.n + K)), q = c.n ? c.w / c.n : .5, a = c.an ? c.aw / c.an : .5;
      const v = (1 - beta) * q + beta * a + .15 * Math.sqrt(lg / (c.n + 1)) + R() * 1e-6;
      if (v > bv) { bv = v; best = c }
    }
    return best;
  }
  // Suche: liefert {move, winrate, sims}
  function search(rootB, toPlay, opt) {
    const komi = opt.komi, until = Date.now() + opt.ms, maxSims = opt.sims || 1e9, size = rootB.s.length;
    const root = new Node(null, opt.lastPass ? PASS : -2, 3 - toPlay); expand(root, rootB, toPlay); let sims = 0;
    if (!root.ch.length) return { move: PASS, winrate: .5, sims };
    while (Date.now() < until && sims < maxSims) {
      for (let it = 0; it < 20; it++) {
        const b = rootB.clone(), amaf = new Uint8Array(size); let node = root, color = toPlay; const path = [root];
        while (node.ch && node.ch.length) { node = select(node); play(b, node.move, node.color); if (node.move >= 0 && !amaf[node.move]) amaf[node.move] = node.color; path.push(node); color = 3 - node.color }
        if (node.n > 0 && !node.ch) { expand(node, b, color); if (node.ch.length) { node = select(node); play(b, node.move, node.color); if (node.move >= 0 && !amaf[node.move]) amaf[node.move] = node.color; path.push(node); color = 3 - node.color } }
        const win = playout(b, color, amaf, komi); sims++;
        for (const nd of path) {
          nd.n++; if (win === nd.color) nd.w++;
          if (nd.ch) for (const c of nd.ch) if (c.move >= 0 && amaf[c.move] === c.color) { c.an++; if (win === c.color) c.aw++ }
        }
      }
    }
    let best = root.ch[0]; for (const c of root.ch) if (c.n > best.n) best = c;
    if (opt.temp) { // schwächere Stufe: unter den guten Zügen zufällig wählen
      const good = root.ch.filter(c => c.n >= best.n * opt.temp); best = good[(R() * good.length) | 0];
    }
    return { move: best.move, winrate: best.n ? best.w / best.n : .5, sims };
  }
  // Wem gehört welcher Punkt am Ende? (für das Markieren toter Steine)
  function ownership(b, toPlay, komi, n = 300) {
    const own = new Float32Array(b.s.length);
    for (let i = 0; i < n; i++) {
      const t = b.clone(); playout(t, toPlay, null, komi);
      for (let p = 0; p < t.s.length; p++) {
        let v = t.s[p]; if (v === EMPTY) { const a = t.s[p + 1] === EDGE ? t.s[p - 1] : t.s[p + 1]; v = a }
        if (v === BLACK) own[p] += 1 / n; else if (v === WHITE) own[p] -= 1 / n;
      }
    }
    return own;
  }
  function deadStones(b, own) {
    const dead = new Set();
    for (let p = 0; p < b.s.length; p++) { const v = b.s[p]; if (v === BLACK && own[p] < -.3) dead.add(p); else if (v === WHITE && own[p] > .3) dead.add(p) }
    return dead;
  }
  root.Go = { PASS, EMPTY, BLACK, WHITE, EDGE, Board, play, legal, isEye, group, areaScore, search, ownership, deadStones, setRandom: f => { R = f } };
})(typeof self !== 'undefined' ? self : globalThis);
