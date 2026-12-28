// Чистая логика без экрана: оценка ходов, значки, объяснения. Проверяется в node.
import { Chess } from '../vendor/chess.js';
export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NOM = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
const ACC = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
const INS = { p: 'пешкой', n: 'конём', b: 'слоном', r: 'ладьёй', q: 'ферзём', k: 'королём' };
const fem = t => t === 'p' || t === 'r';
const it = t => fem(t) ? 'её' : 'его';
const cap = s => s[0].toUpperCase() + s.slice(1);
const other = c => c === 'w' ? 'b' : 'w';
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c;
const inMoves = n => n === 1 ? 'в один ход' : `в ${n} ${plural(n, 'ход', 'хода', 'ходов')}`;

export const KINDS = {
  brilliant: ['!!', 'Блестяще', '#1baca6'], great: ['!', 'Замечательный', '#5c8bb0'], best: ['★', 'Лучший', '#81b64c'],
  excellent: ['👍', 'Отличный', '#81b64c'], good: ['✓', 'Неплохой', '#95b776'], book: ['📖', 'Теория', '#a88865'],
  forced: ['→', 'Единственный', '#96af8b'], inaccuracy: ['?!', 'Неточность', '#f7c631'], mistake: ['?', 'Ошибка', '#ffa459'],
  miss: ['✕', 'Упущенный шанс', '#ff7769'], blunder: ['??', 'Зевок', '#fa412d'],
};

const RU = [["King's Pawn Game", 'открытое начало'], ["Queen's Pawn Game", 'дебют ферзевых пешек'], ["King's Knight Opening", 'дебют королевского коня'], ["Petrov's Defense", 'русская партия'], ['Italian Game', 'итальянская партия'], ['Ruy Lopez', 'испанская партия'], ['Scotch Game', 'шотландская партия'], ['Sicilian Defense', 'сицилианская защита'], ['French Defense', 'французская защита'], ['Caro-Kann Defense', 'защита Каро-Канн'], ['Scandinavian Defense', 'скандинавская защита'], ['Pirc Defense', 'защита Пирца'], ["Queen's Gambit Declined", 'отказанный ферзевый гамбит'], ["Queen's Gambit Accepted", 'принятый ферзевый гамбит'], ["Queen's Gambit", 'ферзевый гамбит'], ["King's Gambit", 'королевский гамбит'], ['Vienna Game', 'венская партия'], ['English Opening', 'английское начало'], ['Philidor Defense', 'защита Филидора'], ['Four Knights Game', 'дебют четырёх коней'], ['Three Knights Opening', 'дебют трёх коней'], ["Bishop's Opening", 'дебют слона'], ['Slav Defense', 'славянская защита'], ["King's Indian Defense", 'староиндийская защита'], ['Zukertort Opening', 'дебют Цукерторта'], ['Alekhine Defense', 'защита Алехина'], ['Modern Defense', 'современная защита'], ["Van't Kruijs Opening", "дебют Ван'т Круйса"], ['Center Game', 'центральный дебют'], ['Englund Gambit', 'гамбит Энглунда']];
const openRu = n => { const f = RU.find(([e]) => n.startsWith(e)); return f ? f[1] + n.slice(f[0].length) : n; };
export const epd = fen => fen.split(' ').slice(0, 4).join(' ');
const num = l => l.mate !== undefined ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : Math.max(-3000, Math.min(3000, l.cp));
const win = l => l.mate !== undefined ? (l.mate > 0 ? 1 : 0) : 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, l.cp))));
/** Оценка с точки зрения белых: {n, win, text} */
export function whiteEval(rec, turn) {
  const l = rec.lines[0], s = turn === 'w' ? 1 : -1, w = win(l);
  const text = l.mate !== undefined ? 'M' + Math.abs(l.mate) : (l.cp * s >= 0 ? '+' : '-') + (Math.abs(l.cp) / 100).toFixed(1);
  return { n: num(l) * s, win: s > 0 ? w : 1 - w, text };
}
/** Партия закончилась на доске: движку там считать нечего */
export function terminal(c) {
  if (c.isCheckmate()) return { lines: [{ mate: 0, pv: [] }], depth: 99, over: true };
  if (c.isStalemate() || c.isInsufficientMaterial()) return { lines: [{ cp: 0, pv: [] }], depth: 99, over: true };
}

