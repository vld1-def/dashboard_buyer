/* ═══════════ ПРАВИЛА: ВИМИКАЄМО ТЕ, ЩО НЕ ОКУПАЄТЬСЯ ═══════════

   Друга функція в проєкті, яка щось МІНЯЄ у Facebook. Перша — fb-pause,
   і вона навмисне недосяжна з розкладу. Ця — досяжна, бо в цьому вся
   суть: правила мусять стріляти без людини. Через це тут окремі межі, і
   вони не формальність:

     1. ВЛАСНИЙ СЕКРЕТ РОЗКЛАДУ. RULES_CRON_SECRET, а не той, яким
        ходить fb-sync. Ключ, що вміє лише читати, не повинен уміти
        вимикати рекламу — навіть якщо колись витече.
     2. ТІЛЬКИ ВИМИКАЄМО. Увімкнути назад автоматика не може й не
        зможе: вмикати треба вибірково й свідомо, інакше одне правило
        одного ранку підніме те, що глушили спеціально.
     3. ПОРІГ СПЕНДУ ОБОВʼЯЗКОВИЙ. Без нього оголошення з двома
        доларами витрат і одним кліком вимикається як «дорогий клік».
        Правило без порога не зберігається.
     4. НОВЕ ПРАВИЛО ПОЧИНАЄ З ЗВІТУ. dry:true означає «порахуй і
        напиши, але не чіпай». Дивишся тиждень у Telegram, що воно
        хотіло зробити, і лише тоді даєш право діяти.

   ЧОМУ МЕТРИКИ САМЕ З FACEBOOK. Ліди тут — події Facebook, а не наш
   імпорт. Це принципово: імпорт приїжджає раз на день руками, і
   правило «спенд є, лідів нуль» на вчорашніх даних вимикало б те, що
   насправді ллє. Усе, що ми рахуємо, приходить у тій самій відповіді,
   що й спенд, тобто одного віку з ним.

   ЗВІДКИ ЦІ ЦИФРИ БЕРУТЬСЯ. Тепер — із самого Facebook, по одному
   запиту на кабінет, і тільки по тих кабінетах, де є ввімкнене правило.

   Довго ця функція читала знімок fb_ad_today, який пише fb-sync. Поки
   синк ходив за розкладом, це було чесно. Коли кабінети стали
   оновлюватись лише руками, вийшло ось що: правило судило по числах
   від останнього Sync now, вимикало оголошення — і НІДЕ ЦЬОГО НЕ
   ЗАПИСУВАЛО. Через чверть години воно читало той самий рядок, бачило
   ті самі цифри до цента, вимикало вже вимкнене і писало в Telegram
   ще раз. І ще. Поки знімок не старішав на дев'яносто хвилин.

   Повторні повідомлення були лише симптомом. Справжня вада глибша:
   рішення вимкнути рекламу ухвалювалось по даних, вік яких ніхто не
   обирав. «Свіжість знімка» ми перевіряли, але перевірка на 90 хвилин
   означає, що діяти по годинних числах — нормально. Для рішення, яке
   не можна відкотити автоматично, це не нормально.

   Тому правило бере числа САМЕ, у момент рішення. Це НЕ повернення
   розкладу fb-sync: синк — великий обхід (Сторінки, креативи, бани,
   стани, картинки), і він лишається ручним. Тут — один вузький запит
   за активними оголошеннями й витратами за сьогодні, рівно по тих
   кабінетах, які правило й так збиралось судити.

   ЗНІМОК ЛИШАЄТЬСЯ ЗАПАСНИМ АЕРОДРОМОМ. Facebook відмовив — краще
   судити по знімку з його перевіркою на вік, ніж осліпнути. Але тоді
   це видно: і в журналі прогону, і в підписі повідомлення.

   А ще після кожного вдалого вимкнення правило позначає рядок у
   знімку як PAUSED. Живі дані й так не покажуть вимкнене вдруге, але
   на запасному аеродромі ця позначка — єдине, що відрізняє «вимкнули
   зараз» від «вимкнули п'ятнадцять хвилин тому».

   Розгортання:
     supabase functions deploy fb-rules
     (секрети: RULES_CRON_SECRET, TG_BOT_TOKEN — див. FB_RULES.sql)
*/

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const FN_VERSION = 'rules-26';
import { cardTree, CARD_FONTS, CARD_W, cut as cardCut, type Card } from './card.ts';
const GRAPH = 'https://graph.facebook.com/v21.0';
const DEADLINE_MS = 110_000;
const ADS_LIMIT = 500;      // стеля списку оголошень на кабінет
/* Наскільки старим може бути знімок, щоб на нього ще можна було
   спиратись.

   Це межа ЗАПАСНОГО аеродрому, і тільки його: у звичайному прогоні
   числа беруться просто з Facebook, і вік їм ніхто не рахує, бо він
   нульовий. Сюди потрапляють лише ті кабінети, по яких Facebook
   відмовив.

   Знімок пише fb-sync, а він ходить ЛИШЕ РУКАМИ — отже «свіжий
   знімок» тут означає «нещодавно натискали Sync now», і нічого
   більше. Старіше за дев'яносто хвилин — не діємо зовсім: вимкнути
   оголошення за годинними числами означає гасити те, що людина вже
   виправила. */
const SNAP_MAX_AGE_MS = 90 * 60_000;
// Окремою функцією, щоб це рішення можна було перевірити тестом, а не
// вірити йому на слово: воно вирішує, діяти чи не діяти взагалі.

/* КЛАВІАТУРА БОТА — ДО КОЖНОГО ПОВІДОМЛЕННЯ В ОСОБИСТИЙ ЧАТ.
   «кнопки в тг пропадають, постійно треба запускати /start». Клавіатуру
   ставили лише відповіді самого бота; сповіщення (правила, ліміт,
   домени, синк, коментарі, новини) ішли без неї. Тепер кожне особисте
   повідомлення її повертає. Групам (chat_id < 0, спільний TG_CHAT_ID)
   — ні: там кнопки висіли б у всіх учасників.
   Підписи — рівно ті, що в telegram-bot (B_DAY…B_DOM): бот розпізнає
   натиснуту кнопку за текстом, і розбіжність зробила б її мовчазною. */
const TG_KEYS = {
  keyboard: [[{ text: '📈 Stat. Day' }, { text: '💰 Спенд' }],
             [{ text: '🗂 Кабінети' }, { text: '🌐 Домени' }]],
  resize_keyboard: true,
  is_persistent: true
};
const tgKeysFor = (chat: unknown) => Number(chat) > 0 ? { reply_markup: TG_KEYS } : {};

function snapTooOld(ageMs: number, limitMs = SNAP_MAX_AGE_MS): boolean {
  return !(ageMs <= limitMs);
}

/* НАСКІЛЬКИ СТАРИМ ЗНІМОК МАЄ ПРАВО БУТИ — питання не до нас, а до
   налаштованого темпу синхронізації.

   Дев'яносто хвилин були зашиті під припущення «вдень щопівгодини,
   вночі раз на годину». Але темп налаштовується, і в списку є «раз на
   2 години» та «раз на 4». Вибравши будь-який із них, людина мовчки
   вимикала собі нічні правила: знімок ставав старшим за межу, і
   правила відмовлялись діяти — саме вночі, коли на них і
   покладаються.

   Тепер межа йде за темпом: інтервал плюс запас на те, що прогін
   почався не рівно в хвилину. Нижче дев'яноста хвилин не опускаємось —
   на швидкому темпі ширша межа нікому не заважає, а запас на
   пропущений прогін лишається.

   Це друга лінія. Перша — ланцюг: fb-sync запускає правила одразу за
   собою, і там знімку секунди. Межа потрібна на випадок, коли ланцюг
   не налаштований або синхронізація стала зовсім. */
const SNAP_PACE_GRACE_MS = 30 * 60_000;

async function snapLimit(base: string, hdr: Json): Promise<number> {
  let rows: Json[] = [];
  try { rows = await pgGet(base, hdr, 'team_settings?select=value&key=eq.fb_sync_pace'); }
  catch (_e) { return SNAP_MAX_AGE_MS; }
  let slowest = 0;
  rows.forEach(r => {
    let v: Json = {};
    try { v = typeof r.value === 'string' ? JSON.parse(String(r.value)) : (r.value || {}); }
    catch (_e) { return; }
    /* Беремо ПОВІЛЬНІШИЙ із двох: межа мусить покривати найгірший
       випадок доби, інакше вночі вона знову виявиться замалою. Котра
       зараз година, тут не питаємо — знімок міг приїхати ще вночі. */
    [v.day, v.night].forEach(x => {
      const n = Number(x);
      if (Number.isFinite(n) && n >= 5 && n <= 1440) slowest = Math.max(slowest, n);
    });
  });
  if (!slowest) return SNAP_MAX_AGE_MS;
  return Math.max(SNAP_MAX_AGE_MS, slowest * 60_000 + SNAP_PACE_GRACE_MS);
}
const BATCH_MAX = 50;       // стеля пакета Graph

type Json = Record<string, any>;

function reply(body: Json, status = 200): Response {
  return new Response(JSON.stringify(body),
    { status, headers: { ...CORS, 'content-type': 'application/json' } });
}

/* Спільний секрет звіряємо по всій довжині, а не до першої розбіжності. */
function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function whoAmI(base: string, anon: string, auth: string): Promise<string> {
  const res = await fetch(base + '/auth/v1/user', { headers: { apikey: anon, Authorization: auth } });
  if (!res.ok) return '';
  const u = await res.json().catch(() => ({}));
  return String(u?.id || '');
}

async function pgGet(base: string, hdr: Json, path: string): Promise<Json[]> {
  const res = await fetch(base + '/rest/v1/' + path, { headers: hdr });
  if (!res.ok) throw new Error(await res.text().catch(() => 'HTTP ' + res.status));
  return await res.json();
}

/* ═══════════ ПРАВИЛА ═══════════ */

type Cond = { m: string; op: string; v: number };
type Rule = {
  id: string; name: string; on: boolean; dry: boolean;
  /* ЧИЄ ЦЕ ПРАВИЛО. Не для звіту — для того, чиї кабінети воно має
     право чіпати. Див. loadRules нижче. */
  owner: string;
  level: 'ad' | 'adset' | 'campaign';
  match: 'all' | 'any';
  minSpend: number;
  when: Cond[];
  cabs: string[];      // порожньо — усі кабінети
  nameHas: string;     // спадок: порожньо — будь-яка назва
  geo: string[];       // порожньо — будь-яке гео
  crs: string[];       // креативи (ключі crKey); порожньо — будь-який
  /* FULL STOP (лише для level 'ad'; null — вимкнено, як і було). Див.
     «ФУЛ СТОП КРЕАТИВУ» нижче. */
  fs: FullStop | null;
  /* ЩО РОБИТИ З ПОГАНИМ. 'stop' — вимкнути (як і було); 'cut' —
     зменшити денний бюджет там, де він стоїть (кампанія CBO або адсет
     ABO), один раз. Див. «ЗМЕНШЕННЯ БЮДЖЕТУ» нижче. */
  act: 'stop' | 'cut';
  cut: { v: number; unit: '%' | '$' } | null;
};
type FullStop = { pct: number; min: number; what: 'ads' | 'campaigns' };

/* ═══════════ ПРАВИЛО ПІД КРЕАТИВ ═══════════

   «правило створене окремо під якийсь креатив, але так щоб інше
   правило не вимикало цей креатив, якщо в іншому правилі воно
   включене».

   Тобто КОНКРЕТНЕ ПЕРЕБИВАЄ ЗАГАЛЬНЕ. Правило з полем Creatives
   стосується лише оголошень цих креативів, а загальні правила (поле
   порожнє) такі оголошення пропускають — вимикати їх може тільки їхнє
   власне правило. Два власні правила на один креатив діють обидва.

   «Покрито» рахуємо з УСІМА фільтрами власного правила: кабінети, гео,
   назва. Правило під креатив лише в KG не забирає той самий креатив у
   TJ із-під загальних — там його ніхто інший не стереже.

   Креатив — це назва оголошення. Звіряємо так само, як скрізь у CRM:
   без регістру, «-» і «_» однакові, без розширення файлу, і лише
   цілим шматком: KG_JS_674_1 не чіпає KG_JS_674_10. */
const crKey = (v: unknown) => String(v == null ? '' : v).trim().toLowerCase()
  .replace(/\.(mp4|mov|m4v|webm|avi|jpe?g|png|gif|webp)$/, '').replace(/[-\s]+/g, '_');
