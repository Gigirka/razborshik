// Несколько Stockfish сразу: каждый считает свою позицию партии.
class Worker1 {
  constructor() {
    this.w = new Worker('vendor/stockfish-19-lite-single.js');
    this.ready = new Promise((ok, bad) => { this.w.onerror = e => { bad(new Error('Движок не загрузился: ' + (e.message || ''))); this.fail?.(new Error('Движок упал')); }; this.on = l => { if (l === 'uciok') { this.send('setoption name MultiPV value 2'); this.send('setoption name Hash value 32'); this.send('isready'); } if (l === 'readyok') ok(); }; });
    this.w.onmessage = e => this.on(String(e.data)); this.send('uci');
  }
  send(s) { this.w.postMessage(s); }
  async go(fen, depth) {
    await this.ready;
    return new Promise((ok, bad) => {
      const lines = []; let d = 0; this.fail = bad;
      this.on = l => {
        if (l.startsWith('info') && l.includes(' pv ') && !/ (lower|upper)bound /.test(l)) {
          const n = +(l.match(/ multipv (\d+)/)?.[1] || 1), s = l.match(/ score (cp|mate) (-?\d+)/), pv = l.split(' pv ')[1].trim().split(/\s+/);
          d = +l.match(/ depth (\d+)/)[1]; if (s) lines[n - 1] = { [s[1]]: +s[2], pv: pv.slice(0, 14) };
        } else if (l.startsWith('bestmove')) { this.fail = null; ok({ lines: lines.filter(Boolean), depth: d }); }
      };
      this.send('position fen ' + fen); this.send('go depth ' + depth);
    });
  }
}
export const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const size = Math.max(1, Math.min((navigator.hardwareConcurrency || 4) - 2, phone ? 3 : 8));
let pool = [], queue = [], idle = [];
function pump() {
  while (queue.length && (idle.length || pool.length < size)) {
    let w = idle.pop(); if (!w) pool.push(w = new Worker1());
    const j = queue.shift();
    w.go(j.fen, j.depth).then(r => { idle.push(w); j.ok(r); }, e => { w.w.terminate(); pool = pool.filter(x => x !== w); j.bad(e); }).finally(pump);
  }
}
export const evaluate = (fen, depth, urgent) => new Promise((ok, bad) => { queue[urgent ? 'unshift' : 'push']({ fen, depth, ok, bad }); pump(); });
// бросить всё, что считалось для прошлой партии
export function reset() { pool.forEach(w => w.w.terminate()); pool = []; idle = []; queue = []; }
