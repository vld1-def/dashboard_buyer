/* ═══════════ ЩО FACEBOOK КАЖЕ ПРО КАБІНЕТИ ═══════════

   Досі токен системного користувача використовувався рівно один раз —
   у мить додавання, щоб подивитись, що він бачить. Далі просто лежав.
   Ця функція нарешті ним користується: щогодини обходить кабінети й
   складає у fb_accounts те, що каже Marketing API.

   Що забирає, у порядку важливості:
     1. стан кабінета (active / banned / unsettled / …) — заради цього
        все й затівалось: забанений кабінет має бути видно одразу, а
        не за три дні;
     2. скільки відкручено сьогодні;
     3. скільки живих кампаній, адсетів, оголошень — і, головне, у
        якому стані решта: відхилені, на перевірці, без платіжки. Без
        цього «3 зі 180» не відповідає на питання, заради якого туди
        взагалі дивляться;
     4. чим платить — тип картки й останні чотири цифри.

   ПРО БІН КАРТКИ, щоб не шукати даремно. Marketing API не віддає
   перших шести цифр — ніде, жодним полем. Максимум, що є, це
   funding_source_details.display_string виду «Visa *1234». Тому в базі
   лежить саме воно, і поле чесно зветься card, а не card_bin.

   ЖОДНИХ ІМПОРТІВ — з тієї ж причини, що й у check-domains: якщо
   імпорт не розвʼяжеться, функція падає ще до запуску, шлюз віддає
   помилку без CORS-заголовків, і в браузері це виглядає як «Failed to
   fetch» навіть коли з кодом усе гаразд.

   ДВА ВХОДИ, і вони різні:

     зі сторінки — заголовок Authorization з токеном людини. Ми його
       перевіряємо в Supabase Auth, дістаємо її user id і синхронізуємо
       ТІЛЬКИ її токени. Ключ сервісної ролі тут потрібен (інакше не
       прочитати fb_tokens.token), але межі ставить перевірений uid, а
       не те, що попросили в тілі запиту;

     з розкладу — заголовок x-cron-key зі спільним секретом. Тоді
       обходимо всіх.

   Розгортання:
     supabase functions deploy fb-sync
*/

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const GRAPH = 'https://graph.facebook.com/v21.0';

// Скільки запитів в одному пакеті Graph. Їхня стеля — 50. По 8 запитів
// на кабінет (восьмий — причини реджекту для журналу модерації)
// виходить 6 кабінетів за виклик.
//
// Число мусить збігатися з довжиною urlsFor(): пакет ріжеться на
// кабінети саме по ньому, і розбіжність тихо роз'їхала б відповіді —
// кабінет читав би чужі цифри, не подавши знаку.
const PER_ACC = 8;
const BATCH_MAX = 50;   // 6 кабінетів за виклик (48 запитів)

/* СКІЛЬКИ ПАКЕТІВ ТРИМАЄМО В ПОВІТРІ ОДНОЧАСНО.

   Пакети йшли СТРОГО ПО ЧЕРЗІ: відправили п'ятдесят підзапитів,
   дочекались, відправили наступні п'ятдесят. Усередині пакета Facebook
   виконує підзапити паралельно сам — а от між пакетами ми чекали
   рівно нічого. На сорока кабінетах це шість послідовних походів, і
   кожен триває стільки, скільки найповільніший підзапит у ньому.

   Три за раз — компроміс, і обидва боки важать. Менше — не прискорює;
   більше — це сплеск, а ліміт Facebook рахує навіть відмовлені запити,
   і впертись у нього дорожче, ніж зачекати: тоді не приїде взагалі
   нічого. Загальна кількість запитів від цього не змінюється — тільки
   те, скільки часу ми стоїмо й дивимось у стелю. */
const BATCH_PAR = 3;

/* Скільки днів витрат забираємо щоразу. Вікно ковзне, записуємо
   впритул (upsert по дню), тож історія в базі накопичується глибше за
   нього — а от перезаписуються тільки останні 30 днів.

   Перезапис тут не марнотратство, а сенс: Facebook уточнює витрати
   заднім числом (повернення, перерахунок). Цифра за позавчора цілком
   може змінитись, і тоді в базі має лежати уточнена, а не та, яку ми
   один раз побачили й законсервували. */
const HISTORY_DAYS = 30;

// Edge Function не працює вічно. Упершись у дедлайн, чесно віддаємо
// «є ще» замість того, щоб обірватись, нічого не записавши.
const DEADLINE_MS = 110_000;
// Скільки токенів синхронізуємо одночасно (див. цикл у handle).
const TOKEN_PAR = 3;
// Стани, з якими кнопка токен пропускає: Facebook уже назвав його недійсним.
const DEAD_TOKEN = new Set(['error', 'expired']);
/* Права, без яких токен не зробить нічого потрібного. Той самий список,
   що й на сторінці (build/fbtok.js): інакше один токен називався б
   придатним у браузері й непридатним тут. */
const FB_NEED = ['ads_read'];

type Json = Record<string, any>;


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

/* ── хто нас кличе ──
   Дашборд надсилає свій JWT. Ми могли б просто повірити тілу запиту,
   але тоді будь-хто попросив би синхронізувати чужі токени. Тому uid
   беремо ТІЛЬКИ з відповіді Auth. */
async function whoAmI(base: string, anon: string, auth: string): Promise<string> {
  const res = await fetch(base + '/auth/v1/user', {
    headers: { apikey: anon, Authorization: auth }
  });
  if (!res.ok) return '';
  const u = await res.json().catch(() => ({}));
  return String(u?.id || '');
}

/* ── Graph API ──
   Токен кладемо в тіло POST, а не в рядок запиту: адреси з токеном
   осідають у логах проксі та в заголовку Referer. Graph приймає
   GET-запити методом POST, якщо попросити явно (method=GET). */
async function graph(path: string, token: string, params: Json): Promise<Json> {
  const body = new URLSearchParams({ access_token: token, method: 'GET' });
  for (const [k, v] of Object.entries(params)) if (v != null) body.set(k, String(v));
  const res = await fetch(GRAPH + path, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  const j = await res.json().catch(() => ({}));
  if (j && j.error) throw graphError(j.error);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return j;
}

/* Коди, за якими зупинятись, а не довбати далі: ліміт застосунку,
   ліміт кабінета, «спробуйте пізніше». Далі по списку буде те саме, а
   Facebook рахує навіть відмовлені запити. */
const THROTTLE = new Set([4, 17, 32, 613, 80000, 80001, 80002, 80003, 80004, 80005, 80006, 80014]);

/* ВЕРСІЯ ФУНКЦІЇ.

   Сторінка оновлюється сама, щойно змерджено; Edge Function — ні, її
   треба задеплоїти руками. Через це двічі виходило одне й те саме:
   правку зроблено, сторінка нова, функція стара, і ми разом шукаємо
   ваду, якої вже немає в коді.

   Тепер функція називає свою версію в кожній відповіді, а сторінка
   знає, якої чекає (build.py дістає це число просто звідси), і каже
   вголос, коли вони розійшлись. Число міняється разом із будь-якою
   правкою, що має бути видно зовні.

   І ЦЕ ПРАВИЛО БУЛО ПОРУШЕНО П'ЯТЬ КОМІТІВ ПІДРЯД. Число стояло на
   30 вересня, поки сам файл змінювався шість разів — ротація токенів,
   паралельні пакети, причина відключення, темп. Перевірка в дашборді
   («The deployed fb-sync is older than this page») порівнювала версію
   з собою ж і тому молчала — тобто єдиний механізм, здатний
   відповісти «а чи задеплоєно», я знешкодив, а потім сам же гадав про
   деплой замість того, щоб подивитись.

   Тепер забути не вийде: fnver.mjs звіряє це число з git — коміт, що
   ввів поточне значення, мусить бути тим самим, що останній раз
   торкався файлу. */
const FN_VERSION = '2026-12-28.1';

class GraphError extends Error {
  code: number; sub: number; throttled: boolean;
  constructor(msg: string, code: number, sub: number) {
    super(msg);
    this.code = code; this.sub = sub;
    this.throttled = THROTTLE.has(code);
  }
}

/* Номер помилки додаємо до тексту, якщо його там ще немає.

   error_user_msg написаний для людини й номера не містить: Facebook
   віддає «API access blocked.» і на цьому все. Таке повідомлення
   неможливо ні знайти в документації, ні відрізнити від сусіднього —
   а різниця між «заблокували застосунок», «заблокували БМ» і
   «перевищено ліміт» саме в номері й живе. message натомість номер
   зазвичай має, але написаний гірше. Тож беремо краще з двох і
   дописуємо номер. */
function graphError(e: Json): GraphError {
  const code = Number(e?.code || 0);
  const sub = Number(e?.error_subcode || 0);
  let msg = String(e?.error_user_msg || e?.message || 'Graph API error');
  if (code && !msg.includes('#' + code))
    msg += ' (#' + code + (sub ? '/' + sub : '') + ')';
  return new GraphError(msg, code, sub);
}

/* Пакетний запит. Відповідь — масив у тому самому порядку, що й
   запити; кожен елемент має власний код, і одна невдача не валить
   решти. null трапляється, коли Graph не встиг цей підзапит. */
async function graphBatch(token: string, urls: string[]): Promise<(Json | null)[]> {
  const batch = urls.map(u => ({ method: 'GET', relative_url: u }));
  const res = await fetch(GRAPH + '/', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      access_token: token, include_headers: 'false', batch: JSON.stringify(batch)
    }).toString()
  });
  const j = await res.json().catch(() => null);
  // Помилка на рівні всього пакета (протух токен, ліміт) приходить не
  // масивом, а звичайним {error:…}.
  if (j && !Array.isArray(j) && j.error) throw graphError(j.error);
  if (!Array.isArray(j)) throw new Error('batch: unexpected response');
  return j.map((part: Json | null) => {
    if (!part) return null;
    let body: Json = {};
    try { body = JSON.parse(part.body || '{}'); } catch (_e) { body = {}; }
    return { code: Number(part.code || 0), body };
  });
}

/* ── словник Facebook → наш ──
   Їхній перелік поповнюється, тож незнайоме число не ховаємо за
   «unknown», а лишаємо в status_code як є. */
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

const REASONS: Record<number, string> = {
  0: '', 1: 'Ads integrity policy', 2: 'IP review', 3: 'Risk payment',
  4: 'Gray account shut down', 5: 'AFC review', 6: 'Business integrity review',
  7: 'Permanently closed', 8: 'Unused reseller account', 9: 'Unused account',
  10: 'Umbrella ad account', 11: 'Business Manager integrity policy',
  12: 'Misrepresentation', 13: 'Custom audience TOS', 14: 'Unfulfilled ads policy',
  15: 'Unused reseller account', 16: 'Unused account', 17: 'Business integrity RAR'
};

/* «ПРИЧИНИ НЕМА» ТЕЖ ПРИЇЖДЖАЄ СЛОВОМ.

   Залежно від версії Graph disable_reason — або число, або слово. Нуль
   ми відсікали (REASONS[0] = ''), а от слово «NONE» проходило наскрізь
   і ставало рядком «None». Рядок непорожній, тож усе, що питає «а чи є
   причина», відповідало «є»: і дашборд (закритий кабінет із причиною =
   бан), і стрічка подій. Тобто кабінет, закритий власними руками,
   приїжджав забаненим — через слово, яке означає рівно протилежне. */
const NO_REASON = ['none', 'no_reason', '0', 'null', 'undefined'];

function disableReason(v: unknown): string {
  if (v == null || v === '') return '';
  const raw = String(v).trim();
  if (!raw || NO_REASON.includes(raw.toLowerCase())) return '';
  // Залежно від версії Graph це або число, або вже слово.
  const n = Number(raw);
  if (Number.isFinite(n)) return REASONS[n] ?? ('Reason ' + n);
  return raw.replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
}

/* Гроші Facebook віддає в мінімальних одиницях валюти — центах. Ділимо
   тут, щоб у базі лежали нормальні гроші, а не число, яке всі забудуть
   поділити. Порожнє лишаємо порожнім: 0 і «невідомо» — різні речі. */
/* КАРТКУ НЕ ЗАБУВАЄМО. Facebook перестає віддавати
   funding_source_details, щойно кабінет забанили або токен втратив до
   нього доступ, — і на екрані замість «Visa ·1234» лишався прочерк.
   Саме тоді картка й потрібна: питання «а чим цей кабінет платив»
   виникає ПІСЛЯ того, як він помер.

   Правило: приїхала картка — пишемо її й час. Не приїхала — лишаємо
   ту, що знали, разом із часом, коли бачили. Прийшла ІНША (людина
   перепривʼязала) — перезаписуємо, бо це вже факт, а не мовчання.

   card_last_seen і є те, чим «ось картка» відрізняється від «ось
   картка, яка була»: без нього екран видав би стару за теперішню. */
type CardWas = { card: string; cardType: string; cardSeen: string } | undefined;

function keepCard(fresh: string, type: string, was: CardWas, now: string): Json {
  if (fresh) return { card: fresh, card_type: type || null, card_last_seen: now };
  return { card: was?.card || null, card_type: was?.cardType || null,
           card_last_seen: was?.cardSeen || null };
}

function cents(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n / 100 : null;
}

function num(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/* Сьогодні — у часовому поясі САМОГО кабінета. Це не педантизм: доба
   кабінета в Лос-Анджелесі зсунута від вашої на десять годин, і взяти
   свою дату означало б попросити в Facebook звіт за період, якого в
   нього немає. Формат en-CA — це рівно YYYY-MM-DD. */
function todayIn(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC' }).format(new Date());
  } catch (_e) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }).format(new Date());
  }
}

/* Зсув дати на n днів. Через UTC-опівніч, щоб переведення годинника
   не з'їло й не подвоїло день. */
function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = Date.UTC(y, (m || 1) - 1, d || 1) + n * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

/* ── крок 1: які взагалі є кабінети ──
   Сторінкуємо курсором, а не адресою з paging.next: та несе в собі
   токен, і ганяти його по рядках запиту — рівно те, чого ми уникаємо. */
const ACC_FIELDS = [
  'account_id', 'name', 'account_status', 'disable_reason', 'currency',
  'timezone_name', 'amount_spent', 'spend_cap', 'balance',
  'funding_source_details', 'business{id,name}'
].join(',');

async function listAccounts(token: string): Promise<Json[]> {
  const out: Json[] = [];
  let after = '';
  for (let page = 0; page < 20; page++) {
    const params: Json = { fields: ACC_FIELDS, limit: 100 };
    if (after) params.after = after;
    const j = await graph('/me/adaccounts', token, params);
    const rows = Array.isArray(j.data) ? j.data : [];
    out.push(...rows);
    after = j?.paging?.cursors?.after || '';
    if (!after || rows.length < 100) break;
  }
  return out;
}

/* ── крок 2: що всередині кожного кабінета ──

   Чотири підзапити на кабінет:
     1. сьогоднішні витрати + скільки всього кампаній/адсетів/оголошень
        (розгортання полів дає все це одним запитом);
     2-4. скільки з них ЗАРАЗ крутиться.

   ЧОМУ ОБИДВА ЧИСЛА БЕРУТЬСЯ З ОДНІЄЇ ВІДПОВІДІ

   Спершу було не так: знаменник рахувався розгортанням поля на самому
   кабінеті (act_X?fields=ads.limit(0).summary(total_count)), а
   чисельник — окремим запитом до ребра act_X/ads. Це два різні виклики,
   і множини в них НЕ зобовʼязані збігатись: розгорнуте поле й пряме
   ребро по-різному поводяться з архівованим. У парі «10 з 60» це
   означало порівняння одного з іншим, і пояснити таке число неможливо,
   бо воно ні про що.

   Тепер обидва числа рахуються з однієї відповіді, по рядках, які
   реально приїхали. Розбивка в підказці тому й сходиться з підсумком
   точно, а не приблизно.

   Заодно зникла залежність від summary(total_count) на відфільтрованому
   ребрі — рахунок, якому давно не варто довіряти: він то враховує
   фільтр, то ні, і перевірити це ззовні ніяк.

   date_preset=today рахується в часовому поясі САМОГО КАБІНЕТА, а не
   вашому. Зводити це до локального часу означало б показувати число,
   якого немає в жодному звіті Facebook. */