function crHit(crs: string[], name: unknown): boolean {
  const n = crKey(name);
  if (!n || !crs.length) return false;
  return crs.some(c => n === c || new RegExp('(^|[^a-z0-9])'
    + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)').test(n));
}

/* ГЕО — З НАЗВИ, І ЦЕ ЄДИНЕ МІСЦЕ, ДЕ ВОНО Є.

   Facebook не віддає країну в рядку оголошення: гео живе в таргетингу
   адсета, окремим запитом, і тягнути його на кожне оголошення коштувало
   б більше, ніж уся решта прогону. Зате воно вже є в назвах — саме так
   їх і іменують: Mostbet_KG, KG_15323, 334_KG_DV.

   Шукаємо НЕ «яке тут гео», а «чи є тут КГ» — тобто перевіряємо лише ті
   коди, які спитали в правилі. Різниця не косметична: вгадувати гео з
   назви означає ловити BM (Бермуди) у «_BM_», AD (Андорра) у «_AD_» і
   вимикати людині робочі оголошення. Коли ми шукаємо конкретний код,
   такої помилки просто немає звідки взятись.

   Код мусить стояти ОКРЕМИМ шматком: «KG» у Mostbet_KG — так, «KG»
   всередині MostbetKG — ні. Інакше будь-яке слово з цими літерами
   підходило б, а передбачуваність тут важливіша за поблажливість.

   Дивимось і на батьків: оголошення зветься KG_15323, а кампанія —
   MPlayC_KG_10708. Поки дивились лише на власну назву, «тільки KG» на
   рівні оголошення не спрацьовувало там, де гео стоїть у кампанії —
   тобто майже скрізь. */
const geoRe = (code: string) =>
  new RegExp('(?:^|[^A-Za-z0-9])' + code + '(?:[^A-Za-z0-9]|$)', 'i');

/* НЕ «так/ні», а «де саме». Питання «чому правило на BR вимкнуло TJ»
   інакше не має відповіді: у листі видно оголошення й кампанію, а код
   міг стояти в назві АДСЕТА — його там не було. Повертаємо, у чиїй
   назві знайшлось, і підписуємо це в листі. */
function geoWhy(want: string[], parts: { what: string; name: string }[]):
    { code: string; what: string; name: string } | null {
  for (const code of want) {
    const re = geoRe(code);
    const hit = parts.find(p => p.name && re.test(p.name));
    if (hit) return { code, what: hit.what, name: hit.name };
  }
  return null;
}

function geoHit(want: string[], names: unknown[]): boolean {
  const hay = names.map(n => String(n || '')).join(' \u00b7 ');
  return want.some(code => geoRe(code).test(hay));
}

/* Метрики. Кожна — з того, що прийшло в одній відповіді зі спендом:
   нічого не домішуємо з інших джерел, щоб у правилі не зустрілись
   числа різного віку.

   Ділення на нуль тут не помилка, а відповідь: $15 витрачено, кліків
   нуль — ціна кліка нескінченна, і правило «клік дорожче 1.5» мусить
   спрацювати. А от коли витрат немає взагалі, метрики немає: це не
   нуль, це «нічого не відбувалось», і такі сутності правила не
   торкаються (плюс поріг спенду однаково їх відсіює). */
type Agg = { spend: number; imps: number; clicks: number; linkClicks: number;
             leads: number; regs: number; purchases: number; installs: number };

const METRICS: Record<string, (a: Agg) => number | null> = {
  spend:       a => a.spend,
  imps:        a => a.imps,
  leads:       a => a.leads,
  link_clicks: a => a.linkClicks,
  cpc_link:    a => a.linkClicks > 0 ? a.spend / a.linkClicks : (a.spend > 0 ? Infinity : null),
  cpl:         a => a.leads > 0 ? a.spend / a.leads : (a.spend > 0 ? Infinity : null),
  regs:        a => a.regs,
  cpr:         a => a.regs > 0 ? a.spend / a.regs : (a.spend > 0 ? Infinity : null),
  purchases:   a => a.purchases,
  cpp:         a => a.purchases > 0 ? a.spend / a.purchases : (a.spend > 0 ? Infinity : null),
  /* ІНСТАЛИ ОКРЕМОЮ МЕТРИКОЮ, А НЕ СЕРЕД ЛІДІВ.

     Дашборд рахував їх давно (CD_INST у розборі кабінета), правила —
     ні. Тобто на екрані інстали й ціна інстала були, а написати по
     них правило було ніяк: лишалось міряти апку ціною ліда, якої в
     неї не буває.

     Складати їх із лідами не можна: 'lead' і 'mobile_app_install' —
     різні події, і сума дала б число, яке не сходиться ні з екраном,
     ні з Ads Manager. */
  installs:    a => a.installs,
  cpi:         a => a.installs > 0 ? a.spend / a.installs : (a.spend > 0 ? Infinity : null),
  cpm:         a => a.imps > 0 ? a.spend / a.imps * 1000 : (a.spend > 0 ? Infinity : null),
  ctr_link:    a => a.imps > 0 ? a.linkClicks / a.imps * 100 : null
};

/* Підписи для повідомлення. Ті самі метрики в дашборді підписані
   довше («Cost per link click»), бо там є місце. Тут рядок читають у
   телефоні, тож коротко — але так, щоб не сплутати CTR із CTR: у нас
   це ЗАВЖДИ link CTR, тобто переходи за посиланням ÷ покази, а не
   «CTR (all)» з Ads Manager, куди входять і лайки, і кліки по сторінці.
   Саме ця плутанина й змушує питати, чому правило спрацювало. */
/* КОРОТКО, бо рядок тепер один на оголошення: «⚡CPC $2.17 > $1.10».
   Довгі «cost per link click» переносились і розривали рядок навпіл.
   CTR тут — однаково link CTR (див. вище), просто без слова link. */
const METRIC_LABEL: Record<string, string> = {
  spend: 'spend', imps: 'imps', leads: 'leads',
  link_clicks: 'clicks', cpc_link: 'CPC',
  cpl: 'CPL', cpm: 'CPM', ctr_link: 'CTR',
  regs: 'regs', cpr: 'CPR',
  purchases: 'deps', cpp: 'CPP',
  installs: 'installs', cpi: 'CPI'
};
const METRIC_MONEY = ['spend', 'cpc_link', 'cpl', 'cpm', 'cpr', 'cpp', 'cpi'];

function fmtMetric(m: string, v: number | null): string {
  if (v == null) return 'n/a';
  if (v === Infinity) return '∞';
  if (METRIC_MONEY.includes(m)) return money(v);
  if (m === 'ctr_link') return (Math.round(v * 100) / 100) + '%';
  return String(Math.round(v * 100) / 100);
}

/* ЧОМУ САМЕ ЦЕЙ РЯДОК. Повідомлення показувало один і той самий набір
   чисел — спенд, клік, лід — хоч би за чим ганялось правило. Правило
   на CTR вимикало оголошення, а CTR у повідомленні не було взагалі:
   перевірити його рішення було ніяк, і питання «чому воно зупинило, в
   мене там інші числа» виникало щоразу — причому виправдано.

   Показуємо і виміряне, і поріг: «link CTR 1.09% < 30%» пояснює
   рішення цілком, і видно навіть те, що поріг виставлено не тією
   міркою. */
/* ЛИШЕ ТЕ, ЩО СПРАЦЮВАЛО. У правилі з OR умова, яка не спрацювала,
   нічого не пояснює — вона лише подовжує рядок і змушує шукати, котра
   з двох вирішила. В AND вирішили всі, тож там показуємо всі. */
function whyHit(r: Rule, a: Agg): string {
  const live = liveConds(r, a);
  const conds = r.match === 'any' ? live.filter(c => condOk(c, a) === true) : live;
  return conds.map(c => {
    const f = METRICS[c.m];
    return (METRIC_LABEL[c.m] || c.m) + ' ' + fmtMetric(c.m, f ? f(a) : null)
      + ' ' + c.op + ' ' + fmtMetric(c.m, c.v);
  }).join(' · ');
}

/* ОДИН ЗНАЧОК 📲 НА ЛІДИ Й ІНСТАЛИ — тож показуємо одне число з двох.
   Апка — інстали, веб — ліди. Коли є обидва, береться те, за чим
   ганялось правило: правило на CPI про інстали, решта — про ліди. */
const CONV_INSTALL = ['cpi', 'installs'];
function convPick(r: Rule, a: Agg): 'leads' | 'installs' {
  // Ланцюжок інстал → лід: показуємо ту подію, по якій і судили.
  const mode = convMode(r, a);
  if (mode) return mode;
  if (a.installs > 0 && a.leads === 0) return 'installs';
  if (a.leads > 0 && a.installs === 0) return 'leads';
  const inst = r.when.filter(c => CONV_INSTALL.includes(c.m));
  // Обидва є — вирішує умова, що спрацювала; обидва нулі — сама умова.
  if (a.leads > 0) return inst.some(c => condOk(c, a) === true) ? 'installs' : 'leads';
  return inst.length ? 'installs' : 'leads';
}

/* ЛІД — ЦЕ ПОДІЯ ПІКСЕЛЯ, і більше нічого.

   Довго це був список із галочками в дашборді, і кожна галочка
   додавала свою подію. Виходило число, яке не сходилось ні з чим, а
   знайти, яка саме галочка його роздула, можна було лише перебором.
   Для правил це гірше, ніж для екрана: завищені ліди — це занижена
   ціна ліда, тобто правило не вимикає те, що давно мало вимкнути.

   Константа, а не налаштування, і рівно така сама в дашборді
   (CD_LEAD_DEFAULT у розборі кабінета). Розійтись їм не можна: ціна
   ліда на екрані й ціна ліда, за якою діє правило, мусять бути одним
   числом. */
const LEAD_ACTIONS_DEFAULT = ['lead', 'onsite_conversion.lead_grouped',
                              'offsite_conversion.fb_pixel_lead'];

/* ЧОМУ ТУТ ЗНОВУ ТРИ ІМЕНІ, А НЕ ОДНЕ.

   Було звужено до одного пікселя — зі страху перед потрійним
   рахунком. Страх був марний: leadCount нижче зводить усі три імені
   до базової події й бере ОДНЕ значення. А от шкода була справжня —
   у кого Facebook віддає лід під іншим іменем, ліди ставали нулем.

   Для правил нуль лідів гірший, ніж для екрана: ціна ліда стає
   нескінченною, і правило вимикає те, що працює. */

function ruleNum(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : fallback;
}

/* Читаємо правила з team_settings. Окремої таблиці навмисно немає:
   правил одиниці, вони цілком налаштування, і зайвий SQL-крок при
   встановленні коштував би дорожче за користь.

   ЧИТАЄМО РАЗОМ З АВТОРОМ, і це не дрібниця.

   Функція ходить ключем сервісної ролі, тобто бачить налаштування ВСІХ
   баєрів. Поки автора не брали, правила складались у одну купу й
   застосовувались до кабінетів кожного, кого обходив прогін: новий
   баєр заводив собі «CPL > 3, можна вимикати» — і за пів години воно
   гасило чужі оголошення. Власник кабінета бачив це як «щось саме
   повимикалось», і шукати причину в чужих налаштуваннях йому б і на
   думку не спало.

   Коли питає людина з дашборда, звужуємо ще й запитом: інакше
   «Check now» рахував би в «rules: N» чужі правила, яких ця людина не
   бачить і змінити не може. */
async function loadRules(base: string, hdr: Json, owner: string):
    Promise<{ rules: Rule[]; leads: string[]; teams: string[]; orphan: number;
              skip: Map<string, Set<string>> }> {
  let rows: Json[] = [];
  const q = 'team_settings?select=team_name,value,created_by&key=eq.fb_rules'
    + (owner ? '&created_by=eq.' + encodeURIComponent(owner) : '');
  try { rows = await pgGet(base, hdr, q); }
  catch (_e) { /* немає налаштувань — немає правил */ }
  let orphan = 0;

  const rules: Rule[] = [];
  // Список подій більше не налаштовується — див. LEAD_ACTIONS_DEFAULT.
  const leads = LEAD_ACTIONS_DEFAULT;
  const teams: string[] = [];

  /* КАБІНЕТИ, ЯКІ ПРАВИЛА НЕ ПЕРЕВІРЯЮТЬ — список власника поруч із
     правилами ({ rules, skip }). Свій у кожного власника: виключає він
     лише свої кабінети. */
  const skip = new Map<string, Set<string>>();
  rows.forEach(r => {
    let v: Json = {};
    try { v = typeof r.value === 'string' ? JSON.parse(String(r.value)) : (r.value || {}); }
    catch (_e) { return; }
    /* Рядок без автора нікому не належить, а отже нічиїх кабінетів і не
       чіпає. Вимикати рекламу «від імені нікого» — рівно та вада, яку
       цей фільтр і закриває, тож такі правила пропускаємо й кажемо про
       це вголос: мовчки зниклі правила читались би як поламана
       функція. Лікується кроком 3 SECURITY_BUYERS.sql. */
    const ruleOwner = String(r.created_by || '');
    if (ruleOwner && Array.isArray(v.skip)) {
      const set = skip.get(ruleOwner) || new Set<string>();
      v.skip.forEach((c: unknown) => { const id = String(c).replace(/^act_/, '').trim(); if (id) set.add(id); });
      skip.set(ruleOwner, set);
    }
    if (!ruleOwner) {
      orphan += (Array.isArray(v.rules) ? v.rules : []).length;
      return;
    }
    teams.push(String(r.team_name || ''));
    (Array.isArray(v.rules) ? v.rules : []).forEach((x: Json, i: number) => {
      const when: Cond[] = (Array.isArray(x.when) ? x.when : [])
        .filter((c: Json) => METRICS[String(c?.m)] && ['>', '>=', '<', '<=', '='].includes(String(c?.op)))
        .map((c: Json) => ({ m: String(c.m), op: String(c.op), v: Number(c.v) }))
        .filter((c: Cond) => Number.isFinite(c.v));
      if (!when.length) return;                       // нічого перевіряти
      rules.push({
        id: String(x.id || (r.team_name + '-' + i)),
        name: String(x.name || 'rule ' + (i + 1)),
        owner: ruleOwner,
        on: x.on !== false,
        // Відсутнє dry читаємо як true: правило, у якому не сказано
        // прямо «можна діяти», діяти не має.
        dry: x.dry !== false,
        level: ['ad', 'adset', 'campaign'].includes(String(x.level)) ? x.level : 'ad',
        match: String(x.match) === 'any' ? 'any' : 'all',
        minSpend: ruleNum(x.minSpend, 0.01, 100000, 10),
        when,
        cabs: (Array.isArray(x.cabs) ? x.cabs : []).map((c: unknown) => String(c).replace(/^act_/, '')),
        nameHas: String(x.nameHas || '').trim().toLowerCase(),
        geo: (Array.isArray(x.geo) ? x.geo : [])
          .map((g: unknown) => String(g).trim().toUpperCase())
          .filter((g: string) => /^[A-Z]{2}$/.test(g)),
        crs: [...new Set((Array.isArray(x.crs) ? x.crs : []).map(crKey).filter(Boolean))],
        /* Full stop живе лише в правилі на оголошення: «якщо воно
           налаштоване на ad — додаємо нашу нову функцію, якщо ні — вона
           не активна». Вимкнений перемикач — null, правило як і було. */
        act: String(x.act) === 'cut' ? 'cut' : 'stop',
        cut: String(x.act) === 'cut' ? {
          unit: String(x.cut?.unit) === '$' ? '$' : '%',
          v: String(x.cut?.unit) === '$' ? ruleNum(x.cut?.v, 0.01, 100000, 10) : ruleNum(x.cut?.v, 1, 90, 30)
        } : null,
        // Full stop вимикає — у правилі, що ріже бюджет, його немає.
        fs: String(x.act) !== 'cut' && String(x.level || 'ad') === 'ad' && x.fs && x.fs.on === true ? {
          pct: ruleNum(x.fs.pct, 1, 100, 50),
          min: Math.round(ruleNum(x.fs.min, 1, 100000, 3)),
          what: String(x.fs.what) === 'campaigns' ? 'campaigns' : 'ads'
        } : null
      });
    });
  });
  return { rules: rules.filter(r => r.on), leads, teams, orphan, skip };
}

/* ЧИЇ ПРАВИЛА МОЖНА ЗАСТОСУВАТИ ДО ЦИХ КАБІНЕТІВ. Окремою функцією, а
   не рядком усередині циклу, саме тому, що це та обіцянка, яку треба
   мати чим перевірити: правило вимикає рекламу, і «чуже до чужого не
   приклеїться» має бути твердженням із тестом, а не припущенням. */
function rulesFor(list: Rule[], tokenOwner: string): Rule[] {
  if (!tokenOwner) return [];
  return list.filter(r => r.owner === tokenOwner);
}

/* ═══ ЗВІТНЕ ПРАВИЛО НЕ МАЄ ПРАВА ЗАТУЛЯТИ БОЙОВЕ ═══

   «мої оголошення перекручували бюджет, і правила ходять кожні 15хв,
   вони мали давно вже зупинити оголошення».

   Одна сутність — одне влучання за прогін: друге правило на тому
   самому оголошенні пропускається (див. перевірку hits.some нижче).
   Але хто «перший», вирішував порядок у списку, а не те, чи має
   правило право діяти. Звітне «CTR<30%» стояло першим — і щочверть
   години ловило оголошення раніше за бойове «Click OR Install TJ».
   Бойове бачило «вже є влучання» і мовчало. На живих числах:
   TJ_0iHVkg мав вимкнутись о 06:12 на $3.74, а вимкнувся о 09:12 на
   $19.53 — щойно звітне правило вимкнули руками.

   Тому бойові йдуть ПЕРШИМИ. Звітне пише рядок лише про те, чого
   жодне бойове не взяло, — і нічого не блокує. Сортування стабільне:
   усередині кожної групи порядок лишається тим, що в списку. */
function ruleOrder(list: Rule[]): Rule[] {
  return list.slice().sort((x, y) => Number(x.dry) - Number(y.dry));
}

/* ЦІНА ЗА ОДНУ ПОДІЮ — і що стоїть у знаменнику. */
const PER_ONE: Record<string, (a: Agg) => number> = {
  cpl: a => a.leads, cpr: a => a.regs,
  cpp: a => a.purchases, cpc_link: a => a.linkClicks,
  cpi: a => a.installs
};

/* ═══ ЦІНА ЛІДА НА АПЦІ, ДЕ ЛІДІВ НЕ БУВАЄ ═══

   «а правила розрізняють lead і інстал? бо мені здається воно шукає
   lead тільки».

   Шукало. І для апкової кампанії це не просто сліпота, а хибне
   вимкнення: Facebook віддає їй mobile_app_install, а 'lead' не
   віддає ніколи. Отже лідів нуль, ціна ліда — нескінченність, і
   правило «лід дорожчий за $4» спрацьовує, щойно спенд перевищить ці
   $4.

   На живих числах це виглядало так: оголошення TJ_AB_676, $24.44,
   дев'ять інсталів по $2.72 — і нуль лідів, бо лідів там і не
   планувалось. Правило вимикало його як дороге.

   Тому: нуль подій ПРИ НАЯВНИХ ІНСТАЛАХ — це не «дорого», це «міряли
   не тим». Відповідь null — «не знаю»: в AND воно ламає весь збіг, в
   OR просто не голосує, і жодне з двох не бреше.

   Лише для подій, яких апкова кампанія не має за побудовою. Ціна
   кліка сюди не входить: кліки є і в апок, і нуль кліків при витратах
   — це справді дорого, а не інша подія. */
const APP_BLIND = ['cpl', 'cpr', 'cpp'];

/* НЕСКІНЧЕННІСТЬ — ЦЕ «ЩЕ НЕ ЗНАЄМО», А НЕ «БІЛЬШЕ ЗА БУДЬ-ЩО».

   Витрачено $2.58, лідів нуль. Ціна ліда — нескінченність, і правило
   «лід дорожчий за $3» бачило тут збіг. Але це неправда, і неправда
   арифметична: якби лід прийшов прямо зараз, перший і єдиний, він
   коштував би рівно $2.58 — тобто ДЕШЕВШЕ за поріг. Щоб ціна ліда
   справді перевищила $3, треба спершу витратити більше за $3.

   Тому для ціни за одну подію при нулі подій відповідь визначена лише
   тоді, коли спенд уже перевищив поріг. Доти це не «ні» і не «так», а
   null — «не знаю»: у правилі з AND воно ламає весь збіг, у правилі з
   OR просто не голосує, і жодне з двох не бреше.

   Межа саме spend, бо найдешевша можлива перша подія коштує весь
   витрачений спенд: дешевшою вона бути не може, дорожчою — скільки
   завгодно.

   CPM сюди не входить: там у знаменнику тисяча показів, і та сама
   прикидка дала б spend × 1000 — число, яке нічого не обмежує. Для
   порожніх показів межу ставить поріг спенду правила, а не це. */
function condOk(c: Cond, a: Agg): boolean | null {
  const val = METRICS[c.m](a);
  if (val == null) return null;              // нічого не знаємо — не вирішуємо
  const count = PER_ONE[c.m];
  /* Подій цього виду нуль, а інстали є — міряємо апку не тим. Мовчимо
     замість вироку. */
  if (val === Infinity && count && count(a) === 0
      && a.installs > 0 && APP_BLIND.indexOf(c.m) >= 0) return null;
  if (val === Infinity && count && count(a) === 0 && (c.op === '>' || c.op === '>=')) {
    return c.op === '>' ? (a.spend > c.v ? true : null)
                        : (a.spend >= c.v ? true : null);
  }
  switch (c.op) {
    case '>':  return val > c.v;
    case '>=': return val >= c.v;
    case '<':  return val < c.v;
    case '<=': return val <= c.v;
    case '=':  return val === c.v;
  }
  return null;
}

/* Чи спрацювало правило на цій сутності.
   all — усі умови разом (те, чого й просили: «клік дорогий, АЛЕ лід
   нормальний» нічого не вимикає). any — досить однієї.
   Невизначена умова (метрики немає) в «all» ламає все правило: вимикати
   на підставі незнання не будемо. В «any» вона просто не голосує. */
/* ═══ ІНСТАЛ → ЛІД → СТОП ═══

   «якщо в автоправилі є інстал і лід, то логічно що якщо немає даних
   по інсталу то дивитись по ліду, якщо і по ліду даних немає тоді
   стопати».

   Доти обидві умови судили разом, і заважали одна одній: в апки лідів
   немає за побудовою, у веба — інсталів, тож у правилі «AND» одна з
   двох завжди була «не знаю» й ламала збіг, а в «OR» нескінченна ціна
   відсутньої події вимикала оголошення, яке давало іншу подію.

   Тепер, коли в правилі є умови з обох груп, вони — ланцюжок, а не
   пара:
     • є інстали — судимо по інсталових умовах, лідові мовчать;
     • інсталів нема, є ліди — судимо по лідових, інсталові мовчать;
     • нема ні того, ні того — судимо по інсталових: ціна події при
       нулі подій — це «спенд уже більший за поріг» (див. condOk), тобто
       стоп, щойно витратили більше, ніж коштує одна подія.
   Решта умов (спенд, CTR, CPC…) судять як і раніше. Правило з умовами
   лише однієї групи — без змін. */
const CONV_INST_M = ['installs', 'cpi'];
const CONV_LEAD_M = ['leads', 'cpl'];
type ConvMode = '' | 'installs' | 'leads';
function convMode(r: Rule, a: Agg): ConvMode {
  const hasI = r.when.some(c => CONV_INST_M.includes(c.m));
  const hasL = r.when.some(c => CONV_LEAD_M.includes(c.m));
  if (!hasI || !hasL) return '';
  if (a.installs > 0) return 'installs';
  if (a.leads > 0) return 'leads';
  return 'installs';
}
/* Умови, що голосують на цій сутності. */
function liveConds(r: Rule, a: Agg): Cond[] {
  const mode = convMode(r, a);
  if (!mode) return r.when;
  const off = mode === 'installs' ? CONV_LEAD_M : CONV_INST_M;
  return r.when.filter(c => !off.includes(c.m));
}

function ruleHits(r: Rule, a: Agg): boolean {
  if (a.spend < r.minSpend) return false;
  const res = liveConds(r, a).map(c => condOk(c, a));
  if (!res.length) return false;
  if (r.match === 'all') return res.every(x => x === true);
  return res.some(x => x === true);
}

/* ═══════════ ФУЛ СТОП КРЕАТИВУ ═══════════

   «крутиться креатив KG_000 на 5 кабах по 10 компаній, тобто 50
   компаній; якщо більше 50% (це можна задавати) — стопати цей креатив».
   «мені не треба від спенда рахувати: навіть якщо 9 компаній дадуть
   поганий результат, то в десятій, де креатив ще не почав крутитись,
   але активний — одразу стоп».

   Креатив — ключ назви оголошення (crKey), як скрізь у CRM. Збираємо
   ВСІ активні оголошення з ним по всіх кабінетах власника правила й
   складаємо їх по кампаніях: кампанія = (кабінет, кампанія).
     • рахуються ВСІ такі кампанії, навіть без спенду;
     • погана — та, де умови правила справджуються на сумі її оголошень
       з цим креативом. Поріг спенду правила («Only from spend») тут не
       діє — так просили. Але кампанія без жодного спенду поганою не
       буває: їй ще нема чим. А «CPL > $6» при нулі лідів справджується,
       лише коли спенду вже більше за $6 (див. condOk) — тож кампанія,
       що щойно стартувала, креатив не валить;
     • поганих ≥ pct% і кампаній ≥ min — гасимо креатив усюди: усі його
       активні оголошення (what 'ads') або цілі кампанії ('campaigns').

   Рішення — після обходу ВСІХ кабінетів, бо креатив живе в кількох.
   Звітне правило (dry) лише пише «зупинив би», і не частіше раза на
   добу на креатив — щоб не щочверть години. */
function fsBad(r: Rule, a: Agg): boolean {
  if (!(a.spend > 0)) return false;
  const res = liveConds(r, a).map(c => condOk(c, a));
  if (!res.length) return false;
  return r.match === 'all' ? res.every(x => x === true) : res.some(x => x === true);
}
type FsCamp = { agg: Agg; account: string; campaign: string; campaignName: string };
type FsAd = { e: Ent; account: string; token: string; owner: string; team: string;
              cabName: string; browser: string };
type FsPool = { rule: Rule; cr: string; name: string;
                camps: Map<string, FsCamp>; ads: FsAd[] };

/* ═══════════ ЩО ЗАРАЗ КРУТИТЬСЯ ═══════════ */

type Ent = { id: string; name: string; level: string; account: string;
             adset: string; adsetName: string;
             campaign: string; campaignName: string; agg: Agg };

function aggZero(): Agg {
  return { spend: 0, imps: 0, clicks: 0, linkClicks: 0,
           leads: 0, regs: 0, purchases: 0, installs: 0 };
}

/* НОВЕ ПОЛЕ ДОДАЄТЬСЯ В ТРЬОХ МІСЦЯХ, І ДВА З НИХ МОВЧАЗНІ.

   aggOf його рахує, а от aggZero і addAgg — ні, поки про них не
   згадаєш. Наслідок виглядав би так: на оголошенні інстали є, на
   адсеті й кампанії нуль, і ціна інстала там — нескінченність. Тобто
   правило рівня кампанії вимикало б усе підряд, і числа при цьому
   були б «справжні». */
function addAgg(to: Agg, from: Agg): void {
  to.spend += from.spend; to.imps += from.imps; to.clicks += from.clicks;
  to.linkClicks += from.linkClicks; to.leads += from.leads;
  to.regs += from.regs; to.purchases += from.purchases;
  to.installs += from.installs;
}

/* Рядок знімка → числа, якими міряють правила.

   Ліди складаємо тут, а не при записі: що саме вважати лідом — це
   налаштування, і людина міняє його галочкою. Якби ми записували вже
   порахуване, кожна така галочка вимагала б нового походу в Facebook. */
/* ОДНУ Й ТУ САМУ ПОДІЮ FACEBOOK ВІДДАЄ КІЛЬКОМА ІМЕНАМИ ОДРАЗУ.

   Три ліди приїжджають так:
     lead                              3
     onsite_conversion.lead_grouped    3
     offsite_conversion.fb_pixel_lead  3
   — це не дев'ять лідів, а ті самі три, порахованих трьома способами.
   Поки ми просто складали все, що відмічене галочкою, правила бачили
   втричі більше лідів, а отже ВТРИЧІ ДЕШЕВШУ ціну ліда — і не вимикали
   те, що давно мало бути вимкнене. Це вада не показу, а рішень.

   Складати все одно треба: 'lead' і 'mobile_app_install' — різні
   події. Тому зводимо тип до базової події, беремо по одному значенню
   на подію й лише тоді складаємо різні події. Якщо в списку є сама
   базова назва ('lead'), беремо її — у Facebook це загальне число.
   Якщо відмічені лише окремі джерела, складаємо їх.

   ТЕ САМЕ ПРАВИЛО ЖИВЕ В ДАШБОРДІ (cdLeadCount у розборі кабінета).
   Спільного модуля між Deno-функцією та сторінкою немає, тож код
   продубльований — але розійтись їм не можна: ціна ліда на екрані й
   ціна ліда в правилі мусять бути одним числом. */
function leadBase(t: string): string {
  return String(t || '')
    .replace(/^offsite_conversion\.fb_pixel_/, '')
    .replace(/^onsite_conversion\./, '')
    .replace(/^offsite_conversion\./, '')
    .replace(/_grouped$/, '');
}

function leadCount(acts: Json[], want: string[]): number {
  const by = new Map<string, { t: string; v: number }[]>();
  acts.forEach(a => {
    const t = String(a.action_type || '');
    if (!want.includes(t)) return;
    const b = leadBase(t);
    if (!by.has(b)) by.set(b, []);
    by.get(b)!.push({ t, v: Number(a.value) || 0 });
  });
  let n = 0;
  by.forEach((list, b) => {
    const total = list.find(x => x.t === b);
    n += total ? total.v : list.reduce((a, x) => a + x.v, 0);
  });
  return n;
}

/* РЕЄСТРАЦІЯ Й ПОКУПКА — та сама біда з кількома іменами, але
   розвʼязана інакше, ніж у лідів, і навмисно.

   У лідів список подій колись налаштовувався, тож там треба скласти
   кілька РІЗНИХ подій і лише всередині кожної взяти одне значення.
   Тут подія одна, і питання лише в тому, яким із своїх імен Facebook
   її цього разу назвав: complete_registration,
   offsite_conversion.fb_pixel_complete_registration,
   onsite_conversion.complete_registration — це та сама реєстрація.
   Склавши їх, ми показали б подвійне й потрійне число.

   Тому беремо НАЙТОЧНІШИЙ збіг і тільки його. Рівно так само рахує
   дашборд (cdPick у розборі кабінета), і розійтись їм не можна:
   кількість реєстрацій на екрані й та, за якою діє правило, мусять
   бути одним числом. */
function pickEvent(acts: Json[], suf: string): number {
  let best = 0, rank = 99;
  acts.forEach(a => {
    const t = String(a.action_type || '');
    const r = t === suf ? 0
      : t === 'offsite_conversion.fb_pixel_' + suf ? 1
      : t === 'onsite_conversion.' + suf ? 2
      : (t.endsWith('.' + suf) || t.endsWith('_' + suf)) ? 3 : 99;
    if (r < rank) { rank = r; best = Number(a.value) || 0; }
  });
  return rank === 99 ? 0 : best;
}

const REG_EVENT = 'complete_registration';
const BUY_EVENT = 'purchase';
/* Те саме ім'я, що в дашборді (CD_INST). Розійтись їм не можна: ціна
   інстала на екрані й та, за якою діє правило, мусять бути одним
   числом. */
const INST_EVENT = 'mobile_app_install';

function aggOf(row: Json, leadActions: string[]): Agg {
  const acts: Json[] = Array.isArray(row.actions) ? row.actions : [];
  const leads = leadCount(acts, leadActions);
  return {
    spend: Number(row.spend) || 0,
    imps: Number(row.impressions) || 0,
    clicks: Number(row.clicks) || 0,
    linkClicks: Number(row.link_clicks) || 0,
    leads,
    /* Немає події — це нуль, а не «невідомо»: саме «витратив і жодної
       реєстрації» правило й мусить ловити. Ціна ж при нулі стає
       нескінченною, як і в лідів, — і теж ловиться. */
    regs: pickEvent(acts, REG_EVENT),
    purchases: pickEvent(acts, BUY_EVENT),
    installs: pickEvent(acts, INST_EVENT)
  };
}

/* Знімок кабінета — з бази, не з Facebook. Порожньо означає «кабінет
   нічого не крутить»: fb-sync прибирає з знімка все, що вимкнули.

   ТІЛЬКИ ACTIVE. У знімку лежить і реджект, і те, що чекає перевірки, —
   вони потрібні екрану кабінета. Але правилу там робити нічого:
   вимикати те, що й так не крутиться, — зайвий похід у Facebook і зайве
   повідомлення в Telegram про «вимкнули» те, що вимкнув сам Facebook.

   Фільтр саме в запиті, а не після нього: з ліміту в тисячу рядків
   неактивні інакше витіснили б справжні. */
const SNAP_ACTIVE = '&or=(effective_status.eq.ACTIVE,effective_status.is.null)';
const SNAP_SELECT = '?select=ad_id,name,adset_id,adset_name,campaign_id,campaign_name,'
                  + 'spend,impressions,clicks,link_clicks,actions,seen_at';

async function snapOf(base: string, hdr: Json, account: string, leadActions: string[]):
    Promise<{ ents: Ent[]; age: number }> {
  const where = '&account_id=eq.' + encodeURIComponent(account) + '&limit=' + ADS_LIMIT;
  /* Колонки ще немає — значить SQL-блок не виконали, а функцію вже
     задеплоїли. Тоді в знімку й не може бути нічого, крім активного:
     його писала стара fb-sync. Тож питаємо ще раз без фільтра, а не
     лишаємо правила мовчки непрацюючими. */
  let rows: Json[];
  try {
    rows = await pgGet(base, hdr, 'fb_ad_today' + SNAP_SELECT + where + SNAP_ACTIVE);
  } catch (e) {
    if (!/effective_status/i.test((e as Error).message)) throw e;
    rows = await pgGet(base, hdr, 'fb_ad_today' + SNAP_SELECT + where);
  }
  let newest = 0;
  const ents = rows.map(r => {
    const at = Date.parse(String(r.seen_at || ''));
    if (Number.isFinite(at) && at > newest) newest = at;
    return { id: String(r.ad_id), name: String(r.name || ''), level: 'ad', account,
             adset: String(r.adset_id || ''), adsetName: String(r.adset_name || ''),
             campaign: String(r.campaign_id || ''), campaignName: String(r.campaign_name || ''),
             agg: aggOf(r, leadActions) };
  });
  return { ents, age: newest ? Date.now() - newest : Infinity };
}

/* ═══════════ ЧИСЛА З FACEBOOK, У МОМЕНТ РІШЕННЯ ═══════════

   Той самий запит, яким їх бере fb-sync, тільки вужчий: йому список
   оголошень потрібен ще й заради статусів, Сторінок і бюджетів, нам —
   рівно заради цифр.

   ТІЛЬКИ ACTIVE, і це ключове для повторів: щойно правило вимкнуло
   оголошення, Facebook більше не віддасть його в цьому списку. Тобто
   «не діяти двічі на одному й тому самому» тут не окрема перевірка з
   власними вадами, а наслідок того, звідки беруться дані.

   date_preset(today) рахується в часовому поясі САМОГО КАБІНЕТА — так
   само, як у синку. Свій зсув ми не рахуємо: «сьогодні» для кабінета
   визначає Facebook, і два різні «сьогодні» на одні цифри — найгірше,
   що тут можна зробити.

   actions лишаємо сирими: що саме вважати лідом — налаштування
   правила, і воно міняється без нового походу в Facebook. */
const LIVE_LIMIT = 500;
const LIVE_FIELDS = 'name,adset_id,campaign_id,adset{name},campaign{name},'
                  + 'insights.date_preset(today){spend,impressions,clicks,'
                  + 'inline_link_clicks,actions}';

/* ═══════════ ЧИ ЖИВИЙ ЦЕЙ КАБІНЕТ ═══════════

   ЩО ЗЛАМАЛОСЬ. За ніч кабінети забанились, а правила про це не знали
   й кожні чверть години далі ходили в них по числа. Список активних
   кабінетів вони беруть із НАШОЇ таблиці, а статус у ній пише
   fb-sync — і доки та не дійшла до цього токена (у неї дедлайн 110
   секунд і черга «найдавніше перевірений»), кабінет лишався в нас
   «active».

   Гірше за зайві запити було інше: будь-яка відмова Graph вважалась
   «цього разу не віддав числа», і правило йшло на знімок. Тобто на
   забаненому кабінеті воно судило за цифрами, знятими ДО бану, і
   намагалось вимикати там оголошення. Бан — це не збій зв'язку.

   ЧОМУ ПИТАЄМО, А НЕ ВГАДУЄМО ЗА КОДОМ ПОМИЛКИ. Код у відмові Graph
   не розрізняє «кабінет забанили» й «токен протух»: на другому ми
   позначили б забаненими геть усі кабінети цього токена. Тому на
   відмові робимо один вузький запит і питаємо стан прямо. Він коштує
   рівно стільки, скільки коштує — лише тоді, коли вже щось пішло не
   так, а не в кожному прогоні. */

/* Словник той самий, що в fb-sync (statusWord). Дві копії розійшлись
   би тихо, тому стенд rlban звіряє їх рядок у рядок. */
function statusWord(code: number): string {
  switch (code) {
    case 1:   return 'active';
    case 2:   return 'banned';       // DISABLED
    case 3:   return 'unsettled';    // UNSETTLED — не оплачено
    case 7:   return 'review';       // PENDING_RISK_REVIEW
    case 8:   return 'unsettled';    // PENDING_SETTLEMENT
    case 9:   return 'grace';        // IN_GRACE_PERIOD
    case 100: return 'closing';      // PENDING_CLOSURE
    case 101: return 'closed';
    default:  return 'unknown';
  }
}

type CabState = { code: number; word: string; reason: string };

/* ═══ GRACE І UNSETTLED — ПІД НАГЛЯДОМ, А НЕ ЗА БОРТОМ ═══

   «grace перевіряти коли вийде з цього статусу».

   Grace — Facebook не зміг списати оплату, але дав час: реклама ДАЛІ
   крутиться й витрачає. Unsettled — не оплачено; реклама зазвичай
   стоїть, але кабінет оживає, щойно оплата пройде. Доти обидва стани
   читались як «мертвий»: правила пропускали кабінет, а повернути його
   в 'active' міг лише ручний Sync now. Тобто в найризикованіший момент
   кабінет лишався без нагляду — і так і лишався, поки хтось не
   згадає натиснути.

   Тепер правила судять і їх. Мертвими лишаються бан, закриття й
   розгляд — там нічого не крутиться й не закрутиться само. */
const CAB_WATCH = ['active', 'grace', 'unsettled'];
function cabWatched(word: string): boolean {
  return CAB_WATCH.includes(String(word || ''));
}

/* null означає «спитати не вийшло» — а це вже звичайна відмова
   зв'язку, і поводитись із нею треба як раніше. Мовчки вважати
   кабінет мертвим через те, що не змогли спитати, не можна. */
async function cabState(token: string, account: string): Promise<CabState | null> {
  try {
    const url = GRAPH + '/act_' + encodeURIComponent(account)
              + '?fields=account_status,disable_reason';
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || j.error || j.account_status == null) return null;
    const code = Number(j.account_status || 0);
    return { code, word: statusWord(code), reason: String(j.disable_reason || '') };
  } catch (_e) { return null; }
}

