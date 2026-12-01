// Skat-Regelwerk und Computerspieler (ohne Oberfläche, damit es testbar bleibt).
// Karte = Farbe*8 + Rang.  Farben: 0 Karo/Schellen, 1 Herz/Rot, 2 Pik/Grün, 3 Kreuz/Eichel.
// Rang-Index: 0:7 1:8 2:9 3:Dame/Ober 4:König 5:10 6:Ass 7:Bube/Unter
(function (root) {
  const PTS = [0, 0, 0, 3, 4, 10, 11, 2];
  const NULLORD = [0, 1, 2, 5, 6, 3, 7, 4];
  const BASE = [9, 10, 11, 12];
  const BIDS = [18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 63, 66, 70, 72, 77, 80, 81, 84, 88, 90, 96, 99, 100, 108, 110, 117, 120, 121, 126, 130, 132, 135, 140, 143, 144, 150, 153, 154, 156, 160, 162, 165, 168, 170, 176, 180, 187, 192, 198, 204, 216, 240, 264];
  const NULLVAL = { n: 23, nh: 35, no: 46, nho: 59 };
  const suit = c => c >> 3, rk = c => c & 7, isJ = c => (c & 7) === 7;
  const isT = (c, g) => g.t !== 'n' && (isJ(c) || (g.t === 's' && suit(c) === g.tr));
  const eff = (c, g) => isT(c, g) ? 4 : suit(c);
  const str = (c, g) => g.t === 'n' ? NULLORD[rk(c)] : isJ(c) ? 20 + suit(c) : isT(c, g) ? 10 + rk(c) : rk(c);
  const pts = cards => cards.reduce((s, c) => s + PTS[rk(c)], 0);
  const nextBid = b => BIDS.find(v => v > b);

  function legal(hand, trick, g) {
    if (!trick.length) return hand.slice();
    const led = eff(trick[0].c, g), f = hand.filter(c => eff(c, g) === led);
    return f.length ? f : hand.slice();
  }
  function winnerIdx(trick, g) {
    let w = 0;
    for (let i = 1; i < trick.length; i++) {
      const c = trick[i].c, b = trick[w].c;
      if (g.t !== 'n' && isT(c, g) && !isT(b, g)) w = i;
      else if (eff(c, g) === eff(b, g) && str(c, g) > str(b, g)) w = i;
    }
    return w;
  }
  // Spitzen ("mit/ohne") aus den 12 Karten des Alleinspielers
  function spitzen(cards, g) {
    const order = [31, 23, 15, 7];
    if (g.t === 's') for (const r of [6, 5, 4, 3, 2, 1, 0]) order.push(g.tr * 8 + r);
    const has = c => cards.includes(c), mit = has(order[0]);
    let k = 0; for (const c of order) { if (has(c) === mit) k++; else break }
    return { k, mit };
  }
  // Spielwert. res: {declPts, declTricks, oppTricks, schneider, schwarz}
  function gameValue(g, cards12, res) {
    if (g.t === 'n') return NULLVAL[g.hand ? (g.ouv ? 'nho' : 'nh') : (g.ouv ? 'no' : 'n')];
    const base = g.t === 'g' ? 24 : BASE[g.tr], sp = spitzen(cards12, g).k;
    let m = sp + 1 + (g.hand ? 1 : 0);
    if (res) { if (res.schneider) m++; if (res.schwarz) m++ }
    return m * base;
  }
  function minValue(g, cards12) { return gameValue(g, cards12, null) }

  // ---------- Bewertung einer Hand ----------
  const JW = [.75, .85, 1, 1.2];
  function evalSuit(cards, tr) {
    let s = 0, tc = 0;
    for (const c of cards) {
      if (isJ(c)) { s += 1 + JW[suit(c)]; tc++ }
      else if (suit(c) === tr) { s += 1 + (rk(c) === 6 ? .6 : rk(c) === 5 ? .4 : 0); tc++ }
    }
    for (let su = 0; su < 4; su++) {
      if (su === tr) continue;
      const cs = cards.filter(c => !isJ(c) && suit(c) === su), A = cs.some(c => rk(c) === 6), T = cs.some(c => rk(c) === 5);
      if (!cs.length) s += .7;
      if (A) s += 1; if (A && T) s += .8; else if (T && cs.length >= 3) s += .25;
      if (cs.length === 1 && !A) s += .2;
    }
    return { s, tc };
  }
  function evalGrand(cards) {
    let s = 0, jc = 0;
    for (const c of cards) if (isJ(c)) { s += 1.3 + JW[suit(c)]; jc++ }
    for (let su = 0; su < 4; su++) {
      const cs = cards.filter(c => !isJ(c) && suit(c) === su), A = cs.some(c => rk(c) === 6), T = cs.some(c => rk(c) === 5);
      if (A) s += 1.1; if (A && T) s += .9; else if (T && cs.length >= 3) s += .3;
      if (A && T && cs.length >= 4) s += .6;
    }
    return { s, jc };
  }
  function nullDanger(cards) {
    let d = 0;
    for (let su = 0; su < 4; su++) {
      const v = cards.filter(c => suit(c) === su).map(c => NULLORD[rk(c)]).sort((a, b) => a - b);
      if (!v.length) continue;
      let ok = v[0] <= 1; for (let i = 1; i < v.length && ok; i++) if (v[i] > v[i - 1] + 2) ok = false;
      if (!ok) d++;
    }
    return d;
  }
  const SKILL = [{ T: 6.4, TG: 7.6, noise: 1.6, rand: .4 }, { T: 7.4, TG: 8.6, noise: .5, rand: 0 }, { T: 7.2, TG: 8.4, noise: .15, rand: 0 }];
  // höchster Reizwert, den der Computer mitgehen würde
  function maxBid(cards, skill, R = Math.random) {
    const K = SKILL[skill], nz = (R() * 2 - 1) * K.noise; let best = 0;
    for (let tr = 0; tr < 4; tr++) {
      const { s, tc } = evalSuit(cards, tr);
      if (tc >= 5 && s + .6 + nz >= K.T || tc >= 4 && s + .6 + nz >= K.T + 1.2) best = Math.max(best, (spitzen(cards, { t: 's', tr }).k + 1) * BASE[tr]);
    }
    const G = evalGrand(cards);
    if (G.jc >= 2 && G.s + nz >= K.TG) best = Math.max(best, (spitzen(cards, { t: 'g' }).k + 1) * 24);
    const nd = nullDanger(cards);
    if (nd === 0 || (nd === 1 && skill === 0)) best = Math.max(best, 23);
    return best;
  }
  // Computer-Alleinspieler: Spiel wählen (mit 12 Karten, oder 10 bei Hand)
  function chooseGame(cards, bid, hand, skill) {
    const K = SKILL[skill], opts = [];
    for (let tr = 0; tr < 4; tr++) { const { s, tc } = evalSuit(cards, tr), g = { t: 's', tr, hand }; opts.push({ g, s: s + (tc - 5) * .4, v: minValue(g, cards) }) }
    const G = evalGrand(cards), gg = { t: 'g', hand }; opts.push({ g: gg, s: G.s - K.TG + K.T + (G.jc >= 3 ? .8 : 0), v: minValue(gg, cards) });
    const nd = nullDanger(cards);
    if (nd === 0) { const g = { t: 'n', hand, ouv: false }; opts.push({ g, s: K.T + 1.5, v: minValue(g, cards) }) }
    const ok = opts.filter(o => o.v >= bid);
    const pool = ok.length ? ok : opts;
    pool.sort((a, b) => b.s - a.s || b.v - a.v);
    return pool[0].g;
  }
  function wantsHand(cards, skill) {
    if (skill === 0) return false;
    let best = 0; for (let tr = 0; tr < 4; tr++) best = Math.max(best, evalSuit(cards, tr).s);
    return best >= SKILL[skill].T + 2.6 || evalGrand(cards).s >= SKILL[skill].TG + 2.6;
  }
  // zwei Karten drücken
  function discard(cards12, g) {
    let h = cards12.slice(); const out = [];
    for (let k = 0; k < 2; k++) {
      let best = null, bs = -1e9;
      for (const c of h) {
        let s;
        if (g.t === 'n') { const v = h.filter(x => suit(x) === suit(c)).map(x => NULLORD[rk(x)]); s = NULLORD[rk(c)] * 3 + (v.length <= 2 ? 4 : 0) }
        else if (isT(c, g)) s = -100 + PTS[rk(c)] - str(c, g);
        else {
          const cs = h.filter(x => !isT(x, g) && suit(x) === suit(c)), A = cs.some(x => rk(x) === 6);
          s = PTS[rk(c)] + (cs.length === 1 ? 15 : cs.length === 2 ? 6 : 0) - (rk(c) === 6 ? 60 : 0) - (rk(c) === 5 && A ? 30 : 0) + (rk(c) === 5 && !A ? 8 : 0);
        }
        if (s > bs) { bs = s; best = c }
      }
      out.push(best); h = h.filter(x => x !== best);
    }
    return out;
  }

  // ---------- Kartenspiel ----------
  // st: {hands:[[],[],[]], game, decl, trick:[{p,c}], played:Set, skat:[], voids:[Set x3]}
  function unknownFor(p, st) {
    const known = new Set([...st.hands[p], ...st.played, ...st.trick.map(t => t.c)]);
    if (p === st.decl) st.skat.forEach(c => known.add(c));
    if (st.game.ouv && p !== st.decl) st.hands[st.decl].forEach(c => known.add(c));
    const u = []; for (let c = 0; c < 32; c++) if (!known.has(c)) u.push(c); return u;
  }
  const minBy = (a, f) => a.reduce((b, x) => f(x) < f(b) ? x : b), maxBy = (a, f) => a.reduce((b, x) => f(x) > f(b) ? x : b);
  function heur(p, st, R = Math.random, noSchmier = false) {
    const h = st.hands[p], g = st.game, tr = st.trick, L = legal(h, tr, g);
    if (L.length === 1) return L[0];
    const D = st.decl, me = p === D, partner = me ? -1 : 3 - p - D;
    const unk = unknownFor(p, st);
    const master = c => !unk.some(o => eff(o, g) === eff(c, g) && str(o, g) > str(c, g));
    if (g.t === 'n') {
      if (!tr.length) return me ? minBy(L, c => NULLORD[rk(c)]) : minBy(L, c => NULLORD[rk(c)] + (h.filter(x => suit(x) === suit(c)).length) * .1);
      const wi = winnerIdx(tr, g), wc = tr[wi].c, led = eff(tr[0].c, g), follows = eff(L[0], g) === led;
      if (me) {
        if (follows) { const under = L.filter(c => str(c, g) < str(wc, g)); return under.length ? maxBy(under, c => str(c, g)) : maxBy(L, c => str(c, g)) }
        return maxBy(L, c => NULLORD[rk(c)]);
      }
      const declPlayed = tr.some(t => t.p === D);
      if (follows) { if (declPlayed && tr[wi].p === D) return maxBy(L.filter(c => str(c, g) < str(wc, g)).concat([]).length ? L.filter(c => str(c, g) < str(wc, g)) : L, c => str(c, g)); return minBy(L, c => str(c, g)) }
      return maxBy(L, c => NULLORD[rk(c)]);
    }
    if (!tr.length) {
      if (me) {
        const trumps = L.filter(c => isT(c, g)), outT = unk.filter(c => isT(c, g)).length;
        if (trumps.length && outT) { const m = trumps.filter(master); return m.length ? maxBy(m, c => str(c, g)) : minBy(trumps, c => str(c, g)) }
        const ms = L.filter(c => !isT(c, g) && master(c)); if (ms.length) return maxBy(ms, c => PTS[rk(c)]);
        const side = L.filter(c => !isT(c, g)); return minBy(side.length ? side : L, c => PTS[rk(c)] * 10 + str(c, g));
      }
      const side = L.filter(c => !isT(c, g)), ms = side.filter(master);
      if (ms.length) return maxBy(ms, c => PTS[rk(c)]);
      if (side.length) return minBy(side, c => PTS[rk(c)] * 10 + h.filter(x => !isT(x, g) && suit(x) === suit(c)).length);
      return minBy(L, c => str(c, g));
    }
    const wi = winnerIdx(tr, g), wp = tr[wi].p, wc = tr[wi].c, last = tr.length === 2;
    const trickPts = pts(tr.map(t => t.c));
    const beats = c => { const t2 = [...tr, { p, c }]; return winnerIdx(t2, g) === t2.length - 1 };
    const winners = L.filter(beats);
    if (partner >= 0 && wp === partner) {
      const safe = last || master(wc) || (st.voids && false);
      if (safe && !noSchmier) { const cand = L.filter(c => !isJ(c)); return maxBy(cand.length ? cand : L, c => PTS[rk(c)] * 10 - str(c, g) * .1) }
      return minBy(L, c => PTS[rk(c)] * 10 + str(c, g));
    }
    if (winners.length) {
      const cheap = minBy(winners, c => str(c, g) + PTS[rk(c)] * .2);
      if (last) { if (trickPts > 0 || me || !(isJ(cheap) || (isT(cheap, g) && PTS[rk(cheap)] >= 10))) return cheap }
      else {
        const mw = winners.filter(master);
        if (mw.length && (trickPts >= 3 || me)) return minBy(mw, c => str(c, g));
        if (me && trickPts >= 10) return cheap;
      }
    }
    return minBy(L, c => PTS[rk(c)] * 10 + (isT(c, g) ? 6 : 0) + str(c, g) * .1);
  }
  // Rest des Spiels ausspielen, Augen des Alleinspielers zurückgeben
  function playout(st, R) {
    const s = { hands: st.hands.map(h => h.slice()), game: st.game, decl: st.decl, trick: st.trick.slice(), played: new Set(st.played), skat: st.skat, won: st.won.map(w => w.slice()), leader: st.leader };
    let p = s.trick.length ? (s.trick[s.trick.length - 1].p + 1) % 3 : s.leader;
    while (s.hands.some(h => h.length) || s.trick.length) {
      if (s.trick.length === 3) {
        const w = s.trick[winnerIdx(s.trick, s.game)].p; s.trick.forEach(t => { s.played.add(t.c); s.won[w].push(t.c) }); s.trick = []; p = w;
        if (s.game.t === 'n' && w === s.decl) return { declPts: 0, declLost: true };
        continue;
      }
      if (!s.hands[p].length) break;
      const c = heur(p, s, R); s.hands[p] = s.hands[p].filter(x => x !== c); s.trick.push({ p, c }); p = (p + 1) % 3;
    }
    const dp = pts(s.won[s.decl]) + pts(s.skat);
    return { declPts: dp, declTricks: s.won[s.decl].length / 3, declLost: s.game.t === 'n' ? s.won[s.decl].length > 0 : dp < 61 };
  }
  function sampleHands(p, st, R) {
    const unk = unknownFor(p, st), others = [0, 1, 2].filter(x => x !== p);
    const need = others.map(o => st.hands[o].length), skatNeed = p === st.decl ? 0 : 2;
    for (let tries = 0; tries < 40; tries++) {
      const u = unk.slice().sort(() => R() - .5), hs = [[], []], rest = [];
      if (st.game.ouv && p !== st.decl) { const i = others.indexOf(st.decl); hs[i] = st.hands[st.decl].slice() }
      for (const c of u) {
        const opts = [0, 1].filter(i => hs[i].length < need[i] && !(st.voids[others[i]].has(eff(c, st.game)) && tries < 30));
        if (opts.length) hs[opts[Math.floor(R() * opts.length)]].push(c); else rest.push(c);
      }
      if (hs[0].length === need[0] && hs[1].length === need[1] && rest.length === skatNeed) return { hands: others.reduce((m, o, i) => (m[o] = hs[i], m), {}), skat: rest };
    }
    return null;
  }
  function choose(p, st, skill, R = Math.random) {
    const h = st.hands[p], L = legal(h, st.trick, st.game);
    if (L.length === 1) return L[0];
    if (skill === 0) return R() < .4 ? L[Math.floor(R() * L.length)] : heur(p, st, R, true);
    if (skill === 1) return heur(p, st, R);
    // stark: viele mögliche Verteilungen durchspielen
    const score = new Map(L.map(c => [c, 0])), N = 28;
    for (let n = 0; n < N; n++) {
      const smp = sampleHands(p, st, R); if (!smp) break;
      const hands = st.hands.map((x, i) => i === p ? x : smp.hands[i]);
      const skat = p === st.decl ? st.skat : smp.skat;
      for (const c of L) {
        const s2 = { ...st, hands: hands.map(x => x.slice()), skat, trick: [...st.trick, { p, c }] };
        s2.hands[p] = s2.hands[p].filter(x => x !== c);
        const r = playout(s2, R);
        let u = st.game.t === 'n' ? (r.declLost ? -100 : 100) : r.declPts + (r.declLost ? 0 : 60) + (r.declPts >= 90 ? 20 : 0) - (r.declPts <= 30 ? 20 : 0);
        if (p !== st.decl) u = -u;
        score.set(c, score.get(c) + u);
      }
    }
    return maxBy(L, c => score.get(c) + (R() * .01));
  }

  root.Skat = { PTS, BASE, BIDS, NULLVAL, suit, rk, isJ, isT, eff, str, pts, nextBid, legal, winnerIdx, spitzen, gameValue, minValue, evalSuit, evalGrand, nullDanger, maxBid, chooseGame, wantsHand, discard, heur, choose, playout, unknownFor };
})(typeof window !== 'undefined' ? window : globalThis);
