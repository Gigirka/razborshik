// Тренажёр дебютов: соперник отвечает сам, ты ходишь по памяти. Линии в lines.js, задачи «Зачем» в why.js, оценки всех ходов посчитаны заранее (judge.json)
import { Chess } from '../vendor/chess.js'; import { LINES, full } from './lines.js?v=my7x1i8o'; import { TOPICS, TASKS, position, rate } from './why.js?v=my7x1i8o'; import { epd, see, VAL } from './brain.js?v=my7x1i8o';
const WHO = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' }, WHOM = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя' };
const GREEN = '#81b64c', RED = '#fa412d', DONE = 2; // вариант выучен после двух чистых прогонов подряд
const win = cp => 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))));
export function trainer(ui) {
  const { $, el, para, store } = ui, judge = fetch('js/judge.json?v=my7x1i8o').then(r => r.json()).catch(() => ({ bar: {}, moves: {} })); let J = { bar: {}, moves: {} }, T = null, lastVar = ''; judge.then(j => { J = j; });
  const known = L => store.get('tr:' + L.id) || {}, learned = L => L.vars.filter(v => known(L)[v.id] >= DONE).length;
  const button = (text, fn, cls = '') => { const b = el('button', { textContent: text, className: cls }); b.onclick = fn; return b; };
  const page = id => { for (const p of ['home', 'study', 'review']) $('#' + p).hidden = p !== id; document.body.classList.toggle('train', id === 'review' && !!T); document.body.classList.toggle('why', !!T?.q); $('#back').textContent = T ? '← К дебютам' : '← К партиям'; scrollTo(0, 0); };
  const stop = () => { clearTimeout(T?.timer); T = null; ui.hush(); };

  /* ---------- список дебютов ---------- */
  function list() {
    stop(); const back = button('← К партиям', () => page('home'), 'plain');
    $('#study').replaceChildren(back, el('h1', { textContent: 'Тренажёр дебютов' }), para('Первый раз покажу ходы стрелками и объясню. Потом ходишь по памяти. Два чистых прогона подряд, и вариант выучен.', 'dim'), whyCard(), ...LINES.map(L => {
      const k = known(L), n = learned(L);
      return el('section', { className: 'line-card' }, el('h2', { textContent: L.title }), para(L.sub, 'dim'), ...L.about.map(t => para(t)),
        button(Object.keys(k).length ? 'Продолжить' : 'Погнали', () => { ui.shout(L.shout); start(L); }, 'go'), el('span', { className: 'dim', textContent: `  Выучено ${n} из ${L.vars.length}` }),
        el('details', {}, el('summary', { className: 'choose', textContent: 'Повторить один вариант' }), ...L.vars.map(v => { const b = button('', () => start(L, v, true, true), 'plain var'); b.append(el('span', { textContent: v.name }), el('i', { textContent: '●'.repeat(k[v.id] || 0) + '○'.repeat(DONE - (k[v.id] || 0)), title: 'Чистых прогонов подряд' })); return b; })));
    })); page('study');
  }
  /** Что учить дальше: только что показанное, потом новое, потом недоученное, потом всё подряд */
  function pick(L) {
    const k = known(L), by = f => L.vars.filter(f), any = a => { const b = a.filter(v => v.id !== lastVar), c = b.length ? b : a; return c[Math.random() * c.length | 0]; };
    return by(v => k[v.id] === 0)[0] || by(v => k[v.id] === undefined)[0] || any(by(v => k[v.id] < DONE)) || any(L.vars);
  }
  /** only: гоняем один выбранный вариант, пока не переключат */
  function start(L, v = pick(L), hints = known(L)[v.id] === undefined, only = false) {
    clearTimeout(T?.timer); lastVar = v.id; const c = new Chess(), fens = [c.fen()], path = full(L, v).map(s => { const m = c.move(s.san); fens.push(m.after); return { ...s, m }; });
    T = { L, v, path, fens, hints, only, i: 0, miss: 0, clean: !hints, sel: null, wrong: null, arrow: false, timer: 0 }; ui.turn(L.side === 'b'); menu(); page('review'); judge.then(() => T && draw()); reply();
  }
  /** Переключатель над подсказками: все варианты подряд или один. В общем потоке имя варианта не выдаём, это была бы подсказка */
  function menu() {
    const { L, v, only } = T, k = known(L), s = $('#variant'), dots = n => '●'.repeat(n || 0) + '○'.repeat(DONE - (n || 0));
    s.replaceChildren(el('option', { value: '', textContent: `Все варианты подряд (${L.vars.length})` }), ...L.vars.map(x => el('option', { value: x.id, textContent: `${dots(k[x.id])} ${x.name}` }))); s.value = only ? v.id : '';
    s.onchange = () => { const x = L.vars.find(y => y.id === s.value); s.blur(); x ? start(L, x, true, true) : start(L); };
  }

  /* ---------- «Зачем»: полезный ход в позиции ---------- */
  const solved = () => store.get('why') || {}, seen = {}; // решено с первого раза; сколько раз показали за этот заход
  function whyCard() {
    const k = solved(), n = a => a.filter(q => k[q.key]).length;
    return el('section', { className: 'line-card' }, el('h2', { textContent: 'Зачем: первые 10 ходов' }), para('Что делать, пока не началась драка', 'dim'),
      para('Начало партии - это гонка: кто первым займёт центр, выведет фигуры и спрячет короля. Выиграл её, и вилки со связками появятся сами.'), para('Показываю позицию, ты ищешь полезный ход, я объясняю, зачем он. Правильных ответов бывает несколько.'),
      button(n(TASKS) ? 'Продолжить' : 'Погнали', () => { ui.shout('center'); ask(); }, 'go'), el('span', { className: 'dim', textContent: `  Решено ${n(TASKS)} из ${TASKS.length}` }),
      el('details', {}, el('summary', { textContent: 'Выбрать тему самому' }), ...TOPICS.map(t => { const a = TASKS.filter(q => q.topic === t), b = button('', () => ask(t), 'plain var'); b.append(el('span', { textContent: t.name }), el('i', { textContent: `${n(a)} из ${a.length}` })); return b; })));
  }
  /** Следующая задача: сначала нерешённые по порядку, проваленные в конец очереди, когда решено всё - вразнобой */
  function ask(topic) {
    const k = solved(), pool = TASKS.filter(q => !topic || q.topic === topic), last = T?.q?.key, left = pool.filter(q => !k[q.key]), low = a => a.filter(q => q.key !== last).sort((x, y) => (seen[x.key] || 0) - (seen[y.key] || 0))[0];
    if (topic && !left.length && T?.q) return list(); // тему добили
    give(low(left) || left[0] || low(pool.map(q => [Math.random(), q]).sort((a, b) => a[0] - b[0]).map(x => x[1])), topic);
  }
  function give(q, topic) {
    clearTimeout(T?.timer); const { fen, last } = position(q), c = new Chess(fen), [san, why] = Object.entries(q.ok)[0], m = c.move(san), side = m.color; seen[q.key] = (seen[q.key] || 0) + 1;
    T = { q, topic, L: { side, title: 'Зачем', id: 'why' }, fens: [fen], path: [{ san, why, m }], last, i: 0, miss: 0, clean: true, hints: false, sel: null, wrong: null, done: null, arrow: false, timer: 0 }; ui.turn(side === 'b'); ui.hush(); page('review'); judge.then(() => T && draw()); draw();
  }
  function answer(m) {
    const row = J.moves[epd(m.before)]; if (!row) return; const r = rate(T.q, m, row); T.sel = null;
    if (r.kind === 'bad') return false;
    ui.click(m.captured); if (r.kind === 'idle') { T.clean = false; T.miss++; T.wrong = { m, idle: r.why, cp: row[m.from + m.to + (m.promotion || '')]?.[0] }; ui.hush(); draw(); return true; }
    T.done = { m, ...r, cp: row[m.from + m.to + (m.promotion || '')]?.[0] }; if (T.clean) { store.set('why', { ...solved(), [T.q.key]: 1 }); ui.shout('right'); ui.sparks(m.to); } else ui.hush(); draw(); return true;
  }
  const rule = t => el('p', { className: 'todo' }, el('b', { textContent: 'Правило: ' }), t.rule);
  function told() {
    const { q, done: d, path } = T, main = path[0];
    if (d) return [[el('h2', { textContent: `✓ ${d.m.san}` }), para(d.why), ...(d.side ? [el('p', {}, el('b', { textContent: `Главный ход тут ${main.san}. ` }), main.why)] : []), rule(q.topic), ...(T.clean ? [] : [para('С первого раза не вышло, поэтому ещё вернёмся к этой позиции.', 'judge')])],
      [button('Дальше ▶', () => ask(T.topic), 'go'), button('К списку', list)]];
    const fresh = !TASKS.some(x => x.topic === q.topic && solved()[x.key]);
    return [[...(fresh && !T.miss ? [el('p', {}, el('b', { textContent: q.topic.name + '. ' }), q.topic.why)] : []), para(q.ask, 'todo'), ...(T.arrow ? [el('p', {}, el('b', { textContent: main.san + '. ' }), main.why)] : T.miss ? [para(`Подсказка: ходит ${WHO[main.m.piece]}.`)] : [])],
      [...(T.arrow ? [] : [button('Подсказать', () => { T.arrow = true; T.clean = false; draw(); })]), button('Другая позиция', () => ask(T.topic)), button('К списку', list)]];
  }

  /* ---------- ход игры ---------- */
  const over = () => T.i >= T.path.length, mine = () => !T.done && !over() && T.path[T.i].m.color === T.L.side;
  function reply() { draw(); if (over() || mine()) return; const my = T; T.timer = setTimeout(() => { if (T !== my) return; advance(); }, T.i ? 750 : 300); }
  function advance() { const { m } = T.path[T.i++]; T.miss = 0; T.sel = null; T.arrow = false; ui.click(m.captured); if (over()) finish(); reply(); }
  function finish() {
    const k = known(T.L), n = k[T.v.id]; k[T.v.id] = T.hints ? n || 0 : T.clean ? Math.min(DONE, (n || 0) + 1) : 0; store.set('tr:' + T.L.id, k); menu();
    if (!T.hints && T.clean) { ui.shout('right'); ui.sparks(T.path.at(-1).m.to); }
  }
  function tap(s) {
    if (T.wrong) return undo(); if (!mine()) return;
    const c = new Chess(T.fens[T.i]), p = c.get(s);
    if (T.sel) { const ok = c.moves({ square: T.sel, verbose: true }).find(m => m.to === s); if (ok) return attempt(c.move({ from: T.sel, to: s, promotion: 'q' })); }
    T.sel = p && p.color === c.turn() && s !== T.sel ? s : null; draw();
  }
  function attempt(m) {
    if (T.q && answer(m) !== false) return;
    const want = T.path[T.i].m; if (!T.q && m.from === want.from && m.to === want.to) { advance(); if (T.i && want.san === 'Nxf7') ui.shout('sac_n'); return; }
    const row = J.moves[epd(m.before)] || {}, got = row[m.from + m.to + (m.promotion || '')], our = T.q ? Object.values(row).sort((x, y) => y[0] - x[0])[0] : row[want.from + want.to], loss = got && our ? win(our[0]) - win(got[0]) : 0;
    let ans = null; if (got?.[1]) try { ans = new Chess(m.after).move({ from: got[1].slice(0, 2), to: got[1].slice(2, 4), promotion: got[1][4] }); } catch { /* ответа нет */ }
    const gain = ans?.captured ? see(new Chess(m.after), ans.to) : 0, free = gain >= VAL[ans?.captured], passed = our && got && our[0] > 100 && our[0] - got[0] > 150 && !free;
    const bad = loss > .05; T.miss++; if (bad) T.clean = false; T.sel = null; T.wrong = { m, ans, loss, bad, better: got && our && got[0] > our[0] + 50, cp: got?.[0], free, passed };
    ui.click(m.captured); draw(); const lost = loss > .15 && m.captured !== 'q' && gain >= 2 && ans.captured; if (bad) ui.shout(lost === 'q' ? 'queen' : lost === 'b' ? 'bishop' : loss > .2 ? 'blunder' : 'wrong'); else ui.hush();
  }
  function undo() { T.wrong = null; if (T.miss > 1) T.arrow = true; draw(); }
  const next = () => { if (T.wrong) undo(); else if (T.q) { if (T.done) ask(T.topic); } else if (over()) onward(); };
  const onward = () => T.only ? start(T.L, T.v, false, true) : start(T.L);

  /* ---------- экран ---------- */
  function draw() {
    const { wrong: w, done: d, i, path, L, v } = T, fen = (w || d) ? (w || d).m.after : T.fens[i], my = mine(), want = my && path[i], show = want && !w && (T.hints || T.arrow), s = L.side === 'w' ? 1 : -1;
    ui.paint({ fen, move: (w || d)?.m || path[i - 1]?.m || T.last, color: w?.bad ? RED : undefined, sel: T.sel, mark: d ? ['✓', GREEN, d.m.to] : w && [w.bad ? (w.loss > .2 ? '??' : '?') : '↺', w.bad ? RED : '#8a8783', w.m.to], arrows: w ? (w.bad && w.ans ? [[w.ans.from + w.ans.to, RED]] : []) : show ? [[want.m.from + want.m.to, GREEN]] : [] });
    const cp = w || d ? ((w || d).cp === undefined ? undefined : (w || d).cp * s) : J.bar[epd(fen)]; if (cp !== undefined) ui.gauge({ win: win(cp), text: Math.abs(cp) > 9000 ? (Math.abs(cp) === 10000 ? '#' : 'M' + (10000 - Math.abs(cp))) : (Math.abs(cp) / 100).toFixed(1) });
    for (const [id, name] of [['#top', 'Соперник'], ['#bottom', 'Ты']]) $(id).replaceChildren(el('span', { textContent: name }));
    $('#opening').textContent = T.q ? 'Зачем: ' + T.q.topic.name : L.title + (T.hints || T.only || over() ? ': ' + v.name : '');
    $('#path').textContent = (T.q ? T.q.moves.split(' ').filter(Boolean) : path.slice(0, i).map(({ m }) => m.san)).map((x, n) => (n % 2 ? '' : n / 2 + 1 + '. ') + x).join(' ');
    const B = []; let K = [];
    if (w) B.push(...explain(w, path[i].m)), K = [button('Вернуть ход', undo, 'go')];
    else if (T.q) { const [text, keys] = told(); B.push(...text); K = keys; }
    else {
      if (i > 1 && !over() && my) B.push(said(path[i - 2], true)); if (i) B.push(said(path[i - 1], path[i - 1].m.color === L.side));
      if (over()) { const n = known(L)[v.id]; B.push(el('p', {}, el('b', { textContent: 'Дальше: ' }), v.end), para(T.hints ? 'Теперь то же самое по памяти.' : T.clean ? n >= DONE ? 'Чисто. Вариант выучен!' : 'Чисто! Ещё один такой прогон, и вариант выучен.' : 'Дошёл, но с ошибками. Повторим.', 'judge')); K = T.only ? [button(T.hints ? 'По памяти ▶' : 'Ещё раз ▶', onward, 'go'), button('Показать ходы', () => start(L, v, true, true)), button('Все подряд', () => start(L))] : [button('Дальше ▶', onward, 'go'), button('Ещё раз', () => start(L, v, false)), button('К списку', list)]; }
      else if (my) {
        B.push(T.hints ? el('p', { className: 'todo' }, el('b', { textContent: `Твой ход: ${want.san}. ` }), want.why) : para(T.arrow ? `Надо ${want.san}. ${want.why}` : T.miss ? `Подсказка: ходит ${WHO[want.m.piece]}.` : i ? 'Твой ход. Вспоминай.' : 'Начинай. Ходы по памяти.', 'todo'));
        if (!T.hints && !T.arrow) K.push(button('Подсказать', () => { T.arrow = true; T.clean = false; draw(); })); K.push(button('Заново', () => start(L, v, T.hints, T.only)));
      }
    }
    $('#bubble').replaceChildren(...B); $('#bubble').scrollTop = 0; $('#drill').replaceChildren(...K);
  }
  const said = ({ san, why }, me) => el('p', { className: me ? 'mine' : '' }, el('b', { textContent: (me ? '✓ ' : '') + san + '. ' }), why);
  function explain({ m, ans, loss, bad, better, free, passed, idle }) {
    const head = t => el('h2', { textContent: `${m.san}: ${t}` });
    if (idle) return [head('можно полезнее'), para(idle), para('Верни ход и поищи другой.', 'judge')];
    if (!bad) return [head('не то'), para(better ? 'Движку твой ход нравится даже больше, но в этой линии мы играем другой.' : 'Ход нормальный, ничего не портит. Но в этой линии мы играем другой.')];
    const what = !ans ? '' : ans.san.endsWith('#') ? `Соперник ответит ${ans.san}, и это мат.` : ans.captured ? free ? `Соперник ответит ${ans.san} и бесплатно съест ${WHOM[ans.captured]}.` : `Соперник ответит ${ans.san}, побьёт ${WHOM[ans.captured]}.` : `Соперник ответит ${ans.san}, и твои дела хуже.`;
    return [head(loss > .2 ? 'зевок' : 'ошибка'), ...(passed ? [para('Ты прошёл мимо сильного хода, он тут решал.')] : []), para(what || 'Так ты теряешь преимущество.'), para('Красная стрелка показывает его ответ. Верни ход и подумай ещё.', 'judge')];
  }
  return { get on() { return !!T; }, list, tap, draw, next };
}