/* Пишемо стан САМІ, не чекаючи синхронізації: доти правила щочверть
   години повторювали б той самий запит, а дашборд показував би
   зелений кружечок на кабінеті, якого вже немає.

   Ключ той самий, що в fb-sync: created_by + account_id. */
async function markDead(base: string, hdr: Json, owner: string,
                        account: string, st: CabState): Promise<void> {
  try {
    await fetch(base + '/rest/v1/fb_accounts?created_by=eq.'
      + encodeURIComponent(owner) + '&account_id=eq.' + encodeURIComponent(account), {
      method: 'PATCH',
      headers: { ...hdr, Prefer: 'return=minimal' },
      body: JSON.stringify({
        status: st.word, status_code: st.code || null,
        /* Порожнє не затирає відоме: Facebook не завжди віддає
           причину, а та, що ми вже знали, лишається правдою. */
        ...(st.reason ? { disable_reason: st.reason } : {})
      })
    });
  } catch (_e) { /* не записали — прогін від цього не валиться */ }
}

async function liveOf(token: string, account: string, leadActions: string[],
                      note: (s: string) => void): Promise<Ent[]> {
  /* ТОКЕН ЗАГОЛОВКОМ, А НЕ В АДРЕСІ. Graph приймає обидва способи, але
     адреса — це те, що осідає в логах проксі, у повідомленнях про
     помилки й у трасуванні. Токен, який уміє вимикати рекламу, не має
     лежати в рядку, який хтось колись надрукує цілком. */
  const url = GRAPH + '/act_' + encodeURIComponent(account) + '/ads'
    + '?effective_status=' + encodeURIComponent(JSON.stringify(['ACTIVE']))
    + '&limit=' + LIVE_LIMIT
    + '&fields=' + encodeURIComponent(LIVE_FIELDS);
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  const j = await res.json().catch(() => null);
  if (!res.ok || !j || j.error)
    throw new Error(String(j?.error?.message || 'HTTP ' + res.status));
  const data: Json[] = Array.isArray(j.data) ? j.data : [];
  /* СТЕЛЯ, ПРО ЯКУ ЧУТНО. Сторінок більше однієї ми не беремо — за
     п'ятьмастами активними оголошеннями в одному кабінеті стоїть або
     дуже великий кабінет, або безлад, і в обох випадках мовчки судити
     перші п'ятсот означає, що решта просто не існує для правил. */
  if (j.paging?.next)
    note(account + ': more than ' + LIVE_LIMIT + ' active ads — judged the first '
       + LIVE_LIMIT + ', the rest were not looked at');
  return data.map(r => {
    const row: Json = ((r.insights as Json)?.data || [])[0] || {};
    /* aggOf читає link_clicks, а Facebook віддає inline_link_clicks.
       Перейменовуємо тут, щоб розбір чисел лишався ОДИН на обидва
       джерела: дві копії цієї арифметики розійшлись би на першій же
       новій метриці, і розійшлись би тихо. */
    return { id: String(r.id || ''), name: String(r.name || ''), level: 'ad', account,
             adset: String(r.adset_id || ''),
             adsetName: String((r.adset as Json)?.name || ''),
             campaign: String(r.campaign_id || ''),
             campaignName: String((r.campaign as Json)?.name || ''),
             agg: aggOf({ ...row, link_clicks: row.inline_link_clicks }, leadActions) };
  });
}