const INNER = 'insights.date_preset(today){spend,impressions,clicks}';

/* Скільки обʼєктів тягнемо заради розбивки. Це не «скільки їх у
   кабінеті» — це стеля однієї сторінки. Те, що не влізло, чесно
   позначаємо як непораховане, а не вдаємо повноту. */
const LIST_LIMIT = 500;

/* ЩО ПОТРАПЛЯЄ У ЗНІМОК. Не «все підряд» і не «тільки ACTIVE».

   Раніше тут стояв самий ACTIVE, і на екрані кабінета через це не було
   найпотрібнішого: оголошення, яке ввімкнене, але не крутиться. Реджект
   виглядав так само, як те, чого ніколи не існувало, — просто зникав.

   Тому беремо всі стани, які означають «ввімкнене»: крутиться, чекає
   перевірки або зламане.

   ПАУЗУ ТЕПЕР ТЕЖ БЕРЕМО — і свою, і батьківську. Не заради повноти, а
   тому, що зʼявився перемикач: вимкнути можна лише те, що видно, і
   ввімкнути — так само. Поки пауз у знімку не було, вимкнена кампанія
   зникала з розбору вже при наступній синхронізації, і ввімкнути її
   назад не було звідки. Перемикач, який працює в один бік, гірший за
   його відсутність.

   ARCHIVED і DELETED не беремо — і саме в них лежить той «пів кабінета
   архіву», якого ми боялись. Пауза в живому кабінеті — це переважно
   те, що вимкнули цими днями; архів — усе, що було за рік.

   Правила дивляться лише на ACTIVE — фільтр стоїть у самому запиті
   fb-rules, тож нове в знімку їх не зачіпає. */
