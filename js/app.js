import { Chess } from '../vendor/chess.js';
import { evaluate, reset, phone } from './engine.js?v=my7x1i8o';
import { trainer } from './train.js?v=my7x1i8o';
import { facts, itog, choose, seconds, base, RULES } from './itog.js?v=my7x1i8o';
import { fill, ready } from './past.js?v=my7x1i8o';
import { review, terminal, whiteEval, accuracy, gameRating, summary, KINDS } from './brain.js?v=my7x1i8o';
const $ = s => document.querySelector(s), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { const put = () => localStorage.setItem(k, JSON.stringify(v)); try { put(); } catch { for (const x of spare(k)) { localStorage.removeItem(x); try { return put(); } catch {} } } } };
// место кончилось: какие разборы выкинуть. Вставленные вручную партии трогаем последними
function spare(k) { const keys = Object.keys(localStorage), keep = new Set(keys.filter(x => x.startsWith('pgn:')).flatMap(x => (store.get(x) || []).map(g => g.id))), a = keys.filter(x => x.startsWith('rec:') && x !== k); return [...a.filter(x => !keep.has(x)), ...a.filter(x => keep.has(x))]; }
const DEPTH = phone ? 14 : 18, DEEP = phone ? 18 : 23, PAST = 14; // прошлым партиям для сравнения хватает 14: в 8 раз быстрее, чем 18, а ошибки находятся те же
let G = null, ply = 0, flip = false, extra = null, sel = null, archives = [], months = [], job = 0;
const loaded = new Map(); // адрес месяца -> партии
const book = fetch('vendor/openings.json').then(r => r.json()).catch(() => ({}));

/* ---------- звук ---------- */
// voice - наш крикун, voice-local - личная нарезка (есть только дома). Режим: clips, own или off
const pack = dir => fetch(dir + '/index.json').then(r => r.json()).then(v => Object.fromEntries(Object.entries(v).map(([k, a]) => [k, a.map(f => dir + '/' + f)]))).catch(() => null);
// в интернете крики зашифрованы (voice.bin), ключ приходит в личной ссылке #k=... и остаётся в браузере
const link = location.hash.match(/^#k=([\w-]{43})$/)?.[1]; if (link) { store.set('key', link); history.replaceState(null, '', location.pathname); }
async function locked() {
  const k = store.get('key'); if (!k || !globalThis.crypto?.subtle) return null;
  const raw = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  try {
    const r = await fetch('voice.bin?v=my7x1i8o'); if (!r.ok) return null; const b = new Uint8Array(await r.arrayBuffer()), key = await crypto.subtle.importKey('raw', raw(k), 'AES-GCM', false, ['decrypt']);
    const v = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12))));
    return Object.fromEntries(Object.entries(v).map(([n, a]) => [n, a.map(t => URL.createObjectURL(new Blob([raw(t)], { type: 'audio/mpeg' })))]));
  } catch { return null; }
}
const own = pack('voice'), clips = /^(localhost|[\d.]+)$/.test(location.hostname) && !link && !store.get('key') ? pack('voice-local') : locked(); let mode = store.get('voice') || 'clips', sound = mode !== 'off', ac, last, turnNo = 0;
const ALIAS = { sac_n: 'sac', sac_b: 'sac', sac_q: 'sac', gift_p: 'gift' };
// стук фигур: записи дерева, CC0 (tools/sounds.py)
const wood = Object.fromEntries(['move1', 'move2', 'move3', 'capture1', 'capture2'].map(n => [n, fetch(`sounds/${n}.mp3`).then(r => r.arrayBuffer()).catch(() => null)]));
async function click(capture) {
  if (!sound) return; ac ??= new AudioContext(); ac.resume(); const n = capture ? 'capture' + (1 + Math.random() * 2 | 0) : 'move' + (1 + Math.random() * 3 | 0);
  let b = await wood[n]; if (!b) return; if (b instanceof ArrayBuffer) { wood[n] = ac.decodeAudioData(b).catch(() => null); b = await wood[n]; if (!b) return; }
  const s = ac.createBufferSource(); s.buffer = b; s.playbackRate.value = .96 + Math.random() * .08; s.connect(ac.destination); s.start();
}
// крики не повторяются, пока не прозвучат все из набора
const bags = {};
function draft(a) { const k = a[0]; if (!bags[k]?.length) { bags[k] = [...a].sort(() => Math.random() - .5); if (a.length > 1 && bags[k].at(-1) === bags['last' + k]) bags[k].reverse(); } return bags['last' + k] = bags[k].pop(); }
async function shout(...keys) {
  const my = ++turnNo, o = await own || {}, c = mode === 'clips' && await clips; if (my !== turnNo) return; last?.pause(); if (!sound) return;
  const list = (c ? keys.filter(k => k !== 'after').map(k => c[k] || c[ALIAS[k]] || o[k]) : keys.map(k => o[k] || o[{ queen: 'blunder', bishop: 'blunder', wrong: 'blunder', check: 'miss', nomate: 'miss', gift_p: 'gift', right: 'great' }[k]])).filter(Boolean).map(draft);
  const next = () => { const f = list.shift(); if (f && sound && my === turnNo) { last = new Audio(f); last.onended = next; last.play().catch(() => {}); } }; next();
}
const hush = () => { turnNo++; last?.pause(); };
const cheer = r => { const mine = r.turn === G.me; if (r.mate) shout(mine ? 'mate' : 'mated'); else if (r.kind === 'brilliant') shout('sac_' + r.sac, 'after'); else if (!mine) { if (r.hung === 'p' && ['blunder', 'mistake'].includes(r.kind)) shout('gift_p'); else if (r.ouch) shout('gift'); else hush(); } else if (['great', 'blunder', 'miss'].includes(r.kind)) shout(r.missMate && r.kind !== 'great' ? 'nomate' : r.ouch && r.hung === 'q' ? 'queen' : r.ouch && r.hung === 'b' ? 'bishop' : r.ouch ? 'blunder' : r.kind === 'miss' && r.bestSan.includes('+') ? 'check' : r.kind); else if (r.ply < 3 && /^[de][45]$/.test(r.san)) shout('center'); else hush(); };

