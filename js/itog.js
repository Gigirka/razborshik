// Итог партии и сравнение с прошлыми. Чистая логика без экрана, проверяется в node.
import { Chess } from '../vendor/chess.js';
import { VAL, accuracy } from './brain.js?v=my7x1i8o';
/** Меняешь правила в facts - прибавь единицу: старые итоги пересчитаются */
export const RULES = 1;
export const MIN = 5, TAKE = 10, SHORT = 8;
const BAD = ['mistake', 'miss', 'blunder'], round = v => Math.round(v * 10) / 10;
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c;
const name = r => `${r.before.split(' ')[5]}${r.turn === 'w' ? '. ' : '...'}${r.san}`;
export const seconds = t => t ? t.split(':').reduce((s, x) => s * 60 + +x, 0) : null;

/** Секунды на партию из заголовка: «180+2» - 180, у ботов «?», по переписке «1/86400» - 0 */
export const base = H => /^\d+(\+\d+)?$/.test(H.TimeControl || '') ? parseInt(H.TimeControl) : 0;
/** Партия из текста: позиции, ходы, заголовки и часы */
export function parse(pgn) {
  const c = new Chess(); c.loadPgn(pgn); const h = c.history({ verbose: true }), H = c.getHeaders(), clk = {}, fens = h.length ? [h[0].before, ...h.map(m => m.after)] : [c.fen()];
  for (const x of c.getComments()) clk[x.fen] = x.comment?.match(/%clk ([\d:]+)/)?.[1]; return { fens, sans: h.map(m => m.san), H, clock: p => seconds(clk[fens[p]]), base: base(H) };
}