const SNAP_STATUS = ['ACTIVE', 'PENDING_REVIEW', 'PREAPPROVED', 'DISAPPROVED',
                     'WITH_ISSUES', 'PENDING_BILLING_INFO', 'IN_PROCESS',
                     'PAUSED', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED'];

function urlsFor(actId: string, tz: string): string[] {
  const act = 'act_' + actId;
  /* Раніше тут просто рахувалось, скільки ACTIVE. Число було чесне, але
     мовчазне: «3 зі 180» не каже, чому решта 177 не крутиться, і рівно
     це питання виникало першим. Тому тепер тягнемо статуси списком і
     рахуємо самі — запитів стільки ж, а відповідь повна.

     effective_status — саме ефективний: оголошення в зупиненому адсеті
     має ADSET_PAUSED, а не ACTIVE. Тобто ACTIVE тут означає «нічим
     зверху не заглушене й не на паузі саме». */
  const bulk = (edge: string, extra: string) => act + '/' + edge
    + '?fields=' + encodeURIComponent('effective_status' + (extra ? ',' + extra : ''))
    + '&limit=' + LIST_LIMIT + '&summary=total_count';
  return [
    act + '?fields=' + encodeURIComponent(INNER),
    // Бюджети беремо там само, де статуси: окремий запит заради одного
    // числа коштував би стільки ж, скільки весь список.
    bulk('campaigns', 'daily_budget,lifetime_budget'),
    bulk('adsets', 'daily_budget,lifetime_budget'),
    /* campaign_id й adset_id — заради підрахунку ЖИВОГО (див. нижче).

       effective_object_story_id — заради Сторінок. Він має вигляд
       {page_id}_{post_id}, тобто номер Сторінки в ньому вже є, і
       окремого запиту не треба: ми й так перелічуємо всі оголошення
       кабінета щогодини. Одне поле в тій самій відповіді проти
       окремого обходу парку — різниця в вартості на порядок. */
    bulk('ads', 'campaign_id,adset_id,creative{effective_object_story_id}'),
    /* Витрати по днях — щоб на сторінці працював вибір періоду, а не
       саме лише «сьогодні». Одне число за добу й нічого більше:
       розріз по кампаніях — це вже експорт, інша вага й інша вкладка.

       time_range явними датами, а не date_preset: пресети Facebook
       по-різному вирішують, чи входить у них сьогодні, і перевірити
       це ззовні ніяк. Дати ж означають рівно те, що написано.

       Днів без витрат у відповіді просто немає — і не треба: у базі
       відсутній день і нуль читаються однаково. */
    act + '/insights?fields=' + encodeURIComponent('spend,impressions,clicks')
      + '&time_increment=1&limit=' + (HISTORY_DAYS + 10)
      + '&time_range=' + encodeURIComponent(JSON.stringify({
          since: shiftDay(todayIn(tz), -(HISTORY_DAYS - 1)), until: todayIn(tz) })),
    /* ЦИФРИ ПО КОЖНОМУ ВВІМКНЕНОМУ ОГОЛОШЕННЮ — для правил автопаузи
       й для розбору всередині кабінета (див. SNAP_STATUS вище).

       Раніше по них ходила окрема функція, своїм розкладом: на сорока
       кабінетах це були ще сто двадцять запитів на годину поверх наших,
       і за ті самі дані. Тепер це один підзапит у тому самому пакеті, а
       fb-rules читає готове з бази й до Facebook іде ЛИШЕ щоб вимкнути.

       Окремим підзапитом, а не полем у списку вище, навмисно: там
       перелічуються всі оголошення кабінета заради Сторінок і статусів,
       і insights на п'ятисотенному списку Facebook час від часу
       відмовляє цілком («please reduce the amount of data»). Тоді разом
       із цифрами загубились би й підрахунки живого. Тут відмова коштує
       тільки правилам, і рівно на один прогін.

       actions лишаємо сирими: що саме вважати лідом — налаштування
       правил, і воно міняється без нового походу в Facebook. */
    act + '/ads?effective_status=' + encodeURIComponent(JSON.stringify(SNAP_STATUS))
      + '&limit=' + LIST_LIMIT
      /* Назви батьків і ціль адсета беремо тут же. Окремих запитів це не
         коштує — розширення поля всередині того самого підзапиту, — а без
         назв розбір по кампаніях показував би id, і в Telegram замість
         кампанії стояла б назва випадкового оголошення під нею.

         optimization_goal і подія пікселя потрібні екрану кабінета: без
         них стовпчик «Result» довелось би вгадувати, а вгадане число
         гірше за чесний прочерк.

         STATUS І EFFECTIVE_STATUS — ЦЕ ДВА РІЗНІ ПОЛЯ, і плутати їх
         не можна. status — положення самого вимикача (ACTIVE, PAUSED,
         ARCHIVED). effective_status — що з цього вийшло: те саме
         оголошення з вимикачем ACTIVE буде DISAPPROVED, якщо його
         відхилили, і CAMPAIGN_PAUSED, якщо вимкнули кампанію над ним.

         Довго ми брали лише effective_status і з нього ВГАДУВАЛИ
         положення вимикача. На реджектах здогадка виявилась хибною:
         перемикач показував «ввімкнено» там, де насправді вимкнено.
         Тепер питаємо саме те поле, яке й означає вимикач.

         effective_status БАТЬКІВ — окрема річ, і вивести його з дітей
         не можна. Кампанія буває PAUSED сама по собі, а її оголошення
         при цьому ACTIVE: Facebook просто не показує їх. Поки ми
         складали стан кампанії з оголошень, така кампанія виглядала
         робочою, і питання «чому вона нічого не витрачає» лишалось без
         відповіді просто тому, що відповідь ми не питали. Розширення
         поля всередині того самого підзапиту не коштує ні запиту, ні
         ліміту.

         БЮДЖЕТ беремо на ОБОХ рівнях, і це не запас: у Facebook він
         стоїть або на кампанії (CBO), або на кожному адсеті (ABO) —
         ніколи на обох. Питати лише один рівень означало б показувати
         прочерк половині кабінетів, причому тій половині, яка про це
         не здогадується. */
      + '&fields=' + encodeURIComponent('name,status,effective_status,adset_id,campaign_id,'
        + 'adset{name,status,effective_status,daily_budget,lifetime_budget,start_time,end_time,'
        + 'optimization_goal,promoted_object{custom_event_type}},'
        + 'campaign{name,status,effective_status,daily_budget,lifetime_budget},'
        + 'insights.date_preset(today){spend,impressions,clicks,inline_link_clicks,actions}'),
    /* КУДИ ВЕДЕ ОГОЛОШЕННЯ — щоб на питання «домен зламався, що на ньому
       крутиться» відповідала база, а не людина, яка згадує з голови.

       ОКРЕМИМ підзапитом, а не полем у знімку вище, і це та сама причина,
       що й з insights: креатив — глибоке вкладене поле, і на довгому
       списку Facebook час від часу відмовляє по ньому цілком. Дописавши
       його до знімка, ми б разом із посиланням щоразу втрачали й цифри,
       на яких стоять правила. Тут відмова коштує рівно одного: домен у
       цьому прогоні лишиться невідомим.

       Ціна — один елемент у тому самому пакеті. Окремого походу в
       Facebook це не коштує: пакет іде одним запитом. */
    act + '/ads?effective_status=' + encodeURIComponent(JSON.stringify(SNAP_STATUS))
      + '&limit=' + LIST_LIMIT
      /* ПРОСТИМИ полями, без вкладеного вибору: назва без фігурних
         дужок повертає весь обʼєкт, і розібрати його в себе дешевше й
         надійніше, ніж описувати вкладення.

         І ТІЛЬКИ ті, що справді існують. Попередня версія просила
         effective_object_story_spec — такого поля в AdCreative немає, і
         Facebook відповів «(#100) Tried accessing nonexisting field».
         Ціна помилки тут непропорційна: одне вигадане імʼя валить УВЕСЬ
         підзапит разом із полями, які існують, — тобто домени не
         приїжджали не через брак даних, а через одне слово.

         Тому три давні, добре відомі поля AdCreative й нічого «про
         всяк випадок»: кожне зайве імʼя — ще один шанс покласти все.
         Якщо якогось із них не буде, діагностика назве його поіменно,
         як назвала це.

         id — ЯВНО: вся звʼязка тримається саме на ньому, без id домен
         нікуди не приписати, і назовні це виглядало б як «доменів
         немає». Покладатись на замовчування — зайвий ризик за нуль
         економії. */
      /* thumbnail_url і image_url — звідси беруться іконка креатива в
         рядку й превʼю під курсором. Обидва — давні поля AdCreative,
         тому їх і взято: вигадане імʼя тут валить УВЕСЬ підзапит, а
         разом із ним і домени.

         thumbnail_url є і для відео — це кадр, саме те, що потрібно
         замість плеєра. image_url буває лише в статики, тож превʼю
         бере його, коли воно є, і кадр, коли ні. Окремого походу в
         Facebook це не коштує: той самий підзапит у тому самому
         пакеті. */
      + '&fields=' + encodeURIComponent(
        'id,creative{object_story_spec,asset_feed_spec,object_url,'
        + 'thumbnail_url,image_url}'),
    /* ПРИЧИНА РЕДЖЕКТУ — для журналу модерації креативів
       (fb_ad_moderation). ОКРЕМИМ запитом і лише по відхилених: якщо
       Facebook відмовить саме в цьому полі, втратиться тільки причина, а
       знімок, на якому стоять правила, лишиться цілим. */
    act + '/ads?effective_status=' + encodeURIComponent('["DISAPPROVED"]')
      + '&limit=' + LIST_LIMIT
      + '&fields=' + encodeURIComponent('id,ad_review_feedback'),
  ];
}

/* Хост із того, що дав Facebook. Схеми може не бути зовсім, тож
   дописуємо https:// — інакше URL() відмовиться розбирати. Регістр
   зводимо, www. знімаємо: у списку доменів його не пишуть, і
   стикування за точною рівністю мовчки провалювалось би.

   Що не розібралось — порожній рядок, а не здогадка. Хибний домен тут
   гірший за відсутній: на ньому потім побудують «що зламалось». */
function hostOf(v: unknown): string {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch (_e) { return ''; }
}

/* УСІ хости креативу, а не перший-ліпший.

   Перша версія брала перший знайдений і на динамічному креативі
   привозила чужий: у стрічці посилань їх десяток, і перше з них цілком
   може вести на Amazon. Показувати його як «домен оголошення» —
   напівправда, за якою потім шукають не там. */
/* ═══════════ КАРТИНКА КРЕАТИВА ═══════════

   thumbnail_url бере не завжди: у ВІДЕО-оголошень Facebook часто
   віддає ним білу заглушку замість кадру — порожній квадрат, який ще
   й не відрізнити від зламаного посилання.

   А справжня обкладинка лежить поруч, у полях, які ми вже тягнемо
   заради доменів: object_story_spec.video_data.image_url для відео,
   link_data.picture для посту з посиланням, asset_feed_spec для
   динамічного креативу. Жодного нового запиту в Facebook це не
   коштує — тільки подивитись туди, куди вже дивимось.

   Знайдену обкладинку беремо і на іконку теж, хоч вона й більша за
   24px: біла іконка гірша за зайві кілобайти, а превʼю потім
   відкриється миттєво, бо браузер уже має цей файл. */
function adPics(c: Json): { th: string; im: string } {
  const spec: Json = c?.object_story_spec || {};
  const feed: Json = c?.asset_feed_spec || {};
  const firstOf = (a: unknown, k: string): string =>
    Array.isArray(a) ? String(((a[0] || {}) as Json)[k] || '') : '';
  /* Порядок — від найточнішого: обкладинка відео, картинка посту,
     далі стрічка динамічного креативу. */
  const big = String(spec.video_data?.image_url || '')
    || String(spec.link_data?.picture || '')
    || firstOf(spec.link_data?.child_attachments, 'picture')
    || firstOf(feed.images, 'url')
    || firstOf(feed.videos, 'thumbnail_url')
    || firstOf(feed.videos, 'image_url');
  const thumb = String(c?.thumbnail_url || '');
  const image = String(c?.image_url || '');
  return { th: big || thumb, im: big || image || thumb };
}

function adHosts(c: Json): string[] {
  const feed: Json[] = Array.isArray(c?.asset_feed_spec?.link_urls)
    ? c.asset_feed_spec.link_urls : [];
  const tries: unknown[] = [];
  /* object_story_spec — єдине місце, де лежить посилання: поля
     effective_object_story_spec у AdCreative НЕМАЄ (перевірено помилкою #100). */
  const spec: Json = c?.object_story_spec || {};
  const ld: Json = spec.link_data || {};
  const kids: Json[] = Array.isArray(ld.child_attachments) ? ld.child_attachments : [];
  tries.push(ld.link);
  kids.forEach((a: Json) => tries.push(a?.link));
  tries.push(spec.video_data?.call_to_action?.value?.link);
  tries.push(spec.template_data?.link);
  // У динамічному креативі посилань буває десяток — беремо всі.
  feed.forEach((u: Json) => tries.push(u?.website_url));
  /* object_url — для оголошень, зроблених не з посту Сторінки:
     там посилання лежить саме в ньому, а spec порожній. */
  tries.push(c?.object_url);
  const out: string[] = [];
  tries.forEach(v => { const h = hostOf(v); if (h && !out.includes(h)) out.push(h); });
  return out;
}

/* ЯКИЙ із них наш.

   Орієнтир — вкладка Domains: це єдиний список, про який ми знаємо, що
   він наш. Хост збігається з рядком списку або є його піддоменом
   (go.kg-promo.top під kg-promo.top) — це він.

   Жоден не збігся — краще НІЧОГО, ніж чужий. Домен потрібен, щоб
   відповісти «що крутиться на зламаному домені», і Amazon у цій
   відповіді не просто зайвий: він робить її неправильною.

   Списку немає зовсім — тоді беремо перший: без орієнтира це все, що
   ми можемо чесно сказати. */
function pickHost(hosts: string[], known: Set<string>): string {
  if (!hosts.length) return '';
  if (!known.size) return hosts[0];
  const mine = hosts.find(h => known.has(h)
    || [...known].some(k => h.endsWith('.' + k)));
  return mine || '';
}

const total = (o: Json | null | undefined): number | null =>
  o && o.summary && o.summary.total_count != null ? Number(o.summary.total_count) : null;

/* Одна відповідь пакета → одне поле. Помилку саме по цьому кабінету
   повертаємо окремо: решта полів має лишитись з минулого разу, а не
   обнулитись через те, що Facebook не віддав інсайти. */
type Day = { day: string; spend: number | null;
             impressions: number | null; clicks: number | null };

/* Знімок одного активного оголошення на зараз. Лежить у fb_ad_today,
   звідки його читають правила. Нічого зайвого: назва (щоб у
   повідомленні було видно, що саме вимкнули), батьки (щоб правило
   могло скластись до адсета чи кампанії) і числа. */
/* Бюджет приходить рядком і в дрібних одиницях («5000» — це 50.00).
   Розбираємо наявною num() — вона вже відрізняє порожнечу від нуля, а
   це тут головне: нуль означає «бюджет тут 0», порожнеча — «бюджет не
   на цьому рівні». Своя копія тієї самої функції не лише зайва, а й
   просто не компілювалась: ім'я вже зайняте. */
type AdSnap = { ad_id: string; name: string; status: string; own: string;
                reason: string;   // причина реджекту, якщо Facebook її дав
                adset_id: string; adset_name: string; adset_status: string;
                adset_own: string;
                /* Старт і кінець адсета — з них «Scheduled»: ACTIVE з датою
                   старту в майбутньому ще не крутиться. */
                adset_start: string; adset_end: string;
                adset_daily: number | null; adset_life: number | null;
                campaign_id: string; campaign_name: string; campaign_status: string;
                campaign_own: string;
                campaign_daily: number | null; campaign_life: number | null;
                goal: string; event: string;
                spend: number; imps: number; clicks: number; link_clicks: number;
                /* thumb — кадр або мініатюра (є і для відео), pic — повна
                   картинка статики. Друге буває порожнім, перше майже
                   завжди є; превʼю бере краще з двох. */
                actions: Json[]; host: string; thumb: string; pic: string };

/* Скільки оголошень і скільки різних постів кабінета ведуть на цю
   Сторінку. Пости рахуємо окремо від оголошень навмисно: один пост
   часто крутять кілька оголошень, і «12 оголошень на 2 пости» — зовсім
   інша картина, ніж «12 оголошень на 12 постів». */
type PageUse = { ads: number; posts: Set<string> };

function readParts(parts: (Json | null)[], ours: Set<string>):
    { patch: Json; err: string; days: Day[] | null;
      pages: Map<string, PageUse> | null; live: AdSnap[] | null;
      linkErr: string; picErr: string } {
  const patch: Json = {};
  let err = '';

  const p0 = parts[0];
  if (p0 && p0.code === 200) {
    const b = p0.body || {};
    const ins = (b.insights?.data || [])[0] || {};
    patch.spend_today = num(ins.spend);
    patch.impressions_today = num(ins.impressions);
    patch.clicks_today = num(ins.clicks);
  } else if (p0) {
    err = String(p0.body?.error?.message || 'HTTP ' + p0.code);
  } else {
    err = 'Facebook did not answer in time';
  }

  /* ЩО ТАКЕ «ЖИВА» КАМПАНІЯ

     Кампанія може мати effective_status ACTIVE і не показувати нічого:
     усі її оголошення відхилені або чекають перевірки. Формально ввімкнена,
     фактично мертва. Рахувати такі активними — саме та брехня, через яку
     «10 активних із 60» не сходилось із тим, що видно в Ads Manager.

     Тому спершу збираємо кампанії й адсети, у яких є хоч ОДНЕ активне
     оголошення, і далі вважаємо живими лише їх. Для цього в оголошень і
     просимо campaign_id з adset_id — більше ні для чого вони тут не
     потрібні. */
  const adsPart = parts[3];
  const liveCampaigns = new Set<string>();
  const liveAdsets = new Set<string>();
  /* null означає «список оголошень не приїхав», порожня Map — «приїхав,
     і Сторінок у ньому немає». Різниця не косметична: у першому випадку
     чіпати збережене не можна, у другому старе треба прибрати. */
  let pages: Map<string, PageUse> | null = null;
  if (adsPart && adsPart.code === 200) {
    pages = new Map<string, PageUse>();
    (Array.isArray(adsPart.body?.data) ? adsPart.body.data : []).forEach((r: Json) => {
      /* Сторінку рахуємо з УСІХ оголошень, не лише з активних: питання
         «звідки взагалі крутить цей кабінет» не про те, що працює
         просто зараз. Зупинене оголошення так само залишило коментарі
         під своїм постом. */
      const story = String(r?.creative?.effective_object_story_id || '');
      if (story.includes('_')) {
        const pid = story.split('_')[0];
        const use = pages!.get(pid);
        if (use) { use.ads++; use.posts.add(story); }
        else pages!.set(pid, { ads: 1, posts: new Set([story]) });
      }
      if (String(r.effective_status) !== 'ACTIVE') return;
      if (r.campaign_id) liveCampaigns.add(String(r.campaign_id));
      if (r.adset_id) liveAdsets.add(String(r.adset_id));
    });
  }
  const liveIds: Record<string, Set<string> | null> =
    { campaigns: liveCampaigns, adsets: liveAdsets, ads: null };

  // Скільки грошей на день дозволено тому, що справді крутиться.
  let dailyBudget = 0;
  let sawBudget = false;

  ['campaigns', 'adsets', 'ads'].forEach((edge, i) => {
    const p = parts[i + 1];
    if (!p) { if (!err) err = 'Facebook did not answer in time'; return; }
    if (p.code !== 200) {
      if (!err) err = String(p.body?.error?.message || 'HTTP ' + p.code);
      return;
    }
    const rows: Json[] = Array.isArray(p.body?.data) ? p.body.data : [];
    const by: Record<string, number> = {};
    const live = liveIds[edge];
    let liveHere = 0;
    rows.forEach(r => {
      const k = String(r.effective_status || 'UNKNOWN');
      by[k] = (by[k] || 0) + 1;
      if (k !== 'ACTIVE') return;
      // Для оголошень ACTIVE і є «живе»: нижче за них нікого немає.
      if (live && !live.has(String(r.id))) return;
      liveHere++;
      /* Денний бюджет беремо лише з кампаній: у Facebook він стоїть або
         на кампанії (CBO), або на адсетах — сумувати обидва рівні
         означало б порахувати ті самі гроші двічі. */
      if (edge === 'campaigns' && r.daily_budget != null) {
        dailyBudget += Number(r.daily_budget) || 0;
        sawBudget = true;
      }
    });
    /* Кампанії без свого бюджету — бюджет на адсетах. Додаємо їх, тільки
       якщо на кампаніях не було нічого: інакше подвоїли б. */
    if (edge === 'adsets' && !sawBudget) {
      rows.forEach(r => {
        if (String(r.effective_status) !== 'ACTIVE') return;
        if (!liveAdsets.has(String(r.id))) return;
        if (r.daily_budget != null) dailyBudget += Number(r.daily_budget) || 0;
      });
    }
    /* Кабінет із тисячами оголошень в одну сторінку не влазить. Тоді
       розбивка стосується лише того, що приїхало, і мовчати про це
       не можна: інакше сума в підказці не зійдеться з підсумком, і
       довіри не буде ні до того, ні до того. */
    const all = total(p.body);
    const over = all != null && rows.length < all;
    if (over) by._more = all - rows.length;

    /* Два різні числа, і плутати їх не можна:
         _on   — скільки ввімкнено (effective_status ACTIVE)
         _active — скільки з них СПРАВДІ крутить, тобто має живе оголошення
       На екрані показуємо друге, перше лишається в підказці. */
    patch[edge + '_on'] = by.ACTIVE || 0;
    patch[edge + '_active'] = live ? liveHere : (by.ACTIVE || 0);

    /* Знаменник — із ЦІЄЇ Ж відповіді, а не з іншого запиту. Архівоване
       й видалене з нього прибираємо: це історія, а не те, що могло б
       крутитись. У розбивці воно лишається, тож нічого не ховається —
       просто не роздуває число, поруч з яким стоїть кількість активних.

       Коли сторінка переповнилась, частки архівованого в невидимому
       хвості ми не знаємо, тож беремо підсумок як є. Це верхня межа, і
       ключ _more поруч каже, що вона саме така. */
    patch[edge] = over ? all
      : rows.length - (by.ARCHIVED || 0) - (by.DELETED || 0);
    patch[edge + '_by_status'] = by;
  });

  // Бюджети Facebook віддає в мінімальних одиницях валюти, як і решту грошей.
  if (adsPart && adsPart.code === 200) patch.daily_budget = dailyBudget ? dailyBudget / 100 : 0;

  /* Витрати по днях. null означає «не знаємо» — і це не те саме, що
     порожній масив: порожній ми б записали як «за місяць не витрачено
     нічого», а це вже твердження, якого ми робити не можемо.

     Помилку сюди НЕ пишемо: історія — надбудова над станом кабінета, і
     класти через неї sync_error на цілий рядок було б непропорційно.
     Скільки кабінетів її не віддали, видно у відповіді функції. */
  const insPart = parts[4];
  let days: Day[] | null = null;
  if (insPart && insPart.code === 200) {
    days = (Array.isArray(insPart.body?.data) ? insPart.body.data : [])
      .map((r: Json) => ({
        day: String(r.date_start || ''),
        spend: num(r.spend), impressions: num(r.impressions), clicks: num(r.clicks)
      }))
      .filter((d: Day) => /^\d{4}-\d{2}-\d{2}$/.test(d.day));
  }

  /* Знімок активних оголошень. null означає «не приїхало» — і тоді в
     базі мусить лишитись минулий знімок, а не порожнеча: правила самі
     побачать за часом, що він застарів, і не діятимуть. Порожній масив
     — інша річ: кабінет справді нічого не крутить, і старі рядки треба
     прибрати, бо інакше правило вимикало б уже вимкнене. */
  /* Куди веде кожне оголошення. Окрема відповідь, і вона має право не
     приїхати: тоді хост лишається порожнім, а знімок — цілим. */
  const linkPart = parts[6];
  const hosts = new Map<string, string>();
  const pics = new Map<string, { th: string; im: string }>();
  let linkErr = '', picErr = '';
  if (linkPart && linkPart.code === 200) {
    const list: Json[] = Array.isArray(linkPart.body?.data) ? linkPart.body.data : [];
    /* Чужі хости, які ми свідомо не взяли — щоб було ЩО сказати, коли
       посилання є, а нашого серед них немає. Мовчазний порожній стовпець
       у цьому випадку виглядає точно так само, як зламаний запит. */
    const skipped: string[] = [];
    list.forEach((r: Json) => {
      const cr = r?.creative || {};
      const all = adHosts(cr);
      const h = pickHost(all, ours);
      if (r?.id && h) hosts.set(String(r.id), h);
      else if (all.length) all.forEach(x => {
        if (skipped.length < 4 && !skipped.includes(x)) skipped.push(x);
      });
      /* Картинки кладемо з того ж обходу: інакше це був би другий
         прохід по тому самому списку. */
      const p = adPics(cr);
      if (r?.id && (p.th || p.im)) pics.set(String(r.id), p);
    });
    /* Посилання знайшлись, але жодне не наше. Окремий діагноз: запит
       працює, поле правильне — не збігається СПИСОК. Тому й підказка
       конкретна: ось що крутиться, ось скільки доменів ми знаємо. */
    if (list.length && !hosts.size && skipped.length) {
      linkErr = 'found links, none in your Domains tab ('
        + skipped.join(', ') + ')'
        + (ours.size ? '; ' + ours.size + ' domain(s) in the list'
                     : '; the Domains tab is empty');
    }
    /* Відповідь прийшла, а доменів у ній немає — це ОКРЕМИЙ діагноз, і
       він не менш важливий за відмову. Означає, що посилання лежить не
       там, де ми дивимось: інша форма креативу, або Facebook просто не
       віддав creative на цьому зрізі. Мовчання тут коштувало б рівно
       того, чого вже коштувало: людина шукає ваду в базі, а вада —
       у полі запиту. */
    /* ВІДПОВІДЬ Є, КАРТИНОК НЕМА — окремий діагноз, і він потрібен
       рівно там, де ми вже обпеклись на доменах: з екрана видно лише
       порожню рамку, а причин у неї три, і дві з них — не наші.

       Кажемо не «не знайшли», а ЩО ТАМ БУЛО: перелік ключів креатива
       відрізняє «Facebook не віддав поле» від «ми його не просили», і
       економить цілий захід здогадок. */
    if (list.length && !pics.size) {
      const firstPic = list.find((r: Json) => r?.creative) || list[0] || {};
      const picKeys = Object.keys(firstPic?.creative || {});
      picErr = 'answered for ' + list.length + ' ad(s), no picture came back'
        + '; creative had: ' + (picKeys.length ? picKeys.join(', ') : 'nothing');
    }
    if (list.length && !hosts.size && !linkErr) {
      /* Кажемо не лише «не знайшли», а Й ЩО ТАМ БУЛО. Без цього
         наступний крок — знову здогадка: поле креативу могло
         називатись інакше, приїхати порожнім або не приїхати зовсім,
         і всі три випадки ззовні однакові. Перелік ключів займає
         рядок, а економить цілий захід. */
      const first = list.find((r: Json) => r?.creative) || list[0] || {};
      const keys = Object.keys(first?.creative || {});
      const noId = list.filter((r: Json) => !r?.id).length;
      linkErr = 'answered for ' + list.length + ' ad(s), no link found'
        + (noId ? '; ' + noId + ' without id' : '')
        + '; creative had: ' + (keys.length ? keys.join(', ') : 'nothing');
    }
  } else if (linkPart) {
    linkErr = String(linkPart.body?.error?.message || 'HTTP ' + linkPart.code);
    picErr = linkErr;
  } else {
    linkErr = 'Facebook did not answer in time';
    picErr = linkErr;
  }

  /* Причини реджекту: { id → «Reason text; …» }. Facebook кладе їх у
     ad_review_feedback.global як { "Назва правила": "пояснення" }. */
  const reasons = new Map<string, string>();
  const revPart = parts[7];
  if (revPart && revPart.code === 200) {
    (Array.isArray(revPart.body?.data) ? revPart.body.data : []).forEach((r: Json) => {
      const g = r?.ad_review_feedback?.global;
      if (!r?.id || !g || typeof g !== 'object') return;
      const txt = Object.entries(g).map(([k, v]) => (v ? String(k) + ': ' + String(v) : String(k)))
        .join('; ').slice(0, 500);
      if (txt) reasons.set(String(r.id), txt);
    });
  }

  const livePart = parts[5];
  let live: AdSnap[] | null = null;
  if (livePart && livePart.code === 200) {
    live = (Array.isArray(livePart.body?.data) ? livePart.body.data : []).map((r: Json) => {
      const row = ((r.insights?.data || [])[0]) || {};
      return {
        ad_id: String(r.id || ''), name: String(r.name || ''),
        status: String(r.effective_status || ''),
        own: String(r.status || ''),
        adset_id: String(r.adset_id || ''), adset_name: String(r.adset?.name || ''),
        adset_status: String(r.adset?.effective_status || ''),
        adset_own: String(r.adset?.status || ''),
        adset_start: String(r.adset?.start_time || ''),
        adset_end: String(r.adset?.end_time || ''),
        adset_daily: num(r.adset?.daily_budget),
        adset_life: num(r.adset?.lifetime_budget),
        campaign_id: String(r.campaign_id || ''), campaign_name: String(r.campaign?.name || ''),
        campaign_status: String(r.campaign?.effective_status || ''),
        campaign_own: String(r.campaign?.status || ''),
        campaign_daily: num(r.campaign?.daily_budget),
        campaign_life: num(r.campaign?.lifetime_budget),
        goal: String(r.adset?.optimization_goal || ''),
        event: String(r.adset?.promoted_object?.custom_event_type || ''),
        spend: Number(row.spend) || 0,
        imps: Number(row.impressions) || 0,
        clicks: Number(row.clicks) || 0,
        link_clicks: Number(row.inline_link_clicks) || 0,
        actions: Array.isArray(row.actions) ? row.actions : [],
        host: hosts.get(String(r.id || '')) || '',
        reason: reasons.get(String(r.id || '')) || '',
        thumb: (pics.get(String(r.id || '')) || { th: '' }).th,
        pic: (pics.get(String(r.id || '')) || { im: '' }).im
      };
    }).filter((a: AdSnap) => a.ad_id);
  }

  return { patch, err, days, pages, live, linkErr, picErr };
}

/* ── PostgREST ──
   Звичайний HTTP, як і в check-domains: supabase-js під капотом робить
   рівно те саме, а бібліотека заради трьох запитів — зайва вага й
   зайвий ризик на старті. */
async function pgGet(base: string, hdr: Json, path: string): Promise<Json[]> {
  const res = await fetch(base + '/rest/v1/' + path, { headers: hdr });
  if (!res.ok) throw new Error(await res.text().catch(() => 'HTTP ' + res.status));
  return await res.json();
}

/* Наш список доменів — вкладка Domains, як її бачить команда.

   Це єдиний орієнтир, який у нас є. Без нього «домен оголошення» —
   просто перше посилання з креативу, а в динамічному креативі їх
   десяток і перше цілком може вести на Amazon.

   Помилка тут не валить синхронізацію: порожній список означає
   «орієнтира немає», і pickHost чесно бере перший хост, а не вдає,
   що знає більше. */
async function teamDomains(base: string, hdr: Json, team: string): Promise<Set<string>> {
  const out = new Set<string>();
  if (!team) return out;
  try {
    const rows = await pgGet(base, hdr,
      'domains?select=domain&team_name=eq.' + encodeURIComponent(team)
      + '&limit=2000');
    rows.forEach((r: Json) => {
      // У списку домен пишуть як завгодно: зі схемою, зі слешем, з www.
      const h = hostOf(r?.domain);
      if (h) out.add(h);
    });
  } catch (_e) { /* немає списку — немає орієнтира, і це не збій синку */ }
  return out;
}

/* ═══════════ АРХІВНІ КАБІНЕТИ ПРОГІН ОБХОДИТЬ ═══════════

   Архів — поняття дашборда, не Facebook: це status='archive' у
   accounts_mapping. Facebook про нього не знає й віддає такий кабінет
   у списку нарівні з робочими, тож кожен прогін витрачав на архівні
   ту саму четвірку запитів, що й на живі.

   Платив за це не архів, а живі кабінети: у функції є дедлайн, і
   хвіст списку лишався необійденим — у підсумку це «did not get to N
   token(s)». Сорок відкладених кабінетів зʼїдали час, якого не
   хватило тим, на які дивляться щодня.

   ЩО САМЕ ОБХОДИМО. Тільки важке: сьогоднішні числа, кампанії,
   оголошення, історію витрат. Рядок кабінета все одно пишеться —
   стан, валюта, картка, стеля витрат і баланс приїхали вже в списку,
   за який заплачено одним запитом на токен. Тому архівний кабінет не
   починає виглядати зниклим і не псує позначку «No token»: про те,
   що токен його бачить, ми знаємо саме зі списку.

   Ключ беремо і як написано, і самими цифрами: підпис act_123… і
   номер 123… — це один кабінет, і архів не має від цього залежати.
   Так само рахує сама сторінка (cabArchKeys). */
function archKeys(v: unknown): string[] {
  const s = String(v == null ? '' : v).trim();
  if (!s) return [];
  const d = s.replace(/\D/g, '');
  return d && d !== s ? [s, d] : [s];
}

function archivedSet(rows: Json[]): Set<string> {
  const out = new Set<string>();
  for (const r of rows) {
    if (String(r?.status || '').toLowerCase() !== 'archive') continue;
    /* Два поля, бо підпис кабінета у твоєму рядку й номер Facebook
       можуть не збігатись: саме для цього fb_account_id і є. */
    archKeys(r?.account_id).forEach(k => out.add(k));
    archKeys(r?.fb_account_id).forEach(k => out.add(k));
  }
  return out;
}

async function teamArchived(base: string, hdr: Json, team: string): Promise<Set<string>> {
  if (!team) return new Set<string>();
  /* Колонки fb_account_id на старих базах може не бути — тоді запит
     відповідає 400, і питаємо вдруге без неї. Відмовити цілому
     прогону через це не можна. */
  for (const sel of ['account_id,fb_account_id,status', 'account_id,status']) {
    try {
      const rows = await pgGet(base, hdr,
        'accounts_mapping?select=' + sel + '&status=eq.archive'
        + '&team_name=eq.' + encodeURIComponent(team) + '&limit=5000');
      return archivedSet(rows);
    } catch (_e) { /* пробуємо вужчий набір полів */ }
  }
  /* Не дізнались — не обходимо нічого. Прогін по всіх дорожчий, але
     він повний; тихо пропустити живий кабінет було б гірше. */
  return new Set<string>();
}

/* ═══ ОДИН ПАКЕТ — ОДИН НАБІР ПОЛІВ ═══

   PostgREST відмовляє всьому пакету, якщо рядки в ньому мають РІЗНІ
   ключі: PGRST102, «All object keys must match». Одне речення, жодної
   назви поля й жодного номера рядка.

   А рядки в нас розходяться за побудовою, і навмисно. Кабінет, по
   якому Facebook не віддав insights, не отримує spend_today — саме
   щоб не затерти нулем те, чого ми не дізнались. Сусідній кабінет у
   тому самому токені його отримує. Два таких рядки в одному пакеті —
   і ВЕСЬ токен не записується.

   Ось чому «глобальна кнопка не оновлює, а поодинці працює»: в
   одному рядку ключі збігаються самі з собою завжди, і звуженому
   прогону ця вада не трапляється взагалі. З трьох токенів чотирьох
   падали саме так.

   ЧОМУ НЕ ДОПОВНИТИ ПОЛЯ ДО СПІЛЬНОГО НАБОРУ. Бракуючі довелось би
   заповнити null — тобто записати «ми знаємо, що тут порожньо» там,
   де насправді «ми не дізнались». Це стерло б і витрати, і картку, і
   все, заради чого рядки й розходяться.

   Тому ділимо пакет на групи з однаковим набором ключів і шлемо
   кожну окремо. Зазвичай група одна, і це той самий один запит, що
   й був. */
function keySig(r: Json): string {
  return Object.keys(r).sort().join(',');
}

async function pgPost(base: string, hdr: Json, table: string,
                      onConflict: string, rows: Json[]): Promise<void> {
  const res = await fetch(base + '/rest/v1/' + table + '?on_conflict=' + onConflict, {
    method: 'POST',
    headers: { ...hdr, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows)
  });
  if (!res.ok) throw new Error(await res.text().catch(() => 'HTTP ' + res.status));
}

async function pgUpsert(base: string, hdr: Json, table: string,
                        onConflict: string, rows: Json[]): Promise<void> {
  if (!rows.length) return;
  const groups = new Map<string, Json[]>();
  for (const r of rows) {
    const k = keySig(r);
    const g = groups.get(k);
    if (g) g.push(r); else groups.set(k, [r]);
  }
  /* Порядок груп визначений (Map тримає порядок вставки), тож при
     однакових даних і запити однакові — інакше розбір помилки
     залежав би від того, як цього разу лягли ключі. */
  for (const g of groups.values()) await pgPost(base, hdr, table, onConflict, g);
}

/* ── журнал змін ──
   У дашборді вже є стрічка «що сталося з кабінетами» (account_events).
   Вона писалась зі сторінки й лише про те, що видно з daily_stats —
   тобто із запізненням на день і тільки про гроші. Стан із Facebook
   лягає в ту саму стрічку, щоб не заводити другу.

   Словник стрічки скромніший за перелік Facebook, тому зводимо:
   active → running, banned → banned, решта негаразду → issue.
   Подробиця не губиться — вона йде в note.

   Таблиці може не бути, RLS може не пустити. Це не причина завалити
   імпорт: журнал — надбудова, а не його суть. */
const EV_WORD: Record<string, string> = {
  active: 'running', banned: 'banned', closed: 'archived', closing: 'archived',
  unsettled: 'issue', review: 'issue', grace: 'issue', unknown: 'issue'
};

/* ЗАКРИТИЙ — ЦЕ НЕ ЗАБАНЕНИЙ.

   Довго closed і closing зводились у 'banned', і кабінет, який людина
   сама відправила в архів, після першої ж синхронізації приїжджав у
   стрічку червоним «banned». Тобто власне рішення поверталось як
   катастрофа — і поруч із ним губився справжній бан, бо шукати його
   доводилось серед своїх же архівів.

   Різниця одна й перевірна: disable_reason. Facebook заповнює його,
   коли закрив кабінет САМ і за щось конкретне — політика, ризик,
   платіж. Порожній disable_reason при закритому кабінеті означає, що
   його закрили навмисно, і це архів, а не бан. */
function evWord(word: string, reason: string): string {
  const w = EV_WORD[word] || 'issue';
  return w === 'archived' && reason ? 'banned' : w;
}

async function noteChanges(base: string, hdr: Json, team: string, owner: string,
                           changes: { account_id: string; from: string; to: string;
                                      note: string; reason: string }[]) {
  if (!changes.length || !team) return;
  try {
    const rows = changes.map(c => ({
      team_name: team, account_id: c.account_id, kind: 'state',
      from_state: c.from ? evWord(c.from, c.reason) : null,
      to_state: evWord(c.to, c.reason),
      note: c.note, source: 'fb'
    }));
    const send = (payload: Json[]) => fetch(base + '/rest/v1/account_events', {
      method: 'POST', headers: { ...hdr, Prefer: 'return=minimal' },
      body: JSON.stringify(payload)
    });
    // Service-role requests do not have auth.uid(). RLS would hide
    // these events from their buyer unless we write the token's owner.
    let res = await send(rows.map(r => ({ ...r, created_by: owner })));
    if (!res.ok) {
      const body = await res.text();
      // Older installations predate SECURITY_BUYERS and have no column.
      if (/created_by/i.test(body) && /PGRST204|42703|could not find|does not exist/i.test(body)) {
        res = await send(rows);
        if (!res.ok) console.warn('account_events:', res.status, await res.text());
      } else console.warn('account_events:', res.status, body);
    }
  } catch (_e) { /* стрічка — надбудова */ }
}

/* ── один токен ── */
type TokenRow = { id: number; label: string; token: string;
                  created_by: string; team_name: string | null;
                  // Яким ми його бачили минулого разу.
                  status?: string | null;
                  // Коли до нього востаннє дійшла черга. Порожньо —
                  // жодного разу, і тоді він іде першим.
                  checked_at?: string | null };

type Outcome = { accounts: number; failed: number; changed: number;
                 error: string; throttled: boolean;
                 days: number; noHistory: number; historyError: string;
                 // Чому не вдалось прочитати попередній стан кабінетів.
                 // Порожньо — порівняння працює, сповіщення живі.
                 knownError: string;
                 // Скільки активних оголошень склали в знімок для правил
                 // і що завадило, якщо завадило.
                 snapshot: number; snapshotError: string;
                 // Чому в знімку немає доменів. Порожньо — домени на місці.
                 linkError: string;
                 // Скільки кабінетів обійшли як архівні. Кажемо вголос:
                 // інакше менше кабінетів у підсумку читалось би як збій.
                 archived: number;
                 /* Колонок під картинки креативів ще немає. Знімок від
                    цього не губиться — пишеться без них, — але сказати
                    треба: інакше іконки просто не зʼявляться, і шукати
                    причину буде ніде. */
                 picNote: string;
                 /* Журнал модерації креативів: скільки ACTIVE/DISAPPROVED
                    побачили цього разу (нові й старі разом) і що
                    завадило записати. */
                 moderation: number; moderationError: string;
                 /* ЯКІ САМЕ КАБІНЕТИ ОБІЙШЛИ. Підсумок казав «40 ad
                    account(s) from 3 token(s)» — число, з якого не
                    видно, чи твій кабінет серед тих сорока. Саме це й
                    питають після натискання Sync now. */
                 touched: Touched[];
                 /* Скільки з часу цього токена пішло саме на очікування
                    Facebook. Без цього числа «довго» не має адреси: це
                    може бути і Graph, і наша ж база. */
                 graphMs: number };

type Touched = { id: string; name: string; spend: number; cur: string;
                 status: string; err: string };

/* Привід написати людині. owner — хто саме має це прочитати: кабінети
   належать конкретним баєрам, і сповіщення ходять так само. */
type Alert = { owner: string; name: string; kind: 'bad' | 'good'; text: string };

/* ЯК ПІДПИСАТИ КАБІНЕТ У СПОВІЩЕННІ.
   Назва кабінета у Facebook — це назва профілю («Cara Simon»), і в
   Telegram вона ні про що не говорить: у роботі кабінет шукають за
   номером і за браузером, у якому він відкривається. Тож підписуємо
   саме ними: «1149896616961527 · br 2992».

   Про браузер Facebook не знає нічого — він лежить другою частиною
   назви токена (Агент_Браузер_idBM), як і в дашборді. Назва не в
   такому форматі — лишається один номер: краще без браузера, ніж
   назва профілю замість нього.

   Слово br у підписі стоїть навмисно: і номер кабінета, і номер
   браузера — цифри, і без нього «1149896616961527 · 2992» читалось би
   як два невідомо чиї числа.

   Назву профілю не викидаємо: вона лишається в історії змін
   (fb_account_events), де її читають поруч із причиною, і в самому
   дашборді. Прибираємо її тільки з тексту сповіщень. */
function tokenBrowser(t: TokenRow): string {
  const parts = String(t.label || '').split('_');
  return parts.length > 1 ? parts[1].trim() : '';
}
function cabTag(r: Json, t: TokenRow): string {
  const id = String(r.account_id || '').trim();
  const br = tokenBrowser(t);
  return (id || String(r.name || '') || 'unknown') + (br ? ' \u00b7 br ' + br : '');
}

/* ЗВУЖЕНИЙ ПРОГІН — І ЧОМУ ВІН НЕ ПРОСТО «ФІЛЬТР».

   Прогнати один кабінет замість усього парку — очевидна зручність.
   Небезпека в тому, що на півдорозі стоїть markMissing: вона позначає
   «токен більше не бачить» УСІ кабінети токена, яких немає в списку.
   Звузивши список до одного, ми тим самим оголосили б решту втраченими
   — і це не косметика: заморожені кабінети випадають із суми спенда, а
   в Telegram їдуть окремим рядком як біда.

   Тому звуження — не фільтр поверх звичайного прогону, а окремий режим:
   беремо числа по вибраних кабінетах і НЕ робимо жодних висновків про
   ті, яких не питали. Те саме з «токен нічого не бачить»: порожній
   список тут означає лише те, що серед видимих не було потрібного. */
async function syncToken(base: string, hdr: Json, t: TokenRow,
                         deadline: number, alerts: Alert[],
                         only?: Set<string>): Promise<Outcome> {
  const out: Outcome = { accounts: 0, failed: 0, changed: 0, error: '', throttled: false,
                        days: 0, noHistory: 0, historyError: '', knownError: '',
                        snapshot: 0, snapshotError: '', linkError: '', archived: 0,
                        picNote: '', moderation: 0, moderationError: '', touched: [], graphMs: 0 };

  let accs: Json[];
  try {
    accs = await listAccounts(t.token);
  } catch (e) {
    const g = e as GraphError;
    out.error = g.message;
    out.throttled = !!g.throttled;
    // Токен протух або його відкликали — це стан самого токена, і його
    // місце у fb_tokens, поруч із рештою діагностики. Інакше людина
    // бачила б порожній список кабінетів і гадала чому.
    await markToken(base, hdr, t, g.code === 190 ? 'expired' : 'error', g.message, alerts);
    return out;
  }

  /* Звужуємо ТУТ, після того як Facebook віддав список: так ми точно
     знаємо, що кабінет справді належить цьому токену, і не питаємо про
     чужий. */
  const narrowed = !!(only && only.size);
  if (narrowed) accs = accs.filter(a =>
    only!.has(String(a.account_id || String(a.id || '').replace(/^act_/, ''))));

  out.accounts = accs.length;
  /* У звуженому режимі порожній список — не «токен осліп», а «серед
     його кабінетів немає тих, яких просили». Жодних позначок. */
  if (narrowed && !accs.length) return out;
  if (!accs.length) {
    // Токен більше не бачить нічого. Рядки не видаляємо — позначаємо.
    await markMissing(base, hdr, t, [], alerts);
    await markToken(base, hdr, t, 'no-accounts',
      'No ad account is visible — check Add Assets on the system user', alerts);
    return out;
  }

  /* Що ми знали про ці кабінети до цього прогону — щоб помітити зміну
     стану. Одним запитом на токен, а не по рядку.

     ТУТ БУВ БАГ, і він коштував усіх сповіщень. У фільтрі стояло
     `created_by=<uuid>` без оператора, а PostgREST чекає
     `created_by=eq.<uuid>` — і на кожному прогоні відповідав 400.
     Помилку ловив порожній catch, known лишався порожнім, кожен
     кабінет виглядав побаченим уперше (`if (!was) return`), і жодна
     зміна стану нікуди не йшла: ні бани, ні відхилення, ні події в
     account_events. Тест зв'язку при цьому працював, бо йде іншим
     шляхом — звідси й «начебто все налаштовано, а не приходить».

     Тому далі мовчазного catch тут немає: причину віддаємо назовні. */
  const known = new Map<string, { status: string; rejected: number;
                                  card: string; cardType: string; cardSeen: string }>();
  try {
    const prev = await pgGet(base, hdr,
      'fb_accounts?select=account_id,status,ads_by_status,card,card_type,card_last_seen'
      + '&created_by=eq.' + encodeURIComponent(t.created_by));
    prev.forEach((r: Json) => known.set(String(r.account_id), {
      status: String(r.status || ''),
      rejected: Number(r.ads_by_status?.DISAPPROVED) || 0,
      /* Картку памʼятаємо навмисно — див. нижче, там, де складається
         рядок. Це те саме, що й з кабінетом, який втратив токен: те, що
         ми вже бачили, не мусить зникати від того, що Facebook цього
         разу промовчав. */
      card: String(r.card || ''),
      cardType: String(r.card_type || ''),
      cardSeen: String(r.card_last_seen || '')
    }));
  } catch (e) {
    /* Перший прогін — це порожня відповідь, а не помилка. Усе інше
       означає, що порівнювати ми більше не вміємо, і сказати про це
       треба вголос: мовчазна втрата порівняння і є те, як зникають
       сповіщення. */
    out.knownError = (e as Error).message;
  }

  const now = new Date().toISOString();
  const rows: Json[] = [];
  const dayRows: Json[] = [];
  /* Знімок активних оголошень для правил: рядки й перелік кабінетів,
     по яких він цього разу приїхав. Друге потрібне саме тому, що
     видаляти старе можна ТІЛЬКИ там, де ми справді подивились: інакше
     кабінет, до якого не дійшла черга, лишився б без знімка, і правила
     вважали б, що в ньому нічого не крутиться. */
  const snapRows: Json[] = [];
  const modRows: Json[] = [];
  const snapSeen: string[] = [];
  // кабінет -> Сторінка -> скільки оголошень і постів
  const pageUse = new Map<string, Map<string, PageUse>>();
  const changes: { account_id: string; from: string; to: string;
                   note: string; reason: string }[] = [];

  // Основа рядка — з того, що вже приїхало списком: стан, картка,
  // валюта. Навіть якщо пакетні запити нижче впадуть, це вже збережеться.
  const base_ = accs.map(a => {
    const id = String(a.account_id || String(a.id || '').replace(/^act_/, ''));
    const code = Number(a.account_status || 0);
    const fsd = a.funding_source_details || {};
    return {
      id,
      row: {
        created_by: t.created_by, team_name: t.team_name, token_id: t.id,
        account_id: id, name: a.name || null,
        status: statusWord(code), status_code: code || null,
        disable_reason: disableReason(a.disable_reason) || null,
        currency: a.currency || null, timezone_name: a.timezone_name || null,
        business_id: a.business?.id || null, business_name: a.business?.name || null,
        /* КАРТКУ НЕ ЗАБУВАЄМО. Facebook перестає віддавати
           funding_source_details, щойно кабінет забанили або токен
           втратив до нього доступ, — і на екрані замість «Visa ·1234»
           лишався прочерк. Саме тоді картка й потрібна: питання «а чим
           цей кабінет платив» виникає ПІСЛЯ того, як він помер.

           Тому порожнє не затирає відоме: приїхала картка — пишемо її
           й час; не приїхала — лишаємо ту, що знали. Прийшла інша
           (людина перепривʼязала) — перезаписуємо, бо це вже факт, а не
           мовчання.

           card_last_seen каже, коли ми її бачили востаннє: без цього не
           відрізнити «ось картка» від «ось картка, яка була». */
        ...keepCard(String(fsd.display_string || ''), String(fsd.type || ''),
                    known.get(id), now),
        amount_spent: cents(a.amount_spent), spend_cap: cents(a.spend_cap),
        balance: cents(a.balance),
        // Побачили — значить не зник. Знімаємо позначку, якщо вона була.
        missing_since: null,
        sync_error: null, synced_at: now
      } as Json
    };
  });

  /* Один запит на токен, а не на кабінет: список доменів команди для
     всіх кабінетів той самий. */
  const ourDomains = await teamDomains(base, hdr, t.team_name);

  /* Архівні відкладаємо саме ТУТ, між рядком і важкими запитами.

     Фільтрувати раніше, на самому списку від Facebook, не можна:
     тоді кабінет виглядав би зниклим — markMissing звіряється саме з
     цим списком, — і архівний почав би показуватись як «No token».
     Фільтрувати пізніше нема де: далі вже пакети. */
  const archived = await teamArchived(base, hdr, t.team_name);
  const work = archived.size ? base_.filter(x => !archived.has(x.id)) : base_;
  out.archived = base_.length - work.length;

  /* Ціле число кабінетів: 50 / 8 = 6.25, і дробовий крок різав би
     пакети по 6, 6, 6, 7 — тобто 56 запитів при стелі 50. */
  const CHUNK = Math.floor(BATCH_MAX / PER_ACC);
  const slices: (typeof work)[] = [];
  for (let i = 0; i < work.length; i += CHUNK) slices.push(work.slice(i, i + CHUNK));

  /* Пакети йдуть хвилями по BATCH_PAR, а не по одному. Розбираємо їх
     СТРОГО в початковому порядку: дані прив'язані до позиції в пакеті,
     і порядок розбору не має залежати від того, хто відповів перший. */
  let stop = false;
  for (let w = 0; w < slices.length && !stop; w += BATCH_PAR) {
    if (Date.now() > deadline) { out.error = out.error || 'ran out of time'; break; }
    const wave = slices.slice(w, w + BATCH_PAR);
    const gStart = Date.now();
    const got = await Promise.all(wave.map(async (sl) => {
      try {
        return { sl, parts: await graphBatch(t.token,
          sl.flatMap(x => urlsFor(x.id, String(x.row.timezone_name || '')))) };
      } catch (e) { return { sl, err: e as GraphError }; }
    }));
    out.graphMs += Date.now() - gStart;

    for (const g of got) {
    if (g.err) {
      out.error = out.error || g.err.message;
      out.throttled = out.throttled || !!g.err.throttled;
      // Пакет не пройшов цілком — але те, що вже є списком, зберегти
      // варто: стан кабінета важливіший за кількість адсетів.
      g.sl.forEach(x => { x.row.sync_error = g.err!.message; rows.push(x.row); });
      /* Далі хвиль не шлемо. Ту, що вже приїхала, однаково розбираємо:
         запити за неї вже витрачені, і викинути відповідь означало б
         заплатити й нічого не отримати. */
      stop = true;
      continue;
    }
    const slice = g.sl, parts = g.parts;
    slice.forEach((x, k) => {
      const { patch, err, days, pages, live, linkErr, picErr } = readParts(parts.slice(k * PER_ACC, (k + 1) * PER_ACC), ourDomains);
      if (linkErr && !out.linkError) out.linkError = linkErr;
      /* Нотатку про колонки ставить saveSnap пізніше й затирає цю —
         так і треба: «виконай ALTER TABLE» дієвіше за «Facebook не дав
         картинки», бо без колонок їх не буде в будь-якому разі. */
      if (picErr && !out.picNote) out.picNote = picErr;
      if (pages) pageUse.set(x.id, pages);
      if (live) {
        snapSeen.push(x.id);
        live.forEach(a => {
          if (a.status === 'ACTIVE' || a.status === 'DISAPPROVED') modRows.push({
            created_by: t.created_by, team_name: t.team_name, ad_id: a.ad_id,
            status: a.status, account_id: x.id, ad_name: a.name || null,
            cr_key: crKey(a.name) || null,
            reason: a.status === 'DISAPPROVED' ? (a.reason || null) : null,
            first_seen: now });
        });
        live.forEach(a => snapRows.push({
          created_by: t.created_by, team_name: t.team_name, account_id: x.id,
          ad_id: a.ad_id, name: a.name, effective_status: a.status || null,
          own_status: a.own || null,
          adset_id: a.adset_id, adset_name: a.adset_name || null,
          adset_status: a.adset_status || null,
          adset_own_status: a.adset_own || null,
          adset_start_time: a.adset_start || null,
          adset_end_time: a.adset_end || null,
          adset_daily_budget: a.adset_daily, adset_lifetime_budget: a.adset_life,
          campaign_id: a.campaign_id, campaign_name: a.campaign_name || null,
          campaign_status: a.campaign_status || null,
          campaign_own_status: a.campaign_own || null,
          campaign_daily_budget: a.campaign_daily,
          campaign_lifetime_budget: a.campaign_life,
          optimization_goal: a.goal || null, custom_event_type: a.event || null,
          spend: a.spend, impressions: a.imps, clicks: a.clicks,
          link_clicks: a.link_clicks, actions: a.actions,
          /* Порожнє пишемо як null, а не як ''. Порожній рядок стикнувся
             б сам із собою, і домен «» зібрав би під себе всі оголошення,
             чиє посилання ми не розібрали. */
          link_domain: a.host || null, seen_at: now,
          /* Іконка креатива й превʼю. Колонок під них може ще не бути —
             тоді saveSnap запише знімок без них і скаже, що виконати. */
          thumb_url: a.thumb || null, image_url: a.pic || null
        }));
      }
      Object.assign(x.row, patch);
      if (err) { x.row.sync_error = err; out.failed++; }
      rows.push(x.row);
      if (!days) { out.noHistory++; return; }
      days.forEach(d => dayRows.push({
        created_by: t.created_by, team_name: t.team_name,
        account_id: x.id, day: d.day,
        spend: d.spend, impressions: d.impressions, clicks: d.clicks,
        currency: x.row.currency, synced_at: now
      }));
    });
    }
  }

  // Кабінети, до яких не дійшли черги (дедлайн або зірваний пакет), усе
  // одно записуємо: стан і картка в них уже є.
  base_.forEach(x => { if (!rows.includes(x.row)) rows.push(x.row); });

  rows.forEach(r => {
    const was = known.get(String(r.account_id));
    if (!was) return;   // перший раз бачимо — порівнювати нема з чим
    const name = cabTag(r, t);

    if (was.status !== r.status) {
      out.changed++;
      changes.push({ account_id: String(r.account_id), from: was.status, to: String(r.status),
                     note: [r.name, r.disable_reason].filter(Boolean).join(' · '),
                     reason: String(r.disable_reason || '') });
      /* Повернення до active — теж новина, і хороша. Мовчати про неї
         означало б, що з бота приходять лише погані звістки, а такого
         бота вимикають. */
      const worse = r.status !== 'active';
      alerts.push({ owner: t.created_by, name,
        kind: worse ? 'bad' : 'good',
        text: (worse
          ? name + ' — ' + String(r.status)
            + (r.disable_reason ? ' (' + r.disable_reason + ')' : '')
          : name + ' — back to active') + stillRunning(r) });
    }

    /* Нові відхилення. Саме НОВІ: писати щогодини «у тебе 120
       відхилених» — найкоротший шлях до того, щоб сповіщення перестали
       читати. Цікаво, коли число зросло. */
    const nowRej = Number((r.ads_by_status as Json)?.DISAPPROVED) || 0;
    /* У вимкненому кабінеті не крутиться нічого, і відхилення там —
       не новина, а наслідок. Писати про них поверх «кабінет забанено»
       означало б два повідомлення про одну біду. */
    if (r.status === 'active' && nowRej > was.rejected) {
      alerts.push({ owner: t.created_by, name, kind: 'bad',
        text: name + ' — +' + (nowRej - was.rejected)
            + ' rejected ad(s), ' + nowRej + ' in total' + stillRunning(r) });
    }
  });

  /* Перелік складаємо з ТОГО САМОГО масиву, який зараз піде в базу.
     Інакше підсумок обіцяв би оновлення там, де запис не стався. */
  rows.forEach((r: Json) => out.touched.push({
    id: String(r.account_id || ''), name: String(r.name || ''),
    /* Нуль і «не приїхало» для переліку — одне й те саме: рядок
       однаково стоятиме без суми. */
    spend: num(r.spend_today) ?? 0, cur: String(r.currency || ''),
    status: String(r.status || ''), err: String(r.sync_error || '') }));

  await pgUpsert(base, hdr, 'fb_accounts', 'created_by,account_id', rows);
  /* Історія — окремою таблицею й окремим ризиком. Її може ще не бути
     (ALTER з FB_SYNC.sql не виконано), і це не привід втратити все
     інше, що ми щойно дізнались про кабінети. Але й мовчати не
     будемо: причина їде у відповідь функції, а сторінка її показує. */
  try {
    await pgUpsert(base, hdr, 'fb_spend_daily', 'created_by,account_id,day', dayRows);
    out.days = dayRows.length;
  } catch (e) {
    out.historyError = (e as Error).message;
  }
  await saveSnap(base, hdr, t, snapRows, snapSeen, now, out);
  await saveModeration(base, hdr, modRows, out);
  await savePages(base, hdr, t, pageUse, now);
  /* Саме тут і була б вада: у звуженому прогоні цей виклик оголосив би
     втраченими всі кабінети токена, крім обраного. */
  if (!narrowed) await markMissing(base, hdr, t, accs.map(a => String(a.account_id || '')), alerts);
  await noteChanges(base, hdr, t.team_name || '', t.created_by, changes);
  await markToken(base, hdr, t, 'ok', `Sees ${accs.length} ad account(s)`, alerts);
  return out;
}

/* ═════ СТОРІНКИ, З ЯКИХ КРУТЯТЬ ═════

   Питання «а з яких Сторінок узагалі йде реклама» досі не мало де
   з'явитись: номер Сторінки зашитий у кожному оголошенні, але щоб його
   побачити, треба було відкрити оголошення в Ads Manager.

   Тепер він приїжджає разом зі статусами, тим самим запитом, і
   складається в окрему таблицю: Сторінка, кабінет, скільки оголошень і
   постів. Одна Сторінка на десять кабінетів — це видно згори й лише
   згори; бан такої Сторінки забирає всі десять одразу.

   Назву й права беремо з /me/accounts — один запит на токен. Сторінки,
   якої там немає, ми не бачимо: лишається номер і чесне «доступу
   немає». Саме цим і корисне: список показує не тільки те, чим ви
   керуєте, а й те, чим крутите НЕ керуючи. */
async function savePages(base: string, hdr: Json, t: TokenRow,
                         use: Map<string, Map<string, PageUse>>, now: string): Promise<void> {
  if (!use.size) return;

  /* Що з цих Сторінок системний користувач справді має. Відмова тут —
     не привід нічого не записати: номери Сторінок ми знаємо й без
     нього, а «доступу немає» — теж відповідь, і саме та, заради якої
     на цей список дивляться. */
  const mine = new Map<string, { name: string; tasks: string[] }>();
  if ([...use.values()].some(m => m.size)) {
    try {
      const j = await graph('/me/accounts', t.token, { fields: 'id,name,tasks', limit: 200 });
      (Array.isArray(j.data) ? j.data : []).forEach((x: Json) => mine.set(String(x.id), {
        name: String(x.name || ''),
        tasks: Array.isArray(x.tasks) ? x.tasks.map(String) : []
      }));
    } catch (_e) { /* без назв, але з номерами */ }
  }

  const rows: Json[] = [];
  for (const [account, pages] of use) {
    for (const [pageId, u] of pages) {
      const has = mine.get(pageId);
      rows.push({
        created_by: t.created_by, team_name: t.team_name,
        account_id: account, page_id: pageId,
        page_name: has ? (has.name || null) : null,
        can_moderate: has ? has.tasks.some(x => x === 'MODERATE' || x === 'MANAGE') : false,
        ads: u.ads, posts: u.posts.size, seen_at: now
      });
    }
  }
  try {
    if (rows.length)
      await pgUpsert(base, hdr, 'fb_cabinet_pages', 'created_by,account_id,page_id', rows);
    /* Прибираємо те, чого цього разу не було: оголошення перевели на
       іншу Сторінку, і стара має зникнути зі списку, а не висіти в
       ньому вічно. Видаляємо ТІЛЬКИ по кабінетах, які щойно обійшли —
       ті, до яких не дійшли черги, не чіпаємо. */
    const ids = [...use.keys()].filter(x => /^\d+$/.test(x));
    if (ids.length) {
      await fetch(base + '/rest/v1/fb_cabinet_pages'
        + '?created_by=eq.' + encodeURIComponent(t.created_by)
        + '&account_id=in.(' + ids.join(',') + ')'
        + '&seen_at=lt.' + encodeURIComponent(now), {
        method: 'DELETE', headers: { ...hdr, Prefer: 'return=minimal' }
      });
    }
  } catch (_e) { /* список Сторінок — надбудова, не привід валити імпорт */ }
}

/* ── знімок активних оголошень ──

   Пишемо його тут, а не в fb-rules, бо дані вже в руках: другий похід у
   Facebook за тим самим — це просто подвійна витрата лімітів.

   Таблиці може ще не бути (FB_RULES.sql не виконано) — і це не привід
   валити імпорт: кабінети важливіші за правила. Причина їде у відповідь
   функції, а сторінка Rules прямо каже, чого бракує.

   Прибираємо те, чого цього разу не було: оголошення вимкнули або
   видалили, і в знімку йому місця немає — інакше правило вимикало б
   уже вимкнене й писало про це в Telegram. Видаляємо ТІЛЬКИ по
   кабінетах, які щойно обійшли. */
/* Колонки, яких у старій таблиці немає. Писати знімок цілком і
   відмовитись від нього через дві нові колонки було б найгіршим з
   можливого: на знімку стоять ПРАВИЛА, тобто автопауза перестала б
   працювати через картинку в інтерфейсі.

   Тому два заходи: з колонками, а на скаргу саме про них — без них.
   І нотатка назовні, бо іконки інакше просто не зʼявляться, а причини
   не буде видно ніде. */
const SNAP_PIC_COLS = ['thumb_url', 'image_url'];
/* Дата старту/кінця адсета — так само необовʼязкові: база без них
   пише знімок без них, а не губить його цілком. */
const SNAP_TIME_COLS = ['adset_start_time', 'adset_end_time'];

async function snapWrite(base: string, hdr: Json, rows: Json[],
                         out: Outcome): Promise<void> {
  let cur = rows;
  /* Кожна група необовʼязкових колонок відпадає сама, лише коли база
     назвала саме її: двох спроб на дві групи вистачає. */
  for (let i = 0; i < 3; i++) {
    try {
      await pgUpsert(base, hdr, 'fb_ad_today', 'created_by,ad_id', cur);
      return;
    } catch (e) {
      const m = String((e as Error).message || '');
      const grp = [SNAP_PIC_COLS, SNAP_TIME_COLS].find(g => g.some(c => m.includes(c)));
      if (!grp || i === 2) throw e;
      cur = cur.map(r => {
        const c: Json = { ...r };
        grp.forEach(k => { delete c[k]; });
        return c;
      });
      if (grp === SNAP_PIC_COLS)
        out.picNote = 'creative pictures need two columns — run the ALTER TABLE '
          + 'for fb_ad_today from FB_RULES.sql';
    }
  }
}

async function saveSnap(base: string, hdr: Json, t: TokenRow, rows: Json[],
                        seen: string[], now: string, out: Outcome): Promise<void> {
  if (!seen.length) return;
  try {
    if (rows.length) await snapWrite(base, hdr, rows, out);
    const ids = seen.filter(x => /^\d+$/.test(x));
    if (ids.length) {
      const res = await fetch(base + '/rest/v1/fb_ad_today'
        + '?created_by=eq.' + encodeURIComponent(t.created_by)
        + '&account_id=in.(' + ids.join(',') + ')'
        + '&seen_at=lt.' + encodeURIComponent(now), {
        method: 'DELETE', headers: { ...hdr, Prefer: 'return=minimal' }
      });
      if (!res.ok) throw new Error(await res.text().catch(() => 'HTTP ' + res.status));
    }
    out.snapshot = rows.length;
  } catch (e) {
    out.snapshotError = (e as Error).message;
  }
}

/* ── журнал модерації креативів ──
   Дописуємо лише НОВЕ: ключ (created_by, ad_id, status), і на
   повторі база мовчки пропускає рядок (ignore-duplicates). Тож перша
   дата, коли оголошення побачили з цим статусом, не переписується.

   Таблиці може ще не бути (CREATIVE_MODERATION.sql не виконано) — це
   не привід валити синк: кабінети й правила важливіші. Причина їде у
   відповідь функції. */
const crKey = (v: unknown) => String(v == null ? '' : v).trim().toLowerCase()
  .replace(/\.(mp4|mov|m4v|webm|avi|jpe?g|png|gif|webp)$/, '').replace(/[-\s]+/g, '_');

async function saveModeration(base: string, hdr: Json, rows: Json[], out: Outcome): Promise<void> {
  if (!rows.length) return;
  try {
    for (let i = 0; i < rows.length; i += 500) {
      const res = await fetch(base + '/rest/v1/fb_ad_moderation?on_conflict=created_by,ad_id,status', {
        method: 'POST',
        headers: { ...hdr, Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify(rows.slice(i, i + 500))
      });
      if (!res.ok) throw new Error(await res.text().catch(() => 'HTTP ' + res.status));
    }
    out.moderation = rows.length;
  } catch (e) {
    const m = (e as Error).message || '';
    out.moderationError = /fb_ad_moderation|does not exist|42P01/i.test(m)
      ? 'no moderation log yet — run CREATIVE_MODERATION.sql' : m;
  }
}

/* ── кабінет, який зник ──

   Токен перестав бачити кабінет: його забрали в БМ, відкликали доступ,
   закрили. Рядок при цьому НЕ видаляємо, і це свідомо.

   Видалити означало б втратити все, що ти до нього дописав — агента,
   профіль, логін, нотатку, — і зробити це мовчки. А ще список просто
   зменшився б, і зрозуміти, котрого кабінета не стало, було б нізвідки:
   зникле не лишає сліду.

   Тому ставимо дату, коли перестали бачити. Дані лишаються останніми
   відомими, на сторінці такий рядок підписаний, і рішення видаляти —
   твоє, а не автоматики.

   Позначаємо ТІЛЬКИ після успішного перелічення. Якщо Facebook відмовив
   або ми вперлись у ліміт, ми не знаємо, що зникло, а що просто не
   приїхало, — і мовчазно позначити весь парк було б найгіршим, що ця
   функція може зробити. */
async function markMissing(base: string, hdr: Json, t: TokenRow,
                           seen: string[], alerts: Alert[]): Promise<void> {
  try {
    let q = 'fb_accounts?token_id=eq.' + t.id + '&missing_since=is.null';
    // Номери кабінетів — цифри, тож лапки й екранування тут ні до чого.
    const ids = seen.filter(x => /^\d+$/.test(x));
    if (ids.length) q += '&account_id=not.in.(' + ids.join(',') + ')';

    /* Спершу дивимось, КОГО саме зараз позначимо, і лише потім
       позначаємо. Після PATCH цього вже не дізнатись: фільтр
       missing_since=is.null більше їх не знайде, і сказати, що саме
       зникло, буде нізвідки.

       Саме тут була діра. Позначка ставилась мовчки: у базі все
       правильно, а людина дізнавалась про зниклий кабінет тільки якщо
       сама його шукала — і то не завжди, бо зріз «Live» такі рядки не
       показує. Зникнення кабінета — новина того ж рівня, що й бан, і
       має приходити так само. */
    let rows: Json[] = [];
    try { rows = await pgGet(base, hdr, q + '&select=account_id,name,status'); }
    catch (_e) { /* не перелічили — позначку все одно ставимо */ }

    const res = await fetch(base + '/rest/v1/' + q, {
      method: 'PATCH', headers: { ...hdr, Prefer: 'return=minimal' },
      body: JSON.stringify({ missing_since: new Date().toISOString() })
    });
    if (!res.ok || !rows.length) return;

    rows.forEach((r: Json) => {
      const name = cabTag(r, t);
      alerts.push({ owner: t.created_by, name, kind: 'bad',
        text: name + ' — the token no longer sees this cabinet' });
    });

    /* Окремий kind. Стрічка станів рахує тільки kind='state', тож
       зникнення її не збиває, але в історії кабінета й у тостах воно
       зʼявляється — саме там, де його шукатимуть. */
    if (t.team_name) {
      try {
        await fetch(base + '/rest/v1/account_events', {
          method: 'POST', headers: { ...hdr, Prefer: 'return=minimal' },
          body: JSON.stringify(rows.map((r: Json) => ({
            team_name: t.team_name, account_id: String(r.account_id),
            kind: 'gone', to_state: 'issue',
            from_state: r.status ? (EV_WORD[String(r.status)] || 'issue') : null,
            note: 'The token stopped seeing this cabinet. The numbers stay as last seen.',
            source: 'fb'
          })))
        });
      } catch (_e) { /* стрічка — надбудова */ }
    }
  } catch (_e) { /* позначка — не привід завалити імпорт */ }
}

/* Стан самого токена тримаємо свіжим: саме сюди дивляться, коли імпорт
   раптом привіз порожнечу. */
/* Токен, який перестав працювати, — це тиша всіх тиш: поки він
   мертвий, жодне інше сповіщення вже не прийде, бо приходити нема з
   чого. Кабінети при цьому виглядають так само, як учора, і саме тому
   про сам токен треба сказати окремо й одразу.

   Говоримо лише про ЗМІНУ: щогодинне «токен усе ще протух» читають
   двічі, а потім вимикають бота. Перша поява токена теж не подія —
   він щойно доданий, і його стан людина бачить на екрані. */
async function markToken(base: string, hdr: Json, t: TokenRow,
                         status: string, note: string,
                         alerts?: Alert[]): Promise<void> {
  const was = String(t.status || '');
  if (alerts && was && was !== status) {
    const bad = status !== 'ok';
    alerts.push({ owner: t.created_by, name: t.label, kind: bad ? 'bad' : 'good',
      text: bad
        ? 'Token \u00ab' + t.label + '\u00bb — ' + status + (note ? ' (' + note + ')' : '')
        : 'Token \u00ab' + t.label + '\u00bb works again' });
  }
  try {
    await fetch(base + '/rest/v1/fb_tokens?id=eq.' + t.id, {
      method: 'PATCH', headers: { ...hdr, Prefer: 'return=minimal' },
      body: JSON.stringify({ status, status_note: note, checked_at: new Date().toISOString() })
    });
  } catch (_e) { /* не привід валити імпорт */ }
}

/* ═══════════ КАБІНЕТИ ОНОВЛЮЮТЬСЯ ЛИШЕ РУКАМИ ═══════════

   Темпу розкладу тут більше немає — немає і самого розкладу для
   кабінетів. Вхід за спільним секретом БЕЗ явного запиту людини
   відхиляється: жодного запиту до Facebook, жодного запису.

   ЩО ЦЕ ЗНАЧИТЬ ДЛЯ РЕШТИ, і це не дрібниці:
     • правила автопаузи читають знімок fb_ad_today, а пише його саме
       синк — отже вони судять по цифрах від останнього Sync now;
     • сповіщення про бани й зміни стану народжуються в синку, тож
       приходять тоді, коли його запустили;
     • обхід коментарів (fb-comments) від синку не залежить і працює
       за своїм розкладом.

   ОДИН ВИНЯТОК, І ВІН ТЕЖ РУЧНИЙ. Бот у Telegram не має токена
   людини: кнопку «оновити зараз» він проводить cron-ключем із полем
   owner і on_demand. За цим входом стоїть натиснута людиною кнопка —
   тобто рівно той ручний режим, про який і йдеться, просто з іншого
   екрана. Повний прогін без звуження до власника таким не є: саме він
   і був розкладом. */

/* Скільки кабінетів перелічуємо у відповіді. Решта лишається числом:
   перелік на триста рядків — це вже не підсумок. */
const TOUCHED_MAX = 60;

/* ═══════════ TELEGRAM ═══════════

   Пишемо, ТІЛЬКИ коли є що сказати. Щогодинне «все гаразд» перестають
   читати на третій день, а разом з ним перестають помічати те єдине
   повідомлення, заради якого все й робилось.

   Через це сповіщення йдуть лише про ЗМІНИ: кабінет змінив стан або
   відхилених оголошень стало більше, ніж було. «У тебе 120
   відхилених» щогодини — найкоротший шлях до вимкненого бота.

   Кожному своє: кабінети належать конкретним баєрам (created_by
   токена), і адресати беруться з tg_links. Хто себе не прив'язав —
   того просто немає в розсилці, це вибір людини, а не помилка.

   Токен бота живе в секретах функції. У дашборді йому не місце: це
   статичний сайт, який відкриває вся команда. */

const TG_MAX = 20;     // скільки кабінетів перелічуємо поіменно
const TG_LIMIT = 3900; // межа Telegram — 4096, лишаємо запас

/* СКІЛЬКИ ЩЕ КРУТИТЬСЯ.

   «+3 відхилених» саме собою не каже головного: чи кабінет ще працює.
   Три відхилених із сорока — робочий момент; три з трьох — кабінет
   став, і бігти треба зараз. Досі, щоб дізнатись різницю, треба було
   лишити телефон і відкрити дашборд.

   Нуль пишемо словами й окремо: рядок «0 ad(s) still running» серед
   інших чисел прочитується як ще одна цифра, а це не цифра, це тривога. */
function stillRunning(r: Json): string {
  /* null і нуль тут — протилежні речі, а Number(null) дає нуль. Без
     цієї перевірки «ми не знаємо, скільки крутиться» пішло б у
     Telegram як «не крутиться нічого» — хибна тривога о третій ночі. */
  const raw = r?.ads_active;
  if (raw == null) return '';
  const live = Number(raw);
  if (!Number.isFinite(live)) return '';
  return live > 0 ? '  \u00b7 ' + live + ' still running'
                  : '  \u00b7 NOTHING running now';
}

function tgText(list: Alert[]): string {
  const bad = list.filter(a => a.kind === 'bad');
  const head = (bad.length ? 'Кабінети: ' + bad.length + ' потребують уваги'
                           : 'Кабінети: є зміни') + '\n\n';
  const mark = (a: Alert) => (a.kind === 'bad' ? '\u26a0 ' : '\u2705 ') + a.text;
  // Спершу погане: саме через нього відкривають повідомлення.
  const sorted = bad.concat(list.filter(a => a.kind !== 'bad'));
  const lines = sorted.slice(0, TG_MAX).map(mark);
  const tail = () => {
    const rest = sorted.length - lines.length;
    return rest > 0 ? '\n\n\u2026і ще ' + rest + '. Решта — у дашборді, вкладка Cabinets.' : '';
  };
  while (lines.length > 1 && (head + lines.join('\n') + tail()).length > TG_LIMIT) lines.pop();
  return head + lines.join('\n') + tail();
}

async function tgPost(token: string, chat: string, text: string): Promise<string> {
  try {
    const res = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      // Без parse_mode навмисно: назви кабінетів рясніють дужками й
      // підкресленнями, а розмітка Telegram на них спотикається і
      // відповідає 400. Текст і так читається.
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true, ...tgKeysFor(chat) })
    });
    if (res.ok) return 'sent';
    let why = 'HTTP ' + res.status;
    try { why = (await res.json()).description || why; } catch (_e) { /* хай буде код */ }
    return 'failed: ' + why;
  } catch (e) {
    return 'failed: ' + (e as Error).message;
  }
}