/* ---------- список партий ---------- */
const WHY = { win: 'победа', checkmated: 'мат', resigned: 'сдался', timeout: 'время вышло', abandoned: 'вышел из игры', stalemate: 'пат', agreed: 'ничья по согласию', repetition: 'повторение', insufficient: 'мало фигур', timevsinsufficient: 'время, ничья', '50move': '50 ходов' };
const SPEED = { blitz: 'блиц', bullet: 'пуля', rapid: 'рапид', daily: 'по переписке' };
const say = t => { $('#msg').textContent = t; };
async function api(u) { const r = await fetch(u + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw Object.assign(new Error('api'), { code: r.status }); return r.json(); }
async function find(nick) {
  store.set('nick', nick); handList(); $('#games').replaceChildren(); $('#more').hidden = true; say('Ищу партии...');
  try { archives = (await api(`https://api.chess.com/pub/player/${encodeURIComponent(nick.toLowerCase())}/games/archives`)).archives; months = [...archives]; if (!archives.length) return say('У этого игрока пока нет партий.'); newest = { nick, u: archives.at(-1), n: 0, at: Date.now() }; await month(nick, true); }
  catch (e) { say(e.code === 404 ? 'Такого ника на Chess.com нет. Проверь буквы.' : 'Chess.com не ответил. Проверь интернет и попробуй ещё раз.'); }
}
// Chess.com отдаёт свежие партии с задержкой, поэтому при возвращении на страницу проверяем ещё раз
let newest = null;
async function recheck(hand) {
  const w = newest; if (!w || $('#home').hidden || (!hand && (document.hidden || Date.now() - w.at < 30000))) return; w.at = Date.now(); if (hand) say('Проверяю...');
  try { const { games } = await api(w.u); if (w !== newest) return; if (hand || games.length !== w.n) await find(w.nick); } catch { if (hand) say('Chess.com не ответил. Попробуй ещё раз.'); }
}
document.addEventListener('visibilitychange', () => recheck()); $('#fresh').onclick = () => recheck(true);
async function month(nick, first) {
  const u = archives.pop(), { games } = await api(u); loaded.set(u, games); settle(nick, games); say(''); $('#fresh').hidden = false;
  if (first) { newest.n = games.length; if (games.length) say(`Chess.com отдал партии до ${new Date(games.at(-1).end_time * 1000).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Свежая появляется не сразу. Не хочешь ждать - вставь её PGN внизу.`); }
  for (const g of games.filter(g => g.rules === 'chess' && g.pgn).reverse()) {
    const { me: col, id } = card(g, nick), me = col === 'w' ? 'white' : 'black', op = g[me === 'white' ? 'black' : 'white'], my = g[me], res = my.result === 'win' ? 'win' : op.result === 'win' ? 'loss' : 'draw';
    const b = row(res, `${op.username} (${op.rating})`, `${new Date(g.end_time * 1000).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}, ${SPEED[g.time_class] || g.time_class}, ${me === 'white' ? 'белыми' : 'чёрными'}, ${WHY[res === 'win' ? op.result : my.result] || ''}`, id);
    b.onclick = () => open(g.pgn, col, id, { ...card(g, nick), nick }); $('#games').append(b);
  }
  $('#more').hidden = !archives.length;
}

const row = (res, name, info, id) => el('button', { className: 'game ' + res }, el('span', { className: 'res', textContent: { win: '+', loss: '-', draw: '=' }[res] || '?' }), el('span', {}, name, el('small', { textContent: info })), el('em', { textContent: store.get(id) ? 'разобрана' : '' }));

/* ---------- мои вставленные партии: pgn:ник -> [{ id, url, me, end, cls, op, res, pgn }], свежие первыми ---------- */
const handKey = nick => 'pgn:' + nick.toLowerCase(), hands = nick => store.get(handKey(nick)) || []; let allHands = false;
function keepHand({ id, url, me, nick, end, cls }, H, pgn) {
  const [name, elo] = me === 'w' ? [H.Black, H.BlackElo] : [H.White, H.WhiteElo], res = H.Result === '1/2-1/2' ? 'draw' : H.Result === '1-0' ? (me === 'w' ? 'win' : 'loss') : H.Result === '0-1' ? (me === 'b' ? 'win' : 'loss') : 'open';
  store.set(handKey(nick), [{ id, url, me, end, cls, op: (name || 'Соперник') + (+elo ? ` (${elo})` : ''), res, pgn }, ...hands(nick).filter(x => x.id !== id)].sort((a, b) => b.end - a.end).slice(0, 100));
}
function dropHand(nick, id) { store.set(handKey(nick), hands(nick).filter(x => x.id !== id)); localStorage.removeItem(id); }
/** Chess.com наконец отдал вставленную партию: убираем её из своих, а готовый разбор переносим */
function settle(nick, games) {
  for (const x of hands(nick)) { const g = x.url && games.find(y => y.url === x.url); if (!g) continue; const to = 'rec:' + g.uuid, recs = store.get(x.id); dropHand(nick, x.id); if (recs && !store.get(to)) store.set(to, recs); }
  handList();
}
function handList() {
  const nick = store.get('nick') || '', a = nick ? hands(nick) : [], some = allHands ? a : a.slice(0, 5); $('#mine').hidden = !a.length;
  $('#mine').replaceChildren(el('h2', { textContent: 'Мои вставленные партии' }), ...some.map(x => {
    const b = row(x.res, x.op, [new Date(x.end).toLocaleString('ru', { day: 'numeric', month: 'long' }), x.cls === 'bot' ? 'бот' : SPEED[x.cls], x.me === 'w' ? 'белыми' : 'чёрными', x.res === 'open' && 'не доиграна'].filter(Boolean).join(', '), x.id), del = el('button', { className: 'del plain', textContent: '✕', title: 'Убрать из списка', ariaLabel: `Убрать партию: ${x.op}` });
    b.onclick = () => open(x.pgn, x.me, x.id, { id: x.id, url: x.url, me: x.me, nick, hand: true, end: x.end, cls: x.cls });
    del.onclick = () => { if (!confirm(`Убрать партию с ${x.op} из списка?`)) return; dropHand(nick, x.id); const k = 'mine:' + nick.toLowerCase(); store.set(k, (store.get(k) || []).filter(y => y.id !== x.id)); handList(); };
    return el('div', { className: 'hand' }, b, del);
  }), ...(a.length > 5 ? [Object.assign(el('button', { className: 'plain', textContent: allHands ? 'Свернуть' : `Показать все (${a.length})` }), { onclick: () => { allHands = !allHands; handList(); } })] : []));
}

/* ---------- прошлые партии и итог ---------- */
const plies = pgn => pgn.match(/%clk/g)?.length || +([...pgn.matchAll(/(\d+)\. /g)].at(-1)?.[1] || 0) * 2;
/** Партия с Chess.com в коротком виде */
function card(g, nick) { const me = g.white.username.toLowerCase() === nick.toLowerCase() ? 'w' : 'b', p = plies(g.pgn); return { id: 'rec:' + g.uuid, stat: `stat:${g.uuid}:${me}`, url: g.url, pgn: g.pgn, me, cls: g.time_class, end: g.end_time * 1000, n: me === 'w' ? Math.ceil(p / 2) : p >> 1 }; }
/** Вставленная партия: чья она, с кем и когда. Чужие в историю не идут */
function pasted(H, h, nick) {
  const url = H.Link?.split('?')[0], same = url && [...loaded.values()].flat().find(g => g.url === url), low = nick.toLowerCase(), me = H.Black?.toLowerCase() === low ? 'b' : 'w', mine = !!low && [H.White, H.Black].some(x => x?.toLowerCase() === low);
  if (same && mine) return { ...card(same, nick), nick };
  let x = 5381; for (const c of h.map(m => m.san).join(' ')) x = (x * 33 ^ c.charCodeAt(0)) >>> 0; const id = 'rec:' + (url || 'pgn' + x.toString(36) + h.length); if (!mine) return { id, me };
  const old = [...hands(low), ...(store.get('mine:' + low) || [])].find(g => g.id === id), day = Date.parse((H.EndDate || H.Date || '').replaceAll('.', '-') + 'T23:59:59'), t = base(H);
  return { id, url, me, nick, hand: true, end: old?.end ?? Math.min(Date.now(), day || Date.now()), cls: /-BOT$/i.test(H.White + '') || /-BOT$/i.test(H.Black + '') || /\/computer\//.test(url || '') || /\bbot\b/i.test(H.Event || '') ? 'bot' : !t ? 'other' : t < 180 ? 'bullet' : t < 600 ? 'blitz' : 'rapid' };
}
/** До 10 партий, сыгранных раньше этой. Если в месяце мало, берём предыдущие, но не больше трёх */
async function before(t) {
  const hand = (store.get('mine:' + t.nick.toLowerCase()) || []).filter(g => g.F?.v === RULES), from = months.findLastIndex(u => u.split('/').slice(-2).join('-') <= new Date(t.end + 864e5).toISOString().slice(0, 7)); let all = [], pick = choose([], t.cls);
  for (let i = from; i >= 0 && i > from - 3; i--) {
    if (!loaded.has(months[i])) loaded.set(months[i], (await api(months[i])).games);
    all.push(...loaded.get(months[i]).filter(g => g.rules === 'chess' && g.pgn).map(g => card(g, t.nick)));
    pick = mix(all); if (pick.same && pick.list.length >= 10) break;
  }
  return from < 0 ? mix(all) : pick;
  function mix(A) { const urls = new Set(A.map(g => g.url)); return choose([...A, ...hand.filter(g => !urls.has(g.url)).map(g => ({ ...g, n: g.F.n }))].filter(g => g.id !== t.id && g.end < t.end).sort((a, b) => b.end - a.end), t.cls); }
}
async function compare(g, depth) {
  const t = g.meta, my = job, alive = () => my === job && G === g; g.F = facts(g.list, g.recs, { me: g.me, H: g.H, clock: p => seconds(g.clk[g.fens[p]]), base: base(g.H) }); g.past = []; g.note = ''; if (!t?.nick) return;
  if (depth === DEPTH) { if (t.hand) { const k = 'mine:' + t.nick.toLowerCase(), { id, url, cls, end, me } = t; store.set(k, [...(store.get(k) || []).filter(x => x.id !== id), { id, url, cls, end, me, F: g.F }].slice(-200)); } else store.set(t.stat, g.F); }
  const show = () => { if (alive()) box(); };
  try {
    const { list, same } = await before(t); if (!alive()) return;
    const step = () => { g.past = list.map(x => ready(x, store)).filter(Boolean); g.note = g.past.length < list.length ? `Считаю прошлые партии: ${g.past.length} из ${list.length}` : ''; g.wait = !!g.note; if (!g.note && list.length >= 5) g.note = same ? `Сравнил с прошлыми партиями (${KIND[t.cls] || SPEED[t.cls] || 'похожие'}): ${list.length}.` : `${t.cls === 'bot' ? 'Партий с ботами' : 'Таких партий'} пока мало, сравнил с ${list.length} любыми.`; else if (!g.note) g.note = 'Прошлых партий пока мало, сравнивать не с чем.'; show(); };
    step(); await fill(list, { store, depth: PAST, keep: PAST === DEPTH, alive, step });
  } catch (e) { console.warn('история', e); g.wait = false; g.note = 'Прошлые партии не загрузились, поэтому без сравнения.'; show(); }
}
const KIND = { bot: 'с ботами' };
/** Плашки итога. Обновляются на месте, пока фон досчитывает прошлые партии */
function box() {
  const B = $('#itog'); if (!B) return; const t = itog(G.F, G.past, G.list, G.me), to = (p, txt) => { const b = el('button', { className: 'to', textContent: txt }); b.onclick = () => go(p); return b; };
  const col = (cls, name, a) => a.length ? [el('div', { className: 'col ' + cls }, el('h3', { textContent: name }), ...a.map(x => el('div', { className: 'tile' }, el('b', { textContent: x.now }), el('span', {}, x.label, el('small', { textContent: x.usual })))))] : [];
  const cols = [...col('up', 'Лучше обычного', t.better), ...col('down', 'Хуже обычного', t.worse)];
  B.replaceChildren(el('div', { className: 'verdict ' + t.head.tone }, el('span', { textContent: t.head.text }), ...(t.head.steps || []).map(s => to(s.ply, s.text + ' ▶')), ...(t.head.ply ? [to(t.head.ply, 'Показать ▶')] : [])),
    ...(cols.length ? [el('div', { className: 'cols' }, ...cols)] : t.cmp ? [para('Сыграл как обычно, без сюрпризов.')] : []),
    ...(t.advice ? [el('div', { className: 'tip' }, el('b', { textContent: 'Подтянуть' }), el('span', { textContent: t.advice }), ...(t.example ? [to(t.example.ply, `Пример: ${t.example.text} ▶`)] : []))] : []),
    ...(G.note ? [el('p', { className: 'note' + (G.wait ? ' wait' : ''), textContent: G.note })] : []));
}

/* ---------- анализ ---------- */
async function open(pgn, me, id, meta) {
  const c = new Chess(); try { c.loadPgn(pgn); } catch { return say('Не получилось прочитать партию. Нужен полный текст PGN.'); }
  const h = c.history({ verbose: true }); if (!h.length) return say('В этой партии нет ходов.');
  const H = c.getHeaders(), clk = {}; for (const x of c.getComments()) clk[x.fen] = x.comment?.match(/%clk ([\d:]+)/)?.[1];
  if (!meta) { meta = pasted(H, h, $('#nick').value.trim()); id = meta.id; me = meta.me; if (meta.hand) { keepHand(meta, H, pgn); $('#pgn').value = ''; } }
  G = { id, me, meta, H, start: h[0].before, moves: h, fens: [h[0].before, ...h.map(m => m.after)], recs: [], list: null, clk }; ply = 0; extra = null; flip = me === 'b';
  $('#home').hidden = true; $('#review').hidden = false; $('#report').replaceChildren(); $('#opening').textContent = ''; draw(); moveList(); await analyse(DEPTH);
}
async function analyse(depth) {
  const my = ++job, g = G; reset(); const saved = depth === DEPTH && g.id && store.get(g.id); $('#deeper').disabled = true;
  if (saved && saved.length === g.fens.length) g.recs = saved;
  else {
    let done = 0; const t0 = performance.now(), recs = []; const P = $('#progress'); P.hidden = false; P.querySelector('i').style.width = 0; P.querySelector('span').textContent = 'Считаю...';
    try {
      await Promise.all(g.fens.map(async (f, i) => {
        recs[i] = terminal(new Chess(f)) || await evaluate(f, depth); if (my !== job) return; done++;
        const left = (performance.now() - t0) / done * (g.fens.length - done) / 1000; P.querySelector('i').style.width = done / g.fens.length * 100 + '%'; P.querySelector('span').textContent = `${depth === DEEP ? 'Пересчитываю глубже' : 'Считаю позиции'}: ${done} из ${g.fens.length}` + (done > 6 ? `, ещё около ${Math.ceil(left)} с` : '');
      }));
    } catch (e) { if (my === job) P.querySelector('span').textContent = 'Движок сломался: ' + e.message + '. Обнови страницу.'; return; }
    if (my !== job) return; g.recs = recs; g.took = (performance.now() - t0) / 1000; console.log('анализ', g.took.toFixed(1), 'с'); if (g.id) store.set(g.id, recs.map(r => ({ ...r, lines: r.lines.map(l => ({ ...l, pv: l.pv.slice(0, 10) })) })));
  }
  g.list = review(g.start, g.moves.map(m => m.san), g.recs, await book, g.me); if (my !== job) return;
  $('#progress').hidden = true; $('#deeper').disabled = depth === DEEP; report(); moveList(); graph(); compare(g, depth); draw();
}

/* ---------- доска ---------- */
const xy = s => { const x = s.charCodeAt(0) - 97, y = 8 - s[1]; return flip ? [7 - x, 7 - y] : [x, y]; };
const sqAt = (x, y) => flip ? String.fromCharCode(104 - x) + (y + 1) : String.fromCharCode(97 + x) + (8 - y);
const view = () => extra ? { fen: extra.fens[extra.at], move: extra.moves[extra.at - 1] } : { fen: G.fens[ply], move: G.moves[ply - 1] };
let shown = [];
/** Рисует любую позицию: mark - [значок, цвет, клетка], arrows - [[ход, цвет]] */
function paint({ fen, move, color, sel, mark, arrows: A = [] }) {
  const c = new Chess(fen), legal = sel ? c.moves({ square: sel, verbose: true }) : [];
  $('#squares').replaceChildren(...Array.from({ length: 64 }, (_, i) => {
    const x = i % 8, y = i >> 3, s = sqAt(x, y), d = el('div', { className: (x + y) % 2 ? 'd' : 'l' });
    if (move && (s === move.from || s === move.to)) { d.classList.add('hl'); if (color) d.style.setProperty('--c', color); }
    if (s === sel) d.classList.add('sel'); if (legal.some(m => m.to === s)) d.classList.add(c.get(s) ? 'cap' : 'dot');
    if (!x) d.append(el('u', { textContent: s[1] })); if (y === 7) d.append(el('s', { textContent: s[0] })); return d;
  }));
  // фигуры не пересоздаём, а двигаем: ищем ту же фигуру поближе
  const want = c.board().flat().filter(Boolean).map(p => ({ k: p.color + p.type.toUpperCase(), s: p.square })), free = [...shown]; shown = [];
  const take = f => { const i = free.findIndex(f); return i < 0 ? null : free.splice(i, 1)[0]; };
  for (const p of want) { p.o = take(o => o.k === p.k && o.s === p.s); }
  for (const p of want) { p.o ??= take(o => o.k === p.k); const o = p.o || { k: p.k, e: el('img', { src: `pieces/${p.k}.svg`, alt: '', draggable: false }) }; o.s = p.s; const [x, y] = xy(p.s); o.e.style.transform = `translate(${x * 100}%,${y * 100}%)`; if (!o.e.isConnected) $('#pieces').append(o.e); shown.push(o); }
  free.forEach(o => o.e.remove());
  const mk = $('#mark'); mk.textContent = mark ? mark[0] : ''; if (mark) { const [x, y] = xy(mark[2]); mk.style.cssText = `background:${mark[1]};left:${Math.min(94.4, (x + 1) * 12.5 - 3.4)}%;top:${Math.max(.2, y * 12.5 - 2)}%`; }
  $('#arrows').innerHTML = A.map(([u, col]) => { const [a, b] = xy(u.slice(0, 2)), [p, q] = xy(u.slice(2, 4)), L = Math.hypot(p - a, q - b), dx = (p - a) / L, dy = (q - b) / L, X = p + .5, Y = q + .5, bx = X - dx * .38, by = Y - dy * .38; return `<g fill="${col}" stroke="${col}" opacity=".85"><line x1="${a + .5 + dx * .25}" y1="${b + .5 + dy * .25}" x2="${bx}" y2="${by}" stroke-width=".17"/><path stroke="none" d="M${X} ${Y}L${bx - dy * .24} ${by + dx * .24}L${bx + dy * .24} ${by - dx * .24}Z"/></g>`; }).join('');
}
function gauge(v, txt = v.text.replace(/^[+-]/, '')) { $('#bar').classList.toggle('flip', flip); $('#bar i').style.height = Math.max(3, Math.min(97, v.win * 100)) + '%'; const b = $('#bar b'), white = v.win >= .5; b.textContent = txt; b.style.cssText = `color:${white ? '#333' : '#fff'};${white !== flip ? 'bottom' : 'top'}:3px`; }
function draw() {
  const { fen, move } = view(), r = !extra && ply ? G.list?.[ply - 1] : null, color = r && KINDS[r.kind][2];
  const rec = extra ? extra.recs[extra.at] : G.recs[ply], A = [];
  if (!extra && r && r.best !== r.from + r.to && !['book', 'forced'].includes(r.kind) && r.loss > .02) A.push([r.best, '#81b64c']); if (extra && rec?.lines[0].pv[0]) A.push([rec.lines[0].pv[0], '#81b64c']);
  paint({ fen, move, color, sel, mark: r && [KINDS[r.kind][0], color, r.to], arrows: A });
  if (rec) gauge(whiteEval(rec, fen.split(' ')[1]), rec.over && new Chess(fen).isCheckmate() ? '#' : undefined);
  for (const [id, col] of [['#top', flip ? 'w' : 'b'], ['#bottom', flip ? 'b' : 'w']]) { const n = col === 'w' ? 'White' : 'Black'; let t = ''; for (let i = ply; i > 0 && !t; i--) if (G.moves[i - 1].color === col) t = G.clk[G.fens[i]] || ' '; $(id).replaceChildren(el('span', { textContent: G.H[n] || '?' }), el('small', { textContent: G.H[n + 'Elo'] ? `(${G.H[n + 'Elo']})` : '' }), ...(t.trim() ? [el('time', { textContent: t.replace(/^0:/, '') })] : [])); }
  coach(r, rec, fen); $('#leave').hidden = !extra; $('#show').disabled = extra ? !extra.at && !extra.base : !r?.best; $('#punish').disabled = extra ? extra.at >= extra.fens.length - 1 : !r?.reply?.length;
  $('#show').textContent = extra ? '◀ Шаг назад' : 'Показать лучший'; $('#punish').textContent = extra ? 'Шаг вперёд ▶' : 'Что дальше'; $('#deeper').hidden = !!extra; $('#try').textContent = extra ? '🤖 Ход движка' : '🔍 Свои ходы'; $('#try').disabled = !!extra && !rec?.lines[0]?.pv[0];
  document.querySelectorAll('#moves button').forEach(b => { const on = +b.dataset.ply === ply; b.classList.toggle('on', on); if (on && innerWidth > 860) b.scrollIntoView({ block: 'nearest' }); });
  const cur = $('#cursor'); if (cur) { cur.setAttribute('x1', ply / (G.fens.length - 1) * 100); cur.setAttribute('x2', ply / (G.fens.length - 1) * 100); }
}
const icon = k => { const e = el('span', { className: 'ic', textContent: KINDS[k][0] }); e.style.background = KINDS[k][2]; return e; };
const para = (t, c = '') => el('p', { textContent: t, className: c });
// «26-й ход» в сводке можно нажать и сразу попасть на него
const moment = t => { const n = t.match(/(\d+)-й ход/)?.[1], r = n && G.list.find(r => r.turn === G.me && r.before.split(' ')[5] === n); if (!r) return para(t); const b = el('button', { className: 'line', textContent: t + ' Показать ▶' }); b.onclick = () => go(r.ply); return b; };
const judge = () => { const v = verdict(extra); return v ? [el('p', { className: 'judge' }, icon(v[0]), `${extra.moves[extra.at - 1].san}: ${KINDS[v[0]][1].toLowerCase()}. ${v[1]}`)] : []; };
function coach(r, rec, fen) {
  const B = $('#bubble'); B.scrollTop = 0;
  if (extra) { const v = rec && whiteEval(rec, fen.split(' ')[1]); return B.replaceChildren(el('h2', {}, extra.title, ...(v ? [el('span', { textContent: v.text })] : [])), para(extra.moves.slice(0, extra.at).map(m => m.san).join(' ') || 'Ходи фигурами за обе стороны, я оценю каждый ход. Соперником может сходить движок.'), ...judge(), ...(rec ? rec.over ? [para('Партия здесь окончена.')] : [para('Лучшие ходы сейчас (нажми, чтобы сыграть):'), ...rec.lines.filter(l => l.pv[0]).map(l => { const b = el('button', { className: 'line' }, el('b', { textContent: whiteEval({ lines: [l] }, fen.split(' ')[1]).text }), sans(fen, l.pv)); b.onclick = () => play(uciMove(fen, l.pv[0])); return b; })] : [para('Считаю позицию...')])); }
  if (!G.list) return B.replaceChildren(para('Смотрю партию. Листать ходы можно уже сейчас, объяснения появятся, когда досчитаю.'));
  if (!ply) { const s = summary(G.list, G.me), more = el('details', { open: !!G.more }, el('summary', { textContent: 'Подробнее' }), ...s.map(moment), ...(e => e ? [para(`Сыграл ты на ${level(e)}. Это прикидка по одной партии: насколько точнее или грязнее обычного для своего рейтинга.`)] : [])(rate(G.me))); more.ontoggle = () => { G.more = more.open; }; B.replaceChildren(el('h2', { textContent: 'Итог партии' }), el('div', { id: 'itog' }), more); return box(); }
  const v = whiteEval(rec, fen.split(' ')[1]); B.replaceChildren(el('h2', {}, icon(r.kind), `${r.san}: ${KINDS[r.kind][1].toLowerCase()}`, el('span', { textContent: r.mate ? '#' : v.text })), ...r.text.main.map(t => para(t)), ...(r.text.joke ? [para(r.text.joke, 'joke')] : []));
}

const rate = t => gameRating(G.list, t, +G.H[(t === 'w' ? 'White' : 'Black') + 'Elo']);
const level = e => e == null ? '-' : e <= 100 ? '≤100' : '~' + e;
/* ---------- отчёт, список ходов, график ---------- */
function report() {
  const L = G.list, a = accuracy(L, 'w'), b = accuracy(L, 'b'), row = (cls, ...k) => el('tr', { className: cls }, ...k.map(x => el('td', {}, x))), f = x => x == null ? '-' : x.toFixed(1);
  const cnt = (k, t) => { const l = L.filter(r => r.kind === k && r.turn === t), n = el('button', { textContent: l.length, disabled: !l.length }); n.onclick = () => go((l.find(r => r.ply > ply) || l[0]).ply); return n; };
  $('#report').replaceChildren(el('table', {}, row('', '', G.H.White || 'Белые', '', G.H.Black || 'Чёрные'), row('acc', 'Точность', f(a), '', f(b)), row('acc', 'Сыграно на', level(rate('w')), '', level(rate('b'))), ...Object.keys(KINDS).filter(k => k !== 'forced').map(k => row('', KINDS[k][1], cnt(k, 'w'), icon(k), cnt(k, 'b'))))); $('#opening').textContent = L.findLast(r => r.opening)?.opening || '';
}
function moveList() {
  const N = []; G.moves.forEach((m, i) => { if (m.color === 'w' || !i) { N.push(el('span', { textContent: m.before.split(' ')[5] + '.' })); if (m.color === 'b') N.push(el('span')); } const r = G.list?.[i], b = el('button', {}, ...(r ? [icon(r.kind)] : []), m.san); b.dataset.ply = i + 1; b.onclick = () => go(i + 1); N.push(b); }); $('#moves').replaceChildren(...N);
}
function graph() {
  const n = G.fens.length - 1, p = G.recs.map((r, i) => [i / n * 100, 30 - whiteEval(r, G.fens[i].split(' ')[1]).win * 30]);
  $('#graph').innerHTML = `<path fill="#fff" d="M0 30${p.map(q => `L${q[0]} ${q[1]}`).join('')}L100 30Z"/><path stroke="#8888" stroke-width=".3" d="M0 15H100"/>` + G.list.filter(r => ['brilliant', 'great', 'miss', 'blunder', 'mistake'].includes(r.kind)).map(r => `<path d="M${p[r.ply][0]} ${p[r.ply][1]}h.01" stroke="${KINDS[r.kind][2]}" stroke-width="7" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('') + '<line id="cursor" y1="0" y2="30" stroke="#81b64c" stroke-width="2" vector-effect="non-scaling-stroke"/>';
}
$('#graph').onclick = e => { const b = $('#graph').getBoundingClientRect(); go(Math.round((e.clientX - b.left) / b.width * (G.fens.length - 1))); };

/* ---------- управление ---------- */
function go(n) {
  n = Math.max(0, Math.min(G.fens.length - 1, n)); const step = n !== ply; ply = n; extra = null; sel = null; draw(); if (!step) return; if (ply) click(G.moves[ply - 1].captured);
  document.body.classList.remove('boom'); const r = ply && G.list?.[ply - 1]; if (!r) return hush(); cheer(r); if (r.kind === 'brilliant' || (r.mate && r.turn === G.me)) { void document.body.offsetWidth; document.body.classList.add('boom'); sparks(r.to); }
}
function sparks(s) { const [x, y] = xy(s); for (let i = 0; i < 26; i++) { const e = el('div', { className: 'spark' }), a = Math.random() * 6.3, d = 60 + Math.random() * 190; e.style.cssText = `left:${x * 12.5 + 6}%;top:${y * 12.5 + 6}%;background:${['#1baca6', '#fff', '#ffd54a'][i % 3]}`; $('#board').append(e); e.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(400deg)`, opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = () => e.remove(); } }
function branch(fen, pv, title, base) {
  const c = new Chess(fen), moves = []; for (const u of pv.slice(0, 8)) try { moves.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); } catch { break; }
  extra = { title, moves, fens: [fen, ...moves.map(m => m.after)], recs: [G.recs[base]], at: 0, base }; step(1);
}
function explore(b) { extra = { title: 'Свои ходы', moves: [], fens: [G.fens[b]], recs: [G.recs[b]], at: 0, base: b }; step(0); }
function step(d) {
  const x = extra, n = x.at + d; if (n < 0) return x.base > 0 ? explore(x.base - 1) : undefined; if (n >= x.fens.length) return; x.at = n; sel = null; draw(); if (d > 0) click(x.moves[n - 1]?.captured);
  for (const k of [n, n - 1]) if (k >= 0 && !x.recs[k]) { const f = x.fens[k]; Promise.resolve(terminal(new Chess(f)) || evaluate(f, phone ? 13 : 16, true)).then(r => { if (x.fens[k] !== f) return; x.recs[k] = r; if (extra === x) draw(); }, () => {}); }
}
function play(m) { const x = extra; x.moves = [...x.moves.slice(0, x.at), m]; x.fens = [...x.fens.slice(0, x.at + 1), m.after]; x.recs = x.recs.slice(0, x.at + 1); step(1); }
const uciMove = (fen, u) => new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const sans = (fen, pv) => { const c = new Chess(fen), o = []; for (const u of pv.slice(0, 6)) try { o.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } return o.join(' '); };
/** Насколько хорош последний ход в своём варианте */
function verdict(x) {
  const m = x.moves[x.at - 1], a = x.recs[x.at - 1], b = x.recs[x.at]; if (!m || !a || !b) return null; if (new Chess(m.after).isCheckmate()) return ['best', 'Мат!'];
  const s = m.color === 'w' ? 1 : -1, w = (r, f) => { const v = whiteEval(r, f.split(' ')[1]).win; return s > 0 ? v : 1 - v; }, top = a.lines[0].pv[0], same = top === m.from + m.to + (m.promotion || ''), loss = same ? 0 : w(a, m.before) - w(b, m.after);
  const k = same ? 'best' : loss <= .02 ? 'excellent' : loss <= .05 ? 'good' : loss <= .1 ? 'inaccuracy' : loss <= .2 ? 'mistake' : 'blunder'; return [k, same || loss <= .02 ? '' : `Сильнее было ${uciMove(m.before, top).san}.`];
}
$('#show').onclick = () => { if (extra) return step(-1); const r = G.list[ply - 1]; branch(r.before, r.pv, 'Как надо было', ply - 1); };
$('#punish').onclick = () => { if (extra) return step(1); const r = G.list[ply - 1]; branch(r.after, r.reply, 'Что будет дальше', ply); };
$('#try').onclick = () => { if (!extra) return explore(ply); const x = extra, u = x.recs[x.at]?.lines[0]?.pv[0]; if (u) play(uciMove(x.fens[x.at], u)); };
$('#leave').onclick = () => { extra = null; sel = null; draw(); };
$('#deeper').onclick = () => { extra = null; analyse(DEEP); };
$('#board').onclick = e => {
  const b = $('#board').getBoundingClientRect(), s = sqAt(Math.min(7, (e.clientX - b.left) / b.width * 8 | 0), Math.min(7, (e.clientY - b.top) / b.height * 8 | 0)); if (study.on) return study.tap(s); const { fen } = view(), c = new Chess(fen), p = c.get(s);
  if (sel) { const m = c.moves({ square: sel, verbose: true }).find(m => m.to === s); if (m) { const mv = c.move({ from: sel, to: s, promotion: 'q' }); extra ??= { title: 'Свои ходы', moves: [], fens: [fen], recs: [G.recs[ply]], at: 0, base: ply }; return play(mv); } }
  sel = p && p.color === c.turn() && s !== sel ? s : null; draw();
};
const key = () => { const m = G.list?.find(r => r.ply > ply && ['brilliant', 'great', 'miss', 'blunder', 'mistake'].includes(r.kind)); go(m ? m.ply : G.fens.length - 1); };
document.querySelector('nav').onclick = e => { const g = e.target.dataset.go; if (g === 'first') go(0); if (g === 'prev') extra ? step(-1) : go(ply - 1); if (g === 'next') extra ? step(1) : go(ply + 1); if (g === 'key') key(); };
addEventListener('keydown', e => { if ($('#review').hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (study.on) { if (e.key === 'ArrowRight') study.next(); return; } const f = { ArrowLeft: () => extra ? step(-1) : go(ply - 1), ArrowRight: () => extra ? step(1) : go(ply + 1), ArrowUp: () => go(0), ArrowDown: key, Escape: () => $('#leave').click() }[e.key]; if (f) { e.preventDefault(); f(); } });
$('#back').onclick = () => { if (study.on) return study.list(); setTimeout(recheck); job++; reset(); hush(); G = null; extra = null; handList(); $('#review').hidden = true; $('#home').hidden = false; };
$('#flip').onclick = () => { flip = !flip; study.on ? study.draw() : draw(); };
const study = trainer({ $, el, para, store, paint, gauge, shout, hush, click, sparks, turn: f => { flip = f; } });
$('#learn').onclick = () => { hush(); study.list(); };
const mute = () => { $('#sound').textContent = { clips: '🔊 Леви', own: '🔊 Крикун', off: '🔇' }[mode]; };
clips.then(c => { if (!c && mode === 'clips') mode = 'own'; mute(); });
$('#sound').onclick = async () => { const L = (await clips) ? ['clips', 'own', 'off'] : ['own', 'off']; mode = L[(L.indexOf(mode) + 1) % L.length]; sound = mode !== 'off'; store.set('voice', mode); hush(); mute(); if (sound) shout('sac_r'); };
$('#who').onsubmit = e => { e.preventDefault(); const n = $('#nick').value.trim(); if (n) find(n); };
$('#more').onclick = () => month($('#nick').value.trim()).catch(() => say('Не загрузилось, попробуй ещё раз.'));
$('#load').onclick = () => { const t = $('#pgn').value.trim(); if (t) open(t); };
// открытая вкладка сама не узнаёт, что сайт обновился: сверяем метку в index.html со своей (дома метки нет)
const VER = new URL(import.meta.url).searchParams.get('v'); let verAt = Date.now();
async function newer() {
  if (!VER || document.hidden || !$('#update').hidden || Date.now() - verAt < 60000) return; verAt = Date.now();
  try { const r = await fetch('./?t=' + Date.now(), { cache: 'no-store' }), v = r.ok && (await r.text()).match(/app\.js\?v=(\w+)/)?.[1]; if (v && v !== VER) $('#update').hidden = false; } catch {}
}
document.addEventListener('visibilitychange', newer); setInterval(newer, 600000); $('#update').onclick = () => location.reload();
$('#nick').value = store.get('nick') || ''; if ($('#nick').value) find($('#nick').value);