/** Ответ соперника начинается с шаха и ведёт к мату или потере фигуры */
function checked(r, rec) {
  if (!r.reply?.length) return false; const c = new Chess(r.after); let diff = 0, first = true;
  for (const u of r.reply.slice(0, 5)) {
    let m; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
    if (first && !/[+#]/.test(m.san)) return false; first = false;
    if (m.captured) diff += (m.color === r.turn ? 1 : -1) * VAL[m.captured];
  }
  return rec.lines[0].mate > 0 || diff <= -2;
}

/** Короткие числа одной партии. clock(ply) - секунды на часах после полухода или null, base - секунды на партию или 0 */
export function facts(list, recs, { me, H, clock = () => null, base = 0 }) {
  const my = list.filter(r => r.turn === me), at = r => me === 'w' ? r.win1 : 1 - r.win1, last = list.at(-1), end = at(last);
  const win = me === 'w' ? '1-0' : '0-1', res = H.Result === win ? 'win' : /^(1-0|0-1)$/.test(H.Result || '') ? 'loss' : H.Result === '1/2-1/2' ? 'draw' : last.mate ? last.turn === me ? 'win' : 'loss' : null;
  const flag = !!res && res !== 'win' && /\btime|врем/i.test(H.Termination || ''), bad = my.filter(r => BAD.includes(r.kind)), is = f => my.filter(f).length, ill = r => bad.includes(r);
  const early = r => clock(r.ply) != null && clock(r.ply) < base * .15, worst = f => my.filter(f).sort((a, b) => b.loss - a.loss)[0]?.ply;
  const peak = Math.max(0, ...my.map(r => r.win)), low = Math.min(1, ...my.map(r => r.win));
  // слитый выигрыш: шансы были 80% и выше, а партия не выиграна
  let won = null, turn = null, slow = false, first = null; // first - где упустил выигрыш, если переломный ход случился позже, уже в примерно равной позиции
  if (peak >= .8 && res && res !== 'win') {
    won = end >= .7 ? flag ? 'flag' : 'quit' : 'board';
    if (won === 'board') { const from = my.findLastIndex(r => r.win >= .7), tail = my.slice(from), stop = tail.findIndex(r => at(r) < .5), t = (stop < 0 ? tail : tail.slice(0, stop + 1)).sort((a, b) => b.loss - a.loss)[0]; turn = t.ply; slow = t.loss < .2; if (!slow && t !== tail[0] && t.win < .6) { if (tail[0].loss >= .1) first = tail[0].ply; else slow = true; } }
  } else if (res === 'loss') { const t = [...bad].filter(r => r.win > .3).sort((a, b) => b.loss - a.loss)[0]; turn = t?.ply ?? null; }
  const timed = base > 0 && my.some(r => clock(r.ply) != null);
  const T = { hung: r => ill(r) && r.hung && VAL[r.hung] >= 3, mates: r => r.missMate, takes: r => r.missTake && !r.missMate, tac: r => r.missTactic && !r.missMate && !r.missTake, checks: r => ill(r) && checked(r, recs[r.ply]), rush: r => ill(r) && timed && early(r) };
  return {
    v: RULES, n: my.length, res, flag, won, turn, first, slow, peak: round(peak), low: round(low), acc: round(accuracy(list, me) ?? 0), bad: bad.length,
    ...Object.fromEntries(Object.entries(T).map(([k, f]) => [k, is(f)])), ...(timed ? {} : { rush: null }), turnCheck: turn ? checked(list[turn - 1], recs[turn]) : false,
    ex: Object.fromEntries(Object.entries(T).map(([k, f]) => [k, worst(f)])), // самый дорогой пример каждой ошибки
    castled: my.some((r, i) => i < 10 && r.san.startsWith('O-O')),
  };
}

const COUNT = [ // поле, подпись, вес
  ['hung', 'Фигуры под боем', 3], ['mates', 'Мат не увидел', 3], ['checks', 'Проглядел шах', 2.5], ['takes', 'Не съел бесплатное', 2], ['rush', 'Ошибки в цейтноте', 2], ['bad', 'Всего ошибок', 1.5], ['tac', 'Пропустил тактику', 1],
];
const TIPS = {
  checks: 'Перед каждым ходом смотри, какие шахи есть у соперника.',
  ahead: 'Впереди по фигурам? Меняйся, но сначала проверь, какие шахи есть у соперника.',
  flag: 'На доске ты выигрывал, а проиграл часам. Впереди играй просто и быстро, красота не нужна.',
  quit: 'Не сдавайся и не соглашайся на ничью, пока не посчитал фигуры: позиция была твоя.',
  hung: 'Перед каждым ходом спроси себя: что у меня сейчас съедят бесплатно?',
  mates: 'Сначала смотри все свои шахи, потом остальное: мат прячется там.',
  takes: 'После хода соперника смотри, что он оставил без защиты.',
  rush: 'Ошибки сыплются, когда время кончается. Думай меньше в начале, чтобы осталось на конец.',
  castled: 'Прячь короля рокировкой в первые 10 ходов.',
  tac: 'Порешай задачи на вилки и связки, минут десять в день.',
};

function head(F, list, me) {
  const t = F.turn && list[F.turn - 1], mv = t && name(t), P = (tone, text, ply = null) => ({ tone, text, ply });
  if (F.won === 'board' && F.first) { const f = list[F.first - 1]; return { ...P('bad', `Выигрыш упустил ходом ${name(f)}, а партию сломал ход ${mv}.`), steps: [f, t].map(r => ({ ply: r.ply, text: name(r) })) }; }
  if (F.won === 'board') return F.slow ? P('bad', `Партия была твоя, но выигрыш утёк понемногу. Дороже всего обошёлся ход ${mv}.`, t.ply) : P('bad', `Партия была твоя, отдал её одним ходом: ${mv}.`, t.ply);
  if (F.won === 'flag') return P('bad', F.res === 'draw' ? 'Ничья по времени, хотя на доске ты выигрывал.' : 'На доске ты выигрывал, но кончилось время.');
  if (F.won === 'quit') return P('bad', F.res === 'draw' ? 'Ничья, хотя на доске ты выигрывал.' : 'Партия закончилась поражением, хотя на доске ты выигрывал.');
  if (F.res === 'win') return P('good', F.low <= .15 ? 'Победа с того света: партия была почти проиграна.' : list.at(-1).mate ? 'Победа матом. Красавчик.' : 'Победа.');
  if (F.res === 'draw') return P('same', 'Ничья.');
  if (F.res === 'loss') return P('bad', t ? `Поражение. Перелом: ${mv}.` : F.flag ? 'Поражение по времени.' : 'Поражение.', t?.ply ?? null);
  const best = list.filter(r => r.turn === me && BAD.includes(r.kind)).sort((a, b) => b.loss - a.loss)[0]; return P('same', best ? `Самый дорогой ход: ${name(best)}.` : 'Серьёзных ошибок нет.', best?.ply ?? null);
}

/** С чем сравнивать: сначала партии того же вида, а если их мало, любые. Кандидаты [{ cls, n }] идут от новых к старым */
export function choose(all, cls) {
  const L = all.filter(g => g.n >= SHORT), same = L.filter(g => g.cls === cls); return same.length >= MIN ? { list: same.slice(0, TAKE), same: true } : { list: L.slice(0, TAKE), same: false };
}

/** Что показать. past - итоги прошлых партий того же игрока, от новых к старым */
export function itog(F, past, list, me) {
  const P = past.filter(p => p.n >= SHORT).slice(0, TAKE), cmp = P.length >= MIN && F.n >= SHORT, better = [], worse = [], N = P.length;
  const usual = k => { const Q = P.filter(p => p[k] != null), n = Q.reduce((s, p) => s + p.n, 0); return n ? Q.reduce((s, p) => s + p[k], 0) / n * F.n : null; }; // с поправкой на длину партии
  if (cmp) {
    for (const [k, label, w] of COUNT) {
      const now = F[k], u = usual(k); if (now == null || u == null) continue; const d = now - u;
      if (Math.abs(d) < 1 || (d > 0 ? now < u * 1.5 : now > u * .5)) continue;
      (d < 0 ? better : worse).push({ label, now: String(now), usual: `обычно ${Math.round(u) || 'почти 0'}`, w: w * Math.abs(d) });
    }
    const a = P.reduce((s, p) => s + p.acc, 0) / N, d = F.acc - a; if (Math.abs(d) >= 7) (d > 0 ? better : worse).push({ label: 'Точность', now: F.acc.toFixed(0), usual: `обычно ${a.toFixed(0)}`, w: Math.abs(d) / 5 });
    const c = P.filter(p => p.castled).length; if (F.castled && c <= N * .5) better.push({ label: 'Рокировка вовремя', now: '✓', usual: `раньше ${c} из ${N}`, w: 2 }); if (!F.castled && F.n >= 10 && c >= N * .7) worse.push({ label: 'Рокировки нет', now: '✕', usual: `раньше ${c} из ${N}`, w: 2 });
    const spilt = P.filter(p => p.won).length;
    if (F.won) worse.push({ label: 'Слитый выигрыш', now: spilt ? `${spilt + 1}-й` : '1', usual: spilt ? `за ${N + 1} ${plural(N + 1, 'партию', 'партии', 'партий')}` : 'раньше не было', w: 99 });
    else if (F.res === 'win' && F.peak >= .8 && spilt >= 2) better.push({ label: 'Выигрыш дожал', now: '✓', usual: `раньше слил ${spilt} из ${N}`, w: 4 });
  }
  // если разных ошибок стало больше, строка «всего ошибок» повторяет соседнюю
  const top = a => { a.sort((x, y) => y.w - x.w); const b = a.length > 2 ? a.filter(x => x.label !== 'Всего ошибок') : a; return b.slice(0, 2).map(({ w, ...x }) => x); };
  // совет один: то, что решило партию, иначе самое дорогое из привычек
  let tip = null;
  if (F.won === 'flag') tip = 'flag'; else if (F.won === 'quit') tip = 'quit'; else if (F.turnCheck) tip = F.won && !F.first ? 'ahead' : 'checks';
  else {
    const s = COUNT.filter(([k]) => k !== 'bad').map(([k, , w]) => [k, w * ((F[k] || 0) + (cmp ? (usual(k) || 0) / 2 : 0)), F[k]]); if (F.n >= 10 && !F.castled) s.push(['castled', 1.5 + (cmp ? P.filter(p => !p.castled).length / N * 1.5 : 0), 1]);
    const live = s.filter(x => x[2] > 0), a = (live.length ? live : s).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1])[0]; tip = a?.[0] ?? null;
  }
  const ex = !tip || [F.turn, F.first].includes(F.ex[tip]) ? null : F.ex[tip]; // ход из заголовка второй раз не показываем
  return { head: head(F, list, me), cmp, better: top(better), worse: top(worse), tip, advice: tip && TIPS[tip], example: ex ? { ply: ex, text: name(list[ex - 1]) } : null, count: N };
}