/* ═══ ЦИФРИ КАМПАНІЇ Й АДСЕТА — ВІД САМОГО FACEBOOK ═══

   Доти правило рівня кампанії складало її з АКТИВНИХ оголошень
   (atLevel над liveOf). Оголошення, вимкнене сьогодні раніше, зникало
   з суми разом зі своїм спендом і лідами. Приклад: A — $20 і 4 ліди,
   вимкнене опівдні; B — $10 і 0 лідів, активне. Справжній CPL
   кампанії $30/4 = $7.50, а правило «CPL > $8» бачило лише B — CPL ∞ —
   і вимикало робочу кампанію. Бувало й навпаки: дорога кампанія
   виглядала дешевою.

   Тепер для таких правил — insights на рівні level=campaign|adset за
   сьогодні, по всіх оголошеннях, які крутились. Судимо лише ті
   кампанії/адсети, що зараз ACTIVE: вимкнене вимикати нема чого.
   Один запит на кабінет і рівень — і лише там, де таке правило є. */
async function levelOf(token: string, account: string, level: 'adset' | 'campaign',
                       leadActions: string[], note: (s: string) => void): Promise<Ent[]> {
  const url = GRAPH + '/act_' + encodeURIComponent(account) + '/insights'
    + '?level=' + level
    + '&date_preset=today'
    + '&filtering=' + encodeURIComponent(JSON.stringify([
        { field: level + '.effective_status', operator: 'IN', value: ['ACTIVE'] }]))
    + '&limit=' + LIVE_LIMIT
    + '&fields=' + encodeURIComponent('campaign_id,campaign_name,adset_id,adset_name,'
        + 'spend,impressions,clicks,inline_link_clicks,actions');
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
  const j = await res.json().catch(() => null);
  if (!res.ok || !j || j.error)
    throw new Error(String(j?.error?.message || 'HTTP ' + res.status));
  const data: Json[] = Array.isArray(j.data) ? j.data : [];
  if (j.paging?.next)
    note(account + ': more than ' + LIVE_LIMIT + ' active ' + level + 's — judged the first '
       + LIVE_LIMIT);
  return data.map(r => {
    const isCamp = level === 'campaign';
    const id = String(isCamp ? r.campaign_id : r.adset_id || '');
    return { id, level, account,
             name: String((isCamp ? r.campaign_name : r.adset_name) || id),
             /* У кампанії адсета немає: порожнє, щоб перевірка «вже
                вимкнули батька» не зачепила чужий адсет. */
             adset: isCamp ? '' : String(r.adset_id || ''),
             adsetName: isCamp ? '' : String(r.adset_name || ''),
             campaign: String(r.campaign_id || ''),
             campaignName: String(r.campaign_name || ''),
             agg: aggOf({ ...r, link_clicks: r.inline_link_clicks }, leadActions) };
  });
}

/* ПОЗНАЧКА ПРО ВИМКНЕНЕ У ЗНІМКУ.

   Живий список вимкненого вже не віддасть, тож для звичайного прогону
   ця позначка нічого не змінює. Вона потрібна рівно тоді, коли
   Facebook відмовив і правило судить по знімку: без неї запасний
   аеродром повторює стару ваду — ті самі цифри, те саме вимкнення, те
   саме повідомлення кожні чверть години.

   Колонки може не бути (SQL-блок не виконали) — тоді позначити нічим,
   і це не привід валити прогін. Але й не привід мовчати: про це
   скаже рядок у problems. */
async function markPaused(base: string, hdr: Json, hits: Hit[]): Promise<string> {
  const done = hits.filter(h => h.ok && !h.dry && h.acted);
  if (!done.length) return '';
  const col = (lv: string) => lv === 'adset' ? 'adset_id'
                            : lv === 'campaign' ? 'campaign_id' : 'ad_id';
  let err = '';
  for (const h of done) {
    try {
      const res = await fetch(base + '/rest/v1/fb_ad_today'
        + '?' + col(h.level) + '=eq.' + encodeURIComponent(h.id)
        + '&account_id=eq.' + encodeURIComponent(h.account), {
        method: 'PATCH', headers: { ...hdr, Prefer: 'return=minimal' },
        body: JSON.stringify({ effective_status: 'PAUSED' })
      });
      if (!res.ok) throw new Error(await res.text().catch(() => 'HTTP ' + res.status));
    } catch (e) {
      const m = String((e as Error).message || '');
      err = /effective_status/i.test(m)
        ? 'the snapshot has no effective_status column — run block 1 of FB_RULES.sql'
        : m;
    }
  }
  return err;
}

/* Сутності того рівня, на якому працює правило.

   НАЗВУ БЕРЕМО СПРАВЖНЮ. Раніше тут стояла назва ПЕРШОГО оголошення
   групи, з поясненням, що окремий запит за назвами коштував би ще один
   похід у Graph. Пояснення застаріло: adset_name і campaign_name лежать
   у тому самому знімку, їх лише не було в select. Тобто правило на
   рівні кампанії писало в Telegram «campaign «Mostbet_KG_1»», де
   Mostbet_KG_1 — оголошення, а не кампанія. Знайти за таким підписом
   можна було хіба навмання. */
function atLevel(ads: Ent[], level: string): Ent[] {
  if (level === 'ad') return ads;
  const key = (e: Ent) => level === 'adset' ? e.adset : e.campaign;
  // Порожня назва буває в рядках зі старого знімка — тоді хай краще
  // буде id, ніж чуже імʼя.
  const nameOf = (e: Ent, k: string) =>
    (level === 'adset' ? e.adsetName : e.campaignName) || k;
  const by = new Map<string, Ent>();
  ads.forEach(a => {
    const k = key(a);
    if (!k) return;
    let e = by.get(k);
    if (!e) {
      e = { id: k, name: nameOf(a, k), level, account: a.account,
            adset: a.adset, adsetName: a.adsetName,
            campaign: a.campaign, campaignName: a.campaignName, agg: aggZero() };
      by.set(k, e);
    }
    addAgg(e.agg, a.agg);
  });
  return [...by.values()];
}

/* ═══════════ ДІЯ ═══════════ */

/* owner і team тут не для звіту, а тому що парк не спільний: кабінети
   належать конкретним баєрам, сповіщення ходять їм же, і рядок журналу
   мусить лягти під тим самим uid — інакше його власник його й не
   побачить. Брати їх «із першого токена» означало б написати одному про
   чужі вимкнення. */
type Hit = { rule: string; ruleName: string; level: string; id: string; name: string;
             account: string; campaignName: string; owner: string; team: string;
             /* Поріг спенду правила — щоб лист міг пояснити, чому
                вимкнуло саме на цій сумі, а не раніше. */
             minSpend: number;
             /* Виміряне проти порога, словами. Рахуємо тут, а не в
                повідомленні: там уже немає ні правила, ні чисел. */
             why: string;
             agg: Agg; dry: boolean; ok: boolean; error: string; acted: boolean;
             /* Правило не діяло, бо його про це не просили (Check now),
                а не тому, що йому заборонено. Різні речі, і підпис у
                Telegram мусить їх розрізняти. */
             preview: boolean;
             /* НА ЧОМУ УХВАЛЕНО. false — числа взяті просто з Facebook;
                true — Facebook відмовив, і судили по знімку. Вимкнення
                по годинних числах і по хвилинних — різні за вагою
                новини, і людина мусить бачити, яка з них перед нею. */
             fromSnap: boolean;
             /* Фільтр гео правила і те, ЧИЯ назва під нього підійшла.
                Порожній список означає «будь-яке гео» — і саме це
                найчастіше й дивує: правило з назвою «BR CLICK» без
                фільтра торкається всього парку. */
             geos: string[]; geoIn: string;
             /* Підписи для листа. Кабінети звуться «1», «3», тож без
                номера браузера (профіля антидетекту) знайти, де саме
                це сталось, можна було лише за довгим ID. */
             cabName: string; browser: string;
             // Яке з двох чисел стоїть під 📲. Див. convPick.
             conv: 'leads' | 'installs';
             /* ID кампанії сутності. Їде в журнал (metrics.campaign): за
                ним серія рахує, скільки оголошень цієї кампанії вже
                погашено. Див. seriesCamps. */
             campaign: string;
             /* Для зменшення бюджету і кнопок під повідомленням. */
             act?: 'stop' | 'cut'; adset?: string; tokenId?: number;
             cutV?: number; cutUnit?: '%' | '$';
             holder?: string; holderLevel?: string; holderName?: string;
             budFrom?: number; budTo?: number;     // у мінорних одиницях (центах)
             more?: number;                        // ще поганих під тим самим бюджетом
             skip?: string };                      // чому не різали (вже різали тощо)

/* ═══ НОМЕР БРАУЗЕРА ═══

   Окремого поля в кабінеті немає. Номер профілю лежить у
   accounts_mapping.profile, а ще — у назві токена: Farm_4175_<BM>.
   Мапінг першим (його ведуть руками, він точніший), токен — запасом.
   Таблиці може не бути — тоді просто без 🌐, прогін від цього не
   падає. */
async function browserMap(base: string, hdr: Json): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let rows: Json[] = [];
  try {
    rows = await pgGet(base, hdr,
      'accounts_mapping?select=account_id,profile,created_by&profile=not.is.null');
  } catch (_e) { return out; }
  rows.forEach(r => {
    const acc = String(r.account_id || '').replace(/^act_/, '').trim();
    const p = String(r.profile || '').trim();
    if (!acc || !p) return;
    out.set(String(r.created_by || '') + '|' + acc, p);
    if (!out.has('|' + acc)) out.set('|' + acc, p);
  });
  return out;
}

function browserOf(map: Map<string, string>, owner: string, account: string,
                   tokenLabel: string): string {
  return map.get(owner + '|' + account) || map.get('|' + account)
    || (String(tokenLabel || '').match(/^[A-Za-z]+_(\d+)_\d+$/) || [])[1] || '';
}

/* Пакетом, бо вимкнень за прогін може бути багато, а окремий запит на
   кожне — це і ліміти, і дедлайн. Пакет Graph тримає до 50. */
async function pauseAll(token: string, hits: Hit[]): Promise<void> {
  const real = hits.filter(h => !h.dry && !h.acted);
  real.forEach(h => { h.acted = true; });
  for (let i = 0; i < real.length; i += BATCH_MAX) {
    const slice = real.slice(i, i + BATCH_MAX);
    const batch = slice.map(h => ({
      method: 'POST', relative_url: h.id, body: 'status=PAUSED'
    }));
    let parts: Json[] = [];
    try {
      const res = await fetch(GRAPH + '/', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          access_token: token, include_headers: 'false', batch: JSON.stringify(batch)
        }).toString()
      });
      const j = await res.json().catch(() => null);
      if (j && !Array.isArray(j) && j.error) throw new Error(String(j.error.message || 'batch failed'));
      parts = Array.isArray(j) ? j : [];
    } catch (e) {
      slice.forEach(h => { h.ok = false; h.error = (e as Error).message; });
      continue;
    }
    slice.forEach((h, k) => {
      const p = parts[k];
      if (!p) { h.ok = false; h.error = 'no answer from Facebook'; return; }
      const code = Number(p.code || 0);
      if (code >= 200 && code < 300) { h.ok = true; return; }
      let why = 'HTTP ' + code;
      try { why = JSON.parse(p.body || '{}')?.error?.message || why; } catch (_e) { /* хай буде код */ }
      h.ok = false; h.error = why;
    });
  }
}

/* ═══════════ ЗМЕНШЕННЯ БЮДЖЕТУ ═══════════

   «не стопати, а просто бюджет зменшувати на компанії… на якийсь
   відсоток, чи свій вказувати, наскільки». І далі: «тільки один раз
   будемо це робити, або якщо ти побачиш що я потім руками повернув чи
   змінився бюджет, то дальше можеш зменшувати якщо всерівно показники
   погані».

   Отже:
     — бюджет живе або на кампанії (CBO), або на адсеті (ABO). Питаємо
       адсет оголошення разом із його кампанією й ріжемо там, де стоїть
       денний бюджет. Лайфтайм-бюджет не чіпаємо — пишемо чому;
     — кілька поганих оголошень під одним бюджетом — ОДИН зріз за прогін;
     — що ми поставили, пишемо в fb_budget_cuts. Наступний прогін бачить:
       бюджет у Facebook досі той, що ми поставили, — не ріже вдруге.
       Бюджет інший (його повернули чи змінили руками) — ріже знову;
     — менше $1 (100 центів) не ставимо: Facebook такого не прийме. */
const BUD_MIN = 100;

async function graphGet(token: string, path: string): Promise<Json | null> {
  try {
    const res = await fetch(GRAPH + '/' + path + (path.includes('?') ? '&' : '?')
      + 'access_token=' + encodeURIComponent(token));
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || j.error) return { error: j?.error?.message || 'HTTP ' + res.status };
    return j;
  } catch (e) { return { error: (e as Error).message }; }
}

function cutTo(cur: number, unit: '%' | '$', v: number): number {
  const n = unit === '%' ? Math.round(cur * (1 - v / 100)) : Math.round(cur - v * 100);
  return Math.max(BUD_MIN, n);
}