async function tgSend(base: string, hdr: Json, alerts: Alert[]): Promise<string> {
  if (!alerts.length) return 'nothing to report';
  const token = Deno.env.get('TG_BOT_TOKEN') || '';
  if (!token) return 'not configured';

  const out: string[] = [];
  // Спільний чат бачить усе — на те він і спільний. Немає — не біда.
  const shared = Deno.env.get('TG_CHAT_ID') || '';
  if (shared) out.push('shared:' + await tgPost(token, shared, tgText(alerts)));

  const byOwner = new Map<string, Alert[]>();
  alerts.forEach(a => {
    if (!a.owner) return;
    const list = byOwner.get(a.owner);
    if (list) list.push(a); else byOwner.set(a.owner, [a]);
  });
  if (!byOwner.size) return out.join(' | ') || 'nobody to notify';

  let links: { user_id: string; chat_id: string }[] = [];
  try {
    const res = await fetch(base + '/rest/v1/tg_links?select=user_id,chat_id&chat_id=not.is.null',
      { headers: hdr });
    if (res.ok) links = await res.json();
  } catch (_e) { /* таблиці може не бути — тоді нікому писати */ }

  const chats = new Map(links.map(l => [l.user_id, l.chat_id]));
  let sent = 0, unlinked = 0;
  const fails: string[] = [];
  for (const [owner, list] of byOwner) {
    const chat = chats.get(owner);
    if (!chat) { unlinked++; continue; }
    const r = await tgPost(token, chat, tgText(list));
    if (r === 'sent') sent++; else fails.push(r);
  }
  out.push('buyers: ' + sent + ' sent'
    + (unlinked ? ', ' + unlinked + ' not linked' : '')
    + (fails.length ? ', ' + fails.length + ' failed (' + fails[0] + ')' : ''));
  return out.join(' | ');
}