/** Сколько очков выиграет тот, чей ход, разменами на поле sq. Связки учтены: берём только законные ходы. */
// _moves и _makeMove - внутренности chess.js 1.4.0 (лежит в vendor): обычный moves({ verbose }) строит на каждый ход по две FEN, и разбор тянулся десятки секунд
const alg = i => 'abcdefgh'[i & 15] + (8 - (i >> 4)), EP = 8;
export function see(c, sq) {
  const m = c._moves().filter(m => m.captured && alg(m.to) === sq).sort((a, b) => VAL[a.piece] - VAL[b.piece])[0];
  if (!m) return 0;
  c._makeMove(m); const v = VAL[m.captured] - see(c, sq); c._undoMove(); return Math.max(0, v);
}
/** Что тот, чей ход, может выгодно съесть: [{square,type,gain}] от жирного к мелкому */
export function loot(c) {
  const sq = [...new Set(c._moves().filter(m => m.captured && !(m.flags & EP)).map(m => alg(m.to)))];
  return sq.map(s => ({ square: s, type: c.get(s).type, gain: see(c, s) })).filter(x => x.gain > 0).sort((a, b) => b.gain - a.gain);
}
/** То же, но если бы сейчас ходил другой: так видно угрозы */
function threats(fen) {
  const p = fen.split(' '); p[1] = other(p[1]); p[3] = '-';
  try { const c = new Chess(p.join(' ')); return loot(c).filter(x => x.type !== 'k'); } catch { return []; }
}
const uci = m => m.from + m.to + (m.promotion || '');
const play = (c, u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const material = (c, me) => c.board().flat().reduce((s, p) => p && p.type !== 'k' ? s + (p.color === me ? 1 : -1) * VAL[p.type] : s, 0);

/** Прогнать вариант. Итог по материалу берём, когда размены закончились. */
function walk(fen, pv, me, max = 8) {
  const c = new Chess(fen), start = material(c, me), moves = []; let diff = 0, calm = 0;
  for (const u of pv.slice(0, max)) {
    let m; try { m = play(c, u); } catch { break; }
    moves.push(m); if (c.isCheckmate() || !loot(c).length) { diff = material(c, me) - start; calm = moves.length; }
  }
  const eaten = mine => moves.slice(0, calm).filter(m => m.captured && (m.color === me) === mine).map(m => m.captured);
  return { moves, diff, mate: c.isCheckmate(), ...settle(eaten(false), eaten(true)) };
}
/** Одинаковое взаимно вычитаем (коня и слона считаем равными), лишнюю пешку рядом с фигурой не упоминаем */
function settle(lost, won) {
  lost = [...lost]; won = [...won]; const same = (a, b) => a === b || ('nb'.includes(a) && 'nb'.includes(b));
  for (const eq of [(a, b) => a === b, same]) for (let i = lost.length - 1; i >= 0; i--) { const j = won.findIndex(x => eq(lost[i], x)); if (j >= 0) { lost.splice(i, 1); won.splice(j, 1); } }
  const big = a => a.some(x => x !== 'p'), tidy = a => (big(lost) || big(won)) && a.filter(x => x === 'p').length < 2 ? a.filter(x => x !== 'p') : a;
  return { lost: tidy(lost), won: tidy(won) };
}
/** ['q','r','p','p'] -> «ферзя, ладью и 2 пешки» */
function bunch(a) {
  const P = 'qrbnp'.split('').map(t => [t, a.filter(x => x === t).length]).filter(x => x[1]).map(([t, n]) => n === 1 ? ACC[t] : `${n} ${plural(n, '', { p: 'пешки', n: 'коня', b: 'слона', r: 'ладьи', q: 'ферзя' }[t], { p: 'пешек', n: 'коней', b: 'слонов', r: 'ладей', q: 'ферзей' }[t])}`);
  return P.length > 1 ? P.slice(0, -1).join(', ') + ' и ' + P.at(-1) : P[0] || '';
}
function lineText(fen, moves) {
  let [, t, , , , n] = fen.split(' '); n = +n; const out = [];
  moves.forEach((m, i) => { if (t === 'w') out.push(`${n}. ${m.san}`); else { out.push(i ? m.san : `${n}... ${m.san}`); n++; } t = other(t); });
  return out.join(' ');
}
const say = m => m.piece === 'p' && m.captured ? `пешка с ${m.from[0]} бьёт ${ACC[m.captured]} на ${m.to}` : m.isKingsideCastle() ? 'короткая рокировка' : m.isQueensideCastle() ? 'длинная рокировка' : m.captured ? `${NOM[m.piece]} бьёт ${ACC[m.captured]} на ${m.to}` : `${NOM[m.piece]} на ${m.to}`;

/** Какая тактика спрятана в ходе. Возвращает готовый кусок фразы с пояснением термина. */
const DIRS = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] }; DIRS.q = [...DIRS.r, ...DIRS.b];
const at = (f, r) => f >= 0 && f < 8 && r >= 1 && r <= 8 ? String.fromCharCode(97 + f) + r : null;
export function motif(fen, move) {
  const c = new Chess(fen), m = play(c, move), me = m.color, foe = other(me);
  if (c.isCheckmate()) {
    const k = c.findPiece({ type: 'k', color: foe })[0];
    if (k[1] === (foe === 'w' ? '1' : '8') && m.to[1] === k[1] && 'rq'.includes(c.get(m.to).type)) return 'мат по последней линии: король заперт своими же пешками';
    return m.piece === 'n' ? 'мат конём' : 'мат';
  }
  if (see(c, m.to) > 0) return null; // фигуру просто съедят, это не тактика
  const type = c.get(m.to).type, foes = c.board().flat().filter(p => p && p.color === foe), worth = p => p.type === 'k' || VAL[p.type] > VAL[type] || (p.type !== 'p' && !c.attackers(p.square, foe).length);
  const hit = foes.filter(p => c.attackers(p.square, me).includes(m.to) && worth(p)).sort((a, b) => VAL[b.type] - VAL[a.type]);
  if (hit.length > 1) return `вилка: ${NOM[type]} нападает сразу на ${ACC[hit[0].type]} (${hit[0].square}) и ${ACC[hit[1].type]} (${hit[1].square}), а спасти за один ход можно только одну цель`;
  const old = new Chess(fen);
  for (const p of foes) if (p.type !== 'p') for (const a of c.attackers(p.square, me)) { const q = c.get(a); if (a !== m.to && 'brq'.includes(q.type) && worth2(q, p, c, foe) && !old.attackers(p.square, me).includes(a)) return p.type === 'k' ? `вскрытый шах: ${NOM[m.piece]} отходит, и шах объявляет ${NOM[q.type]}, стоявш${fem(q.type) ? 'ая' : 'ий'} сзади` : `вскрытое нападение: ${NOM[m.piece]} отходит и открывает линию, по которой ${NOM[q.type]} бьёт ${ACC[p.type]} на ${p.square}`; }
  for (const [dx, dy] of DIRS[type] || []) {
    const seen = []; for (let f = m.to.charCodeAt(0) - 97 + dx, r = +m.to[1] + dy, s; (s = at(f, r)) && seen.length < 2; f += dx, r += dy) { const q = c.get(s); if (q) seen.push({ ...q, square: s }); }
    const [a, b] = seen; if (!b || a.color !== foe || b.color !== foe || b.type === 'p') continue;
    if (a.type !== 'p' && a.type !== type && VAL[b.type] > VAL[a.type] && VAL[b.type] > VAL[type]) return `связка: ${NOM[a.type]} на ${a.square} не может спокойно уйти, потому что за ${fem(a.type) ? 'ней' : 'ним'} стоит ${NOM[b.type]}`;
    if (VAL[a.type] > VAL[b.type] && (a.type === 'k' || VAL[a.type] > VAL[type]) && (VAL[b.type] > VAL[type] || !c.attackers(b.square, foe).length)) return `сквозной удар: ${NOM[a.type]} обязан${fem(a.type) ? 'а' : ''} уйти, и тогда падает ${NOM[b.type]} на ${b.square}`;
  }
  // ловушка: фигуру бьют, и любое отступление теряет её
  for (const p of foes) if (!'pk'.includes(p.type) && !c.inCheck() && c.attackers(p.square, me).includes(m.to) && VAL[p.type] > VAL[type]) {
    const run = c.moves({ square: p.square, verbose: true }); if (run.every(x => { c.move(x); const v = see(c, x.to) - (x.captured ? VAL[x.captured] : 0); c.undo(); return v > 0; })) return `${NOM[p.type]} на ${p.square} ${fem(p.type) ? 'поймана' : 'пойман'}: безопасных полей для отхода нет`;
  }
  return null;
}
const worth2 = (q, p, c, foe) => p.type === 'k' || VAL[p.type] > VAL[q.type] || !c.attackers(p.square, foe).length;

