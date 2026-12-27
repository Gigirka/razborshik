// Несколько Stockfish сразу: каждый считает свою позицию партии.
class Worker1 {
  constructor() {
    this.w = new Worker('vendor/stockfish-19-lite-single.js');
    this.ready = new Promise((ok, bad) => { this.w.onerror = e => { bad(new Error('Движок не загрузился: ' + (e.message || ''))); this.fail?.(new Error('Движок упал')); }; this.on = l => { if (l === 'uciok') { this.send('setoption name MultiPV value 2'); this.send('setoption name Hash value 32'); this.send('isready'); } if (l === 'readyok') ok(); }; });
    this.w.onmessage = e => this.on(String(e.data)); this.send('uci');
  }
  send(s) { this.w.postMessage(s); }
  async go(fen, depth, ms) {
    await this.ready;
    return new Promise((ok, bad) => {
      const lines = []; let d = 0; this.fail = bad;
      this.on = l => {
        if (l.startsWith('info') && l.includes(' pv ') && !/ (lower|upper)bound /.test(l)) {
          const n = +(l.match(/ multipv (\d+)/)?.[1] || 1), s = l.match(/ score (cp|mate) (-?\d+)/), pv = l.split(' pv ')[1].trim().split(/\s+/);
          d = +l.match(/ depth (\d+)/)[1]; if (s) lines[n - 1] = { [s[1]]: +s[2], pv: pv.slice(0, 14) };
        } else if (l.startsWith('bestmove')) { this.fail = null; ok({ lines: lines.filter(Boolean), depth: d }); }
      };
      this.send('position fen ' + fen); this.send('go depth ' + depth + (ms ? ' movetime ' + ms : ''));
    });
  }
}
export const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const size = Math.max(1, Math.min((navigator.hardwareConcurrency || 4) - 2, phone ? 3 : 8));
// на редкой позиции движок застревает на десятки секунд, поэтому фону даём не больше двух на каждую
// фоновые позиции (low) берём, только когда обычных нет, и не всеми движками, чтобы «Свои ходы» отвечали сразу. На свёрнутом телефоне не считаем вовсе
const spare = Math.max(1, size - (phone ? 1 : 2)), rest = () => phone && document.hidden;
let pool = [], queue = [], low = [], idle = [], quiet = 0;
document.addEventListener('visibilitychange', () => pump());
function pump() {
  while ((queue.length || (low.length && quiet < spare && !rest())) && (idle.length || pool.length < size)) {
    let w = idle.pop(); if (!w) pool.push(w = new Worker1());
    const back = !queue.length, j = back ? low.shift() : queue.shift(), mine = pool; if (back) quiet++;
    const over = () => { if (back && mine === pool) quiet--; };
    w.go(j.fen, j.depth, back && 2000).then(r => { over(); idle.push(w); j.ok(r); }, e => { over(); w.w.terminate(); const i = pool.indexOf(w); if (i >= 0) pool.splice(i, 1); j.bad(e); }).finally(pump);
  }
}
export const evaluate = (fen, depth, urgent, back) => new Promise((ok, bad) => { (back ? low : queue)[urgent ? 'unshift' : 'push']({ fen, depth, ok, bad }); pump(); });
// бросить всё, что считалось для прошлой партии
export function reset() { pool.forEach(w => w.w.terminate()); pool = []; idle = []; queue = []; low = []; quiet = 0; }
