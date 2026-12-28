// Отдельный поток: разбор прошлых партий тяжёлый, на странице он бы тормозил листание ходов
import { review } from './brain.js?v=my7x1i8o';
import { parse, facts } from './itog.js?v=my7x1i8o';
const book = fetch('../vendor/openings.json').then(r => r.json()).catch(() => ({}));
onmessage = async ({ data: { n, pgn, me, recs } }) => {
  try { const p = parse(pgn); postMessage({ n, r: recs ? facts(review(p.fens[0], p.sans, recs, await book, me), recs, { me, ...p }) : p.fens }); }
  catch (e) { postMessage({ n, e: String(e) }); }
};