/** Главная функция: ходы партии + оценки позиций -> разбор каждого хода */
export function review(startFen, sans, recs, book = {}, me = 'w') {
  const c = new Chess(startFen), out = []; let inBook = true, opening = '', prevLoss = 0, prev = null;
  sans.forEach((san, i) => {
    const before = c.fen(), turn = c.turn(), a = recs[i], b = recs[i + 1], legal = c.moves().length;
    const top = a.lines[0], second = a.lines[1], hungBefore = threats(before), lootBefore = loot(c);
    const m = c.move(san), after = c.fen(), isTop = uci(m) === top.pv[0];
    const w0 = win(top), w1 = c.isCheckmate() ? 1 : 1 - win(b.lines[0]), loss = isTop ? 0 : Math.max(0, w0 - w1);
    const ours = loot(c).filter(x => x.type !== 'p'), given = (ours[0]?.gain || 0) - (m.captured ? VAL[m.captured] : 0) ;
    let sac = given >= 2 ? ours[0] : null; const bold = sac || (given >= 1 && ours[0].gain >= 2 ? ours[0] : null), alt = second ? win(second) : 0;
    if (inBook && book[epd(after)] !== undefined) opening = book[epd(after)] ? openRu(book[epd(after)]) : opening; else inBook = false;
    const recapture = prev?.captured && prev.to === m.to;
    // соперник только что зевнул, и партия перевернулась
    const gift = prevLoss > 0.1 || ['mistake', 'miss', 'blunder'].includes(out.at(-1)?.kind);
    const turned = prevLoss >= 0.22 && w0 >= 0.7 && w0 - prevLoss < 0.7;
    // сам поставил фигуру под бой, и это работает: Chess.com даёт «!!», даже если выигрывал и другой ход. Но партия ещё не решена совсем, фигура до хода не висела, и материал возвращается с прибылью
    const brave = sac && sac.square === m.to && !m.promotion && loss <= 0.05 && w0 <= 0.98 && w1 >= 0.8 && !hungBefore.some(h => h.square === m.from) && walk(after, b.lines[0].pv, turn).diff > 0;
    // был мат за один-три хода, а теперь его нет или он намного дальше
    const slip = !isTop && loss <= 0.1 && top.mate > 0 && top.mate <= 3 && !c.isCheckmate() && !(b.lines[0].mate < 0 && -b.lines[0].mate - top.mate + 1 < 3);
    let kind, punish = false;
    if (inBook && loss < 0.1) kind = 'book';
    else if (bold && (brave || loss <= 0.02) && w1 >= 0.45 && (brave || alt < (turned ? 0.96 : 0.9)) && legal > 1 && hungBefore.filter(h => h.gain >= 2).length < 2) { kind = 'brilliant'; sac = bold; } // две фигуры под боем - это не жертва, одну всё равно отдавать
    else if (legal === 1) kind = 'forced';
    else if ((isTop || loss <= 0.015) && turned && legal > 1 && !c.isCheckmate()) { kind = 'great'; punish = true; } // так ставит Chess.com: соперник зевнул, партия перевернулась, и ты сразу наказал
    else if (isTop && second && (w0 - alt >= 0.15 || (w0 - alt >= 0.1 && alt < 0.7)) && w1 >= 0.4 && !recapture) kind = 'great'; // любой другой ход был бы уже ошибкой, и партия ещё не выиграна
    else if (slip) kind = 'miss';
    else if (loss <= 0.0005) kind = 'best';
    else if (loss <= 0.02) kind = 'excellent';
    else if (loss <= 0.05) kind = 'good';
    else if (loss > 0.1 && gift && (w1 >= 0.35 || (w0 >= 0.45 && loss - prevLoss <= 0.15))) kind = 'miss'; // соперник ошибся, а ты вернул подарок. Отдал заметно больше, чем получил, - это уже зевок
    else kind = loss <= 0.1 ? 'inaccuracy' : loss <= 0.2 ? 'mistake' : 'blunder';
    // в проигранной позиции шансы почти не меняются, поэтому отданную фигуру ловим отдельно
    const drop = sac && !isTop && w1 < 0.5 && num(top) + num(b.lines[0]) >= 30 && ['excellent', 'good', 'inaccuracy'].includes(kind); if (drop) kind = 'mistake';
    const acc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-4.354 * loss) - 3.1669));
    const r = { ply: i + 1, san, from: m.from, to: m.to, turn, before, after, kind, loss, acc, win: w0, win0: turn === 'w' ? w0 : 1 - w0, win1: turn === 'w' ? w1 : 1 - w1, opening, best: top.pv[0], bestSan: play(new Chess(before), top.pv[0]).san, pv: top.pv, reply: b.lines[0].pv, piece: m.piece, sac: sac?.type, drop, punish, ouch: kind === 'blunder' || (kind === 'miss' && w1 < 0.35), mate: c.isCheckmate() };
    r.text = explain(r, { m, a, b, w0, w1, hungBefore, lootBefore, hungAfter: loot(c), given, sac, mine: turn === me, c, i });
    out.push(r); prevLoss = loss; prev = m;
  });
  return out;
}