async function cutAll(base: string, hdr: Json, token: string, cuts: Hit[], owner: string,
                      preview: boolean, spare?: Set<string>): Promise<void> {
  /* Хто тримає бюджет — один запит на адсет (чи кампанію). */
  const holderOf = new Map<string, Json>();
  for (const h of cuts) {
    const start = h.level === 'campaign' ? h.id : h.level === 'adset' ? h.id : (h.adset || '');
    const key = (h.level === 'campaign' ? 'c:' : 'a:') + (start || h.campaign);
    if (!holderOf.has(key)) {
      let info: Json;
      if (h.level === 'campaign' || !start) {
        const c = await graphGet(token, (start || h.campaign) + '?fields=id,name,daily_budget,lifetime_budget');
        info = c && !c.error ? { camp: c } : { error: c?.error || 'no answer' };
      } else {
        const a = await graphGet(token, start
          + '?fields=id,name,daily_budget,lifetime_budget,campaign{id,name,daily_budget,lifetime_budget}');
        info = a && !a.error ? { adset: a, camp: a.campaign } : { error: a?.error || 'no answer' };
      }
      holderOf.set(key, info);
    }
    const info = holderOf.get(key) as Json;
    if (info.error) { h.error = String(info.error); continue; }
    const as = info.adset, cp = info.camp;
    if (as && Number(as.daily_budget) > 0) {
      h.holder = String(as.id); h.holderLevel = 'adset'; h.holderName = String(as.name || as.id);
      h.budFrom = Number(as.daily_budget);
    } else if (cp && Number(cp.daily_budget) > 0) {
      h.holder = String(cp.id); h.holderLevel = 'campaign'; h.holderName = String(cp.name || cp.id);
      h.budFrom = Number(cp.daily_budget);
    } else {
      h.skip = (as && Number(as.lifetime_budget) > 0) || (cp && Number(cp.lifetime_budget) > 0)
        ? 'lifetime budget — not cut' : 'no daily budget found';
    }
  }

  /* Один бюджет — один зріз: перше влучання ріже, решта лише рахується. */
  const first = new Map<string, Hit>();
  for (const h of cuts) {
    if (!h.holder || h.error || h.skip) continue;
    const f = first.get(h.holder);
    if (f) { f.more = (f.more || 0) + 1; h.skip = 'same budget'; continue; }
    first.set(h.holder, h);
  }
  if (!first.size) return;

  /* Що ми ставили минулого разу. Таблиці немає — краще різати, ніж ні,
     але без пам'яті різали б щопрогону, тож про це скаже problems. */
  let prior = new Map<string, number>();
  try {
    const ids = [...first.keys()].map(encodeURIComponent).join(',');
    const rows = await pgGet(base, hdr, 'fb_budget_cuts?select=holder_id,set_to&holder_id=in.(' + ids + ')');
    prior = new Map(rows.map(r => [String(r.holder_id), Number(r.set_to)]));
  } catch (e) {
    for (const h of first.values()) { h.skip = 'no fb_budget_cuts table — run RULES_BUDGET_CUT.sql'; }
    return;
  }

  for (const [holder, h] of first) {
    const cur = Number(h.budFrom);
    if (spare?.has(holder)) { h.skip = 'budget put back from Telegram today'; continue; }
    if (prior.has(holder) && prior.get(holder) === cur) { h.skip = 'already cut'; continue; }
    if (cur <= BUD_MIN) { h.skip = 'already at the minimum'; continue; }
    h.budTo = cutTo(cur, h.cutUnit || '%', Number(h.cutV || 0));
    if (h.dry || preview) continue;
    h.acted = true;
    try {
      const res = await fetch(GRAPH + '/' + holder, {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ access_token: token, daily_budget: String(h.budTo) }).toString()
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j || j.error) throw new Error(j?.error?.error_user_msg || j?.error?.message || 'HTTP ' + res.status);
      h.ok = true;
      await fetch(base + '/rest/v1/fb_budget_cuts?on_conflict=holder_id', {
        method: 'POST', headers: { ...hdr, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ holder_id: holder, holder_level: h.holderLevel, account_id: h.account,
                               created_by: owner || null, rule_id: h.rule, was: cur, set_to: h.budTo,
                               at: new Date().toISOString() })
      }).catch(() => null);
    } catch (e) { h.ok = false; h.error = (e as Error).message; }
  }
}

/* Що з цього варто показати людині: зріз (зроблений, звітний чи
   невдалий). «Вже різали» і «той самий бюджет» — ні: інакше кожні
   15 хвилин приходило б те саме. */
const cutShown = (h: Hit): boolean => !h.skip && (h.budTo !== undefined || !!h.error);

/* ═══════════ СЕРІЯ: ГАСИМО КАМПАНІЮ, А НЕ ДОБИВАЄМО ПО ОДНОМУ ═══════════

   Кабінет ...7985, ніч на 2026-11-15: у кампанії шістнадцять однакових
   оголошень. Правило гасило їх по одному, бюджет перетікав на ті, що
   лишились, і вони розганялись дедалі швидше: стопи на $1.3, потім на
   $3–5, а останні — на $7.69, $8.17 і $11.49 за один проміжок між
   перевірками. Розклад при цьому не запізнювався.

   Тому: щойно в одній кампанії набралось SERIES_N оголошень, погашених
   правилом БЕЗ ЖОДНОГО РЕЗУЛЬТАТУ (ні ліда, ні інсталу), гасимо
   кампанію цілком.

   ДВА ЗАПОБІЖНИКИ, і обидва про те, щоб не вбити живе:
     • рахуємо лише оголошення без результату — погашене за дорогий
       лід до серії не входить;
     • сама кампанія за сьогодні (усі її оголошення, і вимкнені теж)
       мусить підпадати під ТЕ САМЕ правило. Якщо в неї в цілому ціна
       нормальна — три невдалі оголошення нічого не означають.

   Серія рахується за добу з журналу (metrics.campaign) плюс влучання
   цього прогону. Потрібне хоча б одне свіже влучання: стара серія сама
   нічого не гасить.

   Звітні правила (dry) і перегляд Check now сюди не входять: серія —
   це дія, а не звіт. На запасному аеродромі (знімок) теж мовчимо:
   цифр кампанії там немає. */
const SERIES_N = 3;
const SERIES_WINDOW_MS = 24 * 3600_000;

const noResult = (a: Json): boolean => !(Number(a?.leads) > 0) && !(Number(a?.installs) > 0);

/* now — влучання цього прогону по одному кабінету; prior — рядки журналу
   {entity_id, metrics}. Повертає кампанії, де серія набралась, із першим
   свіжим влучанням (воно несе правило) і довжиною серії. */
function seriesCamps(now: Hit[], prior: Json[], n = SERIES_N):
    Map<string, { hit: Hit; count: number }> {
  const ids = new Map<string, Set<string>>();
  const first = new Map<string, Hit>();
  const add = (camp: string, id: string) => {
    if (!camp || !id) return;
    if (!ids.has(camp)) ids.set(camp, new Set());
    (ids.get(camp) as Set<string>).add(id);
  };
  now.forEach(h => {
    if (h.level !== 'ad' || h.dry || !h.campaign || !noResult(h.agg)) return;
    add(h.campaign, h.id);
    if (!first.has(h.campaign)) first.set(h.campaign, h);
  });
  (prior || []).forEach(r => {
    const m = r?.metrics || {};
    const camp = String(m.campaign || '');
    if (!first.has(camp) || !noResult(m)) return;
    add(camp, String(r.entity_id || ''));
  });
  const out = new Map<string, { hit: Hit; count: number }>();
  first.forEach((hit, camp) => {
    const count = (ids.get(camp) as Set<string>).size;
    if (count >= n) out.set(camp, { hit, count });
  });
  return out;
}

async function seriesPrior(base: string, hdr: Json, owner: string, account: string): Promise<Json[]> {
  return await pgGet(base, hdr, 'fb_rule_log?select=entity_id,metrics&level=eq.ad&dry=is.false&ok=is.true'
    + '&created_by=eq.' + encodeURIComponent(owner)
    + '&account_id=eq.' + encodeURIComponent(account)
    + '&at=gte.' + encodeURIComponent(new Date(Date.now() - SERIES_WINDOW_MS).toISOString())
    + '&limit=500');
}

/* ═══════════ СЛІД ПРО САМ ПРОГІН ═══════════

   У журнал лягали лише ВЛУЧАННЯ. Тому сторінка Rules чесно писала
   «Nothing yet. Either no rule matched, or none of them ran» — тобто
   сама зізнавалась, що не вміє відрізнити «правила ходять, просто
   нічого не підпадає» від «правила не ходять узагалі».

   А це дві протилежні новини: у першому випадку робити нічого не
   треба, у другому — задеплоїти функцію, поставити секрет або
   полагодити розклад. Різницю видно лише зсередини прогону, тож
   прогін лишає по собі рядок навіть тоді, коли не зробив нічого.

   Окремої таблиці під це немає навмисно: рядок про прогін — така сама
   подія, як і влучання, і місце їй у тому самому журналі. Рівень
   'run' відрізняє її від дій, і сторінка показує її окремо. */
async function logRun(base: string, hdr: Json, seen: Map<string, RunSeen>,
                      cron: boolean): Promise<void> {
  if (!seen.size) return;
  const rows = [...seen.entries()].map(([owner, v]) => ({
    created_by: owner, team_name: v.team || null,
    rule_id: null, rule_name: null, level: 'run',
    entity_id: null, entity_name: null, account_id: null,
    metrics: { cabinets: v.cabs, ads: v.ads, stale: v.stale,
               live: v.live, fell_back: v.fell, dead: v.dead,
               paused: v.paused, would: v.would, rules: v.rules, cron },
    dry: true, ok: true, error: null
  }));
  try {
    await fetch(base + '/rest/v1/fb_rule_log', {
      method: 'POST', headers: { ...hdr, Prefer: 'return=minimal' },
      body: JSON.stringify(rows)
    });
  } catch (_e) { /* слід про прогін не привід валити прогін */ }
}

type RunSeen = { team: string; cabs: number; ads: number; stale: number;
                 /* live — кабінети з числами просто з Facebook,
                    fell — ті, де Facebook відмовив і судили по знімку,
                    dead — ті, що виявились забаненими просто в прогоні. */
                 live: number; fell: number; dead: number;
                 paused: number; would: number; rules: number };

/* Журнал. Таблиці може ще не бути — це не привід нічого не робити:
   причина їде у відповідь, і сторінка її показує. */
async function logHits(base: string, hdr: Json, hits: Hit[]): Promise<string> {
  if (!hits.length) return '';
  const rows = hits.map(h => ({
    created_by: h.owner, team_name: h.team || null, rule_id: h.rule, rule_name: h.ruleName,
    level: h.level, entity_id: h.id, entity_name: h.name, account_id: h.account,
    metrics: { ...h.agg, campaign: h.campaign || undefined },
    dry: h.dry, ok: h.ok, error: h.error || null
  }));
  try {
    const res = await fetch(base + '/rest/v1/fb_rule_log', {
      method: 'POST', headers: { ...hdr, Prefer: 'return=minimal' },
      body: JSON.stringify(rows)
    });
    if (!res.ok) return await res.text().catch(() => 'HTTP ' + res.status);
    return '';
  } catch (e) { return (e as Error).message; }
}

/* ═══════════ TELEGRAM ═══════════ */

const TG_MAX = 20;
const TG_LIMIT = 3500;

/* ЗАВЖДИ ДВА ЗНАКИ. Без них ціна клацання виглядала як «$2.1», а
   спенд — як «$45»: око читає це не як гроші, а як щось недописане, і
   поруч із «$0.42» у сусідньому рядку числа перестають вишиковуватись
   одне під одним. */
function money(v: number): string {
  return '$' + (Math.round(v * 100) / 100).toLocaleString('en-US',
    { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
/* ═══════════ ФОРМАТ ЛИСТА: ОДНЕ ОГОЛОШЕННЯ — ОДИН РЯДОК ═══════════

   Узгоджено з людиною по кроках, на її ж числах за 2026-11-07:

     ⛔ 3 paused
     ━━━━━━━━━━━━━━━
     📋 "Click OR Lead KG" · from $4.00 · 🌍 KG
     🌐 4175 › 🏦 3 › 📣 MPlay_KG_10708-y3wz_07/11 001
     ⛔ KG_JS_633 — 💸$5.65 🖱0 📲0 ⚡CPC ∞ > $2.00

     🌐 4327 › 🏦 1 › 📣 …TR211003_1058595677211850_TJ
     ⛔ TJ_0iHVkg — 💸$19.53 🖱9 📲3 💰1 ⚡CPC $2.17 > $1.10

   Чому саме так:
     — лінія НАД кожним правилом, а одразу під назвою правила порожнього
       рядка немає: лінія ділить правила, порожній рядок — кабінети;
     — браузер ПЕРЕД кабінетом: кабінети звуться «1», «3», і шукають їх
       у профілі антидетекту, а не за назвою;
     — ліди й інстали під одним 📲 (див. convPick);
     — довгу кампанію ріжемо З ПОЧАТКУ: гео й ID стоять у кінці назви;
     — англійською: мета проєкту — увесь інтерфейс англійською.

   Без parse_mode, як і раніше: назви рясніють «_» і дужками, і
   розмітка Telegram на них відповідає 400. */

const TG_LINE = '━'.repeat(15);
const TG_CAMP_MAX = 30;

/* Значок на початку рядка — єдиний якір для ока. */
const tgMark = (h: Hit): string => h.dry ? '\u{1F441}' : h.ok ? '⛔' : '⚠';

/* Не-оголошення підписуємо: «⛔ Mostbet_KG_new» читається як одне
   оголошення, хоч це могла бути кампанія на сорок. */
const TG_WHAT: Record<string, string> = {
  ad: '', adset: 'adset: ', campaign: 'campaign: ' };

function tgCamp(name: string): string {
  const s = String(name || '').trim();
  return s.length > TG_CAMP_MAX ? '…' + s.slice(-(TG_CAMP_MAX - 1)) : s;
}

/* Числа рядка. 📲 — завжди, навіть нулем: саме «0» тут і є причиною
   більшості вимкнень. Реєстрації й депозити — лише коли не нуль. */
function tgCounts(h: Hit): string {
  const a = h.agg;
  const conv = h.conv === 'installs' ? a.installs : a.leads;
  return '\u{1F4B8}' + money(a.spend)
    + ' \u{1F5B1}' + a.linkClicks
    + ' \u{1F4F2}' + conv
    + (a.regs ? ' \u{1F4DD}' + a.regs : '')
    + (a.purchases ? ' \u{1F4B0}' + a.purchases : '');
}

/* «Після назви крео також ентер і внизу вже показники»: назва,
   під нею числа, під ними причина. В один рядок усе разом
   переносилось посередині чисел, і назву доводилось вишукувати. */
const tgOne = (h: Hit): string =>
  tgMark(h) + ' ' + (TG_WHAT[h.level] || '') + h.name + '\n' + tgCounts(h)
  + (h.why ? '\n⚡' + h.why : '')
  /* Помилка окремим рядком: це єдине, що означає «НЕ вимкнулось, гроші
     йдуть далі», і в кінці довгого рядка вона б загубилась. */
  + (h.error ? '\n⚠ ' + h.error : '');

/* 🌐 браузер › 🏦 кабінет › 📣 кампанія. Кампанію не пишемо, коли
   вимкнена сама кампанія: було б те саме ім'я двічі поспіль. */
function tgPath(h: Hit): string {
  const camp = h.level === 'campaign' ? '' : tgCamp(h.campaignName);
  return [h.browser ? '\u{1F310} ' + h.browser : '',
          /* ID, а не назва: назви тут «1», «3», а шукають кабінет за ID. */
          '\u{1F3E6} ' + (h.account || h.cabName || '?'),
          camp ? '\u{1F4E3} ' + camp : ''].filter(Boolean).join(' › ');
}

function tgScope(h: Hit): string {
  return ' · from ' + money(h.minSpend) + ' · \u{1F30D} '
    + (h.geos && h.geos.length ? h.geos.join('/') : 'any geo');
}

/* Групи в порядку появи, а не за алфавітом: як сталось, так і
   написано. */
function tgGroup<T>(list: T[], key: (x: T) => string): [string, T[]][] {
  const order: string[] = [];
  const by = new Map<string, T[]>();
  list.forEach(x => {
    const k = key(x);
    if (!by.has(k)) { by.set(k, []); order.push(k); }
    (by.get(k) as T[]).push(x);
  });
  return order.map(k => [k, by.get(k) as T[]]);
}

/* Правило → кабінет → кампанія. Шлях кампанії пишемо раз на свої
   оголошення; між кабінетами — порожній рядок. */
function tgBody(hits: Hit[]): string {
  return tgGroup(hits, h => h.ruleName).map(([rule, mine]) =>
    TG_LINE + '\n\u{1F4CB} "' + rule + '"' + tgScope(mine[0]) + '\n'
    + tgGroup(mine, h => h.account || '?').map(([_acc, rows]) =>
        tgGroup(rows, h => tgPath(h)).map(([path, list]) =>
          // Порожній рядок між креативами — кожен своїм блоком.
          path + '\n' + list.map(tgOne).join('\n\n')).join('\n\n')
      ).join('\n\n')
  ).join('\n');
}

function tgText(hits: Hit[]): string {
  const real = hits.filter(h => !h.dry && h.ok).length;
  const dry = hits.filter(h => h.dry).length;
  const failed = hits.filter(h => !h.dry && !h.ok).length;
  const head = [real ? '⛔ ' + real + ' paused' : '',
                dry ? '\u{1F441} ' + dry + ' report only' : '',
                failed ? '⚠ ' + failed + ' failed' : '']
    .filter(Boolean).join(' · ') + '\n';

  /* ЗВІДКИ ЧИСЛА — тільки коли вони НЕ свіжі. Дописувати «live data»
     щоразу означало б привчити не читати цей рядок. */
  const old = hits.filter(h => h.fromSnap).length;
  const note = old
    ? '⚠ ' + (old === hits.length
        ? 'Numbers from the last Sync now'
        : old + ' of them judged on the last Sync now')
      + ': Facebook did not return fresh ones.\n'
    : '';

  /* Підпис рахуємо В стелю, і відрізаємо ВЛУЧАННЯ, а не рядки: інакше
     лишився б заголовок без того, що під ним. */
  let keep = hits.slice(0, TG_MAX);
  const build = (list: Hit[]) => head + note + tgBody(list)
    + (hits.length > list.length ? '\n\n…and ' + (hits.length - list.length) + ' more' : '');
  while (keep.length > 1 && build(keep).length > TG_LIMIT) keep = keep.slice(0, -1);
  return build(keep);
}

async function tgPost(token: string, chat: string, text: string): Promise<string> {
  try {
    const res = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      // Без parse_mode: назви оголошень рясніють дужками й
      // підкресленнями, і розмітка Telegram на них відповідає 400.
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true, ...tgKeysFor(chat) })
    });
    if (res.ok) return 'sent';
    let why = 'HTTP ' + res.status;
    try { why = (await res.json()).description || why; } catch (_e) { /* хай буде код */ }
    return 'failed: ' + why;
  } catch (e) { return 'failed: ' + (e as Error).message; }
}

/* ═══════════ КАРТИНКА + КНОПКИ ═══════════

   «зображення мені подобаються давай інтегруємо, але чомусь в боті не
   прикріплюються кнопки до повідомлення, тільки нижнє меню є».

   Кнопки не прикріплювались, бо їх і не було: повідомлення несло
   reply_markup із НИЖНІМ меню, а в Telegram у повідомлення лише одна
   клавіатура — або нижня, або під ним. Тепер під сповіщенням inline-
   кнопки («↩ Turn back on», «↩ Back to $50», «Open FB LIVE»), а нижнє
   меню лишається, бо воно постійне (is_persistent) і вже стоїть у чаті.

   Картинку малює satori (дерево з card.ts → SVG) і resvg (SVG → PNG).
   Не вийшло намалювати (шрифти не скачались, бібліотека не стала) —
   шлемо текст, як і раніше, але вже з кнопками. Сповіщення не має
   пропасти через картинку. */