/* Перевірка звʼязку, яку просять саме тоді, коли все налаштовано, але
   ще жодного разу нічого не приходило — і незрозуміло, чи це тиша від
   того, що новин немає, чи від того, що щось не так.

   Пишемо ТІЛЬКИ в чат того, хто натиснув. Не в спільний: тест має
   перевіряти звʼязок, а не смикати команду. І маршрут навмисно той
   самий, що в справжніх сповіщень — секрет, tg_links, tgPost: інакше
   він перевіряв би не те, що треба. */
async function tgTest(base: string, hdr: Json, owner: string): Promise<Json> {
  const token = Deno.env.get('TG_BOT_TOKEN') || '';
  if (!token) return { test: 'not configured',
    note: 'TG_BOT_TOKEN is not set in the fb-sync secrets — the function has nothing to send with' };

  let chat = '';
  try {
    const res = await fetch(base + '/rest/v1/tg_links?select=chat_id&user_id=eq.'
      + encodeURIComponent(owner) + '&limit=1', { headers: hdr });
    if (!res.ok) return { test: 'no links table',
      note: 'tg_links is not there yet — run TELEGRAM.sql' };
    chat = String(((await res.json())[0] || {}).chat_id || '');
  } catch (e) {
    return { test: 'failed', note: (e as Error).message };
  }
  if (!chat) return { test: 'not linked',
    note: 'Your Telegram is not connected — press Connect Telegram above and start the bot' };

  const r = await tgPost(token, chat,
    '\u2705 Перевірка звʼязку з дашборда.\n\n'
    + 'Якщо ти це читаєш — сповіщення про кабінети прийдуть сюди ж: '
    + 'зміна стану кабінета й нові відхилення. Щогодинного «все гаразд» не буде.');
  return { test: r, shared: false };
}

