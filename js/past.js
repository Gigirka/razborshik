// Прошлые партии: досчитывает их в фоне и отдаёт короткие итоги
import { Chess } from '../vendor/chess.js';
import { evaluate } from './engine.js?v=my6elbpt';
import { terminal } from './brain.js?v=my6elbpt';
import { RULES } from './itog.js?v=my6elbpt';
let W, seq = 0; const wait = new Map(), half = new Map(); // half - недосчитанные партии: открыл другую, а посчитанное не пропало
function ask(msg) {
  if (!W) { W = new Worker(new URL('./past-worker.js?v=my6elbpt', import.meta.url), { type: 'module' }); W.onmessage = ({ data }) => { const w = wait.get(data.n); wait.delete(data.n); data.e ? w.bad(new Error(data.e)) : w.ok(data.r); }; W.onerror = e => { for (const w of wait.values()) w.bad(new Error(e.message || 'поток не запустился')); wait.clear(); }; }
  return new Promise((ok, bad) => { const n = ++seq; wait.set(n, { ok, bad }); W.postMessage({ n, ...msg }); });
}
const slim = recs => recs.map(r => ({ ...r, lines: r.lines.map(l => ({ ...l, pv: l.pv.slice(0, 10) })) }));
/** Уже посчитанный итог партии или null */
export const ready = (g, store) => { if (g.F) return g.F; const F = store.get(g.stat); return F?.v === RULES ? F : null; };
/** Досчитывает партии [{ id, stat, pgn, me }] по одной. alive() - false, когда разбор уже закрыли; step() зовётся после каждой, keep - сохранять ли оценки ходов */
export async function fill(games, { store, depth, keep, alive, step }) {
  for (const g of games) {
    if (ready(g, store)) continue;
    const fens = await ask({ pgn: g.pgn }); if (!alive()) return; let recs = store.get(g.id);
    if (recs?.length !== fens.length) {
      recs = half.get(g.id) || []; half.set(g.id, recs);
      await Promise.all(fens.map(async (f, i) => { recs[i] ??= terminal(new Chess(f)) || await evaluate(f, depth, false, true); })); if (!alive()) return;
      half.delete(g.id); recs = slim(recs); if (keep) store.set(g.id, recs);
    }
    const F = await ask({ pgn: g.pgn, me: g.me, recs }); store.set(g.stat, F); if (!alive()) return; step();
  }
}