let cardLib: Promise<{ satori: (t: unknown, o: Json) => Promise<string>; Resvg: any; fonts: Json[] }> | null = null;
let cardErr = '';
const FONT_CDN = ['https://cdn.jsdelivr.net/npm/@fontsource/inter@5.0.18/files/',
                  'https://unpkg.com/@fontsource/inter@5.0.18/files/'];

async function fetchBin(urls: string[]): Promise<ArrayBuffer> {
  let last = '';
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (r.ok) return await r.arrayBuffer();
      last = u + ': HTTP ' + r.status;
    } catch (e) { last = u + ': ' + (e as Error).message; }
  }
  throw new Error(last || 'nothing to fetch');
}

function cardLoad() {
  if (!cardLib) cardLib = (async () => {
    const sat = await import('npm:satori@0.10.14');
    const rv = await import('npm:@resvg/resvg-wasm@2.6.2');
    await rv.initWasm(await fetchBin(['https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm',
                                      'https://cdn.jsdelivr.net/npm/@resvg/resvg-wasm@2.6.2/index_bg.wasm']));
    const fonts = await Promise.all(CARD_FONTS.map(async f => ({
      name: f.name, weight: f.weight, style: 'normal', data: await fetchBin(FONT_CDN.map(b => b + f.url)) })));
    return { satori: (sat as any).default || (sat as any).satori, Resvg: rv.Resvg, fonts };
  })();
  return cardLib;
}

async function cardPng(c: Card): Promise<Uint8Array | null> {
  try {
    const lib = await cardLoad();
    const svg = await lib.satori(cardTree(c), { width: CARD_W, fonts: lib.fonts });
    return new lib.Resvg(svg, { fitTo: { mode: 'width', value: CARD_W * 2 } }).render().asPng();
  } catch (e) {
    cardErr = (e as Error).message || 'render failed';
    cardLib = null;          // наступна спроба — з нуля
    return null;
  }
}

function when(): string {
  return new Date().toLocaleString('en-GB', { timeZone: 'Europe/Kyiv', weekday: 'short', day: 'numeric',
    month: 'short', hour: '2-digit', minute: '2-digit' }).replace(',', ' ·');
}

const LEVEL_WORD: Record<string, string> = { ad: 'Ads', adset: 'Ad sets', campaign: 'Campaigns' };

function stopCardOf(list: Hit[]): Card {
  const h0 = list[0];
  const SHOW = 6;
  return {
    kind: 'stop', dry: h0.dry, failed: list.filter(h => !h.dry && !h.ok).length,
    rule: h0.ruleName,
    sub: [LEVEL_WORD[h0.level] || h0.level, 'from ' + money(h0.minSpend),
          h0.geos && h0.geos.length ? h0.geos.join('/') : 'any geo'].join(' · '),
    rows: list.slice(0, SHOW).map(h => {
      const a = h.agg;
      const conv = h.conv === 'installs' ? a.installs : a.leads;
      const pills = String(h.why || '').split(' · ').filter(Boolean).map(t => ({ t, bad: true }));
      pills.push({ t: 'clicks ' + a.linkClicks, bad: false });
      pills.push({ t: (h.conv === 'installs' ? 'installs ' : 'leads ') + conv, bad: false });
      if (a.regs) pills.push({ t: 'regs ' + a.regs, bad: false });
      if (a.purchases) pills.push({ t: 'deps ' + a.purchases, bad: false });
      if (!h.dry && !h.ok && h.error) pills.unshift({ t: 'NOT STOPPED: ' + cardCut(h.error, 40), bad: true });
      return {
        name: (h.level !== 'ad' ? h.level + ': ' : '') + h.name,
        sub: [h.level === 'campaign' ? '' : h.campaignName, 'cab ' + (h.account || h.cabName),
              h.browser ? 'browser ' + h.browser : ''].filter(Boolean).join(' · '),
        spend: money(a.spend), pills };
    }),
    more: Math.max(0, list.length - SHOW), when: when() };
}

function cutLabel(h: Hit): string {
  return h.cutUnit === '$' ? '−' + money(Number(h.cutV)) : '−' + h.cutV + '%';
}

function cutCardOf(h: Hit, preview: boolean): Card {
  const a = h.agg;
  const conv = h.conv === 'installs' ? a.installs : a.leads;
  return {
    kind: 'cut', dry: h.dry || preview, rule: h.ruleName,
    sub: (h.holderLevel === 'adset' ? 'ad set ' : 'campaign ') + (h.holderName || h.holder || '') + ' · ' + h.account,
    label: cutLabel(h), from: money(Number(h.budFrom) / 100),
    to: h.budTo !== undefined ? money(Number(h.budTo) / 100) : '—',
    via: h.name, bad: String(h.why || '').split(' · ')[0] || '',
    k1: 'spent ' + money(a.spend) + ' · ' + conv + (h.conv === 'installs' ? ' installs' : ' leads'),
    k2: 'clicks ' + a.linkClicks, more: h.more || 0, error: h.error || '', when: when() };
}

function sumCardOf(stops: Hit[], cuts: Hit[]): Card {
  const groups = tgGroup(stops, h => h.ruleName);
  const cg = tgGroup(cuts, h => h.ruleName);
  const rows = [
    ...groups.map(([rule, l]) => ({ a: rule, b: l.length + (l[0].dry ? ' would stop' : ' stopped'),
      c: money(l.reduce((s, h) => s + h.agg.spend, 0)) })),
    ...cg.map(([rule, l]) => ({ a: rule, b: l.length + (l.length === 1 ? ' budget ' : ' budgets ') + cutLabel(l[0]),
      c: money(l.reduce((s, h) => s + Number(h.budFrom || 0), 0) / 100) + ' › '
         + money(l.reduce((s, h) => s + Number(h.budTo ?? h.budFrom ?? 0), 0) / 100) }))];
  const SHOW = 8;
  const t = when();
  return { kind: 'sum', title: 'Rules check · ' + t.slice(-5),
    sub: (groups.length + cg.length) + ' rule(s) fired',
    kpi: [{ v: String(stops.filter(h => !h.dry && h.ok).length), l: 'ADS STOPPED', c: '#f87171' },
          { v: String(cuts.filter(h => !h.dry && h.ok).length), l: 'BUDGETS CUT', c: '#fbbf24' },
          { v: money(stops.reduce((s, h) => s + h.agg.spend, 0)), l: 'SPENT BY STOPPED', c: '' }],
    rows: rows.slice(0, SHOW), more: Math.max(0, rows.length - SHOW), when: t };
}

/* Кнопка-дія. В callback_data влазить лише 64 байти, тож сама дія
   лежить у tg_actions, а в кнопці — її id. */
async function tgAction(base: string, hdr: Json, owner: string, kind: string, payload: Json): Promise<string> {
  try {
    const res = await fetch(base + '/rest/v1/tg_actions', {
      method: 'POST', headers: { ...hdr, Prefer: 'return=representation' },
      body: JSON.stringify({ created_by: owner, kind, payload })
    });
    if (!res.ok) return '';
    const j = await res.json();
    return String(j?.[0]?.id || '');
  } catch (_e) { return ''; }
}

function liveUrl(dash: string): string {
  const u = String(dash || Deno.env.get('DASH_URL') || '').trim();
  if (!/^https:\/\//.test(u)) return '';
  return u.replace(/#.*$/, '') + '#/cabinets';
}

function keysOf(act: { text: string; data: string } | null, dash: string): Json | null {
  const row: Json[] = [];
  if (act && act.data) row.push({ text: act.text, callback_data: act.data });
  const u = liveUrl(dash);
  if (u) row.push({ text: 'Open FB LIVE', url: u });
  return row.length ? { inline_keyboard: [row] } : null;
}

async function tgPhoto(token: string, chat: string, png: Uint8Array, caption: string,
                       keys: Json | null): Promise<string> {
  try {
    const fd = new FormData();
    fd.append('chat_id', chat);
    fd.append('caption', caption.slice(0, 1000));
    fd.append('photo', new Blob([png], { type: 'image/png' }), 'rules.png');
    if (keys) fd.append('reply_markup', JSON.stringify(keys));
    const res = await fetch('https://api.telegram.org/bot' + token + '/sendPhoto', { method: 'POST', body: fd });
    if (res.ok) return 'sent';
    let why = 'HTTP ' + res.status;
    try { why = (await res.json()).description || why; } catch (_e) { /* код */ }
    return 'failed: ' + why;
  } catch (e) { return 'failed: ' + (e as Error).message; }
}

async function tgPostKeys(token: string, chat: string, text: string, keys: Json | null): Promise<string> {
  try {
    const res = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true,
                             ...(keys ? { reply_markup: keys } : tgKeysFor(chat)) })
    });
    if (res.ok) return 'sent';
    let why = 'HTTP ' + res.status;
    try { why = (await res.json()).description || why; } catch (_e) { /* код */ }
    return 'failed: ' + why;
  } catch (e) { return 'failed: ' + (e as Error).message; }
}

/* Картинка, а не вийшло — текст. Кнопки в обох випадках. */
async function tgCard(token: string, chat: string, card: Card, caption: string, text: string,
                      keys: Json | null): Promise<string> {
  const png = await cardPng(card);
  if (png) {
    const r = await tgPhoto(token, chat, png, caption, keys);
    if (r === 'sent') return r;
  }
  return tgPostKeys(token, chat, text, keys);
}

function cutText(h: Hit): string {
  return (h.dry ? '\u{1F441} would cut ' : h.ok ? '\u{1F4C9} budget cut ' : '⚠ cut failed ')
    + cutLabel(h) + ': ' + money(Number(h.budFrom) / 100) + ' → '
    + (h.budTo !== undefined ? money(Number(h.budTo) / 100) : '—') + '\n'
    + (h.holderLevel === 'adset' ? 'ad set ' : 'campaign ') + (h.holderName || '') + ' · \u{1F3E6} ' + h.account + '\n'
    + 'because of ' + h.name + (h.why ? ': ' + h.why : '')
    + (h.more ? '\n+' + h.more + ' more bad ad(s) under the same budget' : '')
    + (h.error ? '\n⚠ ' + h.error : '');
}

const CARDS_MAX = 4;

/* Пишемо кожному про його ж кабінети. Розкладу байдуже, хто натиснув —
   у нього власника немає взагалі, тож єдиний правильний адресат той,
   кому належить токен, із якого прийшов кабінет. */
async function tgSend(base: string, hdr: Json, hits: Hit[], cuts: Hit[] = []): Promise<string> {
  if (!hits.length && !cuts.length) return 'nothing to report';
  const token = Deno.env.get('TG_BOT_TOKEN') || '';
  if (!token) return 'not configured';

  const byOwner = new Map<string, { stops: Hit[]; cuts: Hit[] }>();
  const slot = (o: string) => { let v = byOwner.get(o); if (!v) { v = { stops: [], cuts: [] }; byOwner.set(o, v); } return v; };
  hits.forEach(h => { if (h.owner) slot(h.owner).stops.push(h); });
  cuts.forEach(h => { if (h.owner) slot(h.owner).cuts.push(h); });
  if (!byOwner.size) return 'nobody to notify';

  let links: Json[] = [];
  try { links = await pgGet(base, hdr, 'tg_links?select=user_id,chat_id,dash_url&chat_id=not.is.null'); }
  catch (_e) {
    try { links = await pgGet(base, hdr, 'tg_links?select=user_id,chat_id&chat_id=not.is.null'); }
    catch (_e2) { return 'no links table'; }
  }
  const chats = new Map(links.map(l => [String(l.user_id), l]));

  let sent = 0, unlinked = 0;
  const fails: string[] = [];
  const done = (r: string) => { if (r === 'sent') sent++; else fails.push(r); };
  for (const [who, v] of byOwner) {
    const link = chats.get(who);
    if (!link) { unlinked++; continue; }
    const chat = String(link.chat_id), dash = String(link.dash_url || '');
    const groups = tgGroup(v.stops, h => h.ruleName + '|' + (h.dry ? 'd' : 'r'));
    const onItems = (list: Hit[]) => list.filter(h => !h.dry && h.ok && h.tokenId)
      .map(h => ({ id: h.id, level: h.level, account: h.account, token_id: h.tokenId }));

    if (groups.length + v.cuts.length > CARDS_MAX) {
      const items = onItems(v.stops);
      const id = items.length ? await tgAction(base, hdr, who, 'on', { items }) : '';
      const card = sumCardOf(v.stops, v.cuts);
      const cap = 'Rules: ⛔ ' + v.stops.filter(h => !h.dry && h.ok).length + ' stopped · \u{1F4C9} '
        + v.cuts.filter(h => !h.dry && h.ok).length + ' budgets cut';
      done(await tgCard(token, chat, card, cap, tgText(v.stops) + (v.cuts.length ? '\n\n' + v.cuts.map(cutText).join('\n\n') : ''),
        keysOf(id ? { text: '↩ Turn all ' + items.length + ' back on', data: 'r:on:' + id } : null, dash)));
      continue;
    }
    for (const [, list] of groups) {
      const items = onItems(list);
      const id = items.length ? await tgAction(base, hdr, who, 'on', { items }) : '';
      const h0 = list[0];
      const okN = list.filter(h => !h.dry && h.ok).length, bad = list.filter(h => !h.dry && !h.ok).length;
      const cap = (h0.dry ? '\u{1F441} ' + h0.ruleName + ' — would stop ' + list.length + ' (report only)'
                          : '⛔ ' + h0.ruleName + ' — ' + okN + ' stopped' + (bad ? ', ⚠ ' + bad + ' failed' : ''))
        + (h0.geos && h0.geos.length ? ' · ' + h0.geos.join('/') : '');
      done(await tgCard(token, chat, stopCardOf(list), cap, tgText(list),
        keysOf(id ? { text: items.length === 1 ? '↩ Turn back on' : '↩ Turn ' + items.length + ' back on',
                      data: 'r:on:' + id } : null, dash)));
    }
    for (const h of v.cuts) {
      let act: { text: string; data: string } | null = null;
      if (!h.dry && h.ok && h.tokenId && h.holder) {
        const id = await tgAction(base, hdr, who, 'budget', { token_id: h.tokenId, holder: h.holder,
          level: h.holderLevel, name: h.holderName, account: h.account, was: h.budFrom, set_to: h.budTo });
        if (id) act = { text: '↩ Back to ' + money(Number(h.budFrom) / 100), data: 'r:bud:' + id };
      }
      const cap = cutText(h).split('\n')[0] + ' · ' + (h.holderName || '');
      done(await tgCard(token, chat, cutCardOf(h, false), cap, cutText(h), keysOf(act, dash)));
    }
  }
  return sent + ' sent'
    + (unlinked ? ', ' + unlinked + ' not linked' : '')
    + (fails.length ? ', ' + fails.length + ' failed (' + fails[0] + ')' : '')
    + (cardErr ? ', pictures failed (' + cardErr + ') — sent as text' : '');
}

/* ПРО МЕРТВИЙ КАБІНЕТ — ОКРЕМИМ ПОВІДОМЛЕННЯМ, А НЕ РЯДКОМ У ЗВІТІ
   ПРО ВИМКНЕНЕ. Це не те, що зробили правила; це те, через що вони
   нічого не зроблять, і дія від людини потрібна інша.

   Шлемо це саме звідси, і це не дублює fb-sync. Вона порівнює те, що
   приїхало з Facebook, із тим, що лежить у базі, — а ми щойно
   переписали базу. Для неї зміни вже не буде, тож без цього
   повідомлення не прийшло б жодного. */
async function tgDead(base: string, hdr: Json,
                      deaths: { owner: string; account: string; name: string;
                                word: string; reason: string }[]): Promise<string> {
  if (!deaths.length) return 'nothing to report';
  const token = Deno.env.get('TG_BOT_TOKEN') || '';
  if (!token) return 'not configured';

  const byOwner = new Map<string, typeof deaths>();
  deaths.forEach(d => {
    if (!d.owner) return;
    const list = byOwner.get(d.owner);
    if (list) list.push(d); else byOwner.set(d.owner, [d]);
  });
  if (!byOwner.size) return 'nobody to notify';

  let links: Json[] = [];
  try { links = await pgGet(base, hdr, 'tg_links?select=user_id,chat_id&chat_id=not.is.null'); }
  catch (_e) { return 'no links table'; }
  const chats = new Map(links.map(l => [String(l.user_id), String(l.chat_id)]));

  let sent = 0;
  for (const [who, list] of byOwner) {
    const chat = chats.get(who);
    if (!chat) continue;
    const text = '⛔ ' + list.length + ' cabinet(s) stopped answering\n\n'
      + list.map(d => '• ' + d.name + ' — ' + d.word
          + (d.reason ? ' (' + d.reason + ')' : '')).join('\n')
      + '\n\nRules skipped them and will not ask again until they are back.';
    if (await tgPost(token, chat, text) === 'sent') sent++;
  }
  return sent + ' sent';
}

/* ═══════════ ФУЛ СТОП: РІШЕННЯ, ДІЯ, ЖУРНАЛ, TELEGRAM ═══════════ */

const FS_DRY_EVERY_MS = 24 * 3600_000;