/* ── ЩО FACEBOOK КАЖЕ ПРО ГРОШІ ПО КАРТЦІ, І ЧОГО НЕ КАЖЕ ──

   Тут була кнопка-розвідка: вона питала Graph, чи віддасть він списання
   з картки. Своє вона відпрацювала, відповідь відома, і тримати
   діагностику в картці кожного кабінета сенсу більше немає. Записуємо
   знайдене, щоб ніхто не шукав це вдруге.

   НЕМАЄ ВЗАГАЛІ. transactions, invoices і adspaymentcycle відповіли
   однаково: «(#100) Tried accessing nonexisting field». Це не про
   права — брак доступу звучить як «(#200) Requires ... permission», а
   «nonexisting field» означає, що такого ребра в API просто немає.
   Жодні права адміністратора його не створять, і списань списком —
   сум, дат, Paid / Failed — Marketing API не віддає.

   metadata=1 на кабінеті теж мовчить: вузол відповідає, але переліку
   своїх полів і ребер не дає.

   ЩО Є: balance (нараховано й ще не списано), amount_spent (за весь
   час), spend_cap, currency, account_status, is_prepay_account. Усе це
   fb-sync і так забирає щопрогону списком кабінетів — саме з balance
   береться «Not charged yet» у картці кабінета.

   І ЩЕ ОДНЕ, заради чого все й затівалось: funding_source_details у
   відповідь НЕ ПОТРАПЛЯЄ, щойно кабінет забанили. Facebook мовчки його
   не віддає — і саме тому картка перетворювалась на прочерк. Лікує це
   keepCard вище, а не права. */

