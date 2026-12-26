// Тренажёр дебютов: соперник отвечает сам, ты ходишь по памяти. Линии в lines.js, оценки всех ходов посчитаны заранее (judge.json)
import { Chess } from '../vendor/chess.js'; import { LINES, full } from './lines.js?v=my3npj2l'; import { epd, see, VAL } from './brain.js?v=my3npj2l';
const WHO = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' }, WHOM = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя' };
const GREEN = '#81b64c', RED = '#fa412d', DONE = 2; // вариант выучен после двух чистых прогонов подряд
const win = cp => 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))));
export function trainer(ui) {
  const { $, el, para, store } = ui, judge = fetch('js/judge.json?v=my3npj2l').then(r => r.json()).catch(() => ({ bar: {}, moves: {} })); let J = { bar: {}, moves: {} }, T = null, lastVar = ''; judge.then(j => { J = j; });
  const known = L => store.get('tr:' + L.id) || {}, learned = L => L.vars.filter(v => known(L)[v.id] >= DONE).length;
  const button = (text, fn, cls = '') => { const b = el('button', { textContent: text, className: cls }); b.onclick = fn; return b; };
  const page = id => { for (const p of ['home', 'study', 'review']) $('#' + p).hidden = p !== id; document.body.classList.toggle('train', id === 'review' && !!T); $('#back').textContent = T ? '← К дебютам' : '← К партиям'; scrollTo(0, 0); };
  const stop = () => { clearTimeout(T?.timer); T = null; ui.hush(); };

  /* ---------- список дебютов ---------- */
  function list() {
    stop(); const back = button('← К партиям', () => page('home'), 'plain');
    $('#study').replaceChildren(back, el('h1', { textContent: 'Тренажёр дебютов' }), para('Первый раз покажу ходы стрелками и объясню. Потом ходишь по памяти. Два чистых прогона подряд, и вариант выучен.', 'dim'), ...LINES.map(L => {
      const k = known(L), n = learned(L);
      return el('section', { className: 'line-card' }, el('h2', { textContent: L.title }), para(L.sub, 'dim'), ...L.about.map(t => para(t)),
        button(Object.keys(k).length ? 'Продолжить' : 'Погнали', () => { ui.shout(L.shout); start(L); }, 'go'), el('span', { className: 'dim', textContent: `  Выучено ${n} из ${L.vars.length}` }),
        el('details', {}, el('summary', { textContent: 'Выбрать вариант самому' }), ...L.vars.map(v => { const b = button('', () => start(L, v, true), 'plain var'); b.append(el('span', { textContent: v.name }), el('i', { textContent: '●'.repeat(k[v.id] || 0) + '○'.repeat(DONE - (k[v.id] || 0)), title: 'Чистых прогонов подряд' })); return b; })));
    })); page('study');
  }
  /** Что учить дальше: только что показанное, потом новое, потом недоученное, потом всё подряд */
  function pick(L) {
    const k = known(L), by = f => L.vars.filter(f), any = a => { const b = a.filter(v => v.id !== lastVar), c = b.length ? b : a; return c[Math.random() * c.length | 0]; };
    return by(v => k[v.id] === 0)[0] || by(v => k[v.id] === undefined)[0] || any(by(v => k[v.id] < DONE)) || any(L.vars);
  }
  function start(L, v = pick(L), hints = known(L)[v.id] === undefined) {
    clearTimeout(T?.timer); lastVar = v.id; const c = new Chess(), fens = [c.fen()], path = full(L, v).map(s => { const m = c.move(s.san); fens.push(m.after); return { ...s, m }; });
    T = { L, v, path, fens, hints, i: 0, miss: 0, clean: !hints, sel: null, wrong: null, arrow: false, timer: 0 }; ui.turn(L.side === 'b'); page('review'); judge.then(() => T && draw()); reply();
  }

  /* ---------- ход игры ---------- */
  const over = () => T.i >= T.path.length, mine = () => !over() && T.path[T.i].m.color === T.L.side;
  function reply() { draw(); if (over() || mine()) return; const my = T; T.timer = setTimeout(() => { if (T !== my) return; advance(); }, T.i ? 750 : 300); }
  function advance() { const { m } = T.path[T.i++]; T.miss = 0; T.sel = null; T.arrow = false; ui.click(m.captured); if (over()) finish(); reply(); }
  function finish() {
    const k = known(T.L), n = k[T.v.id]; k[T.v.id] = T.hints ? n || 0 : T.clean ? Math.min(DONE, (n || 0) + 1) : 0; store.set('tr:' + T.L.id, k);
    if (!T.hints && T.clean) { ui.shout('right'); ui.sparks(T.path.at(-1).m.to); }
  }
  function tap(s) {
    if (T.wrong) return undo(); if (!mine()) return;
    const c = new Chess(T.fens[T.i]), p = c.get(s);
    if (T.sel) { const ok = c.moves({ square: T.sel, verbose: true }).find(m => m.to === s); if (ok) return attempt(c.move({ from: T.sel, to: s, promotion: 'q' })); }
    T.sel = p && p.color === c.turn() && s !== T.sel ? s : null; draw();
  }
  function attempt(m) {
    const want = T.path[T.i].m; if (m.from === want.from && m.to === want.to) { advance(); if (T.i && want.san === 'Nxf7') ui.shout('sac_n'); return; }
    const row = J.moves[epd(m.before)] || {}, got = row[m.from + m.to + (m.promotion || '')], our = row[want.from + want.to], loss = got && our ? win(our[0]) - win(got[0]) : 0;
    let ans = null; if (got?.[1]) try { ans = new Chess(m.after).move({ from: got[1].slice(0, 2), to: got[1].slice(2, 4), promotion: got[1][4] }); } catch { /* ответа нет */ }
    const gain = ans?.captured ? see(new Chess(m.after), ans.to) : 0, free = gain >= VAL[ans?.captured], passed = our && got && our[0] > 100 && our[0] - got[0] > 150 && !free;
    const bad = loss > .05; T.miss++; if (bad) T.clean = false; T.sel = null; T.wrong = { m, ans, loss, bad, better: got && our && got[0] > our[0] + 50, cp: got?.[0], free, passed };
    ui.click(m.captured); draw(); const lost = loss > .15 && m.captured !== 'q' && gain >= 2 && ans.captured; if (bad) ui.shout(lost === 'q' ? 'queen' : lost === 'b' ? 'bishop' : loss > .2 ? 'blunder' : 'wrong'); else ui.hush();
  }
  function undo() { T.wrong = null; if (T.miss > 1) T.arrow = true; draw(); }
  const next = () => { if (T.wrong) undo(); else if (over()) start(T.L); };

  /* ---------- экран ---------- */
  function draw() {
    const { wrong: w, i, path, L, v } = T, fen = w ? w.m.after : T.fens[i], my = mine(), want = my && path[i], show = want && !w && (T.hints || T.arrow), s = L.side === 'w' ? 1 : -1;
    ui.paint({ fen, move: w ? w.m : path[i - 1]?.m, color: w?.bad ? RED : undefined, sel: T.sel, mark: w && [w.bad ? (w.loss > .2 ? '??' : '?') : '↺', w.bad ? RED : '#8a8783', w.m.to], arrows: w ? (w.bad && w.ans ? [[w.ans.from + w.ans.to, RED]] : []) : show ? [[want.m.from + want.m.to, GREEN]] : [] });
    const cp = w ? (w.cp === undefined ? undefined : w.cp * s) : J.bar[epd(fen)]; if (cp !== undefined) ui.gauge({ win: win(cp), text: Math.abs(cp) > 9000 ? 'M' + (10000 - Math.abs(cp)) : (Math.abs(cp) / 100).toFixed(1) });
    for (const [id, name] of [['#top', 'Соперник'], ['#bottom', 'Ты']]) $(id).replaceChildren(el('span', { textContent: name }));
    $('#opening').textContent = L.title + (T.hints || over() ? ': ' + v.name : '');
    $('#path').textContent = path.slice(0, i).map(({ m }, n) => (n % 2 ? '' : n / 2 + 1 + '. ') + m.san).join(' ');
    const B = []; let K = [];
    if (w) B.push(...explain(w, path[i].m)), K = [button('Вернуть ход', undo, 'go')];
    else {
      if (i > 1 && !over() && my) B.push(said(path[i - 2], true)); if (i) B.push(said(path[i - 1], path[i - 1].m.color === L.side));
      if (over()) { const n = known(L)[v.id]; B.push(el('p', {}, el('b', { textContent: 'Дальше: ' }), v.end), para(T.hints ? 'Теперь то же самое по памяти.' : T.clean ? n >= DONE ? 'Чисто. Вариант выучен!' : 'Чисто! Ещё один такой прогон, и вариант выучен.' : 'Дошёл, но с ошибками. Повторим.', 'judge')); K = [button('Дальше ▶', () => start(L), 'go'), button('Ещё раз', () => start(L, v, false)), button('К списку', list)]; }
      else if (my) {
        B.push(T.hints ? el('p', { className: 'todo' }, el('b', { textContent: `Твой ход: ${want.san}. ` }), want.why) : para(T.arrow ? `Надо ${want.san}. ${want.why}` : T.miss ? `Подсказка: ходит ${WHO[want.m.piece]}.` : i ? 'Твой ход. Вспоминай.' : 'Начинай. Ходы по памяти.', 'todo'));
        if (!T.hints && !T.arrow) K.push(button('Подсказать', () => { T.arrow = true; T.clean = false; draw(); })); K.push(button('Заново', () => start(L, v, T.hints)));
      }
    }
    $('#bubble').replaceChildren(...B); $('#bubble').scrollTop = 0; $('#drill').replaceChildren(...K);
  }
  const said = ({ san, why }, me) => el('p', { className: me ? 'mine' : '' }, el('b', { textContent: (me ? '✓ ' : '') + san + '. ' }), why);
  function explain({ m, ans, loss, bad, better, free, passed }) {
    const head = t => el('h2', { textContent: `${m.san}: ${t}` });
    if (!bad) return [head('не то'), para(better ? 'Движку твой ход нравится даже больше, но здесь мы учим гамбит.' : 'Ход нормальный, ничего не портит. Но в этой линии мы играем другой.')];
    const what = !ans ? '' : ans.san.endsWith('#') ? `Соперник ответит ${ans.san}, и это мат.` : ans.captured ? free ? `Соперник ответит ${ans.san} и бесплатно съест ${WHOM[ans.captured]}.` : `Соперник ответит ${ans.san}, побьёт ${WHOM[ans.captured]}.` : `Соперник ответит ${ans.san}, и твои дела хуже.`;
    return [head(loss > .2 ? 'зевок' : 'ошибка'), ...(passed ? [para('Ты прошёл мимо сильного хода, он тут решал.')] : []), para(what || 'Так ты теряешь преимущество.'), para('Красная стрелка показывает его ответ. Верни ход и подумай ещё.', 'judge')];
  }
  return { get on() { return !!T; }, list, tap, draw, next };
}