async function fullStop(base: string, hdr: Json, pool: Map<string, FsPool>, hits: Hit[],
                        deadAccs: string[], forceDry: boolean, notWalked: number,
                        problems: string[]): Promise<Json[]> {
  const out: Json[] = [];
  if (!pool.size) return out;
  const dead = new Set(deadAccs);
  const tgToken = Deno.env.get('TG_BOT_TOKEN') || '';
  let chats = new Map<string, string>();
  if (tgToken && !forceDry) {
    try {
      const links = await pgGet(base, hdr, 'tg_links?select=user_id,chat_id&chat_id=not.is.null');
      chats = new Map(links.map(l => [String(l.user_id), String(l.chat_id)]));
    } catch (_e) { /* без зв'язки з Telegram — дія все одно відбудеться */ }
  }
  const already = new Set(hits.filter(h => !h.dry && h.ok).flatMap(h => [h.id]));

  for (const p of pool.values()) {
    const r = p.rule, f = r.fs as FullStop;
    const camps = [...p.camps.values()].filter(c => !dead.has(c.account));
    if (camps.length < f.min) continue;
    const bad = camps.filter(c => fsBad(r, c.agg));
    const pct = Math.round(bad.length * 1000 / camps.length) / 10;
    if (pct < f.pct) continue;

    const tot = aggZero();
    camps.forEach(c => addAgg(tot, c.agg));
    const owner = p.ads[0]?.owner || r.owner;
    const team = p.ads[0]?.team || '';
    const dry = forceDry || r.dry;
    const ads = p.ads.filter(x => !dead.has(x.account));
    const cabs = new Set(ads.map(x => x.account));

    /* Звітне — не частіше раза на добу на креатив. Дивимось у журнал:
       окремої таблиці під це не треба. */
    if (dry && !forceDry) {
      try {
        const since = new Date(Date.now() - FS_DRY_EVERY_MS).toISOString();
        const prior = await pgGet(base, hdr, 'fb_rule_log?select=id&level=eq.fullstop&dry=eq.true'
          + '&rule_id=eq.' + encodeURIComponent(r.id) + '&entity_id=eq.' + encodeURIComponent(p.cr)
          + '&at=gte.' + encodeURIComponent(since) + '&limit=1');
        if (prior.length) continue;
      } catch (_e) { /* немає журналу — краще написати двічі, ніж жодного */ }
    }

    const why = 'full stop: ' + bad.length + ' of ' + camps.length + ' campaigns bad (' + pct
      + '%) ≥ ' + f.pct + '% · ' + whyHit(r, tot);
    const mk = (x: FsAd, level: string, id: string, name: string, agg: Agg): Hit => ({
      rule: r.id, ruleName: r.name, level, id, name, account: x.account,
      campaignName: x.e.campaignName, campaign: x.e.campaign, owner: x.owner, team: x.team,
      agg, dry, ok: false, error: '', acted: false, preview: forceDry, fromSnap: false,
      why, minSpend: 0, geos: r.geo.slice(), geoIn: '', cabName: x.cabName, browser: x.browser,
      conv: convPick(r, agg) });

    const mine: { h: Hit; token: string }[] = [];
    if (f.what === 'campaigns') {
      const seenC = new Set<string>();
      ads.forEach(x => {
        const cid = x.e.campaign;
        if (!cid || seenC.has(cid) || already.has(cid)) return;
        seenC.add(cid);
        const c = p.camps.get(x.account + '|' + cid);
        mine.push({ h: mk(x, 'campaign', cid, x.e.campaignName || cid, c ? c.agg : x.e.agg), token: x.token });
      });
    } else {
      ads.forEach(x => {
        if (already.has(x.e.id) || already.has(x.e.campaign) || already.has(x.e.adset)) return;
        mine.push({ h: mk(x, 'ad', x.e.id, x.e.name, x.e.agg), token: x.token });
      });
    }

    if (!dry) {
      const byTok = new Map<string, Hit[]>();
      mine.forEach(m => { const l = byTok.get(m.token); if (l) l.push(m.h); else byTok.set(m.token, [m.h]); });
      for (const [tok, list] of byTok) {
        await pauseAll(tok, list);
        const err = await markPaused(base, hdr, list);
        if (err) problems.push('full stop ' + p.cr + ': ' + err);
      }
      mine.forEach(m => already.add(m.h.id));
      const logErr = await logHits(base, hdr, mine.map(m => m.h));
      if (logErr) problems.push('full stop log: ' + logErr);
    }
    const okN = mine.filter(m => m.h.ok).length;
    const fails = mine.filter(m => !dry && !m.h.ok);

    // Рядок про саме рішення — і для звіту, і для «раз на добу».
    if (!forceDry) {
      try {
        await fetch(base + '/rest/v1/fb_rule_log', {
          method: 'POST', headers: { ...hdr, Prefer: 'return=minimal' },
          body: JSON.stringify([{ created_by: owner, team_name: team || null,
            rule_id: r.id, rule_name: r.name, level: 'fullstop',
            entity_id: p.cr, entity_name: p.name, account_id: null,
            metrics: { ...tot, bad: bad.length, campaigns: camps.length, pct, limit: f.pct,
                       cabinets: cabs.size, targets: mine.length, stopped: okN, what: f.what },
            dry, ok: dry || !fails.length, error: fails.length ? fails[0].h.error : null }])
        });
      } catch (_e) { /* журнал не привід валити прогін */ }
    }

    const conv = convPick(r, tot);
    const what = f.what === 'campaigns' ? 'campaigns' : 'ads';
    const text = (dry ? '\u{1F9EA} FULL STOP (report only) · ' : '⛔ FULL STOP · ') + p.name + '\n'
      + '\u{1F4CB} "' + r.name + '"' + (r.geo.length ? ' · \u{1F30D} ' + r.geo.join('/') : '') + '\n'
      + 'Bad ' + bad.length + ' of ' + camps.length + ' campaigns (' + pct + '%) ≥ ' + f.pct + '%\n'
      + '\u{1F4B8}' + money(tot.spend) + ' \u{1F5B1}' + tot.linkClicks
      + ' \u{1F4F2}' + (conv === 'installs' ? tot.installs : tot.leads)
      + (tot.regs ? ' \u{1F4DD}' + tot.regs : '') + (tot.purchases ? ' \u{1F4B0}' + tot.purchases : '') + '\n'
      + '⚡' + whyHit(r, tot) + '\n'
      + (dry ? 'Would stop ' + mine.length + ' ' + what + ' in ' + cabs.size + ' cabinet(s)'
             : 'Stopped ' + okN + ' of ' + mine.length + ' ' + what + ' in ' + cabs.size + ' cabinet(s)')
      + (fails.length ? '\n⚠ ' + fails.length + ' failed: ' + fails[0].h.error : '')
      + (notWalked ? '\n⚠ ' + notWalked + ' token(s) were not reached this run — counted what was seen' : '')
      + (dry ? '' : '\nTurning it back on is by hand only.');

    let tg = forceDry ? 'preview — not sent' : 'not linked';
    const chat = chats.get(owner);
    if (!forceDry && chat && tgToken) tg = await tgPost(tgToken, chat, text);
    out.push({ rule: r.name, creative: p.name, bad: bad.length, campaigns: camps.length, pct,
               dry, targets: mine.length, stopped: okN, failed: fails.length, telegram: tg });
  }
  return out;
}