/* ── вхід ── */
/* Стукаємо в fb-rules її ж ключем розкладу. Адресу виводимо з
   SUPABASE_URL — окремий запис у Vault заради неї був би ще одним
   місцем, яке можна забути заповнити.

   ЧЕКАЄМО КОРОТКО, І ЦЕ ГОЛОВНЕ. Перший варіант чекав на повну
   відповідь — і це була вада, яка могла зупинити саму синхронізацію.
   У fb-sync свій дедлайн на 110 секунд, у fb-rules власний такий
   самий, а розклад дає на ВЕСЬ виклик 120 (timeout_milliseconds у
   FB_SYNC_CRON.sql). Два дедлайни підряд у ці 120 не влазять, тож на
   великому парку net.http_post обривав би з'єднання, і в журналі
   розкладу це читалось би як «синхронізація не працює» — хоч свою
   частину вона вже зробила.

   Тому даємо правилам двадцять секунд і не більше. Обрив за цією
   межею НЕ означає, що правила не відпрацювали: це окремий виклик
   функції, він живе своїм життям і дороблює до кінця. Ми лише
   перестаємо на нього дивитись.

   І на помилці не падаємо: синхронізація вже зробила своє, і зривати
   її звіт через мовчання правил було б гірше за коротке «не вийшло» в
   тому ж звіті. */
const RULES_WAIT_MS = 20_000;

async function runRules(cron: boolean): Promise<string> {
  if (!cron) return 'skipped: not a scheduled run';
  const key = Deno.env.get('RULES_CRON_SECRET') || '';
  if (!key) return 'not configured: set RULES_CRON_SECRET for fb-sync too';
  const url = (Deno.env.get('SUPABASE_URL') || '') + '/functions/v1/fb-rules';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-cron-key': key },
      body: '{}',
      signal: AbortSignal.timeout(RULES_WAIT_MS)
    });
    const j = await res.json().catch(() => null) as Json | null;
    if (!res.ok) return 'failed: HTTP ' + res.status
      + (j && j.error ? ' — ' + String(j.error) : '');
    const paused = Number(j?.paused) || 0;
    const would = Number(j?.would_pause) || 0;
    return 'ok: ' + paused + ' paused, ' + would + ' reported';
  } catch (e) {
    /* Обрив за НАШОЮ ж межею — не помилка: правила пішли працювати, ми
       просто не дочекались відповіді. Плутати це зі справжньою
       невдачею не можна, інакше у звіті щоразу стояло б «failed» там,
       де все гаразд. */
    const err = e as Error;
    return err.name === 'TimeoutError' || /abort|timeout/i.test(err.message || '')
      ? 'started: still running after ' + (RULES_WAIT_MS / 1000) + 's, not waiting'
      : 'failed: ' + err.message;
  }
}

Deno.serve(async (req) => {
  // OPTIONS — найперше й без жодних умов: без CORS-заголовків на
  // preflight браузер не покаже навіть тексту помилки.
  if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers: CORS });
  try {
    return await handle(req);
  } catch (e) {
    return reply({ error: 'unhandled: ' + (e as Error).message }, 500);
  }
});

