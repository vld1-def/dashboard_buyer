/* Своє правило кабінета перебиває загальне — як правило під креатив.
   «якщо є загальне автоправило і ще одне під конкретний кабінет —
   загальне не має чіпати той кабінет». Логіку вибору правил для
   кабінета беремо прямо з fb-rules і ганяємо на прикладах. */
import fs from 'node:fs';
let pass = 0, fail = 0;
const ok = (w, c, x) => { if (c) { pass++; console.log('ok   ' + w); }
  else { fail++; console.log('FAIL ' + w + (x !== undefined ? '\n       ' + JSON.stringify(x).slice(0, 300) : '')); } };
const TS = fs.readFileSync('supabase/functions/fb-rules/index.ts', 'utf8');
const a = TS.indexOf('const cabOwn = '), b = TS.indexOf(';', TS.indexOf('const mine = ruleOrder(ours.filter(r => r.cabs.length')) + 1;
const body = TS.slice(a, b);
const pick = new Function('ours', 'account', 'ruleOrder', body + '\nreturn mine.map(r => r.id);');
const order = l => l.slice().sort((x, y) => Number(x.dry) - Number(y.dry));
const R = (id, cabs = [], crs = [], dry = false) => ({ id, cabs, crs, dry });
const gen = R('general'), genCr = R('general-creative', [], ['KG_1']), own = R('own-111', ['111']), ownDry = R('own-222-test', ['222'], [], true);
const all = [gen, genCr, own, ownDry];
ok('кабінет зі своїм правилом: загальне його не чіпає', pick(all, '111', order).join() === 'general-creative,own-111', pick(all, '111', order));
ok('правило під креатив діє й там (креатив перебиває все)', pick(all, '111', order).includes('general-creative'));
ok('кабінет без свого правила — під загальним', pick(all, '333', order).join() === 'general,general-creative', pick(all, '333', order));
ok('своє правило в режимі звіту (dry) загальне не глушить', pick(all, '222', order).join() === 'general,general-creative,own-222-test', pick(all, '222', order));
ok('правило іншого кабінета сюди не потрапляє', !pick(all, '333', order).includes('own-111'));
const RL = fs.readFileSync('build/rules.js', 'utf8');
ok('у списку правил загальне показує «N with their own rule»', /with their own rule<\/span>' : ''\);\s*\n\s*\}/.test(RL) || RL.includes("own.size + ' with their own rule"));
console.log(`\n${pass} ok, ${fail} fail`);
process.exit(fail ? 1 : 0);