const pick = (a, n) => a[(Math.imul(n + 1, 2654435761) >>> 12) % a.length];
const JOKES = {
  brilliant: ['Гроссмейстеры нервно курят.', 'Скринь и отправляй всем, кто в тебя не верил.', 'Это вообще легально?', 'Мама, я в телевизоре.'],
  great: ['Глаз-алмаз.', 'Мозг сегодня вышел на работу.', 'Вот это уже шахматы.'],
  blunder: ['Рука была быстрее мозга.', 'Фигура просила передать, что она тебе доверяла.', 'Где-то заплакал один Каспаров.', 'Смело. Тупо, но смело.', 'Благотворительность - это прекрасно, но не за доской.', 'Мышка соскользнула, да? Так всем и скажем.'],
  mistake: ['Почти подумал.', 'План был. Плохой, но был.', 'Бывает. У тебя, правда, часто.', 'Соперник аж заулыбался.'],
  miss: ['Тебе принесли подарок, а ты закрыл дверь.', 'Удача стучалась. Ты был в наушниках.', 'Лежало прямо перед носом.'],
  inaccuracy: ['Не смертельно, но движок вздохнул.', 'Сойдёт для сельской местности.', 'На троечку.'],
  opp: ['Спасибо этому щедрому человеку.', 'Наш человек!', 'Соперник тоже играет ногами, не переживай.', 'Подарки к Новому году пошли.'],
};

