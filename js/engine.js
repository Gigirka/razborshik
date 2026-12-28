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
      // движок обязан ответить сам к сроку. Если молчит, берём то, что он успел насчитать, а его самого выбрасываем
      const done = () => ({ lines: lines.filter(Boolean), depth: d }), t = setTimeout(() => { this.fail = null; this.on = () => {}; this.dead = true; lines[0] ? ok(done()) : bad(new Error('движок молчит')); }, ms + 6000);
      this.on = l => {
        if (l.startsWith('info') && l.includes(' pv ') && !/ (lower|upper)bound /.test(l)) {
          const n = +(l.match(/ multipv (\d+)/)?.[1] || 1), s = l.match(/ score (cp|mate) (-?\d+)/), pv = l.split(' pv ')[1].trim().split(/\s+/);
          d = +l.match(/ depth (\d+)/)[1]; if (s) lines[n - 1] = { [s[1]]: +s[2], pv: pv.slice(0, 14) };
        } else if (l.startsWith('bestmove')) { clearTimeout(t); this.fail = null; ok(done()); }
      };
      this.send('position fen ' + fen); this.send('go depth ' + depth + ' movetime ' + ms);
    });
  }
}
export const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const size = Math.max(1, Math.min((navigator.hardwareConcurrency || 4) - 2, phone ? 3 : 8));
// на редкой позиции движок застревает на десятки секунд, а то и минуты (партия с ботом 28.12.2026 зависла на 75 из 76), поэтому у каждой есть потолок
const limit = (depth, back) => back ? 2000 : depth > (phone ? 14 : 18) ? 20000 : 8000;
// фоновые позиции (low) берём, только когда обычных нет, и не всеми движками, чтобы «Свои ходы» отвечали сразу. На свёрнутом телефоне не считаем вовсе
const spare = Math.max(1, size - (phone ? 1 : 2)), rest = () => phone && document.hidden;
let pool = [], queue = [], low = [], idle = [], quiet = 0;
document.addEventListener('visibilitychange', () => pump());
function pump() {
  while ((queue.length || (low.length && quiet < spare && !rest())) && (idle.length || pool.length < size)) {
    let w = idle.pop(); if (!w) pool.push(w = new Worker1());
    const back = !queue.length, j = back ? low.shift() : queue.shift(), mine = pool; if (back) quiet++;
    const over = () => { if (back && mine === pool) quiet--; };
    const drop = () => { w.w.terminate(); const i = pool.indexOf(w); if (i >= 0) pool.splice(i, 1); };
    w.go(j.fen, j.depth, limit(j.depth, back)).then(r => { over(); w.dead ? drop() : mine === pool && idle.push(w); j.ok(r); }, e => { over(); drop(); j.bad(e); }).finally(pump);
  }
}
export const evaluate = (fen, depth, urgent, back) => new Promise((ok, bad) => { (back ? low : queue)[urgent ? 'unshift' : 'push']({ fen, depth, ok, bad }); pump(); });
// бросить всё, что считалось для прошлой партии
export function reset() { pool.forEach(w => w.w.terminate()); pool = []; idle = []; queue = []; low = []; quiet = 0; }