/* ═══════════ ВХІД ═══════════ */

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const base = Deno.env.get('SUPABASE_URL') || '';
  const svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
  if (!base || !svc) return reply({ error: 'function is not configured' }, 500);
  const hdr: Json = { apikey: svc, Authorization: 'Bearer ' + svc, 'content-type': 'application/json' };

  let cron = false, owner = '';
  const cronKey = req.headers.get('x-cron-key') || '';
  if (cronKey) {
    /* Власний секрет, не спільний із fb-sync. Немає — розкладу тут
       немає взагалі: функція, яка вимикає рекламу, не мусить бути
       досяжною «за замовчуванням». */
    const want = Deno.env.get('RULES_CRON_SECRET') || '';
    if (!want) return reply({ error: 'scheduled run is not configured: set RULES_CRON_SECRET' }, 400);
    if (!sameSecret(cronKey, want)) return reply({ error: 'bad cron key' }, 401);
    cron = true;
  } else {
    const auth = req.headers.get('Authorization') || '';
    if (!auth) return reply({ error: 'no authorization header' }, 401);
    owner = await whoAmI(base, anon, auth);
    if (!owner) return reply({ error: 'could not verify who is calling' }, 401);
  }

  // dry:true з дашборда — «покажи, що було б», незалежно від правил.
  let forceDry = false, onlyRule = '';
  try {
    const body = await req.json();
    forceDry = body?.dry === true;
    onlyRule = String(body?.rule_id || '');
  } catch (_e) { /* тіла може не бути */ }

  const { rules, leads, orphan, skip } = await loadRules(base, hdr, owner);
  /* Що людина ПОВЕРНУЛА кнопкою під повідомленням за останню добу:
     оголошення, увімкнені назад, і бюджети, повернуті назад. Правило
     їх добу не чіпає — інакше кнопка працювала б рівно до наступного
     прогону через 15 хвилин. */
  const spare = new Set<string>();
  try {
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const done = await pgGet(base, hdr, 'tg_actions?select=kind,payload&done_at=gte.' + encodeURIComponent(since));
    done.forEach(d => {
      if (d.kind === 'on') (d.payload?.items || []).forEach((x: Json) => spare.add(String(x.id)));
      if (d.kind === 'budget' && d.payload?.holder) spare.add(String(d.payload.holder));
    });
  } catch (_e) { /* немає таблиці — кнопок теж немає */ }
  let skippedCabs = 0;
  const maxAge = await snapLimit(base, hdr);
  const use = onlyRule ? rules.filter(r => r.id === onlyRule) : rules;
  if (!use.length) return reply({ fn: FN_VERSION, cron, rules: 0, note: 'no rules switched on' });

  let q = 'fb_tokens?select=id,label,token,created_by,team_name,status&order=id.asc';
  if (owner) q += '&created_by=eq.' + encodeURIComponent(owner);
  let tokens: Json[];
  try { tokens = await pgGet(base, hdr, q); }
  catch (e) { return reply({ error: (e as Error).message }, 500); }
  if (!tokens.length) return reply({ fn: FN_VERSION, cron, rules: use.length, note: 'no tokens' });

  const deadline = Date.now() + DEADLINE_MS;
  // Номери браузерів для листа — один запит на прогін.
  const browsers = await browserMap(base, hdr);
  const problems: string[] = [];
  const hits: Hit[] = [];
  // Правила «Cut the budget» — окремо: їх не вимикають, не рахують у
  // серію й не пускають у full stop.
  const cuts: Hit[] = [];
  // Full stop: креатив → кампанії й оголошення по всіх кабінетах.
  const fsPool = new Map<string, FsPool>();
  let scanned = 0, cabinets = 0, stale = 0;
  /* Скільки кабінетів судили по живих числах, і по яких довелось
     повернутись до знімка. Друге — не дрібниця у звіті: саме воно
     відповідає на «чому правило вимкнуло те, що я вже виправив». */
  let live = 0;
  const fellBack = new Set<string>();
  /* Кабінети, які виявились мертвими просто під час прогону. Окремо
     від fellBack: там «не змогли спитати», тут «спитали й дізнались». */
  let dead = 0;
  const deaths: { owner: string; account: string; name: string;
                  word: string; reason: string }[] = [];
  /* Слід про прогін — по власниках правил. Див. logRun. */
  const seen = new Map<string, RunSeen>();

  /* Правило чіпає ТІЛЬКИ кабінети свого автора. Токен — це і є
     власник: кабінети приходять під ним, і вимикати їх однаково можна
     лише ним. Токен без автора не збігається ні з чиїми правилами, і
     це теж треба сказати, а не тихо його обійти. */
  if (orphan) problems.push(orphan + ' rule(s) have no owner and were skipped'
    + ' — fill created_by in team_settings (step 3 of SECURITY_BUYERS.sql)');

  /* ЧЕРГА З ФІКСОВАНИМ ПОЧАТКОМ ГОЛОДУЄ З ХВОСТА.

     Токени йдуть id.asc, а прогін має дедлайн 110 секунд. Поки все
     встигає — байдуже. Щойно перестає (а один запит у Graph на
     кабінет × сотня кабінетів у дедлайн не влазить), обривається
     ЗАВЖДИ ОДИН І ТОЙ САМИЙ хвіст: наступний прогін починає з того
     самого початку й доходить рівно доти ж.

     Тобто частина кабінетів не перевірялась НІКОЛИ, і зовні це
     виглядало рівно як «правило спізнилось»: оголошення крутиться,
     спенд росте, повідомлення немає.

     Зсуваємо початок на один токен кожні чверть години. Коли все
     встигає, це нічого не міняє; коли ні — за кілька прогонів черга
     обходить усіх. Без нового стовпця й без пам'яті між прогонами:
     час тут і є лічильником. */
  const slot = Math.floor(Date.now() / (15 * 60_000));
  const from = tokens.length ? slot % tokens.length : 0;
  const queue = tokens.slice(from).concat(tokens.slice(0, from));
  /* Кого встигли. Різниця зі списком — це ті, кого цей прогін не
     бачив, і мовчати про неї не можна: саме вона й означає, що
     правила десь не спрацювали вчасно. */
  const walked = new Set<number>();

  for (const t of queue) {
    if (Date.now() > deadline) { problems.push('ran out of time'); break; }
    walked.add(Number(t.id));
    const tokenOwner = String(t.created_by || '');
    if (!tokenOwner) {
      problems.push(t.label + ': the token has no owner, so no rule applies to it');
      continue;
    }
    const ours = rulesFor(use, tokenOwner);
    if (!ours.length) continue;
    /* Рахуємо по ВЛАСНИКОВІ правил: журнал і сторінка дивляться саме
       на created_by, і чужий прогін у своєму журналі нікому не
       потрібен. */
    const seenOf = (team: string): RunSeen => {
      let v = seen.get(tokenOwner);
      if (!v) { v = { team, cabs: 0, ads: 0, stale: 0, live: 0, fell: 0, dead: 0,
                      paused: 0, would: 0,
                      rules: ours.length }; seen.set(tokenOwner, v); }
      if (!v.team && team) v.team = team;
      return v;
    };
    // Кабінети цього токена беремо з нашої ж таблиці: список парку там
    // уже є, і питати його в Facebook удруге немає потреби. Зниклі
    // (missing_since) пропускаємо — там нічого не крутиться.
    let accs: Json[] = [];
    try {
      accs = await pgGet(base, hdr, 'fb_accounts?select=account_id,name,status,team_name'
        + '&token_id=eq.' + Number(t.id) + '&missing_since=is.null');
    } catch (e) { problems.push(t.label + ': ' + (e as Error).message); continue; }

    for (const a of accs) {
      if (Date.now() > deadline) { problems.push('ran out of time'); break; }
      const account = String(a.account_id || '');
      // Не лише active: grace і unsettled теж під наглядом. Див. CAB_WATCH.
      if (!account || !cabWatched(String(a.status || ''))) continue;
      // «Never check» власника токена: такий кабінет жодне правило не чіпає.
      if (skip.get(tokenOwner)?.has(account)) { skippedCabs++; continue; }
      // Бойові першими — інакше звітне правило затуляє їх. Див. ruleOrder.
      /* СВОЄ ПРАВИЛО КАБІНЕТА ПЕРЕБИВАЄ ЗАГАЛЬНЕ — як правило під креатив.
         «зроби так само як під креатив»: якщо в кабінета є своє бойове
         правило (вибрано саме цей кабінет), загальні правила (усі
         кабінети) його не чіпають. Загальні правила ПІД КРЕАТИВ лишаються:
         креатив перебиває все. Звітне (dry) своє правило загальне не
         глушить — інакше кабінет на час тесту лишився б без нагляду. */
      const cabOwn = ours.some(r => r.cabs.length && r.cabs.includes(account) && !r.dry);
      const mine = ruleOrder(ours.filter(r => r.cabs.length ? r.cabs.includes(account)
        : (!cabOwn || (r.crs || []).length > 0)));
      if (!mine.length) continue;
      cabinets++;
      const mySeen = seenOf(String(a.team_name || t.team_name || ''));
      mySeen.cabs++;

      /* СПЕРШУ FACEBOOK. Запит вузький і рівно по цьому кабінету: ті,
         де немає ввімкненого правила, відсіялись вище й у Facebook не
         йдуть узагалі. */
      let ads: Ent[] | null = null;
      try {
        ads = await liveOf(String(t.token), account, leads, m => problems.push(m));
        mySeen.live++;
        live++;
        /* ВИХІД ІЗ GRACE/UNSETTLED — БЕЗ SYNC NOW. У базі кабінет не
           active, а Facebook щойно віддав числа: питаємо стан і, якщо
           він змінився, пишемо. Один зайвий запит — лише для таких
           кабінетів, а не для всього парку. */
        const was = String(a.status || '');
        if (was !== 'active') {
          const st = await cabState(String(t.token), account);
          if (st && st.word !== was) await markDead(base, hdr, tokenOwner, account, st);
        }
      } catch (e) {
        /* СПЕРШУ З'ЯСОВУЄМО, ЧИ КАБІНЕТ УЗАГАЛІ ЖИВИЙ.

           Забанений кабінет і хвилинний збій Graph відмовляють
           однаково, а робити з ними треба протилежне: у першому
           випадку знімок — це цифри з минулого життя, і судити по них
           означає вимикати в кабінеті, де вже нічого не крутиться. */
        const st = await cabState(String(t.token), account);
        /* Мертвий — лише той, за ким більше не стежимо. Grace/unsettled
           записуємо (щоб база знала правду) і йдемо далі, як на
           звичайному збої зв'язку — на знімок. */
        if (st && cabWatched(st.word) && st.word !== String(a.status || ''))
          await markDead(base, hdr, tokenOwner, account, st);
        if (st && !cabWatched(st.word)) {
          dead++;
          mySeen.dead++;
          /* Пишемо стан одразу — щоб наступний прогін цього кабінета
             вже не брав, і щоб дашборд не показував зелений кружечок
             на тому, чого немає. */
          await markDead(base, hdr, tokenOwner, account, st);
          /* Сповіщення шлемо САМІ, і це не дублювання. fb-sync
             порівнює те, що приїхало з Facebook, із тим, що лежить у
             базі; ми щойно переписали базу, тож для неї зміни вже не
             буде — і повідомлення, на яке людина розраховує, не
             прийшло б узагалі. */
          deaths.push({ owner: tokenOwner, account,
                        name: String(a.name || account),
                        word: st.word, reason: st.reason });
          problems.push(account + ': ' + st.word
            + (st.reason ? ' (' + st.reason + ')' : '')
            + ' — skipped, and the cabinet is marked so the next run does not ask again');
          continue;
        }
        /* Відмова Facebook — не привід осліпнути: знімок із його
           перевіркою на вік кращий за ніщо. Але судити по ньому
           МОВЧКИ не можна — інакше «правила вимкнули по свіжому» і
           «правила вимкнули по годинному» виглядають однаково. */
        fellBack.add(account);
        mySeen.fell++;
        problems.push(account + ': Facebook did not give the numbers ('
          + (e as Error).message + ') — judging by the last snapshot instead');
      }

      /* ЗАПАСНИЙ АЕРОДРОМ — знімок, який пише fb-sync. */
      if (!ads) {
        try {
          const snap = await snapOf(base, hdr, account, leads);
          if (snapTooOld(snap.age, maxAge)) {
            /* Не діємо й кажемо чому. Мовчання тут було б найгіршим:
               виглядало б як «правила не працюють», а шукали б причину
               в правилах, а не в даних. */
            stale++;
            mySeen.stale++;
            problems.push(account + ': the snapshot is '
              + (snap.age === Infinity ? 'missing' : Math.round(snap.age / 60000) + ' min old')
              + ', older than the ' + Math.round(maxAge / 60000) + ' min allowed'
              + ' — press Sync now on Cabinets');
            continue;
          }
          ads = snap.ents;
        } catch (e) {
          const msg = (e as Error).message;
          problems.push(account + ': ' + (/fb_ad_today|does not exist|42P01/i.test(msg)
            ? 'no snapshot table yet — run FB_RULES.sql' : msg));
          continue;
        }
      }
      scanned += ads.length;
      mySeen.ads += ads.length;

      /* Цифри кампаній/адсетів — по одному запиту на рівень, і лише коли
         числа живі. На знімку (Facebook уже відмовив) лишається стара
         сума з оголошень: гірше, ніж треба, але краще, ніж осліпнути. */
      const byLevel = new Map<string, Ent[]>();
      const entsAt = async (level: string): Promise<Ent[]> => {
        if (level === 'ad') return ads as Ent[];
        if (byLevel.has(level)) return byLevel.get(level) as Ent[];
        let got: Ent[];
        if (fellBack.has(account)) got = atLevel(ads as Ent[], level);
        else {
          try {
            got = await levelOf(String(t.token), account, level as 'adset' | 'campaign',
                                leads, m => problems.push(m));
          } catch (e) {
            problems.push(account + ': ' + level + ' numbers refused ('
              + (e as Error).message + ') — summed from active ads instead');
            got = atLevel(ads as Ent[], level);
          }
        }
        byLevel.set(level, got);
        return got;
      };

      /* Фільтр за назвою дивиться і на БАТЬКІВ. Гео в цих назвах і
         живе: оголошення зветься KG_3166698, а кампанія —
         MPlayC_KG_10708. Поки дивились лише на власну назву, «тільки
         KG» на рівні оголошення не спрацьовувало там, де гео стоїть у
         кампанії, — тобто майже скрізь. */
      const scopeOk = (r: Rule, e: Ent) => {
        const names = [e.name, e.adsetName, e.campaignName];
        if (r.nameHas && !names.some(n => String(n || '').toLowerCase().includes(r.nameHas)))
          return false;
        return !r.geo.length || geoHit(r.geo, names);
      };
      // Активні оголошення під адсетом чи кампанією — по них і
      // видно, які креативи там крутяться.
      const adsUnder = (level: string, e: Ent): Ent[] => level === 'ad' ? [e]
        : (ads as Ent[]).filter(a => (level === 'adset' ? a.adset : a.campaign) === e.id);
      // Правила під креатив, що діють у цьому кабінеті.
      const own = mine.filter(x => (x.crs || []).length);
      const coveredByOwn = (a: Ent) => own.some(o => scopeOk(o, a) && crHit(o.crs, a.name));

      for (const r of mine) {
        const crs = r.crs || [];
        const ents = (await entsAt(r.level)).filter(e => {
          if (!scopeOk(r, e)) return false;
          const under = adsUnder(r.level, e);
          /* Своє правило — лише те, де крутиться його креатив. На рівні
             адсету чи кампанії це ті, під якими є його оголошення. */
          if (crs.length) return under.some(a => crHit(crs, a.name));
          /* Загальне — пропускає все, що стереже власне правило. Адсет
             чи кампанію теж: вимкнувши їх, загальне правило вимкнуло б
             і захищений креатив під ними. */
          return !own.length || !under.some(coveredByOwn);
        });
        ents.forEach(e => {
          if (!ruleHits(r, e.agg)) return;
          if (spare.has(e.id)) return;
          /* Та сама сутність могла підпасти під два правила — вимикати
             її двічі немає сенсу, лишаємо перше влучання. Перевіряємо і
             батьків: вимкнена кампанія глушить усе під собою, тож окремо
             гасити її оголошення — марні запити й зайві рядки в журналі. */
          if (hits.some(h => h.id === e.id || h.id === e.adset || h.id === e.campaign)) return;
          if (r.act === 'cut' && cuts.some(h => h.id === e.id)) return;
          /* Де саме збіглось гео — рахуємо тут, поки під рукою всі три
             назви. У листі їх уже немає, а питання «чому TJ під
             правилом BR» виникає саме там. */
          const gw = r.geo.length ? geoWhy(r.geo, [
            { what: 'оголошення', name: String(e.name || '') },
            { what: 'адсет',      name: String(e.adsetName || '') },
            { what: 'кампанія',   name: String(e.campaignName || '') }]) : null;
          (r.act === 'cut' ? cuts : hits).push({ rule: r.id, ruleName: r.name, level: r.level, id: e.id,
                      act: r.act, adset: r.level === 'adset' ? e.id : e.adset, tokenId: Number(t.id),
                      cutV: r.cut?.v, cutUnit: r.cut?.unit,
                      name: e.name, account, campaignName: e.campaignName,
                      campaign: e.campaign,
                      owner: String(t.created_by || ''), team: String(a.team_name || t.team_name || ''),
                      agg: e.agg, dry: forceDry || r.dry, ok: false, error: '', acted: false,
                      preview: forceDry, fromSnap: fellBack.has(account),
                      why: whyHit(r, e.agg),
                      /* Поріг, НИЖЧЕ ЯКОГО правило не дивиться взагалі.
                         Саме він відповідає на «чому аж $10.09»: до
                         десяти доларів правило не мало права діяти, а
                         перший прогін після перетину й вимкнув. Без
                         цього числа в листі питання виникає щоразу. */
                      minSpend: r.minSpend,
                      geos: r.geo.slice(),
                      geoIn: gw ? gw.code + ' \u2190 ' + gw.what + ' «' + gw.name + '»' : '',
                      cabName: String(a.name || ''),
                      browser: browserOf(browsers, tokenOwner, account, String(t.label || '')),
                      conv: convPick(r, e.agg) });
        });
      }

      /* FULL STOP — лише збираємо; рішення після всіх кабінетів. Ті самі
         фільтри, що й у самого правила (гео, назва, креативи, «своє
         правило перебиває загальне»), тільки без порога спенду. */
      for (const r of mine) {
        if (!r.fs) continue;
        const crs = r.crs || [];
        (ads as Ent[]).forEach(e => {
          if (!scopeOk(r, e)) return;
          if (crs.length ? !crHit(crs, e.name) : (own.length && coveredByOwn(e))) return;
          const cr = crKey(e.name);
          if (!cr) return;
          const k = r.id + '|' + cr;
          let p = fsPool.get(k);
          if (!p) { p = { rule: r, cr, name: e.name, camps: new Map(), ads: [] }; fsPool.set(k, p); }
          const ck = account + '|' + (e.campaign || e.id);
          let c = p.camps.get(ck);
          if (!c) { c = { agg: aggZero(), account, campaign: e.campaign, campaignName: e.campaignName };
                    p.camps.set(ck, c); }
          addAgg(c.agg, e.agg);
          p.ads.push({ e, account, token: String(t.token), owner: tokenOwner,
                       team: String(a.team_name || t.team_name || ''), cabName: String(a.name || ''),
                       browser: browserOf(browsers, tokenOwner, account, String(t.label || '')) });
        });
      }

      /* СЕРІЯ. Див. seriesCamps: три оголошення кампанії погашено без
         результату — гасимо кампанію, якщо й вона сама підпадає під те
         саме правило. */
      if (!forceDry && !fellBack.has(account)) {
        const fresh = hits.filter(h => h.account === account && h.level === 'ad'
          && !h.dry && h.campaign && noResult(h.agg));
        if (fresh.length) {
          try {
            const due = seriesCamps(fresh, await seriesPrior(base, hdr, tokenOwner, account));
            if (due.size) {
              const camps = await entsAt('campaign');
              due.forEach((sr, cid) => {
                const c = camps.find(x => x.id === cid);
                const r = mine.find(x => x.id === sr.hit.rule);
                if (!c || !r || !ruleHits(r, c.agg)) return;
                if (hits.some(h => h.id === cid)) return;
                hits.push({ ...sr.hit, level: 'campaign', id: cid, name: c.name || sr.hit.campaignName,
                            campaignName: c.name || sr.hit.campaignName, campaign: cid,
                            agg: c.agg, ok: false, error: '', acted: false,
                            why: sr.count + ' ads stopped here with no result \u00b7 campaign '
                               + whyHit(r, c.agg),
                            conv: convPick(r, c.agg) });
              });
            }
          } catch (e) {
            problems.push(account + ': series check failed (' + (e as Error).message + ')');
          }
        }
      }
    }

    /* ПЕРЕД ДІЄЮ — ЧИ КАБІНЕТ ЩЕ ЖИВИЙ.

       «цілу ніч кабінет був забанений і автоправила отримували помилку
       постійно». Забанений кабінет Graph не завжди відмовляє на
       читанні: /ads далі віддає оголошення з effective_status ACTIVE і
       старими цифрами. Тоді правило спрацьовувало, вимкнення падало з
       «Application does not have permission for this action», і так
       щочверть години, доки fb-sync не дійде до цього токена.

       Тому кабінет, у якому правилу є що робити, спершу питаємо про
       стан. Запит один на кабінет і лише там, де є влучання, а не по
       всьому парку. Мертвий — позначаємо одразу (наступний прогін його
       вже не бере), шлемо сповіщення про бан і нічого не вимикаємо.
       Не змогли спитати (null) — діємо, як раніше. */
    const hitCabs = [...new Set([...hits, ...cuts].filter(h => accs.some(a => String(a.account_id) === h.account))
      .map(h => h.account))];
    for (const account of hitCabs) {
      const st = await cabState(String(t.token), account);
      if (!st || cabWatched(st.word)) continue;
      const a = accs.find(x => String(x.account_id) === account) || {};
      dead++;
      seenOf(String(a.team_name || t.team_name || '')).dead++;
      await markDead(base, hdr, tokenOwner, account, st);
      deaths.push({ owner: tokenOwner, account, name: String(a.name || account),
                    word: st.word, reason: st.reason });
      const n = hits.filter(h => h.account === account).length;
      for (let i = hits.length - 1; i >= 0; i--) if (hits[i].account === account) hits.splice(i, 1);
      for (let i = cuts.length - 1; i >= 0; i--) if (cuts[i].account === account) cuts.splice(i, 1);
      problems.push(account + ': ' + st.word + (st.reason ? ' (' + st.reason + ')' : '')
        + ' — ' + n + ' rule hit(s) not acted on, and the cabinet is marked so the next run skips it');
    }

    // Вимикаємо токеном, який це бачить: чужим не вийде.
    const mineNow = hits.filter(h => accs.some(a => String(a.account_id) === h.account));
    await pauseAll(String(t.token), mineNow);
    /* Позначаємо вимкнене у знімку. Живий список його й так більше не
       віддасть — це для прогонів, що впали на запасний аеродром. */
    const markErr = await markPaused(base, hdr, mineNow);
    if (markErr) problems.push(t.label + ': ' + markErr);

    /* Бюджети. Оголошення, яке вже вимкнуло інше правило, бюджет не
       ріже: воно й так більше не витрачає. */
    const stopped = new Set(mineNow.map(h => h.id));
    const cutsNow = cuts.filter(h => accs.some(a => String(a.account_id) === h.account)
      && !stopped.has(h.id) && !stopped.has(h.adset || '') && !stopped.has(h.campaign));
    for (const h of cuts) if (!cutsNow.includes(h) && accs.some(a => String(a.account_id) === h.account)) h.skip = 'stopped by another rule';
    if (cutsNow.length) await cutAll(base, hdr, String(t.token), cutsNow, tokenOwner, forceDry, spare);
  }

  const fs = await fullStop(base, hdr, fsPool, hits, deaths.map(d => d.account),
                            forceDry, tokens.length - walked.size, problems);

  /* Що зробили — по власниках, щоб слід про прогін ніс саме його
     числа, а не загальні по всіх. */
  hits.forEach(h => {
    const v = seen.get(h.owner);
    if (!v) return;
    if (h.dry) v.would++; else if (h.ok) v.paused++;
  });
  await logRun(base, hdr, seen, cron);

  /* Зрізи — в той самий журнал, рівнем 'budget': серія й full stop
     дивляться лише на ad/adset/campaign, тож їх не плутають. */
  const cutsShown = cuts.filter(cutShown);
  const logged = await logHits(base, hdr, [...hits, ...cutsShown.map(h => ({ ...h, level: 'budget',
    agg: { ...h.agg, from: h.budFrom, to: h.budTo, holder: h.holder, holder_level: h.holderLevel,
           holder_name: h.holderName, more: h.more, cut: (h.cutUnit === '$' ? '$' : '') + h.cutV + (h.cutUnit === '%' ? '%' : ''),
           entity_level: h.level } as unknown as Agg }))]);
  /* ПРЕВʼЮ В TELEGRAM НЕ ЙДЕ.

     «Check now» — це погляд на екран: людина натиснула й дивиться
     результат просто тут. Повідомлення дублювало побачене, а головне —
     лягало в стрічку між плановими прогонами, і розклад починав
     виглядати як випадковий: то раз на пів години, то двічі за
     десять хвилин. Розклад при цьому ніколи не мінявся. */
  const telegram = forceDry ? 'preview — not sent' : await tgSend(base, hdr, hits, cutsShown);
  /* Мертві кабінети — своїм повідомленням, і в попередньому перегляді
     теж мовчимо: preview не має слати нічого нікуди. */
  const telegramDead = forceDry ? 'preview — not sent' : await tgDead(base, hdr, deaths);

  return reply({
    fn: FN_VERSION, cron, rules: use.length, cabinets, ads: scanned,
    // Кабінети, які пропустили через застарілий знімок — щоб «нічого не
    // вимкнулось» не читалось як «правила не спрацювали».
    stale,
    /* По скількох кабінетах числа взяті просто з Facebook, і по
       скількох довелось судити по знімку. Без цих двох чисел відповідь
       «правила працюють» нічого не каже про те, на чому вони працюють. */
    live, fell_back: [...fellBack],
    /* До кого прогін не дійшов. Без цього «правило не спрацювало» і
       «до кабінета не дійшла черга» виглядають однаково. */
    skipped: tokens.filter(t => !walked.has(Number(t.id))).slice(0, 20).map(t => t.label),
    skipped_total: tokens.length - walked.size,
    // Скільки кабінетів пропущено за списком «Never check».
    never_check: skippedCabs,
    /* Кабінети, які померли просто під час прогону. Окремим числом, бо
       «нічого не вимкнулось» через бан і через те, що нічого не
       підпало, — різні новини. */
    dead, telegram_dead: telegramDead,
    paused: hits.filter(h => !h.dry && h.ok).length,
    would_pause: hits.filter(h => h.dry).length,
    failed: hits.filter(h => !h.dry && !h.ok).length,
    cut: cutsShown.filter(h => !h.dry && h.ok).length,
    would_cut: cutsShown.filter(h => h.dry || forceDry).length,
    cuts: cutsShown.slice(0, 30).map(h => ({ rule: h.ruleName, id: h.id, name: h.name, account: h.account,
      holder: h.holder, holder_level: h.holderLevel, holder_name: h.holderName,
      from: h.budFrom, to: h.budTo, more: h.more || 0, dry: h.dry || forceDry, ok: h.ok,
      error: h.error || undefined, why: h.why })),
    cut_skipped: cuts.filter(h => h.skip && h.skip !== 'same budget').slice(0, 20)
      .map(h => ({ name: h.name, holder: h.holderName, why: h.skip })),
    hits: hits.slice(0, 50).map(h => ({ rule: h.ruleName, level: h.level, id: h.id,
      name: h.name, account: h.account, dry: h.dry, ok: h.ok,
      error: h.error || undefined, spend: h.agg.spend, leads: h.agg.leads,
      link_clicks: h.agg.linkClicks })),
    log: logged ? (/fb_rule_log|does not exist|42P01/i.test(logged)
      ? 'no table yet — run FB_RULES.sql' : logged) : 'ok',
    telegram,
    full_stop: fs,
    problems: problems.slice(0, 10)
  });
});