const taken_ = (r, first, hung) => first?.captured && hung.some(h => h.square === first.to);
/** Доходчивое объяснение: что случилось, чем накажут, как надо было */
function explain(r, x) {
  const { m, a, b, w0, w1, hungBefore, lootBefore, hungAfter, sac, mine, c, i } = x, P = [];
  const bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(r.kind), top = a.lines[0], rep = b.lines[0];
  const you = mine ? 'ты' : 'соперник', he = mine ? 'соперник' : 'ты', can = mine ? 'соперник может' : 'ты можешь', your = mine ? 'твой' : 'его';
  if (r.mate) return { main: [mine ? 'Мат! Партия окончена, победа твоя.' : 'Мат. Партию забрал соперник.'], joke: mine ? 'Можно вставать и кланяться.' : 'Ничего, сейчас найдём, где всё пошло не туда.' };
  const line = walk(r.after, r.reply, r.turn), first = line.moves[0];

  if (r.kind === 'book') P.push(`Известный дебютный ход${r.opening ? ` (${r.opening})` : ''}. Проверен тысячами партий, всё в порядке.`);
  if (r.kind === 'forced') P.push('Других законных ходов не было, тут без вариантов.');

  if (bad) {
    let missed = false; const bl = walk(r.before, r.pv, r.turn);
    // 1. Что пошло не так
    if (rep.mate > 0) P.push(`Теперь ${can} поставить мат ${inMoves(rep.mate)}. Начинается с хода: ${say(first)}.`);
    else {
      if (top.mate > 0) P.push(`Здесь был мат ${inMoves(top.mate)}, и ${you} его ${mine ? 'не заметил' : 'прозевал'}.`);
      const gift = new Chess(r.before).get(r.best.slice(2, 4)), free = top.mate === undefined && gift && VAL[gift.type] >= 3 && lootBefore.find(l => l.square === r.best.slice(2, 4) && l.gain >= 2);
      if (free) { const how = bl.diff >= VAL[gift.type] ? 'бесплатно' : 'с выгодой'; missed = true; P.push(mine ? `Ты мог ${how} съесть ${ACC[gift.type]} на ${free.square} и не заметил.` : `Соперник мог ${how} съесть ${fem(gift.type) ? 'твою' : 'твоего'} ${ACC[gift.type]} на ${free.square} и не заметил.`); }
      const next = first?.captured && hungAfter.find(h => h.square === first.to), fat = next && hungAfter[0].gain > next.gain && line.moves.some(m => m.captured && m.to === hungAfter[0].square && m.color !== r.turn) ? hungAfter[0] : null, also = fat && next;
      const taken = fat || next, hit = taken || (r.drop && sac), by = taken && !fat ? first.piece : hit && c._moves().filter(m => m.captured && alg(m.to) === hit.square).sort((a, b) => VAL[a.piece] - VAL[b.piece])[0].piece; if (hit) r.hung = hit.type;
      const f = first && !hit ? motif(r.after, uci(first)) : null;
      if (hit) {
        const t = hit.type, was = hungBefore.find(h => h.square === hit.square);
        const why = hit.square === m.to ? `${cap(NOM[t])} ${fem(t) ? 'пришла' : 'пришёл'} на ${m.to}, а это поле под боем: ${he === 'ты' ? 'ты бьёшь' : 'соперник бьёт'} ${INS[by]}`
          : was ? `${cap(NOM[t])} на ${hit.square} ${mine ? '' : 'у соперника '}уже ${fem(t) ? 'была' : 'был'} под ударом, а этот ход угрозу не убрал. Теперь ${can} забрать ${it(t)} ${INS[by]}`
          : `После этого хода ${NOM[t]} на ${hit.square} ${fem(t) ? 'осталась' : 'остался'} без нормальной защиты. Теперь ${can} забрать ${it(t)} ${INS[by]}`;
        P.push(why + '.'); if (also) P.push(`Под боем ещё и ${NOM[also.type]} на ${also.square}.`); if (r.drop) P.push(`${hit.gain < VAL[t] && VAL[by] < VAL[t] ? `Даже если отбить, выйдет ${NOM[t]} за ${ACC[by]}. ` : ''}Позиция и так была проиграна, поэтому оценка почти не сдвинулась, но фигуры так не отдают.`);
      } else if (f) P.push(`Теперь ${can} сыграть ${first.san}. Это ${f}.`);
      else if (first && line.diff <= -2) P.push(`Проблема видна не сразу, а через пару ходов. Сильный ответ: ${say(first)}.`);
      else if (first && top.mate === undefined) { const t = threats(first.after).find(t => t.gain >= 2); P.push(`${missed ? '' : bl.diff >= 2 ? 'Главная беда в том, что шанс упущен. ' : 'Сразу ничего не теряется, но позиция становится хуже. '}Самый неприятный ответ: ${say(first)}${t ? `, с угрозой забрать ${ACC[t.type]} на ${t.square}` : first.san.includes('+') ? ', с шахом' : ''}.`); }
      if (line.diff <= -1 && line.lost.length) P.push(`${line.moves.filter(m => m.captured).length > 1 ? 'После всех разменов' : 'В итоге'} ${mine ? 'ты теряешь' : 'соперник теряет'} ${bunch(line.lost)}${line.won.length ? ` за ${bunch(line.won)}` : ''}.`);
    }
    if (line.moves.length > 1 && (taken_(r, first, hungAfter) || !r.drop)) P.push(`Как это будет: ${lineText(r.after, line.moves.slice(0, 5))}.`);
    // 2. Как надо было
    const d = new Chess(r.before), bm = play(d, r.best), take = lootBefore.find(l => l.square === bm.to), fk = motif(r.before, r.best), saved = hungBefore[0] && hungBefore[0].square === bm.from;
    r.missMate = top.mate > 0 && !(rep.mate < 0); r.missTake = !!(bm.captured && take && VAL[bm.captured] >= 3); r.missTactic = !!fk;
    let why = top.mate > 0 ? `это путь к мату ${inMoves(top.mate)}` : rep.mate > 0 && top.mate === undefined ? 'этот ход спасает от мата' : bm.captured && take ? `${NOM[bm.captured]} на ${bm.to} ${fem(bm.captured) ? 'стояла' : 'стоял'} ${take.gain >= VAL[bm.captured] && bl.diff >= VAL[bm.captured] ? 'бесплатно' : 'под боем, и брать было выгодно'}` : fk ? `это ${fk}`
      : r.before && bm.piece === 'k' && new Chess(r.before).inCheck() ? 'на этом поле король прячется от шаха надёжнее всего' : saved ? `${NOM[bm.piece]} ${fem(bm.piece) ? 'уходила' : 'уходил'} из-под удара` : bl.diff >= 2 ? bl.won.length ? `через пару ходов это выигрывает ${bunch(bl.won)}${bl.lost.length ? ` за ${bunch(bl.lost)}` : ''}` : 'через пару ходов это выигрывает материал' : bm.isKingsideCastle() || bm.isQueensideCastle() ? 'король прячется в безопасность, а ладья входит в игру'
      : hungBefore[0] && !loot(d).some(h => h.square === hungBefore[0].square) ? `так ${NOM[hungBefore[0].type]} на ${hungBefore[0].square} больше не ${fem(hungBefore[0].type) ? 'потерялась' : 'потерялся'} бы` : d.inCheck() ? 'шах заставляет соперника защищаться, и темп остаётся за тобой' : 'nbrq'.includes(bm.piece) && /[18]/.test(bm.from[1]) ? 'ещё одна фигура входит в игру' : bm.captured ? 'размен здесь выгоден' : (() => { const t = threats(bm.after).find(t => t.gain >= 2); return t ? `появляется угроза забрать ${ACC[t.type]} на ${t.square}` : null; })() || (bm.piece === 'p' && /^[de][45]$/.test(bm.to) ? 'пешка занимает центр и открывает дорогу фигурам' : 'это самый надёжный ход по расчёту движка');
    if (!mine && why.startsWith('шах')) why = 'шах заставляет тебя защищаться';
    P.push(missed ? `Надо было ${bm.san} (${say(bm)}).` : `Лучше было ${bm.san} (${say(bm)}): ${why}.`);
    if (bl.moves.length > 2 && (top.mate > 0 || bl.diff >= 2)) P.push(`Дальше примерно так: ${lineText(r.before, bl.moves.slice(0, 5))}.`);
    if (w0 >= 0.6 && w1 < 0.4) P.push(mine ? 'До этого хода ты выигрывал, теперь выигрывает соперник.' : 'До этого хода выигрывал соперник, теперь перевес у тебя.');
    else if (w0 <= 0.12 && !r.drop) P.push(mine ? 'Правда, позиция и так была тяжёлой.' : 'Впрочем, ему и так было плохо.');
    return { main: P, joke: mine ? pick(JOKES[r.kind], i * 7 + r.san.length) : r.kind === 'inaccuracy' ? '' : pick(JOKES.opp, i * 7 + r.san.length) };
  }

  if (sac && r.kind === 'brilliant') {
    const l2 = first && first.to === sac.square ? line : null;
    P.push(`Это жертва: ${you} ${mine ? 'отдаёшь' : 'отдаёт'} ${ACC[sac.type]} на ${sac.square}, и это работает.`);
    if (rep.mate < 0) P.push(`Дальше форсированный мат ${inMoves(-rep.mate)}.`);
    else if (line.diff > 0) P.push(`Через несколько ходов материал возвращается с прибылью${line.won.length ? `: ${mine ? 'ты выигрываешь' : 'соперник выигрывает'} ${bunch(line.won)}${line.lost.length ? ` за ${bunch(line.lost)}` : ''}` : ''}.`);
    else P.push(l2 ? 'Если фигуру взять, компенсации хватает: движок оценивает позицию как минимум не хуже равной.' : 'Брать фигуру невыгодно: движок за соперника её даже не трогает.');
    if (line.moves.length > 1) P.push(`Главный вариант: ${lineText(r.after, line.moves.slice(0, 6))}.`);
  } else if (r.kind !== 'book' && r.kind !== 'forced') {
    if (r.kind === 'great') P.push(r.punish ? mine ? 'Соперник зевнул, и ты сразу этим воспользовался. Партия перевернулась в твою пользу.' : 'Соперник сразу наказал тебя за зевок.' : 'Единственный ход, который держит оценку: остальные заметно хуже.');
    const take = m.captured && lootBefore.find(l => l.square === m.to), esc = hungBefore.find(h => h.square === m.from), fk = motif(r.before, uci(m)), th = threats(r.after).find(t => t.type !== 'p' && t.gain >= 2 && !lootBefore.some(l => l.square === t.square));
    if (rep.mate < 0) P.push(`Ведёт к мату ${inMoves(-rep.mate)}.`);
    if (take) P.push(take.gain >= VAL[m.captured] ? `${cap(NOM[m.captured])} на ${m.to} ${fem(m.captured) ? 'досталась' : 'достался'} бесплатно.` : `Выгодный размен: ${NOM[m.piece]} бьёт ${ACC[m.captured]} на ${m.to}.`); else if (m.captured) P.push(`Размен: ${NOM[m.piece]} бьёт ${ACC[m.captured]} на ${m.to}.`);
    if (m.piece === 'k' && new Chess(r.before).inCheck()) P.push('Король ушёл от шаха.'); else if (esc) P.push(`${cap(NOM[m.piece])} ${fem(m.piece) ? 'ушла' : 'ушёл'} из-под удара.`);
    if (m.isKingsideCastle() || m.isQueensideCastle()) P.push('Рокировка: король в укрытии, ладья ближе к делу.');
    if (c.inCheck()) P.push('Шах.');
    if (fk) P.push(cap(fk) + '.'); else if (th && !c.inCheck()) P.push(`Есть угроза: забрать ${ACC[th.type]} на ${th.square}.`);
    if (!P.length) P.push('nb'.includes(m.piece) && /[18]/.test(m.from[1]) ? `${cap(NOM[m.piece])} ${'выходит в игру, всё по науке.'}` : r.kind === 'best' ? 'Именно это выбрал бы движок.' : 'Крепкий ход, ничего не портит.');
    if ((r.kind === 'good' || r.kind === 'excellent') && r.best) { const d = new Chess(r.before), bm = play(d, r.best); P.push(`Чуть сильнее было ${bm.san} (${say(bm)}).`); }
  }
  if (r.kind !== 'brilliant' && w1 < 0.25 && hungAfter[0]?.gain >= 3) P.push(`Но осторожно: ${NOM[hungAfter[0].type]} на ${hungAfter[0].square} под ударом.`);
  return { main: P, joke: mine && JOKES[r.kind] ? pick(JOKES[r.kind], i * 7 + r.san.length) : r.kind === 'brilliant' ? 'Тут остаётся только снять шляпу.' : '' };
}
/** Точность, похожая на Chess.com: средняя точность ходов, растянутая под их шкалу. Подогнано по 134 партиям, где Chess.com отдал свою цифру:
 *  на отложенных партиях медианная ошибка около 4 пунктов, у каждой десятой больше 10. */