async function handle(req: Request): Promise<Response> {
  const base = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const svc = Deno.env.get('SERVICE_ROLE_KEY')
    || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

  /* Ключ сервісної ролі тут потрібен завжди — без нього не прочитати
     fb_tokens.token, а він навмисно закритий навіть від власника.
     Тому межі ставить не ключ, а перевірений uid того, хто покликав. */
  if (!svc) return reply({
    error: 'SERVICE_ROLE_KEY is not set in the function secrets' }, 400);
  const hdr: Json = { apikey: svc, Authorization: 'Bearer ' + svc,
                      'content-type': 'application/json' };

  let onlyOwner = '';
  let cron = false;
  let onlyToken = 0;
  /* Два способи звузити прогін. Кабінети — поіменно; браузер — усі
     токени, у назві яких він другим шматком (Агент_Браузер_БМ). */
  let onlyAccounts = new Set<string>();
  let onlyBrowser = '';

  const cronKey = req.headers.get('x-cron-key') || '';
  if (cronKey) {
    const want = Deno.env.get('CRON_SECRET') || '';
    if (!want) return reply({ error: 'scheduled run is not configured: set CRON_SECRET' }, 400);
    if (!sameSecret(cronKey, want)) return reply({ error: 'bad cron key' }, 401);
    cron = true;
  } else {
    const auth = req.headers.get('Authorization') || '';
    if (!auth) return reply({ error: 'no authorization header' }, 401);
    onlyOwner = await whoAmI(base, anon, auth);
    if (!onlyOwner) return reply({ error: 'could not verify who is calling' }, 401);
  }

  let wantTest = false;
  let wantCheck = false;
  let onDemand = false;
  let askOwner = '';
  try {
    const body = await req.json();
    onlyToken = Number(body?.token_id || 0) || 0;
    wantCheck = body?.check === true;
    /* Номери кабінетів — лише цифри. Чистимо тут, а не нижче: у запит
       вони підуть як частина фільтра, і що завгодно інше там зайве. */
    onlyAccounts = new Set((Array.isArray(body?.accounts) ? body.accounts : [])
      .map((x: unknown) => String(x).replace(/^act_/, '').trim())
      .filter((x: string) => /^\d+$/.test(x)));
    onlyBrowser = String(body?.browser || '').trim().toLowerCase();
    wantTest = body?.test === true;
    onDemand = body?.on_demand === true;
    askOwner = String(body?.owner || '').trim();
  } catch (_e) { /* тіла може не бути */ }

  /* ОНОВЛЕННЯ НА ЗАПИТ, АЛЕ НЕ З БРАУЗЕРА.

     Бот у Telegram показує те, що привіз останній прогін, — і поки
     прогін був щогодинним, кнопка «Зведення» віддавала числа годинної
     давності. Підпис про вік під відповіддю був, та людині потрібні
     свіжі числа, а не точний вік старих.

     Токена людини бот не має: він ходить ключем сервісної ролі й
     спільним секретом розкладу. Тому запит «оновити кабінети цього
     баєра зараз» приходить із cron-ключем і полем owner.

     З БРАУЗЕРНОГО ВХОДУ owner ІГНОРУЄТЬСЯ. Там межу ставить
     перевірений uid, і дозволити переписати його тілом запиту
     означало б дати одному баєру синхронізувати чужі токени — тобто
     рівно те, від чого вся ця функція й звужується. */
  if (cron && askOwner) {
    if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(askOwner))
      return reply({ error: 'owner must be a uuid' }, 400);
    onlyOwner = askOwner;
  }
  /* «На запит» без звуження — це повний прогін без темпу, тобто спосіб
     обійти розклад. Такого входу не буває: або звужено до баєра, або
     це звичайний прогін за розкладом. */
  if (onDemand && !onlyOwner) onDemand = false;

  /* Тестове повідомлення — дія людини й тільки людини. З розкладу воно
     не має сенсу: нікому буде його читати, а розсилати тест щогодини —
     найкоротший шлях до вимкненого бота. */
  if (wantTest) {
    if (cron) return reply({ error: 'the test message is for a person, not for the schedule' }, 400);
    return reply(await tgTest(base, hdr, onlyOwner));
  }

  /* ЗУПИНКА ДЛЯ РОЗКЛАДУ — ТУТ, ДО ВСЬОГО.

     Раніше тут вирішувалось «чи не зарано»; тепер відповідь на вхід за
     розкладом одна й та сама. Відхиляємо ДО того, як піти по токени й
     у Facebook: за кожен зайвий запит платить ліміт самого кабінета.

     Задачу в базі варто зняти (select cron.unschedule('fb-sync-hourly')),
     але поки вона стоїть, кожен її стук приходить сюди й нічого не
     коштує. */
  if (cron && !onDemand) {
    return reply({ fn: FN_VERSION, cron: true, skipped: 'manual only',
      tokens: 0, accounts: 0, changed: 0,
      note: 'cabinets refresh only when a person asks: Sync now in the dashboard, '
          + 'or the bot button (cron key with owner + on_demand). '
          + "Drop the schedule with select cron.unschedule('fb-sync-hourly')." });
  }

  /* ПОРЯДОК ТОКЕНІВ — ЗА ДАВНІСТЮ, А НЕ ЗА НОМЕРОМ. Це не косметика.

     Прогін має дві межі, на яких він виходить достроково: власний
     дедлайн (110 с) і ліміт Facebook (далі по списку буде те саме,
     тож ламаємось). Обидві лишають ХВІСТ списку необійденим.

     А список завжди починався з id.asc — тобто з тих самих токенів.
     Виходить стабільне голодування: перші синхронізуються щоразу,
     останні НІКОЛИ. Саме так у боті зʼявилось «усе не старіше за 11
     днів»: кабінети наприкінці списку не оновлювались із того дня,
     коли прогін востаннє встиг дійти до них.

     Найгірше, що мовчало це бездоганно: `more` у відповіді є, але
     читає її хіба той, хто щойно натиснув Sync now.

     checked_at кожному токену проставляє markToken — на будь-якому
     результаті: ok, протух, немає кабінетів. Тому «найдавніше
     перевірений» це чесне «найдовше чекав», а nullsfirst ставить
     наперед щойно доданий токен, який не перевіряли жодного разу.
     id.asc лишається другим ключем, щоб порядок був визначений, коли
     час однаковий. */
  let q = 'fb_tokens?select=id,label,token,created_by,team_name,status,checked_at'
        + '&order=checked_at.asc.nullsfirst,id.asc';
  if (onlyOwner) q += '&created_by=eq.' + encodeURIComponent(onlyOwner);
  if (onlyToken) q += '&id=eq.' + onlyToken;

  let tokens: TokenRow[];
  try {
    tokens = await pgGet(base, hdr, q) as TokenRow[];
    /* Браузер відбираємо вже тут, а не запитом: він живе не окремим
       стовпчиком, а другим шматком назви токена, і розбирати її вміє
       лише tokenBrowser. Один розбір на обидва місця — одна правда. */
    if (onlyBrowser) tokens = tokens.filter(t =>
      tokenBrowser(t).toLowerCase() === onlyBrowser);

  } catch (e) {
    const msg = (e as Error).message;
    return reply({ error: /fb_tokens|does not exist/i.test(msg)
      ? 'token storage does not exist yet — run FB_TOKENS.sql' : msg }, 500);
  }

  /* tokens_total — СКІЛЬКИ ТОКЕНІВ УЗЯЛИ В РОБОТУ, на відміну від
     tokens, тобто скількох пройшли до кінця. Два різні числа, і без
     другого екран не може відрізнити «токенів немає» від «жоден не
     вдався»: він бачив нуль і в тому, і в тому випадку й радив
     додати токен людині, у якої їх десяток. */
  if (!tokens.length) return reply({ cron, tokens: 0, tokens_total: 0,
    accounts: 0, changed: 0, note: 'no tokens to sync' });

  /* ═══ ЧИ ЖИВИЙ ТОКЕН — І БІЛЬШЕ НІЧОГО ═══

     Стан токена писав лише повний прогін: щоб дізнатись, що токен
     мертвий, треба було синхронізувати всі його кабінети. А прогін має
     свій дедлайн і ламається на ліміті Facebook, тож хвіст списку
     лишався з тим станом, який йому виставили тижні тому — у списку
     стояли зелені кружечки на кабінетах, яких давно немає.

     Перевірка коштує два запити на токен (debug_token і список
     кабінетів) і НЕ пише нічого, крім діагностики самого токена: ні
     знімків, ні історії, ні рядків кабінетів.

     Класифікація та сама, що й при додаванні токена на сторінці:
     інакше один токен називався б по-різному залежно від того, звідки
     на нього подивитись.

     СПОВІЩЕНЬ ЗВІДСИ НЕ СЛАЄМО. markToken умів би, але людина саме
     зараз дивиться на цей список — надсилати їй у Telegram те, що вона
     читає з екрана, означає привчити вимикати бота. Зміни стану
     розсилає прогін, і це його робота.

     З розкладу цього входу немає: питання «чи живий» має адресата лише
     тоді, коли його хтось поставив. */
  if (wantCheck) {
    if (cron) return reply({ error: 'the check is for a person, not for the schedule' }, 400);
    const checked: Json[] = [];
    const until = Date.now() + DEADLINE_MS;
    for (const t of tokens) {
      if (Date.now() > until) break;
      let status = 'error', note = '', scopes: string[] = [];
      let expires: string | null = null;
      let accs: Json[] = [];
      try {
        const dbg = await graph('/debug_token', t.token, { input_token: t.token });
        const d = (dbg && dbg.data) || {};
        scopes = Array.isArray(d.scopes) ? d.scopes : [];
        expires = d.expires_at ? new Date(d.expires_at * 1000).toISOString() : null;
        /* Кабінети питаємо навіть у токена без потрібних прав: «права є,
           а кабінетів не видно» і «прав немає» — різні біди з різними
           ліками, і відрізнити їх можна лише спитавши. */
        try {
          const a = await graph('/me/adaccounts', t.token,
            { fields: 'id,name,account_status', limit: 200 });
          accs = (Array.isArray(a.data) ? a.data : []).map((x: Json) => ({
            id: x.id, name: x.name || '',
            status: x.account_status === 1 ? 'active' : 'inactive'
          }));
        } catch (_e) { /* не видно нічого — це теж діагноз, нижче */ }
        const missing = FB_NEED.filter(s => !scopes.includes(s));
        status = !d.is_valid ? 'error'
          : (expires && Date.parse(expires) < Date.now()) ? 'expired'
          : missing.length ? 'no-scopes'
          : !accs.length ? 'no-accounts'
          : 'ok';
        note = status === 'error' ? 'Facebook says this token is not valid'
          : status === 'expired' ? 'Expired'
          : status === 'no-scopes' ? 'Missing permissions: ' + missing.join(', ')
          : status === 'no-accounts'
            ? 'Permissions are fine, but no ad account is visible — check Add Assets on the system user'
            : 'Sees ' + accs.length + ' ad account(s)';
      } catch (e) {
        const g = e as GraphError;
        /* 190 — відкликаний або протухлий токен. Решта кодів це вже не
           про токен, а про запит, і називати їх «expired» означало б
           відправити людину перевипускати робочий токен. */
        status = g.code === 190 ? 'expired' : 'error';
        note = g.message || 'Facebook did not answer';
      }
      await markToken(base, hdr, t, status, note);
      /* Решту діагностики пише саме перевірка: markToken тримає лише
         стан, а права, строк і кабінети стоять поруч із ним на екрані й
         мусять бути з того самого погляду. */
      try {
        await fetch(base + '/rest/v1/fb_tokens?id=eq.' + t.id, {
          method: 'PATCH', headers: { ...hdr, Prefer: 'return=minimal' },
          body: JSON.stringify({ scopes, expires_at: expires, accounts: accs })
        });
      } catch (_e) { /* стан уже записаний — відповідь однаково чесна */ }
      checked.push({ id: t.id, label: t.label, status, note,
                     accounts: accs.length, expires_at: expires });
    }
    const left = tokens.length - checked.length;
    return reply({ fn: FN_VERSION, check: true, tokens: checked,
      /* Не дійшли — кажемо скільки. Мовчазний хвіст тут був би тією
         самою бідою, від якої ця перевірка й зʼявилась. Порядок у
         списку — «найдавніше перевірений перший», тож наступне
         натискання добере решту. */
      not_reached: left > 0 ? left : 0,
      note: left > 0
        ? 'Checked ' + checked.length + ' of ' + tokens.length
          + ' — ran out of time. Press Check again for the rest: the ones waiting longest go first.'
        : 'Checked ' + checked.length + ' token(s)' });
  }

  const deadline = Date.now() + DEADLINE_MS;
  const alerts: Alert[] = [];
  const touched: Touched[] = [];
  let accounts = 0, failed = 0, changed = 0, done = 0;
  let days = 0, noHistory = 0, historyError = '';
  let snapshot = 0, snapshotError = '', linkError = '';
  let archivedSkipped = 0;
  let picNote = '';
  const problems: string[] = [];
  let throttled = false;
  /* До яких токенів черга дійшла. Рахуємо на вході в тіло циклу, а не
     по done: токен, що впав із винятком, ОБІЙДЕНИЙ — просто невдало, і
     записувати його в «не дійшли» означало б двічі сказати про одну
     біду й сховати справжній хвіст. */
  const walked = new Set<number>();

  /* СКІЛЬКИ ЧАСУ ЗʼЇВ КОЖЕН ТОКЕН — і скільки з того пішло на Facebook.

     «Синхронізація довга» без цього числа не має адреси: один поганий
     токен із сотнею кабінетів виглядає точно так само, як рівномірно
     повільні всі. Міряємо тут, а не вгадуємо. */
  const timing: { label: string; ms: number; graph_ms: number; accounts: number }[] = [];
  const runStart = Date.now();

  /* МЕРТВІ ТОКЕНИ — НЕ НА КНОПЦІ. Токен, який Facebook уже назвав
     недійсним, на натисканні кнопки нічого не привезе, а чергу
     затримає. Пропускаємо, коли людина синхронізує свої токени
     (не один конкретний — тоді вона явно хоче спробувати саме його).
     Ожити він може тільки після перевірки (Check) — вона й поверне
     йому стан ok. Розклад їх і далі пробує. */
  const deadSkip = (!cron && !onlyToken)
    ? tokens.filter(t => DEAD_TOKEN.has(String(t.status || ''))) : [];
  const live = deadSkip.length ? tokens.filter(t => !deadSkip.includes(t)) : tokens;
  for (const t of deadSkip) walked.add(t.id);

  /* ТОКЕНИ — ПО TOKEN_PAR ОДНОЧАСНО. По черзі натискання кнопки на
     дев'яти токенах їло ~75 с: кожен ~8 с, а між ними — нічого. У
     кожного токена свій ліміт Facebook (свій системний користувач),
     тож кілька разом не їдять один одному квоту. Більше трьох — уже
     сплеск, і про всяк випадок не робимо. Черга одна: кожен робітник
     бере наступний токен, поки не скінчиться список, дедлайн або не
     впремось у ліміт. */
  let next = 0;
  const worker = async () => {
    while (next < live.length && !throttled && Date.now() <= deadline) {
      const t = live[next++];
      walked.add(t.id);
      await oneToken(t);
    }
  };
  const oneToken = async (t: TokenRow) => {
    let r: Outcome;
    const tStart = Date.now();
    try {
      r = await syncToken(base, hdr, t, deadline, alerts, onlyAccounts);
      timing.push({ label: t.label, ms: Date.now() - tStart,
                    graph_ms: r.graphMs, accounts: r.accounts });
    } catch (e) {
      // Один поганий токен не мусить зупиняти решту: у людини їх
      // десяток, і зупинятись на першому — найгірше з можливого.
      problems.push(t.label + ': ' + (e as Error).message);
      return;
    }
    done++;
    accounts += r.accounts; failed += r.failed; changed += r.changed;
    touched.push(...r.touched);
    days += r.days; noHistory += r.noHistory;
    snapshot += r.snapshot;
    archivedSkipped += r.archived;
    if (r.picNote && !picNote) picNote = r.picNote;
    if (r.snapshotError && !snapshotError) snapshotError = r.snapshotError;
    if (r.linkError && !linkError) linkError = r.linkError;
    if (r.historyError && !historyError) historyError = r.historyError;
    if (r.error) problems.push(t.label + ': ' + r.error);
    /* Порівняння зі станом минулого прогону відвалилось. Це не «трохи
       гірше»: без нього сповіщення не мають із чого взятись, і саме
       так вони одного разу вже зникли мовчки. */
    if (r.knownError)
      problems.push(t.label + ': cannot compare with the previous run, so no alerts '
        + 'can be raised for it — ' + r.knownError);
    if (r.throttled) {
      // Ліміт Facebook рахує навіть відмовлені запити. Далі по списку
      // буде те саме — нових токенів не беремо, доробить наступний прогін.
      throttled = true;
    }
  };
  await Promise.all(Array.from({ length: Math.min(TOKEN_PAR, live.length) }, worker));

  const telegram = await tgSend(base, hdr, alerts);

  /* Правила — ОДРАЗУ ПІСЛЯ знімка, тим самим прогоном.

     Раніше вони жили власним розкладом і читали знімок, який хтось
     колись поклав. Поки темп був щопівгодинний, це сходилось. Але
     темп налаштовується, і «вночі раз на чотири години» ламало все
     мовчки: правила прокидались щопівгодини, бачили знімок старший за
     свою межу і відмовлялись діяти. Тобто вибір «рідше синхронізувати»
     тихо вимикав нічні правила — саме тоді, коли на них і
     покладаються, бо вночі людина спить.

     Ланцюгом цього питання немає взагалі: скільки б разів на добу не
     ходила синхронізація, правила йдуть за нею й бачать знімок,
     якому секунди. */
  /* На запит людини правила НЕ запускаємо. Вони ходять на всіх
     власників разом і пишуть у Telegram — натиснута кнопка «Зведення»
     не мусить нікому нічого надсилати, а тим паче вимикати
     оголошення комусь іншому. Розклад їх запустить, як і раніше. */
  const rulesRun = onDemand ? 'skipped: on-demand refresh' : await runRules(cron);

  /* Про історію витрат кажемо одним рядком. Мовчання тут коштувало б
     дорого: вибір періоду на сторінці спирається саме на неї, і «чому
     за минулий тиждень нулі» має мати відповідь у тому ж місці, де
     натискають Sync. */
  const history = historyError
    ? (/fb_spend_daily|does not exist|42P01/i.test(historyError)
        ? 'no table yet — run the fb_spend_daily block from FB_SYNC.sql'
        : historyError)
    : days + ' day(s)' + (noHistory ? ', ' + noHistory + ' cabinet(s) gave none' : '');

  return reply({
    fn: FN_VERSION,
    cron, on_demand: onDemand, scoped: onlyOwner ? 'one owner' : 'all owners',
    tokens: done, tokens_total: tokens.length,
    accounts, failed, changed, throttled,
    /* СКІЛЬКИ ОБІЙШЛИ ЯК АРХІВНІ. Без цього рядка менше кабінетів у
       підсумку читалось би як збій синхронізації — а це свідомий
       обхід, і він економить час живим. */
    archived_skipped: archivedSkipped,
    /* Мертві токени, які кнопка пропустила, — поіменно: «чому цей
       кабінет не оновився» має відповідь тут же. */
    dead_skipped: deadSkip.map(t => t.label),
    /* Картинки креативів. «ok» означає, що колонки є; інакше тут
       стоїть те, що треба виконати. */
    creatives: picNote || 'ok',
    more: walked.size < tokens.length,
    /* ДО КОГО ЧЕРГА НЕ ДІЙШЛА — ПОІМЕННО. Поки тут стояло саме лише
       `more: true`, прогін міг роками не доходити до хвоста списку, і
       єдиним слідом був булевий прапорець у відповіді, яку ніхто не
       читає. Тепер видно, чиї саме числа зараз старі; наступний прогін
       почне з них, бо список упорядкований за давністю. */
    skipped: tokens.filter(t => !walked.has(t.id)).slice(0, 20).map(t => t.label),
    skipped_total: tokens.length - walked.size,
    /* ЧАС — щоб «довго» можна було полагодити, а не лише відчути.
       Найповільніші згори: саме вони й вирішують, чи вкладемось у
       дедлайн, і саме їх має сенс розглядати першими. */
    took_ms: Date.now() - runStart,
    slowest: timing.sort((a, b) => b.ms - a.ms).slice(0, 5),
    history,
    /* Знімок для правил. Мовчати про його відсутність не можна: без
       нього правила нічого не бачать, а виглядало б це як «правила не
       працюють», і шукали б у геть іншому місці. */
    /* Чому в знімку немає доменів. Окремим рядком, бо шукати причину
       доводиться в геть іншому місці, ніж брак самого знімка: там
       таблиця, тут поле запиту до Facebook. */
    domains: linkError || 'ok',
    snapshot: snapshotError
      ? (/fb_ad_today|does not exist|42P01/i.test(snapshotError)
          ? 'no table yet — run FB_RULES.sql' : snapshotError)
      : snapshot + ' active ad(s)',
    telegram,
    /* ЯКІ КАБІНЕТИ ОБІЙШЛИ — по спенду вниз, бо саме з цього боку на
       них і дивляться. Межа є: у людини їх бувають сотні, а відповідь
       функції читає браузер, не база. Хто не вліз — порахований, і про
       нього сказано числом, а не промовчано. */
    cabs: touched.sort((a, b) => b.spend - a.spend).slice(0, TOUCHED_MAX),
    cabs_total: touched.length,
    /* Чи пішли правила слідом. Мовчати не можна з тієї ж причини, що й
       про знімок: коли секрет не прописали, правила просто не
       запускаються — і це виглядає як «правила не працюють», а шукали
       б знову не там. */
    rules: rulesRun,
    problems: problems.slice(0, 10)
  });
}
