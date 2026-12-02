// Rechnet die Computerzüge im Hintergrund, damit die Oberfläche flüssig bleibt.
importScripts('engine.js');
onmessage = e => {
  const { id, type, n, s, ko, toPlay, komi, ms, temp, lastPass } = e.data;
  const b = new Go.Board(n); b.s = new Uint8Array(s); b.ko = ko;
  if (type === 'move') postMessage({ id, ...Go.search(b, toPlay, { komi, ms, temp, lastPass }) });
  else if (type === 'own') { const own = Go.ownership(b, toPlay, komi, 400); postMessage({ id, own: Array.from(own) }) }
};