export function accuracy(list, turn) {
  const my = list.filter(r => r.turn === turn); if (!my.length) return null;
  return Math.max(0, Math.min(100, 2.11 * my.reduce((s, r) => s + r.acc, 0) / my.length - 110.33));
}
/** Строгая точность для «Сыграно на», как у Lichess: ходы в острых местах весят больше, плюс гармоническое среднее, чтобы зевки били больнее */
function strict(list, turn) {
  if (!list.some(r => r.turn === turn)) return null;
  const w = [list[0].win0, ...list.map(r => r.win1)].map(v => v * 100), n = list.length, size = Math.max(2, Math.min(8, Math.floor(n / 10)));
  const dev = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };
  let sw = 0, swa = 0, h = 0, k = 0;
  list.forEach((r, i) => { if (r.turn !== turn) return; const from = Math.max(0, i + 2 - size), q = Math.max(.5, Math.min(12, dev(w.slice(from, Math.max(from + size, i + 2))))); sw += q; swa += q * r.acc; h += 1 / Math.max(r.acc, 1); k++; });
  return (swa / sw + k / h) / 2;
}
/** На какой рейтинг сыграно. Наклон снят с сотни партий Chess.com (206 сторон, рейтинги 100-2100, глубина 11): обычная точность = 63.3 + 0.0099 * рейтинг,
 *  каждый процент сверху или снизу стоит около 17 очков. По одной партии это грубая прикидка (корреляция 0.41), поэтому точка отсчёта - настоящий рейтинг. */
export function gameRating(list, turn, elo) {
  const a = strict(list, turn), n = list.filter(r => r.turn === turn && r.kind !== 'book').length; if (a == null || n < 8) return null;
  const v = elo > 0 ? elo + 16.6 * (a - 63.3 - .0099 * elo) : 16.6 * a - 154; return Math.max(100, Math.min(3000, Math.round(v / 50) * 50));
}
const words = (r, san) => `${san} (${say(new Chess(r.before).move(san))})`;
/** Главное по партии: переломный момент, повторяющиеся ошибки, что тренировать */
export function summary(list, me) {
  const my = list.filter(r => r.turn === me), bad = my.filter(r => ['mistake', 'miss', 'blunder'].includes(r.kind)), P = [], n = r => Math.ceil((r.ply + (list[0].turn === 'b' ? 1 : 0)) / 2), end = list.at(-1);
  if (end.mate) P.push(end.turn === me ? 'Ты поставил мат, красавчик.' : 'Партия закончилась матом тебе.');
  const hung = my.filter(r => r.hung && VAL[r.hung] >= 3 && r.kind !== 'inaccuracy'), mates = my.filter(r => r.missMate), takes = my.filter(r => r.missTake && !r.missMate), tac = my.filter(r => r.missTactic && !r.missMate && !r.missTake), times = k => `${k} ${plural(k, 'раз', 'раза', 'раз')}`, where = a => ` (ход ${[...new Set(a.map(n))].slice(0, 5).join(', ')})`;
  const turn = [...bad].filter(r => r.win > .4).sort((a, b) => b.loss - a.loss)[0]; if (turn) P.push(`Самая большая потеря: ${n(turn)}-й ход, ${words(turn, turn.san)}. Лучше было ${words(turn, turn.bestSan)}.`);
  const T = [[hung.length * 3, `Фигуры под боем: ${times(hung.length)}${where(hung)}. Перед каждым ходом спрашивай себя: «Что у меня сейчас могут съесть бесплатно?» Одна эта привычка даст больше всего.`], [mates.length * 3, `Мат был на доске, но ты его не сыграл: ${times(mates.length)}${where(mates)}. Сначала смотри все шахи, потом всё остальное.`], [takes.length * 2, `Не забрал то, что отдавали: ${times(takes.length)}${where(takes)}. После хода соперника проверяй, не осталось ли у него что-то без защиты.`], [tac.length, `Пропустил тактику: ${times(tac.length)}${where(tac)}. Лечится задачами на вилки и связки, минут десять в день.`]].filter(t => t[0]).sort((a, b) => b[0] - a[0]).slice(0, 3);
  P.push(...T.map(t => t[1])); const star = my.find(r => r.kind === 'brilliant') || my.find(r => r.kind === 'great'); if (star) P.push(`Гордость партии: ${n(star)}-й ход, ${words(star, star.san)}.`);
  if (!bad.length) P.push('Серьёзных ошибок нет вообще. Кто ты и куда дел настоящего игрока?'); P.push('Жми «Важный», чтобы пройтись только по ключевым моментам.'); return P;
}
