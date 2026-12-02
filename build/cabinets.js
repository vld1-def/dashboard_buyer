/* ═══════════ CABINETS ═══════════
   Сторінка парку кабінетів. Три джерела, і вони НЕ рівноцінні.

     Facebook (fb_accounts, наповнює fb-sync щогодини) — знає напевно,
       чи кабінет вимкнено і за що, скільки відкручено сьогодні, скільки
       живого всередині. До нього бан тут виявлявся єдиним способом: хтось
       помічав і ставив галочку руками. Забанений кабінет виглядав просто
       «тихим», як і той, що просто взяв вихідний.

     Гроші (daily_stats) — історія: скільки за період, коли вперше й
       востаннє. Facebook цього не дасть: він віддає сьогодні.

     Людина (accounts_mapping) — те, чого не знає ніхто інший: чий це
       агент, який профіль, логін, і «живий, але ми його відклали».

   У СПИСКУ РІВНО ТЕ, ЩО ТОКЕН БАЧИТЬ ЗАРАЗ — і нічого більше.

   Довго тут було інакше: рядки народжувались із accounts_mapping, тож
   у таблиці сиділи кабінети, про які ми не знали нічого, крім того, що
   колись хтось вписав їх руками. Стан у них угадувався з мовчання
   звітів, чисел усередині не існувало, і єдине, що вони робили —
   розбавляли список рядками, яким не можна вірити.

   Тепер accounts_mapping рядків НЕ породжує. Вона лишилась там, де
   справді потрібна: у ній записано те, чого Facebook не знає й не
   скаже — чий це агент, який профіль, логін, картка, нотатка. Це
   додається до живого кабінета, а не вигадує власний.

   Зниклого (missing_since) тут теж немає: його числа заморожені на
   останньому, що встиг побачити токен, і серед живих вони брехали б
   свіжістю. Мовчазним зникнення не стає — про нього кричить Telegram
   і стрічка подій, яка живе на цій самій сторінці. */

/* SILENT ЗВІДСИ ПРИБРАНО. Він означав «гроші були, але не в останній
   імпортований день» — а це майже завжди говорило не про кабінет, а
   про те, що вечірній імпорт ще не приїхав. Жовтим світилось те, з чим
   нічого робити не треба, і поруч із справжніми бідами це знецінювало
   сам колір. Такі кабінети тепер Running.

   ARCHIVED, навпаки, ставить людина. Це єдиний спосіб прибрати з очей
   старі кабінети, не видаляючи їх: історія витрат лишається, а рядок
   більше не заважає в робочому списку. Автоматика його не ставить і не
   знімає — висновок «цим ми більше не користуємось» вона зробити не
   вміє. */
/* МЕНШЕ СТАНІВ: ПІШЛИ «WORKING» І «ISSUE».

   «Working» був не станом, а зведеною плиткою над трьома іншими — і
   щоразу питав, чим він відрізняється від Running, що стоїть поруч.

   «Issue» був станом, якого насправді не існує. Його ставила мітка
   Facebook на кабінеті (проблема з оплатою, відхилення) — і вона
   перебивала все: кабінет із такою міткою, у якому оголошення
   крутяться й гроші списуються, підписувався як Issue, тобто як
   непрацюючий. Питання «крутить чи ні» має одну відповідь, і дають її
   гроші та живі оголошення, а не мітка.

   Сама мітка нікуди не поділась — вона в підказці статусу
   (cabReason). Решта станів лишається як була. */
const CAB_STATE = {
  running: { label: 'Running',   dot: '#22C55E', tone: 'text-emerald-400', soft: 'rgba(34,197,94,.14)',  bd: 'rgba(34,197,94,.30)' },
  banned:  { label: 'Banned',    dot: '#EF4444', tone: 'text-red-400',     soft: 'rgba(239,68,68,.14)',  bd: 'rgba(239,68,68,.32)' },
  review:  { label: 'In review', dot: '#38BDF8', tone: 'text-sky-400',     soft: 'rgba(56,189,248,.12)', bd: 'rgba(56,189,248,.30)' },
  /* Токен більше не бачить цей кабінет. Це не «нема кабінета» — це
     «нема очей»: числа лишились останніми відомими, і саме заради них
     рядок і потрібен. */
  notoken: { label: 'No token',   dot: '#A855F7', tone: 'text-fuchsia-400', soft: 'rgba(168,85,247,.12)', bd: 'rgba(168,85,247,.30)' },
  /* Idle, а не «Never ran»: сюди потрапляє і кабінет, який ще не
     починали, і той, що відпрацював і стоїть. */
  idle:    { label: 'Idle',      dot: '#6C6C76', tone: 'text-muted-dynamic', soft: 'var(--surface-2)',   bd: 'var(--border)' },
  archived: { label: 'Archived',  dot: '#6C6C76', tone: 'text-muted-dynamic', soft: 'var(--surface-2)',   bd: 'var(--border)' }
};
// Порядок = що першим потрапляє на очі. Зверху те, що вимагає дії,
// внизу — те, що прибрали руками.
const CAB_ORDER = ['banned', 'notoken', 'review', 'running', 'idle', 'archived'];

/* ПЛИТКИ-ФІЛЬТРИ — НЕ ТЕ САМЕ, ЩО СТАНИ.

   «замість кнопки In review зроби, щоб там були всі кабінети, які не в
   бані, не в архіві і з токеном — живі кабінети; і тоді кнопки Idle не
   потрібно». Стани review/idle лишаються (вони в рядку й у сортуванні),
   а плиток для них немає: обидва входять у Live.

   CAB_ORDER не чіпаємо — за ним сортується таблиця. */
const CAB_LIVE = c => !['banned', 'archived', 'notoken'].includes(c.state);
const CAB_TILES = ['banned', 'notoken', 'live', 'running', 'archived'];
const CAB_TILE_LIVE = { label: 'Live', dot: '#38BDF8', soft: 'rgba(56,189,248,.12)', bd: 'rgba(56,189,248,.30)' };
// Колонки «де це було» можуть ще не існувати в базі — сторінка працює й без них.
/* ПОЛЯ, ЯКІ ЗАПОВНЮЮТЬ РУКАМИ. Їх рівно два, і обидва Facebook про
   себе не каже: під яким БМ і в якому профілі браузера цей кабінет.

   «Login» і «Card» звідси прибрані. Картку Facebook віддає сам — вона
   стоїть у блоці Facebook тією, яку він бачить зараз, і друга, вписана
   колись руками, означала тільки одне: рано чи пізно вони розійдуться,
   і доведеться гадати, котра правдива. Логін же не питав ніхто й
   жодного разу. */
const CAB_EXTRA = [
  { key: 'bm',      label: 'Business Manager' },
  { key: 'profile', label: 'Browser profile' }
];

/* ВІДКРИВАЄМОСЬ НА RUNNING, а не на «всі». Заходять сюди майже завжди
   з одним питанням — що зараз крутиться; а «всі» означає ще й десятки
   порожніх та без токена, крізь які це питання доводиться шукати.
   Решта станів — на відстані одного кліку по плитці. */
let cabRows = [], cabFilter = 'running', cabGroup = '', cabSel = null;
let cabCols = {}, cabLoaded = false;
let cabSort = { key: 'state', dir: 1 };

/* ВИБІР КІЛЬКОХ КАБІНЕТІВ.

   Архівувати по одному — робота, якої не роблять: щоб прибрати
   двадцять забанених, двадцять разів треба відкрити рядок, знайти
   кнопку й підтвердити. Тому галочка стоїть у самому рядку, а дія
   одна на всю пачку.

   Вибір живе ТІЛЬКИ в памʼяті сторінки: перезавантажив — його немає.
   Так і має бути: вибір, що переживає перезавантаження, це відкладена
   дія над рядками, яких можеш уже не памʼятати.

   cabShown тримаємо тим самим зрізом, який намальований: «вибрати
   все» мусить брати рівно те, що людина бачить, а не весь парк. */
let cabMark = new Set();
let cabShown = [];
const cabMarked = id => cabMark.has(String(id));

/* Те, що приїхало з Facebook. Таблиці може не бути зовсім (FB_SYNC.sql
   ще не виконано) — тоді cabFb лишається порожнім, обидві секції
   злипаються в одну, і сторінка працює рівно як раніше. */
let cabFb = [], cabFbErr = '', cabFbOld = '', cabAll = [];
let cabPurged = new Set();   // очищені архівні — у FB LIVE не показуємо
const CAB_ARCH_PAGE = 60;
let cabArchMax = CAB_ARCH_PAGE;
/* Кабінети НАШИХ токенів, підписані іншою командою. Див. cabFbLoad. */
let cabFbMine = [];
/* Скільки рядків віддала база ДО відсіву по команді. Різниця між цим
   числом і довжиною cabFb — це рівно те, що ми сховали навмисно, і
   про що треба сказати, якщо після відсіву не лишилось нічого. */
let cabFbRaw = 0;
/* Написи чужих команд, що трапились у відповіді. */
let cabFbTeams = [];
/* Твої рядки з accounts_mapping, яким не знайшлось живого кабінета.
   Потрібні рівно в одному місці — у селекті ручної прив'язки. */
let cabFree = [];

/* Витрати за вибраний період: номер кабінета — сума. Окремо від
   cabFb, бо це інша таблиця й інша доля: fb_spend_daily могло ще не
   бути створено, і тоді період вибрати можна, а от показати за нього
   нічого — про що треба сказати вголос, а не малювати прочерки. */
let cabDays = {}, cabDaysErr = '';

/* Назви токенів за їх id. Потрібні не заради краси: у назві токена вже
   записано те, чого Facebook не знає й ніколи не скаже. */
let cabTokens = {};

const cabEsc = v => String(v == null ? '' : v)
  .replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));


/* ═══════════ ВИД ТАБЛИЦІ: ЗАКРІПЛЕННЯ Й КОЛОНКИ ═══════════

   Обидва — налаштування робочого місця, і обидва живуть у
   team_settings під одним ключем cab_view. Ключ там по парі
   (created_by, key), тобто в кожного свій — як зі ставками й місячною
   ціллю.

   Чому не localStorage: закріпив кабінет на роботі — маєш бачити його
   закріпленим і вдома. Період (cab_range) лишається в браузері
   навмисно: це вибір на один погляд, а не на постійно.

   ОДИН КЛЮЧ НА ДВОЄ. Закріплення й колонки міняються з різних кнопок,
   але зберігаються разом: два ключі означали б два запити й два місця,
   де збереження може мовчки не доїхати. */
const CAB_VIEW_KEY = 'cab_view';
let cabView = { pins: [], cols: null, order: [] };

/* ВИГЛЯД ЧИТАЄТЬСЯ З ТРЬОХ МІСЦЬ, І ЖОДНЕ З НИХ НЕ ЗАЙВЕ.

   Було так: єдиним джерелом була база, і після перезавантаження
   налаштування стовпців поверталось до типового. Причин виявилось дві,
   і кожної самої по собі вистачало.

   ПЕРША. cabViewLoad складав назад тільки pins і cols. Поле order —
   порядок стовпців, той самий, який щойно перетягнули мишею, — просто
   не читалось. Зберігалось, лежало в базі й губилось на першому ж
   читанні.

   ДРУГА. Будь-яка невдача читання (ще не доїхала авторизація, відмова
   політики, порожня відповідь) ПЕРЕЗАПИСУВАЛА те, що вже є в пам'яті,
   типовим виглядом. Тобто помилка читання мовчки стирала налаштування
   замість того, щоб лишити їх як були.

   Тому тепер: пишемо спершу в localStorage, потім у базу. Читаємо з
   localStorage одразу, а відповідь бази накладаємо зверху — і лише
   коли вона СПРАВДІ щось принесла. База лишається головною (вона одна
   на всі пристрої), а локальна копія робить так, що на цьому ж
   браузері вигляд не зникає ніколи, хоч би що сталося з читанням. */
const CAB_VIEW_LS = 'cab_view';

function cabViewShape(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  return { pins: Array.isArray(o.pins) ? o.pins.map(String) : [],
           cols: (o.cols && typeof o.cols === 'object') ? o.cols : null,
           order: Array.isArray(o.order) ? o.order.map(String) : [],
           // Гео перед статусом: прапори, двобуквені коди або сховано.
           geo: ['flag', 'code', 'off'].includes(o.geo) ? o.geo : 'flag',
           /* Пресети колонок. «оновив сторінку — пресет пропав»: це поле
              тут не перелічувалось, і при завантаженні його відкидало,
              хоч у базу воно й писалось. */
           presets: Array.isArray(o.presets) ? o.presets.filter(p => p && p.name)
             .map(p => ({ name: String(p.name).slice(0, 30), cols: (p.cols && typeof p.cols === 'object') ? p.cols : {},
                          order: Array.isArray(p.order) ? p.order.map(String) : [] })) : [] };
}

/* Порожній вигляд і збережений «усе типове» — різні речі, і друге
   треба вміти відрізнити, інакше локальна копія «нічого не вибрано»
   виглядала б як відсутня. */
function cabViewEmpty(v) {
  return !v || (!v.cols && !(v.pins || []).length && !(v.order || []).length
    && (!v.geo || v.geo === 'flag') && !(v.presets || []).length);
}

function cabViewLocal(v) {
  try {
    if (v === undefined) {
      const raw = localStorage.getItem(CAB_VIEW_LS);
      return raw ? cabViewShape(JSON.parse(raw)) : null;
    }
    localStorage.setItem(CAB_VIEW_LS, JSON.stringify(v));
  } catch (e) { /* приватне вікно чи заборонене сховище — не привід падати */ }
  return null;
}

async function cabViewLoad() {
  const local = cabViewLocal();
  if (local) cabView = local;
  try {
    const { data, error } = await sb.from('team_settings')
      .select('value').eq('key', CAB_VIEW_KEY).limit(1);
    if (error) throw error;
    const cell = data && data[0] ? data[0].value : null;
    /* value приїжджає то рядком, то вже розібраним об'єктом — залежно
       від типу колонки в базі. JSON.parse на об'єкті кидає виняток, і
       раніше саме він і зносив увесь вигляд у типовий. */
    const raw = typeof cell === 'string' ? JSON.parse(cell || '{}') : (cell || {});
    const got = cabViewShape(raw);
    // Порожня відповідь нічого не стирає: немає рядка — лишається локальне.
    if (!cabViewEmpty(got)) { cabView = got; cabViewLocal(cabView); }
  } catch (e) {
    // Налаштування виду — не те, заради чого варто ламати сторінку.
    console.warn('cab_view:', e.message || e);
  }
}

async function cabViewSave() {
  // Спершу локально: цей запис не вміє не доїхати.
  cabViewLocal(cabView);
  const row = { team_name: currentTeam, key: CAB_VIEW_KEY, value: JSON.stringify(cabView) };
  if (window.myUid) row.created_by = window.myUid;
  const { error } = await sb.from('team_settings').upsert(row, { onConflict: 'created_by,key' });
  if (!error) return true;
  /* PostgREST відмову не кидає винятком. Без цієї перевірки закріплення
     жило б до перезавантаження й зникало без жодного слова — рівно та
     сама тиша, що вже ловилась у payouts і в прілках. */
  console.error('cab_view save:', error);
  const msg = 'View not saved: ' + (error.message || error.code)
            + (typeof keyHint === 'function' ? keyHint(error, 'OWN_UNIQUE.sql') : '');
  if (typeof toast === 'function') toast(msg, 'error', 12000); else alert(msg);
  return false;
}

/* «Pinned кнопки видали, я ніколи цим не користувався». Закріплення
   більше немає: ні кнопки, ні групи зверху. Збережені pins не чіпаємо. */
const cabPinned = () => false;

/* Шпилька, а не прапорець. Прапорець ⚑ — символ шрифту: у кожній
   системі він свій, у половині надто тонкий, щоб його помітити, і
   пофарбувати його під тему не можна. SVG успадковує currentColor,
   має ту саму вагу, що й решта значків у рядку, і закріплений стан
   видно заливкою, а не самим лише кольором. */
const CAB_PIN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"'
  + ' stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path d="M12 17v5"/>'
  + '<path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0'
  + ' 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0'
  + ' 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';

async function cabPinToggle(ev, idEnc) {
  ev.stopPropagation();
  const id = decodeURIComponent(idEnc || '');
  const was = cabView.pins.slice();
  cabView.pins = cabPinned(id) ? cabView.pins.filter(x => x !== id) : [...cabView.pins, id];
  cabRender();
  if (!await cabViewSave()) { cabView.pins = was; cabRender(); }
}

/* ── НАЛАШТОВУВАНІ КОЛОНКИ ──

   Чотири колонки стоять завжди: кабінет, статус, ліміт і витрати за
   період, плюс графік. Решта — вибір, і вибір цей у кожного свій:
   одному треба CTR і CPC, іншому картка й BM.

   get() дає число для сортування, cell() — те, що видно. Два окремі
   поля навмисно: «$1 234.56» сортується як текст і ставить $90 вище
   за $1 000. */
const CAB_COLS = [
  { key: 'camp', label: 'Camp', ta: 'c', tip: 'Campaigns that actually deliver: switched on AND with a live ad inside',
    get: c => (cabCounts(c.fb) || {}).campaigns,
    tipOf: c => [cabOnTip(c.fb, 'campaigns'), cabByStatus(c.fb && c.fb.campaigns_by_status)].filter(Boolean).join(' — ') },
  { key: 'sets', label: 'Sets', ta: 'c', tip: 'Ad sets that actually deliver',
    get: c => (cabCounts(c.fb) || {}).adsets,
    tipOf: c => [cabOnTip(c.fb, 'adsets'), cabByStatus(c.fb && c.fb.adsets_by_status)].filter(Boolean).join(' — ') },
  { key: 'ads', label: 'Ads', ta: 'c', tip: 'Ads running right now',
    get: c => (cabCounts(c.fb) || {}).ads,
    tipOf: c => cabByStatus(c.fb && c.fb.ads_by_status) },
  /* КЛІКИ, ПОКАЗИ, CTR І CPC ЙДУТЬ ЗА ПЕРІОДОМ, як і гроші.
     Покази й кліки по днях лежать у fb_spend_daily — fb-sync кладе їх
     тим самим запитом, що й витрати. Доти вони бралися з
     сьогоднішнього поля в fb_accounts, і на тижневому фільтрі CTR
     рахувався з тижневих грошей та сьогоднішніх кліків: число, під
     яким написано не те, що порахували. */
  { key: 'clicks', label: 'Clicks', ta: 'r', tip: 'Clicks over the selected period, as Facebook counts them',
    get: c => cabStatIn(c.fb, 'clicks') },
  { key: 'impr', label: 'Impr', ta: 'r', tip: 'Impressions over the selected period, as Facebook counts them',
    get: c => cabStatIn(c.fb, 'imps') },
  { key: 'ctr', label: 'CTR', ta: 'r', tip: 'Clicks ÷ impressions over the selected period',
    get: c => { const i = cabStatIn(c.fb, 'imps'), k = cabStatIn(c.fb, 'clicks');
      return i > 0 ? (k / i) * 100 : null; },
    cell: v => v == null ? null : v.toFixed(2) + '%' },
  { key: 'cpc', label: 'CPC', ta: 'r', tip: 'Spend ÷ clicks over the selected period',
    get: c => { const k = cabStatIn(c.fb, 'clicks'), s = cabSpendIn(c.fb);
      return k > 0 && s != null ? s / k : null; },
    cell: (v, c) => v == null ? null : cabMoneyCur(v, c.fb && c.fb.currency) },
  /* ЦЕ — ПРО «ЗАРАЗ», А НЕ ПРО ПЕРІОД. Бюджет, баланс і скільки чого
     крутиться Facebook віддає станом на цю хвилину, історії по них у
     базі немає. Підписи кажуть це прямо, щоб їх не читали як числа
     за вибрані дати. */
  { key: 'budget', label: 'Daily budget', ta: 'r', node: 1,
    tip: 'Sum of the daily budgets of what is running right now \u2014 not a number for the period. In the tree: the budget of the campaign or ad set itself.',
    get: c => c.fb && Number(c.fb.daily_budget),
    cell: (v, c) => v > 0 ? cabMoneyCur(v, c.fb && c.fb.currency) : null },
  { key: 'balance', label: 'Balance', ta: 'r', tip: 'Charged to the account but not billed yet \u2014 as of now, not for the period',
    get: c => c.fb && c.fb.balance != null ? Number(c.fb.balance) : null,
    cell: (v, c) => v == null ? null : cabMoneyCents(v, c.fb && c.fb.currency) },
  /* Графік за два тижні. Він НЕ йде за фільтром, і це навмисно: «14d»
     і означає чотирнадцять днів. Період міняє числа поруч, а графік
     відповідає на інше питання — рівно чи рвано вони йшли. */
  { key: 'spark', label: '14d', ta: 'c', tip: 'Spend over the last 14 days, from our own imports. Always 14 days \u2014 the period above does not change it.',
    get: c => c.x.spend, tdCls: c => CAB_STATE[c.state].tone, tdStyle: 'height:1px',
    cell: (v, c) => cabSpark(c.x.byDay, c.x.last, 58, 16) },
  { key: 'spend', label: 'Our spend', ta: 'r',
    tip: 'Spend over the selected period, by our own imports \u2014 not what Facebook says',
    get: c => c.x.spend, cell: v => v > 0 ? cabMoney(v) : null },
  { key: 'deps', label: 'Deps', ta: 'r',
    tip: 'Deposits over the selected period, from our own imports, not from Facebook',
    get: c => c.x.deps, cell: v => v > 0 ? String(v) : null },
  { key: 'cpa', label: 'CPA', ta: 'r',
    tip: 'Our spend ÷ our deposits over the selected period, from the imports',
    get: c => (c.x.deps > 0 ? c.x.spend / c.x.deps : null),
    cell: v => v == null ? null : cabMoney(v) },
  /* Скільки коштував кабінет — з файла, де він стоїть із ціною. */
  { key: 'buy', label: 'Cab cost', ta: 'r',
    tip: 'What this cabinet cost: the price of the file it came in, divided by the cabinets or rows in it (Files → Edit → Price)',
    get: c => { const b = cabBuyOf(c); return b ? b.per : null; },
    // Ціна кабінета — це $2.50, а не «$3»: центи тут мають значення.
    cell: v => v == null ? null : cabMoneyCents(v, 'USD'),
    tipOf: c => { const b = cabBuyOf(c); return b ? b.title + ' · $' + b.price + ' ÷ ' + b.units : ''; } },
  { key: 'age', label: 'Days', ta: 'r', tip: 'Days since the first spend we know of',
    get: c => c.age },
  /* ── КОЛОНКИ РІВНЯ КАМПАНІЇ ──
     Цих чисел у кабінета немає: Facebook рахує їх на оголошеннях, і
     зводити їх до кабінета означало б скласти різні цілі в одне число.
     Тому в рядку кабінета вони порожні, а заповнюються у вузлах
     дерева. Разом із деревом вони й переїхали сюди з його власної
     таблиці — інакше результати, ліди й реєстрації просто зникли б з
     екрана. Вимкнені за замовчуванням. */
  /* Result і його ціна читаються й у рядку кабінета — зі знімка, як
     Lead і Reg нижче (див. cdCabResult): одна ціль — число й ціна,
     кілька — кожна окремо. */
  { key: 'result', label: 'Result', ta: 'r', node: 1,
    tip: 'What the ad sets optimize for, today, from the latest snapshot',
    get: c => cabSnapRes(c), cell: v => v ? v.text : null, tipOf: c => (cabSnapRes(c) || {}).tip || '' },
  { key: 'cpr', label: 'Cost / result', ta: 'r', node: 1,
    tip: 'Spend \u00f7 results of the same goal',
    get: c => cabSnapRes(c), cell: v => v ? v.per : null, tipOf: c => (cabSnapRes(c) || {}).tip || '' },
  { key: 'cpm', label: 'CPM', ta: 'r', node: 1,
    tip: 'Cost per 1000 impressions \u2014 campaign level', get: () => null },
  /* ЦІ ЧОТИРИ ЧИТАЮТЬСЯ Й У РЯДКУ КАБІНЕТА. Facebook рахує їх на
     оголошеннях, а знімок fb_ad_today лежить у базі по всьому парку —
     отже підсумок на кабінет складається з тих самих рядків і не
     коштує жодного запиту. Прочерк означає «знімка ще немає», а не
     нуль. */
  { key: 'leads', label: 'Lead', ta: 'r', node: 1,
    tip: 'Leads Facebook counted on this cabinet\u2019s ads, from the latest snapshot',
    get: c => cabSnapOf(c, 'leads') },
  { key: 'cpl', label: 'Cost / lead', ta: 'r', node: 1,
    tip: 'Spend \u00f7 leads, both from the snapshot',
    get: c => cabSnapPer(c, 'leads'), cell: (v, c) => cabSnapMoney(v, c) },
  { key: 'regs', label: 'Reg', ta: 'r', node: 1,
    tip: 'Completed registrations Facebook counted on this cabinet\u2019s ads',
    get: c => cabSnapOf(c, 'regs') },
  { key: 'cpreg', label: 'Cost / reg', ta: 'r', node: 1, tip: 'Spend \u00f7 registrations',
    get: c => cabSnapPer(c, 'regs'), cell: (v, c) => cabSnapMoney(v, c) },
  /* ПОКУПКИ. Саме те, заради чого крутять. Доти вони були тільки в
     дереві, та й там лише коли адсет на них оптимізується — тож
     кабінет свого числа покупок не мав ніде. */
  { key: 'buys', label: 'Purch', ta: 'r', node: 1,
    tip: 'Purchases Facebook counted on this cabinet\u2019s ads \u2014 not the deposits from our own imports, which is the Deps column',
    get: c => cabSnapOf(c, 'buys') },
  { key: 'cpbuy', label: 'Cost / purch', ta: 'r', node: 1, tip: 'Spend \u00f7 purchases',
    get: c => cabSnapPer(c, 'buys'), cell: (v, c) => cabSnapMoney(v, c) },
  { key: 'inst', label: 'Install', ta: 'r', node: 1,
    tip: 'Mobile app installs Facebook counted on this cabinet\u2019s ads',
    get: c => cabSnapOf(c, 'installs') },
  { key: 'cpi', label: 'Cost / install', ta: 'r', node: 1, tip: 'Spend \u00f7 installs',
    get: c => cabSnapPer(c, 'installs'), cell: (v, c) => cabSnapMoney(v, c) }
  /* КАРТКА, BM, ТАЙМЗОНА Й ОСТАННІЙ СПЕНД ТУТ НЕ ЖИВУТЬ.
     Усе це вже є в панелі кабінета, яку відкриває кнопка дій, і там
     воно стоїть поруч із тим, що пояснює: валютою, станом Facebook,
     синхронізацією. Друга копія в таблиці означала б, що колись вони
     розійдуться — і доведеться гадати, котра правдива. */
];

/* За замовчуванням увімкнено те, на що дивляться щодня. Решта —
   кнопкою Columns. Порожня таблиця на першому заході виглядала б як
   поломка, тому «нічого не ввімкнено» тут не варіант. */
const CAB_COLS_DEF = { camp: 1, sets: 1, ads: 1, ctr: 1, cpc: 1, spark: 1 };
const cabColsOn = () => cabView.cols || CAB_COLS_DEF;
const cabColOn = k => !!cabColsOn()[k];

/* ПОРЯДОК КОЛОНОК — ТЕЖ ВИБІР, А НЕ ДАНІСТЬ.

   cabView.order — список ключів у тому порядку, у якому їх хочуть
   бачити. Чого в ньому немає, те йде слідом у своєму природному
   порядку: нова колонка, додана в код, з'являється в кінці, а не
   зникає тому, що її не було в збереженому списку. */
/* ІНСТАЛИ ЗʼЯВЛЯЮТЬСЯ САМІ. Постійна колонка на PWA-кабінеті була б
   порожньою в кожному рядку, а вмикати її руками щоразу, відкриваючи
   APP-кабінет, означає побачити інстали тільки тоді, коли вже знаєш,
   що вони там є. Тому: відкрите дерево, у знімку є хоч один інстал —
   колонка й ціна інсталу стоять. Явне «вимкнути» сильніше за це
   правило: вимкнув — отже не хоче бачити.

   Питаємо СИРІ рядки знімка, а не складене дерево: шапку малюють
   раніше за рядки, і прапорець, виставлений під час малювання дерева,
   спізнився б рівно на одну перемальовку — на ту, в якій колонка й
   мала зʼявитись. */
const CAB_COLS_TREE = ['budget', 'inst', 'cpi'];
function cabColAuto(k) {
  /* «коли відкриваємо компанії збільшується к-сть стовпчиків». Колонки
     дерева більше НЕ залежать від того, чи воно відкрите: бюджет стоїть
     завжди, інстали — коли вони є в знімку хоч у якомусь кабінеті. Тож
     відкрив кампанії — таблиця та сама, нічого не додалось. */
  if (!CAB_COLS_TREE.includes(k)) return false;
  if (cabView.cols && cabView.cols[k] === 0) return false;
  if (k === 'budget') return true;
  return Object.values(cabSnap || {}).some(o => o && o.installs > 0)
    || (typeof cdHasInstalls === 'function' && cdHasInstalls());
  /* Бюджет — головне, на що дивляться в дереві: він стоїть сам, щойно
     дерево відкрите. Інстали ще й питають знімок: на PWA-кабінеті дві
     порожні колонки в кожному рядку — це шум. */
  if (k === 'budget') return true;
  return typeof cdHasInstalls === 'function' && cdHasInstalls();
}

function cabColsShown() {
  const order = Array.isArray(cabView.order) ? cabView.order : [];
  const on = CAB_COLS.filter(col => cabColOn(col.key) || cabColAuto(col.key));
  const rank = k => { const i = order.indexOf(k); return i < 0 ? 1e6 + CAB_COLS.findIndex(c => c.key === k) : i; };
  return on.sort((a, b) => rank(a.key) - rank(b.key));
}

/* Увімкнути чи вимкнути колонку. Список лишається відкритим: вмикають
   їх зазвичай по кілька, і закриватись після кожної галочки означало б
   відкривати його знову й знову. */
async function cabColToggle(k) {
  const now = { ...cabColsOn() };
  /* Знімаємо те, що ВИДНО, а не те, що записано. Колонка, яка стала
     сама (бюджет, інстали), у налаштуваннях не записана зовсім — і
     перший клік по ній ставив би одиницю, тобто не змінював на екрані
     нічого. Тепер він її вимикає, як і очікується від галочки, яка
     щойно стояла. */
  now[k] = (cabColOn(k) || cabColAuto(k)) ? 0 : 1;
  const was = cabView.cols;
  cabView.cols = now;
  cabRender();
  cabColsMenu(true);
  if (!await cabViewSave()) { cabView.cols = was; cabRender(); cabColsMenu(true); }
}

/* ПЕРЕТЯГУВАННЯ КОЛОНОК.

   Стрілки «на крок» тут уже були, і вони чесно працювали — але щоб
   пересунути колонку з кінця на початок, доводилось тицяти вісім разів
   і щоразу перевіряти, куди вона доїхала. Беремо й кладемо: один рух,
   і видно, куди кладеш.

   Порядок зберігаємо ПОВНИМ списком ключів, не лише ввімкненими:
   інакше вимкнена колонка, яку колись посунули, поверталась би в
   кінець, щойно її ввімкнуть. */
let cabDragCol = '';

function cabColDragStart(ev, k) {
  cabDragCol = k;
  try { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', k); } catch (e) {}
}
function cabColDragOver(ev, k) {
  /* preventDefault — єдиний спосіб сказати браузеру, що сюди можна
     покласти; без нього drop не станеться взагалі. */
  ev.preventDefault();
  try { ev.dataTransfer.dropEffect = 'move'; } catch (e) {}
  const el = ev.currentTarget;
  if (el && !el.classList.contains('is-drop')) {
    const box = document.getElementById('cab-pop');
    if (box) [...box.querySelectorAll('.is-drop')].forEach(x => x.classList.remove('is-drop'));
    el.classList.add('is-drop');
  }
}
function cabColDragEnd() {
  cabDragCol = '';
  const box = document.getElementById('cab-pop');
  if (box) [...box.querySelectorAll('.is-drop')].forEach(x => x.classList.remove('is-drop'));
}

async function cabColDrop(ev, to) {
  ev.preventDefault();
  let from = cabDragCol;
  try { from = from || ev.dataTransfer.getData('text/plain'); } catch (e) {}
  cabColDragEnd();
  if (!from || from === to) return;
  await cabColPlace(from, to);
}

/* Покласти колонку from НА МІСЦЕ to. Порядок рахуємо від повного
   списку — спершу ввімкнені в їхньому порядку, далі решта, — щоб
   результат не залежав від того, що саме зараз показано. */
async function cabColPlace(from, to) {
  const keys = cabColsShown().map(c => c.key);
  CAB_COLS.forEach(c => { if (!keys.includes(c.key)) keys.push(c.key); });
  const i = keys.indexOf(from), j = keys.indexOf(to);
  if (i < 0 || j < 0 || i === j) return;
  keys.splice(i, 1);
  keys.splice(keys.indexOf(to) + (j > i ? 1 : 0), 0, from);
  const was = cabView.order;
  cabView.order = keys;
  cabRender();
  cabColsMenu(true);
  if (!await cabViewSave()) { cabView.order = was; cabRender(); cabColsMenu(true); }
}

/* ПРЕСЕТИ КОЛОНОК: «додамо пресети, типу збережені стовпці». Пресет —
   набір увімкнених колонок разом із їхнім порядком під назвою («Спенд»,
   «Прілки», «Ліди»…). Живе в тому самому cab_view, тож переїжджає з
   тобою на інший комп'ютер. Клік — увімкнути; той, що зараз діє,
   підсвічено. */
// Підпис пресета — ВИДИМІ колонки в їхньому порядку.
const cabPresetSig = keys => JSON.stringify((keys || []).slice());
const cabPresetKeys = p => (Array.isArray(p.order) ? p.order : CAB_COLS.map(c => c.key)).filter(k => (p.cols || {})[k] === 1);
function cabPresetsHtml() {
  const list = Array.isArray(cabView.presets) ? cabView.presets : [];
  const cur = cabPresetSig(cabColsShown().map(c => c.key));
  return `<p class="cab-pop-h">Presets</p><div class="cab-presets">${list.map((p, i) =>
      `<span class="cab-preset${cabPresetSig(cabPresetKeys(p)) === cur ? ' is-on' : ''}">
        <button type="button" onclick="cabPresetUse(${i})" title="Show these columns">${cabEsc(p.name)}</button>
        <button type="button" class="cab-preset-x" onclick="cabPresetDrop(${i})" title="Delete the preset">×</button></span>`).join('')}
    <button type="button" class="cab-preset-add" onclick="cabPresetSave()" title="Save the columns you see now, in this order">+ Save current</button></div>`;
}
async function cabPresetSave() {
  const v = typeof ask === 'function'
    ? await ask({ title: 'Save columns as a preset', ok: 'Save', cancel: 'Cancel',
        fields: [{ key: 'n', label: 'Name', need: true, full: true, placeholder: 'e.g. Spend, Apps, Leads' }] })
    : { n: prompt('Preset name') };
  const name = String((v && v.n) || '').trim().slice(0, 30);
  if (!name) return;
  const list = (Array.isArray(cabView.presets) ? cabView.presets : []).filter(p => p.name !== name);
  const shown = cabColsShown().map(c => c.key);
  const cols = {}; shown.forEach(k => { cols[k] = 1; });
  list.push({ name, cols, order: shown.concat(CAB_COLS.map(c => c.key).filter(k => !shown.includes(k))) });
  const was = cabView.presets;
  cabView.presets = list;
  cabColsMenu(true);
  if (!await cabViewSave()) { cabView.presets = was; cabColsMenu(true); }
  else if (typeof toast === 'function') toast('Preset “' + name + '” saved', 'ok', 1800);
}
async function cabPresetUse(i) {
  const p = (cabView.presets || [])[i]; if (!p) return;
  const was = { cols: cabView.cols, order: cabView.order };
  /* Явні нулі для всього, чого в пресеті немає: інакше «сама собою»
     колонка (бюджет, інстали) лишалась би поверх вибраного набору. */
  const cols = {};
  CAB_COLS.forEach(c => { cols[c.key] = (p.cols || {})[c.key] === 1 ? 1 : 0; });
  cabView.cols = cols; cabView.order = Array.isArray(p.order) ? p.order.slice() : cabView.order;
  cabRender(); cabColsMenu(true);
  if (!await cabViewSave()) { cabView.cols = was.cols; cabView.order = was.order; cabRender(); cabColsMenu(true); }
}
async function cabPresetDrop(i) {
  const p = (cabView.presets || [])[i]; if (!p) return;
  if (typeof ask === 'function' && !await ask({ title: 'Delete preset “' + p.name + '”?', danger: true, ok: 'Delete' })) return;
  const was = cabView.presets;
  cabView.presets = cabView.presets.filter((_, j) => j !== i);
  cabColsMenu(true);
  if (!await cabViewSave()) { cabView.presets = was; cabColsMenu(true); }
}

/* Список колонок. Малюємо в той самий вузол, що й меню дій: два
   плаваючі списки на екрані одночасно — це вже не вибір, а плутанина. */
function cabColsMenu(keep) {
  const box = document.getElementById('cab-pop');
  if (!box) return;
  if (!keep && box.dataset.kind === 'cols' && !box.classList.contains('hidden')) return cabPopHide();
  box.dataset.kind = 'cols';
  /* Спершу ввімкнені, у своєму порядку — саме той список, який видно в
     таблиці, і саме його переставляють. Вимкнені нижче, окремо. */
  const on = cabColsShown();
  const off = CAB_COLS.filter(col => !cabColOn(col.key) && !cabColAuto(col.key));
  const row = col => `<div class="cab-pop-row" draggable="true"
      ondragstart="cabColDragStart(event, '${col.key}')"
      ondragover="cabColDragOver(event, '${col.key}')"
      ondrop="cabColDrop(event, '${col.key}')"
      ondragend="cabColDragEnd()"
      title="Drag to move it left or right in the table">
      <span class="cab-pop-grip" aria-hidden="true">≡</span>
      <button type="button" class="cab-pop-i ${cabColOn(col.key) || cabColAuto(col.key) ? 'is-on' : ''}"
        onclick="cabColToggle('${col.key}')" title="${cabEsc(
          (col.tip || '') + (!cabColOn(col.key) && cabColAuto(col.key)
            ? '\n\nOn by itself while the tree is open. Click to switch it off for good.' : ''))}">
        <span class="cab-pop-tick">${cabColOn(col.key) || cabColAuto(col.key) ? '✓' : ''}</span>${
        cabEsc(col.label)}</button>
    </div>`;
  const gm = cabView.geo || 'flag';
  const gb = (k, t) => `<button type="button" class="cab-geo-sw ${gm === k ? 'is-on' : ''}"
      onclick="cabGeoMode('${k}')">${t}</button>`;
  box.innerHTML = `<p class="cab-pop-h">Geo before status</p>
    <div class="cab-geo-sws" title="Countries of the ads that are active or have spent today">${
      gb('flag', 'Flags')}${gb('code', 'Codes')}${gb('off', 'Hide')}</div>`
    + cabPresetsHtml()
    + `<p class="cab-pop-h">Columns · drag to reorder</p>`
    + on.map(row).join('')
    + (off.length ? `<p class="cab-pop-h">Off</p>` + off.map(row).join('') : '');
  const btn = document.getElementById('cab-cols-btn');
  cabPopAt(btn, box);
}

/* ── плаваючі списки ──
   Один вузол на всі: і колонки, і дії. Ставимо його по кнопці, а не
   всередині рядка таблиці, — у таблиці з прокруткою вкладений список
   обрізається краєм таблиці рівно тоді, коли він довгий. */
function cabPopAt(btn, box) {
  box.classList.remove('hidden');
  if (!btn) return;
  const r = btn.getBoundingClientRect();
  const w = box.offsetWidth || 190;
  // Праворуч від кнопки, але не за край екрана.
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w));
  box.style.left = left + 'px';
  box.style.top = (r.bottom + window.scrollY + 6) + 'px';
}
function cabPopHide() {
  const box = document.getElementById('cab-pop');
  if (box) { box.classList.add('hidden'); box.innerHTML = ''; box.dataset.kind = ''; }
}

/* ── за який період дивимось витрати ──

   Довго тут було одне число — сьогодні. Воно відповідає рівно на
   одне питання й мовчить про решту: чи кабінет узагалі крутив цього
   тижня, чи просто сьогодні зранку ще ні. Різниця між цими двома
   станами й вирішує, чи йти його рятувати.

   Тепер період вибирається, а числа беруться з fb_spend_daily —
   по днях, як їх бачить Facebook. Вибір запамʼятовується.

   День у базі — у часовому поясі САМОГО кабінета. Межі періоду ми
   рахуємо у вашому. Для парку в одному поясі це те саме; для парку,
   розкиданого по світу, край періоду може розійтись на добу — і це
   чесніше, ніж зводити все до однієї дати, якої немає в жодному
   звіті Facebook. */
/* СТОРІНКА — FB LIVE, ТОБТО СЬОГОДНІ. Кнопки Today / Yesterday / This
   month / Custom із шапки прибрано на прохання; інший день дивляться
   календарем у вікні Stat. Day (today.js). Збережений колись у
   браузері вибір більше не читаємо: людина з «Yesterday» у
   localStorage лишилась би на вчорашніх числах без жодної кнопки,
   якою з них вийти. Сам cabRange і функції довкола нього лишаються —
   на них стоїть уся арифметика «день у поясі кабінета». */
let cabRange = { key: 'today', since: '', until: '' };
try { localStorage.removeItem('cab_range'); } catch (e) {}

/* Пресети «7 days» і «30 days» прибрано на прохання: дивляться сюди
   майже завжди за сьогодні, а довші відрізки лишились у Custom, де їх
   можна взяти точніше. Ключі 7d/30d у cabRangeDates навмисно лишаються
   робочими — у когось вони вже збережені в браузері, і ламати збережене
   заради двох кнопок не варто. */
const CAB_RANGES = [
  ['today', 'Today'], ['yest', 'Yesterday'], ['month', 'This month']
];

const cabDay = n => {
  const t = new Date();
  t.setDate(t.getDate() - n);
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0')
       + '-' + String(t.getDate()).padStart(2, '0');
};

/* Межі вибраного періоду, завжди since <= until. Порожні поля в
   ручному режимі не вважаємо помилкою: одна дата означає один день. */
/* Перше число поточного місяця. Рахуємо з календаря, а не як «мінус
   30 днів»: «цей місяць» першого числа означає один день, а не місяць
   назад, і різниця тут якраз та, заради якої кнопку й просили. */
const cabMonthStart = () => {
  const t = new Date();
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-01';
};

function cabRangeDates() {
  if (cabRange.key === 'yest') return [cabDay(1), cabDay(1)];
  if (cabRange.key === 'month') return [cabMonthStart(), cabDay(0)];
  if (cabRange.key === '7d')   return [cabDay(6), cabDay(0)];
  if (cabRange.key === '30d')  return [cabDay(29), cabDay(0)];
  if (cabRange.key === 'custom') {
    const a = cabRange.since || cabRange.until || cabDay(0);
    const b = cabRange.until || cabRange.since || cabDay(0);
    return a <= b ? [a, b] : [b, a];
  }
  return [cabDay(0), cabDay(0)];
}

const cabNiceDay = d => {
  const t = new Date(d + 'T00:00:00');
  return isNaN(t) ? d : t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

function cabRangeLabel() {
  const fixed = CAB_RANGES.find(r => r[0] === cabRange.key);
  if (fixed) return fixed[1];
  const [a, b] = cabRangeDates();
  return a === b ? cabNiceDay(a) : cabNiceDay(a) + ' \u2013 ' + cabNiceDay(b);
}

/* Те, що можна вивести з назви токена. Формат назви твій:
   Агент_Номербраузера_idBM. Facebook про агента й браузер не знає
   нічого — а ти вже вписав їх, коли додавав токен, тож питати вдруге
   немає сенсу.

   БМ беремо все-таки в Facebook: він каже це сам і точно. Третя
   частина назви — запасний варіант, якщо Graph не віддав business. */
function cabFromToken(fb) {
  const label = fb ? String(cabTokens[fb.token_id] || '') : '';
  const parts = label.split('_').map(x => x.trim());
  return {
    label,
    agent:   parts[0] || '',
    browser: parts[1] || '',
    bm: (fb && fb.business_id) || parts[2] || ''
  };
}

/* ТАЙМЗОНА КАБІНЕТА — ФАКТ, І ВОНА ВЖЕ Є.

   Facebook віддає timezone_name («Asia/Tashkent»), fb-sync кладе її в
   fb_accounts від самого початку — просто ніде не показувалась. А
   питання, за чиїм годинником вважається «сьогодні», виникає щоразу,
   коли спенд у дашборді не збігається з Ads Manager.

   Поруч із назвою показуємо зсув: «Asia/Tashkent» нічого не каже про
   те, на скільки годин воно відрізняється від твого, а саме це й
   потрібно. Зсув беремо в браузера, а не з таблиці: він знає про
   перехід на літній час, а статична цифра — ні.

   Порожньо — значить fb-sync ще не привозив цього кабінета; це не нуль
   і не UTC, і вдавати, ніби ми знаємо, не можна. */
function cabTzOffset(name) {
  if (!name) return null;
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: name, timeZoneName: 'shortOffset' })
      .formatToParts(new Date()).find(x => x.type === 'timeZoneName');
    const m = /GMT([+-]\d{1,2})(?::(\d{2}))?/.exec(String(p && p.value || ''));
    if (!m) return 0;                       // «GMT» без цифр — це рівно нуль
    const h = Number(m[1]), min = Number(m[2] || 0);
    return h + (h < 0 ? -min / 60 : min / 60);
  } catch (e) { return null; }              // назви, якої браузер не знає, не вигадуємо
}

function cabTzLabel(name) {
  const off = cabTzOffset(name);
  if (off == null) return '';
  const mine = -new Date().getTimezoneOffset() / 60;
  const d = off - mine;
  const sign = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '');
  const num = (v) => sign(v) + (Number.isInteger(Math.abs(v))
    ? Math.abs(v) : Math.abs(v).toFixed(1));
  // «UTC+5 · на 2 години пізніше за тебе» — друга половина і є відповіддю.
  return 'UTC' + (off === 0 ? '' : num(off))
    + (d === 0 ? ' \u00b7 same as yours'
               : ' \u00b7 ' + Math.abs(d) + 'h ' + (d > 0 ? 'ahead of' : 'behind') + ' you');
}

/* Стан кабінета словами Facebook. unknown потрапляє в issue навмисно:
   незнайомий код — привід подивитись, а не привід малювати зелене. */
const CAB_FB_STATE = {
  active: '', banned: 'banned',
  /* closed і closing — ОКРЕМО від бана. Зведені в 'banned', вони
     перетворювали власне рішення на катастрофу: кабінет, відправлений
     в архів, після першої ж синхронізації ставав червоним «Banned».
     Розрізняє їх disable_reason — див. cabStateOf. */
  closed: 'closed', closing: 'closed',
  unsettled: 'issue', review: 'issue', grace: 'issue',
  /* unknown — це НЕ проблема, а наше незнання: Facebook віддав код
     стану, якого немає в нашому списку. Поки воно означало «issue»,
     робочий кабінет міг місяцями висіти жовтим, і жодна дія його
     звідти не виймала, бо діяти не було з чим. Тепер стан рахується
     далі як завжди (по грошах), а про сам код каже окремий чип. */
  unknown: ''
};

/* Скільки кампаній, адсетів і оголошень ЗАРАЗ крутиться. Знає це тільки
   Marketing API (effective_status), тому без токена — null, і в таблиці
   стоїть прочерк. Саме прочерк, а не нуль: нуль читався б як «нічого не
   запущено», хоча насправді ми просто не знаємо. */
function cabCounts(fb) {
  if (!fb) return null;
  const n = v => (v == null || v === '' ? null : Number(v));
  const c = n(fb.campaigns_active), a = n(fb.adsets_active), d = n(fb.ads_active);
  return (c == null && a == null && d == null) ? null : { campaigns: c, adsets: a, ads: d };
}

/* Зв'язок між твоїм підписом кабінета і номером з Facebook.

   Порядок навмисний: спершу те, що вказали руками, і лише потім
   здогадки. Здогадка, яка перебиває ручний вибір, — найгірший вид
   допомоги: її не видно, поки не стане пізно. */
function cabFbFor(row) {
  if (!cabFb.length) return null;
  const mine = String(row.fb_account_id || '').replace(/\D/g, '');
  if (mine) return cabFb.find(a => String(a.account_id) === mine) || null;
  const id = String(row.account_id || '').trim();
  if (!id) return null;
  /* Підпис і є номером — збіг точний, тлумачити нічого.
     Це перевіряємо ОКРЕМО від правила про шість цифр нижче: без цього
     короткий номер не зійшовся б сам із собою, кабінет опинився б
     одночасно в обох секціях — раз як твій рядок без токена, раз як
     «новий із Facebook». Рівно це й сталось на перевірці. */
  if (cabFb.some(a => String(a.account_id) === id))
    return cabFb.find(a => String(a.account_id) === id);
  const digits = id.replace(/\D/g, '');
  // Номер усередині підпису виду act_123… або ACC-123…. Шість цифр —
  // щоб «ACC-12» не почало випадково зчіплюватись із чимось.
  if (digits.length >= 6) {
    const byId = cabFb.find(a => String(a.account_id) === digits);
    if (byId) return byId;
  }
  // Назва кабінета у Facebook. Ознака слабша, тому лише повний збіг.
  const low = id.toLowerCase();
  return low ? (cabFb.find(a => String(a.name || '').trim().toLowerCase() === low) || null) : null;
}

// Коли востаннє ходили в Facebook. Беремо найсвіжіше по всьому парку:
// один кабінет міг не відповісти, і його час тут ні до чого.
function cabFbAt() {
  let last = '';
  cabFb.forEach(a => { if (a.synced_at && a.synced_at > last) last = a.synced_at; });
  return last;
}

/* «час синхронізації на кнопці неправильно показує… пише 24хв, а пройшло
   40хв, поки не оновлю сторінку». Напис рахувався один раз — при малюванні
   таблиці — і далі стояв. Тепер це секундомір: до години — хвилини й
   секунди, що біжать щосекунди (24:07), далі — години й хвилини (1h 05m). */
function cabAgoLive(iso) {
  const ms = Date.now() - Date.parse(iso);
  if (!(ms >= 0)) return '';
  const sec = Math.floor(ms / 1000);
  if (sec < 3600) return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') + ' ago';
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
  return h < 24 ? h + 'h ' + String(m).padStart(2, '0') + 'm ago' : Math.floor(h / 24) + 'd ago';
}
/* «при наведенні на кнопку не показує час синхронізації». Підказка з
   часом висіла лише на маленькому написі всередині кнопки, а сама кнопка
   мала свою, постійну, — і вона перекривала. Тепер час — у підказці
   кнопки, і оновлюється разом із секундоміром. */
function cabSyncTip() {
  const btn = document.getElementById('cab-sync');
  if (!btn) return;
  const at = typeof cabFbAt === 'function' ? cabFbAt() : null;
  const when = at ? new Date(at).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  btn.title = (at ? 'Last sync: ' + when + ' \u00b7 ' + cabAgoLive(at) : 'Never synced yet')
    + '\n\nClick to ask Facebook now for all cabinets; \u21bb in a row refreshes just that one.';
}
let cabAgoTimer = null;
function cabAgoTick() {
  if (cabAgoTimer) return;
  cabAgoTimer = setInterval(() => {
    const el = document.getElementById('cab-sync-ago');
    if (!el || document.hidden || el.offsetParent === null) return;
    const at = typeof cabFbAt === 'function' ? cabFbAt() : null;
    if (at) el.textContent = cabAgoLive(at);
    cabSyncTip();
  }, 1000);
}

function cabAgo(iso) {
  const ms = Date.now() - Date.parse(iso);
  if (!(ms >= 0)) return '';
  const m = Math.floor(ms / 60000);
  if (m < 60) return (m || 1) + 'm ago';
  const h = Math.floor(m / 60);
  return h < 24 ? h + 'h ago' : Math.floor(h / 24) + 'd ago';
}

/* effective_status словами. Facebook пише їх капсом через підкреслення
   й регулярно додає нові — тому незнайоме не ховаємо, а показуємо як є,
   просто в нижньому регістрі. */
const CAB_ST_WORD = {
  ACTIVE: 'active', PAUSED: 'paused',
  DISAPPROVED: 'rejected', PENDING_REVIEW: 'in review', PREAPPROVED: 'pre-approved',
  WITH_ISSUES: 'with issues', PENDING_BILLING_INFO: 'no billing',
  CAMPAIGN_PAUSED: 'campaign paused', ADSET_PAUSED: 'ad set paused',
  IN_PROCESS: 'processing', ARCHIVED: 'archived', DELETED: 'deleted',
  _more: 'not counted'
};

const cabStWord = k => CAB_ST_WORD[k] || String(k).toLowerCase().replace(/_/g, ' ');

/* Скільки оголошень чекає на перевірці Facebook. Число тут потрібне
   саме числом, а не словом: «одне з тридцяти» і «тридцять з тридцяти»
   — це різні ранки. */
/* Через ЩО кабінет жовтий. Без цього «Issue» відповідає на питання
   «що?» і мовчить про «чому?»: ручна позначка, поставлена колись і
   забута, виглядає рівно як свіжий недоплачений рахунок. */

const cabPending = fb => Number(fb && fb.ads_by_status && fb.ads_by_status.PENDING_REVIEW) || 0;

/* Розбивка рядком, від більшого до меншого. Без ACTIVE, коли поруч уже
   стоїть «3/180»: повторювати ту саму трійку двічі — зайвий шум. */
/* Ввімкнено проти крутить. Різниця між цими числами — це й є кампанії,
   у яких усі оголошення відхилені або на перевірці: формально ON,
   фактично мертві. Саме через них «активних» було більше, ніж насправді. */
function cabOnTip(fb, edge) {
  if (!fb) return '';
  const on = Number(fb[edge + '_on']);
  const live = Number(fb[edge + '_active']);
  if (!Number.isFinite(on) || !Number.isFinite(live) || on <= live) return '';
  return on + ' switched on, ' + live + ' actually delivering';
}

function cabByStatus(by, skipActive) {
  if (!by || typeof by !== 'object') return '';
  return Object.entries(by)
    .filter(([k, n]) => Number(n) > 0 && !(skipActive && k === 'ACTIVE'))
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => n + ' ' + cabStWord(k))
    .join(' \u00b7 ');
}

const cabDayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const cabMoney = n => '$' + Math.round(n).toLocaleString('en-US');

const CAB_CUR = { USD: '$', EUR: '\u20AC', GBP: '\u00A3', UAH: '\u20B4' };
/* Валюту беремо з кабінета, а не з дашборда: долар на євровому
   кабінеті — це не округлення, це інше число. */
function cabMoneyCur(n, cur) {
  const v = Math.round(Number(n) || 0).toLocaleString('en-US');
  const sign = CAB_CUR[cur];
  return sign ? sign + v : v + (cur ? ' ' + cur : '');
}

/* Те саме, але з копійками. Для спенду вони зайві — там ідеться про
   сотні, — а от борг по картці буває й у 43 центи, і округлений до
   нуля він читається як «нічого не винні», що прямо протилежне. */
function cabMoneyCents(n, cur) {
  const v = (Math.round((Number(n) || 0) * 100) / 100)
    .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = CAB_CUR[cur];
  return sign ? sign + v : v + (cur ? ' ' + cur : '');
}

/* ЦІНА КАБІНЕТА — З ФАЙЛІВ. «суму ми зробили, але її десь треба
   показувати ще». Файл із ціною (Files → Edit → Price) і @кабінетами в
   ньому дає ціну одного кабінета: price / units. Тут вона стає колонкою
   «Cab cost» і рядком «Bought for» у картці кабінета. Кабінет у кількох
   файлах — беремо найсвіжіший. Колонок price/units ще немає
   (FILES_PRICE.sql) — тихо без ціни. */
let cabBuy = new Map();
async function cabBuyLoad() {
  const m = new Map();
  try {
    const { data, error } = await sb.from('file_links').select('title,cabs,price,units,at')
      .eq('team_name', currentTeam).not('price', 'is', null).order('at', { ascending: true }).limit(1000);
    if (error) throw error;
    (data || []).forEach(f => {
      const p = Number(f.price), n = Number(f.units);
      if (!(p > 0 && n > 0)) return;
      (f.cabs || []).forEach(id => m.set(String(id), { per: p / n, title: String(f.title || ''), price: p, units: n }));
    });
  } catch (e) { /* без колонок ціни — без ціни */ }
  cabBuy = m;
}
const cabBuyOf = c => {
  if (!c) return null;
  const d = v => String(v == null ? '' : v).replace(/\D/g, '');
  return cabBuy.get(d(c.id)) || (c.fb ? cabBuy.get(d(c.fb.account_id)) : null) || null;
};

/* КАРКАС ЗАМІСТЬ «Loading…». «щоб кабінети було типу макет блоків, що
   ще підгружається, а не просто текст loading». Поки йдуть дані, на
   місці плиток і рядків — сірі блоки з переливом тієї ж форми, що й
   справжні. Кнопки шапки — у статичній розмітці, тож видні одразу. */
function cabSkeleton(host) {
  const tiles = document.getElementById('cab-tiles');
  if (tiles && !tiles.children.length) tiles.innerHTML = `<div class="flt-row flt-row-cab sk-tiles">${
    Array.from({ length: 6 }, () => '<span class="flt sk-tile"><i class="sk sk-dot"></i><i class="sk sk-w"></i><i class="sk sk-n"></i></span>').join('')}</div>`;
  const row = (w1, w2) => `<div class="sk-row"><i class="sk sk-chk"></i><span class="sk-col"><i class="sk" style="width:${w1}%"></i><i class="sk sk-sub" style="width:${w2}%"></i></span>
    <i class="sk sk-pill"></i><i class="sk sk-c"></i><i class="sk sk-c"></i><i class="sk sk-c"></i><i class="sk sk-c is-hide-s"></i><i class="sk sk-c is-hide-s"></i></div>`;
  const ws = [[62, 38], [48, 30], [70, 44], [55, 26], [66, 40], [42, 34], [58, 28], [50, 36]];
  host.innerHTML = `<div class="sk-list" aria-busy="true" aria-label="Loading cabinets">${ws.map(([a, b]) => row(a, b)).join('')}</div>`;
}

/* ЗАВАНТАЖЕННЯ FB LIVE — окремо від малювання. «головне щоб прогрузився
   дашборд і fb live самими першими»: після старту дашборда це запускає
   cabPreload у фоні, і коли людина відкриває FB LIVE, дані вже на місці.
   Один проміс на двох (cabLoadP): фон і перехід на сторінку не тягнуть
   те саме двічі. Повертає false, якщо список кабінетів не прочитався. */
let cabLoadP = null;
async function cabLoadAll(host) {
  try {
    cabRows = await sbFetchAll('accounts_mapping',
      q => q.eq('team_name', currentTeam).order('account_id', { ascending: true }));
  } catch (e) {
    if (host) host.innerHTML = `<p class="text-center text-rose-400 py-16 text-xs font-bold">Error: ${e.message}</p>`;
    // Каркас плиток не має лишатись «завантажуватись» після помилки.
    const t = document.getElementById('cab-tiles'); if (t && t.querySelector('.sk-tiles')) t.innerHTML = '';
    return false;
  }
  /* ОЧИЩЕНИЙ АРХІВ — НЕ ДЛЯ FB LIVE. «не тільки історію а і самі кабінети
     видаляти … клікнув на архівед і сайт завис». Кабінет, що лежить в
     архіві 3+ дні, щоночі очищається (fb_archive_purge: журнал, спенд по
     днях, знімок, модерація, журнал правил) і позначається purged_at.
     Рядок у accounts_mapping лишається: це мітка «архів», без якої Sync
     повернув би кабінет забаненим, і рядок вікна Accounts — там він є,
     як і був. А тут його немає зовсім: ні в архіві, ні серед решти. */
  cabPurged = new Set();
  cabRows.forEach(r => { if (r.purged_at) [r.account_id, r.fb_account_id]
    .forEach(x => { const d = String(x || '').replace(/\D/g, ''); if (d) cabPurged.add(d); }); });
  cabRows = cabRows.filter(r => !r.purged_at);
  const sample = cabRows[0] || {};
  CAB_EXTRA.forEach(c => cabCols[c.key] = c.key in sample);
  // Колонка зв'язку з Facebook теж може ще не існувати — тоді ручної
  // прив'язки не буде, лишиться автоматична за номером і назвою.
  cabCols.fb_account_id = 'fb_account_id' in sample;
  await cabFbLoad();
  await cabDaysLoad();
  await cabSnapLoad();
  if (typeof fpLoad === 'function') await fpLoad();
  await cabBuyLoad();
  cabLoaded = true;
  return true;
}
window.cabPreload = async function () {
  if (cabLoaded) return;
  await cabViewLoad();
  if (!cabLoadP) cabLoadP = cabLoadAll(document.getElementById('cab-list')).finally(() => { cabLoadP = null; });
  await cabLoadP;
  /* Сторінка могла бути вже відкрита, поки вантажилось. */
  if (cabLoaded && document.body.dataset.route === 'cabinets') cabRender();
};

async function cabInit() {
  /* Закріплення й набір колонок — перше, що має бути відоме: інакше
     перший малюнок таблиці показав би типовий вигляд, а за мить
     перестрибнув на твій. */
  await cabViewLoad();
  const host = document.getElementById('cab-list');
  if (!host) return;
  // Зайшов сюди — значить побачив: банер і лічильник гасимо на КОЖНОМУ
  // заході, не лише на першому. «Прочитано» має означати прочитано.
  const seen = () => { if (typeof evDismiss === 'function') evDismiss(); };
  /* Курс тягнемо, не чекаючи на нього: таблиця має зʼявитись одразу, а
     число в кнопці перерахується саме, щойно курс приїде. */
  fxLoad();
  if (cabLoaded) { cabRender(); seen(); return; }
  /* Дані могли вже почати вантажитись у фоні (cabPreload після старту
     дашборда) — тоді просто чекаємо їх, а не тягнемо вдруге. */
  if (!cabLoadP) { cabSkeleton(host); cabLoadP = cabLoadAll(host).finally(() => { cabLoadP = null; }); }
  else cabSkeleton(host);
  const okLoad = await cabLoadP;
  if (!okLoad) return;
  cabRender();
  /* Підписи дописуємо ПІСЛЯ малювання, не до: сторінка не мусить чекати
     на запис, якого людина не просила. Якщо запис пройде — перемалюємо. */
  cabAutoFill();
  seen();
}

/* ПІДПИСИ ДОПИСУЮТЬСЯ САМІ.

   Агент, браузер і БМ лежали в назві токена від самого початку, але
   щоб вони опинились у рядку кабінета, треба було відкрити кабінет і
   натиснути «Fill N field(s) from the token name». Тобто дані вже були,
   а на екрані їх не було — і в групуванні по браузеру кабінет лежав у
   «— no browser —», хоч браузер відомий.

   Кнопка була чесною, але неправильною: вона питала дозволу на те, що
   й так однозначне. Розбір назви не має варіантів: другий шматок — це
   браузер, і іншим він не буде.

   ТРИ МЕЖІ, І ЖОДНА З НИХ НЕ ПРО ЗРУЧНІСТЬ:

   1. Тільки ПОРОЖНІ поля. Вписане руками завжди свіжіше за розбір
      назви: людина могла перенести кабінет в інший браузер, а токен
      лишився старим. Затерти це означало б загубити єдине місце, де
      правда записана.
   2. Тільки СВОЇ рядки. Кабінети, яких ще немає в accounts_mapping,
      тут не заводяться: заводити рядок — окреме рішення, і робити його
      мовчки за людину не можна.
   3. Помилку запису — вголос. Мовчки не збережене виглядає як
      збережене, і наступного разу людина побачить порожнє поле знову,
      не знаючи чому. */
const CAB_AUTO = [['provider_name', 'agent'], ['profile', 'browser'], ['bm', 'bm']];

async function cabAutoFill() {
  const todo = [];
  cabAll.forEach(c => {
    if (!c.row || !c.row.id) return;        // чужий/ще не заведений — не наша справа
    const patch = {};
    CAB_AUTO.forEach(([col, from]) => {
      const v = String((c.tok && c.tok[from]) || '').trim();
      if (!v) return;
      if (String(c.row[col] || '').trim()) return;   // вписане руками не чіпаємо
      if (col !== 'provider_name' && !cabCols[col]) return;  // колонки ще немає
      patch[col] = v;
    });
    if (Object.keys(patch).length) todo.push({ c, patch });
  });
  if (!todo.length) return;

  /* Малюємо одразу, пишемо потім: рядок на екрані вже правильний, а
     якщо запис не вдасться — повертаємо як було і кажемо про це.

     ЯК БУЛО ЗАПАМʼЯТОВУЄМО ДО ЗАПИСУ В РЯДОК, а не після. Знято з
     тесту: знімок, зроблений після Object.assign, тримав уже НОВІ
     значення, і відкат нічого не відкочував — поле лишалось на екрані
     заповненим, хоч у базу не потрапило. Тобто саме та мовчазна
     неправда, проти якої тут усе й написано. */
  todo.forEach(t => {
    t.prev = {};
    Object.keys(t.patch).forEach(k => t.prev[k] = t.c.row[k]);
    Object.assign(t.c.row, t.patch);
  });
  cabRender();

  const bad = [];
  for (const { c, patch, prev } of todo) {
    const { error } = await sb.from('accounts_mapping').update(patch).eq('id', c.row.id);
    if (error) { Object.assign(c.row, prev); bad.push(error.message); }
  }
  if (bad.length) {
    cabRender();
    const msg = 'Could not fill ' + bad.length + ' cabinet(s) from the token name: ' + bad[0];
    if (typeof toast === 'function') toast(msg, 'bad'); else console.warn(msg);
  }
}

/* Що сказав Facebook. Окремо від accounts_mapping, бо це різні за
   природою речі: там твої підписи, тут факти, які ти не редагуєш.

   Помилку не показуємо як аварію: таблиці може просто не бути, і тоді
   сторінка має працювати так само, як працювала до токенів. */
/* Колонки двома наборами навмисно.

   CORE — те, що є в таблиці з першого дня. NEW — те, що додавалось
   пізніше, і чого в базі може ще не бути, якщо ALTER з FB_SYNC.sql не
   виконано.

   Раніше вони йшли одним списком, і це коштувало дорого: запит падав
   цілком, cabFb ставав порожнім, і ВСІ кабінети зникали з розділу
   «Live from Facebook» — без жодного слова про причину. Виглядало як
   «дані пропали», хоча дані на місці, просто база на п'ять колонок
   старіша за сторінку.

   Тепер невідома колонка означає рівно те, чим вона є: кількох чисел
   не буде, поки не виконаєш ALTER. Решта працює. */
const CAB_FB_CORE = 'account_id,name,status,disable_reason,currency,card,spend_today,'
  + 'timezone_name,'
  + 'team_name,campaigns,campaigns_active,adsets,adsets_active,ads,ads_active,'
  + 'amount_spent,sync_error,synced_at,business_name,token_id';
/* spend_cap, impressions_today і clicks_today лежать у базі з самого
   початку (FB_SYNC.sql) — їх просто ніхто не питав. Тому вони тут, у
   «нових»: якщо чиясь база ще без них, сторінка впаде на запасний
   набір і працюватиме, як працювала. */
const CAB_FB_NEW = 'business_id,campaigns_by_status,adsets_by_status,ads_by_status,'
  + 'campaigns_on,adsets_on,ads_on,daily_budget,missing_since,balance,card_last_seen,'
  + 'spend_cap,impressions_today,clicks_today';

// Немає таблиці зовсім — не те саме, що немає кількох колонок.
const CAB_NO_TABLE = /relation .* does not exist|42P01/i;

const CAB_NO_COLUMN = /column .* does not exist|schema cache|42703|PGRST204/i;

async function cabFbLoad() {
  cabFbErr = '';
  cabFbOld = '';
  try {
    let res = await sb.from('fb_accounts').select(CAB_FB_CORE + ',' + CAB_FB_NEW);
    if (res.error && CAB_NO_COLUMN.test(res.error.message || '')) {
      // База старіша за сторінку. Беремо те, що є, і кажемо про це вголос.
      cabFbOld = res.error.message;
      res = await sb.from('fb_accounts').select(CAB_FB_CORE);
    }
    if (res.error) throw res.error;
    /* КОМАНДОЮ РІЖЕМО, І ЦЕ ЄДИНЕ, ЩО ТУТ ТРИМАЄ МЕЖУ.

       Був день, коли цей фільтр прибрали — з доводом «RLS і так
       віддає лише свої рядки, тож фільтр може хіба сховати твоє». Довід
       хибний, і перевірити його треба було не головою, а в TEAM_ROLES.sql:
       на fb_accounts висить ДРУГА політика, fb_accounts_read_team, і
       вона дозволяє select по can_read_team(team_name). А can_read_team
       для ролі admin повертає true для будь-якої команди.

       Тобто в адміна запит віддає ВСІ рядки таблиці, і прибраний фільтр
       одразу притягнув у список чужі кабінети — разом із трьома
       наслідками: чуже видно, підписи агентів («Adcards») підмінились
       на запасний розбір назви токена, бо під чужий рядок свого
       accounts_mapping немає, і числа поїхали.

       Політики в Postgres складаються через OR. Межу тут тримає
       сторінка. */
    cabFbRaw = (res.data || []).length;
    cabFb = (res.data || []).filter(r => (!r.team_name || r.team_name === currentTeam)
      && !cabPurged.has(String(r.account_id || '').replace(/\D/g, '')));
    /* Чиї саме написи ми прибрали. Потрібні для одного рядка нижче:
       «твій токен нічого не привіз» і «тут є 26 кабінетів, але чужих»
       — різні новини, а виглядали однаково. */
    cabFbTeams = [...new Set((res.data || []).map(r => String(r.team_name || '').trim())
      .filter(v => v && v !== currentTeam))];
    /* Назви токенів окремим запитом. Сам токен звідти не приїде й
       приїхати не може: права на цей стовпчик забрано в усіх. */
    const t = await sb.from('fb_tokens').select('id,label');
    cabTokens = {};
    (t.data || []).forEach(x => cabTokens[x.id] = x.label);
    /* СВОЄ ПІД ЧУЖИМ ПІДПИСОМ — ОКРЕМА НОВИНА.

       Назву команди носить сам токен, і ставиться вона один раз, при
       збереженні. Перейменував команду — токен лишився зі старою
       назвою, і все, що приносить синк, лягає під неї, хоч токен твій.

       Доти ці рядки відсіювались разом із чужими, і сказати про них
       було нічого: повідомлення про розбіжність спрацьовувало лише
       коли після відсіву не лишалось НІЧОГО. Тобто коли частина
       кабінетів під новою назвою, а частина під старою — старі
       зникали тихо.

       Відрізняємо по token_id: токени нам віддає RLS, отже в cabTokens
       лежать САМЕ наші. Чужий кабінет чужого баєра сюди не потрапить
       і зайвого рядка не покличе. */
    cabFbMine = (res.data || []).filter(r =>
      r.team_name && r.team_name !== currentTeam && cabTokens[r.token_id]);
  } catch (e) {
    cabFb = [];
    cabFbRaw = 0;
    cabFbTeams = [];
    cabFbMine = [];
    cabFbErr = CAB_NO_TABLE.test(e.message || '') ? 'not-set-up' : (e.message || 'error');
  }
}

/* Витрати по днях за вибраний період. Запитуємо саме діапазон, а не
   «останні 30 днів у памʼять»: історія в базі накопичується глибше за
   вікно, яке переписує імпорт, тож за минулий квартал теж можна
   спитати — і відповідь буде.

   Команду, як і в cabFbLoad, відсіюємо вже тут — і з тієї самої
   причини: в адміна політика fb_spend_daily_read_team віддає чужі
   рядки теж, а показати чужий спенд під своїм кабінетом гірше, ніж
   не показати нічого. */
/* ЗНІМОК ОГОЛОШЕНЬ — ПІДСУМКОМ НА КАБІНЕТ.

   Ліди, реєстрації, інсталі й ПОКУПКИ Facebook рахує на оголошеннях, і
   в дереві кампаній ми їх показуємо. А в рядку самого кабінета їх не
   було: там стояли тільки депозити з нашого імпорту, і поки файл за
   сьогодні не залитий, стовпчик був порожній. Те саме число є в одному
   місці й немає в сусідньому — а питання ж одне.

   Таблиця fb_ad_today лежить у базі по всіх кабінетах команди, тож це
   один запит на завантаження сторінки й жодного до Facebook. Помилка
   тут нічого не ламає: лишаємось без цих стовпчиків, решта таблиці на
   місці. */
let cabSnap = {}, cabSnapErr = '';
/* Сирі рядки знімка — для вікна Today (today.js). Той самий запит,
   що й для сум, тож другого походу в базу вікно не робить. */
let cabSnapRows = [];

/* Номери архівних кабінетів — лише цифри, як account_id у знімку.
   Беремо і статус рядків (щойно завантажених), і засувку cabArch:
   так само вирішує й cabIsArch, і розійтись вони не мусять. */
function cabSnapArchIds() {
  const ids = new Set();
  const add = v => { const d = String(v == null ? '' : v).replace(/\D/g, ''); if (d) ids.add(d); };
  (cabRows || []).forEach(r => {
    if (String(r.status || '').toLowerCase() !== 'archive') return;
    add(r.account_id); add(r.fb_account_id);
  });
  if (typeof cabArch !== 'undefined') cabArch.forEach(k => { if (/^\d+$/.test(k)) ids.add(k); });
  // Кабінет, який зараз НЕ в архіві за рядком, з відсіву повертаємо:
  // засувка могла лишитись від минулого заходу.
  (cabRows || []).forEach(r => {
    if (String(r.status || '').toLowerCase() === 'archive') return;
    [r.account_id, r.fb_account_id].forEach(v => ids.delete(String(v == null ? '' : v).replace(/\D/g, '')));
  });
  return [...ids];
}

/* ПОШУК ПО НАЗВАХ КАМПАНІЙ. «прописував в пошуку якусь частину назви
   компанії, і підтягувало кабінети де є таке в компаніях». Назви вже
   лежать у знімку (cabSnapRows), тож це не новий запит, а індекс:
   кабінет → унікальні назви кампаній, адсетів і оголошень. */
let cabNames = {};
function cabNamesBuild() {
  const m = {};
  (cabSnapRows || []).forEach(r => {
    const a = String(r.account_id || ''); if (!a) return;
    const set = m[a] || (m[a] = { list: [], seen: new Set() });
    [['campaign', r.campaign_name], ['ad set', r.adset_name], ['ad', r.name]].forEach(([k, n]) => {
      n = String(n || '').trim();
      if (n && !set.seen.has(k + '|' + n)) { set.seen.add(k + '|' + n); set.list.push({ k, n, lc: n.toLowerCase() }); }
    });
  });
  cabNames = m;
}
/* Перша назва всередині кабінета, що містить q. Кампанія важливіша за
   адсет, адсет — за оголошення: так у підказці стоїть найзагальніше. */
function cabNameHit(id, q) {
  const e = cabNames[String(id)]; if (!e || !q) return null;
  for (const k of ['campaign', 'ad set', 'ad']) {
    const hits = e.list.filter(x => x.k === k && x.lc.includes(q));
    if (hits.length) return { k, n: hits[0].n, more: hits.length - 1 };
  }
  return null;
}
/* Підсвітка знайденого шматка в назві: і в підказці під кабінетом, і в дереві. */
window.cabHl = function (text, q) {
  const t = String(text == null ? '' : text);
  const esc = v => v.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  if (!q) return esc(t);
  const i = t.toLowerCase().indexOf(q);
  if (i < 0) return esc(t);
  return esc(t.slice(0, i)) + '<mark class="cab-hl">' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length));
};
window.cabQ = () => (document.getElementById('cab-search')?.value || '').toLowerCase().trim();
let cabHits = {};

/* Рядок знімка бачили сьогодні — у поясі кабінета (той самий день, яким
   рахує Facebook і Stat. Day). Пояс — з fb_accounts; немає — браузерний. */
function cabSnapIsToday(r) {
  const at = Date.parse(r.seen_at || '');
  if (!at) return false;
  const id = String(r.account_id || '').replace(/^act_/, '');
  const fb = (cabFb || []).find(x => String(x.account_id) === id);
  const tz = fb && fb.timezone_name;
  const day = ms => { try { return new Date(ms).toLocaleDateString('en-CA', tz ? { timeZone: tz } : undefined); }
                      catch (e) { return new Date(ms).toLocaleDateString('en-CA'); } };
  return day(at) === day(Date.now());
}

async function cabSnapLoad() {
  cabSnap = {};
  cabSnapErr = '';
  if (typeof cdSumRows !== 'function') return;
  try {
    /* АРХІВНІ НЕ ТЯГНЕМО. «сайт лагає»: на 2026-11-07 половина знімка
       (4 228 з 8 250 рядків, разом з actions) належала кабінетам в
       архіві, а показувати їхні числа нема де — секція Archive згорнута
       й живих цифр не має. Відсікаємо в самому запиті, щоб ці рядки не
       йшли по мережі взагалі. Чистить їх із бази окремо розклад
       (FB_AD_TODAY_CLEANUP.sql), коли кабінет 7+ днів в архіві. */
    const arch = cabSnapArchIds();
    const rows = await sbFetchAll('fb_ad_today', q => arch.length
      ? q.not('account_id', 'in', '(' + arch.join(',') + ')') : q);
    cabSnapRows = rows.filter(r => !r.team_name || r.team_name === currentTeam);
    /* «чому тут 6 депів а в stat day 3». Знімок не чиститься цілком: рядки
       кабінета, який сьогодні не синкали, лежать із цифрами того дня, коли
       синкали востаннє. Stat. Day рахує лише рядки, бачені СЬОГОДНІ в поясі
       кабінета; шапка й стовпці (ліди, реги, депи) складали все підряд —
       разом зі вчорашнім. Тепер зведення — з того самого «сьогодні».
       Сам cabSnapRows лишається повним: Stat. Day і гео фільтрують його самі. */
    cabSnap = cdSumRows(cabSnapRows.filter(cabSnapIsToday));
    cabNamesBuild();
    cabGeoBuild();
  } catch (e) {
    cabSnapRows = [];
    cabSnapErr = CAB_NO_TABLE.test(e.message || '') ? 'not-set-up' : (e.message || 'error');
  }
  /* Заплановані зміни ліміту — тим самим заходом: після Sync now
     виконане вже не має висіти в картці як «заплановане». */
  if (typeof cabPlansLoad === 'function') await cabPlansLoad();
  // Драбинки лімітів — тим самим заходом: видана сходинка має бути видна одразу.
  if (typeof cabLaddersLoad === 'function') await cabLaddersLoad();
  /* Знімок щойно переписали (Sync now або відкриття сторінки) —
     відкрите вікно Today перемальовується саме. */
  if (typeof tdOnSnap === 'function') tdOnSnap();
}

/* ГЕО, ЯКЕ ЗАРАЗ КРУТИТЬСЯ В КАБІНЕТІ. «перед статусом ставити мітки,
   які гео тут зараз активні». Те саме гео, що й у Stat. Day: маска
   назви кампанії → воронка з мапінгу → дволітерний шматок назви
   (tdRow). Рахуємо лише АКТИВНІ оголошення знімка: зупинене вчора гео
   — це вже не «тут зараз». Мапінг воронок довантажуємо у фоні й
   перемальовуємо, щойно він приїде: таблиця не чекає на нього. */
let cabGeo = {}, cabGeoWait = false;
function cabGeoBuild() {
  const m = {};
  if (typeof tdRow !== 'function') { cabGeo = m; return; }
  /* «мітки гео не видаляти коли на ньому немає активного трафу, дивись
     за спендом: якщо сьогодні є спенд, то мітка гео також має бути».
     Гео — це оголошення АКТИВНІ або ті, що сьогодні вже витратили. */
  (cabSnapRows || []).forEach(r => {
    const live = String(r.effective_status || '').toUpperCase() === 'ACTIVE';
    const spent = Number(r.spend) || 0;
    if (!live && !(spent > 0)) return;
    let g = '';
    try { g = tdRow(r).geo; } catch (e) { g = ''; }
    if (!/^[A-Z]{2}$/.test(g)) return;
    const id = String(r.account_id || '').replace(/\D/g, '');
    const o = (m[id] = m[id] || {});
    const x = (o[g] = o[g] || { ads: 0, spend: 0 });
    if (live) x.ads++;
    x.spend += spent;
  });
  cabGeo = m;
  if (typeof tdMaps !== 'undefined' && !tdMaps && typeof tdMapsLoad === 'function' && !cabGeoWait) {
    cabGeoWait = true;
    tdMapsLoad().then(() => { cabGeoBuild(); if (cabLoaded) cabRender(); }).catch(() => {});
  }
}
const cabGeoOn = () => (cabView.geo || 'flag') !== 'off';
/* Гео кабінета: більше спенду — лівіше. */
function cabGeoList(c) {
  const o = cabGeo[String(c.id || '').replace(/\D/g, '')];
  return o ? Object.keys(o).sort((a, b) => o[b].spend - o[a].spend || o[b].ads - o[a].ads) : [];
}
/* Мітки для рядка. Три видно, решта «+N». */
function cabGeoHtml(c) {
  const mode = cabView.geo || 'flag';
  if (mode === 'off') return '';
  const o = cabGeo[String(c.id || '').replace(/\D/g, '')];
  const list = cabGeoList(c);
  if (!list.length) return '';
  const cur = c.fb && c.fb.currency;
  const tip = 'Geo today:\n' + list.map(g => g + ' · ' + (o[g].ads
    ? o[g].ads + ' active ad' + (o[g].ads === 1 ? '' : 's') : 'no active ads')
    + ' · ' + cabMoneyCur(o[g].spend, cur) + ' today').join('\n');
  const one = g => mode === 'code' || typeof tdFlag !== 'function'
    ? `<span class="cab-geo-c">${g}</span>`
    : tdFlag(g).replace('onerror="this.remove()"',
        `onerror="this.outerHTML='<span class=&quot;cab-geo-c&quot;>${g}</span>'"`);
  return `<span class="cab-geo has-tip" title="${cabEsc(tip)}">${list.slice(0, 3).map(one).join('')}${
    list.length > 3 ? `<span class="cab-geo-more">+${list.length - 3}</span>` : ''}</span>`;
}
/* ═══ ФІЛЬТР: МІТКИ ГЕО Й «СПЕНД СЬОГОДНІ» ═══

   «ми додавали мітки гео на кабінети, тепер можемо окремо ще
   фільтрувати їх … або ще spend today, тобто фільтрувати тільки
   кабінети які мали сьогодні спенд».

   Діє поверх плиток і пошуку, а не замість них: плитка каже, у якому
   стані кабінети, фільтр — котрі з них. Кілька гео — це «будь-яке з
   вибраних»: питання «де зараз крутиться KG або TJ», а не «де обидва
   разом». Вибір — зручність одного браузера, тож лежить у ньому. */
let cabFilt = { geo: [], spend: false };
try {
  const s = JSON.parse(localStorage.getItem('cabFilt') || 'null');
  if (s && typeof s === 'object') cabFilt = { geo: Array.isArray(s.geo) ? s.geo : [], spend: !!s.spend };
} catch (e) { /* без збереженого — порожній фільтр */ }
function cabFiltSave() { try { localStorage.setItem('cabFilt', JSON.stringify(cabFilt)); } catch (e) {} }
const cabFiltOn = () => cabFilt.spend || cabFilt.geo.length > 0;
function cabFiltOk(c) {
  if (cabFilt.spend && !(Number(cabSpendToday(c.fb)) > 0)) return false;
  if (cabFilt.geo.length) {
    const has = cabGeoList(c);
    if (!cabFilt.geo.some(g => has.includes(g))) return false;
  }
  return true;
}
/* Гео для вибору — ті, що зараз крутяться хоч у якомусь неархівному
   кабінеті, від найчастішого. Вибране, якого вже ніде немає, теж
   лишаємо в списку: інакше його не було б як зняти. */
function cabFiltGeos() {
  const n = {};
  (cabAll || []).forEach(c => { if (c.state !== 'archived') cabGeoList(c).forEach(g => { n[g] = (n[g] || 0) + 1; }); });
  cabFilt.geo.forEach(g => { if (!(g in n)) n[g] = 0; });
  return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b)).map(g => ({ g, n: n[g] }));
}
function cabFiltPaintBtn() {
  const b = document.getElementById('cab-filt-btn');
  if (!b) return;
  const on = cabFiltOn();
  b.classList.toggle('is-filt', on);
  b.title = on
    ? 'Filter on: ' + [cabFilt.spend ? 'spend today' : '', cabFilt.geo.join(', ')].filter(Boolean).join(' · ')
    : 'Filter: geo labels, spend today';
}
function cabFiltMenu(keep) {
  const box = document.getElementById('cab-pop');
  if (!box) return;
  if (!keep && box.dataset.kind === 'filt' && !box.classList.contains('hidden')) return cabPopHide();
  box.dataset.kind = 'filt';
  const geos = cabFiltGeos();
  const flag = g => typeof tdFlag === 'function'
    ? tdFlag(g).replace('onerror="this.remove()"', 'onerror="this.style.display=\'none\'"') : '';
  box.innerHTML = `<p class="cab-pop-h">Show only</p>
    <div class="cab-pop-row"><button type="button" class="cab-pop-i ${cabFilt.spend ? 'is-on' : ''}"
      onclick="cabFiltSpend()" title="Cabinets that have spent something today (in their own time zone)">
      <span class="cab-pop-tick">${cabFilt.spend ? '✓' : ''}</span>Spend today</button></div>
    <p class="cab-pop-h">Geo today</p>
    ${geos.length ? `<div class="cab-filt-geos">${geos.map(x => `<button type="button"
        class="cab-filt-g ${cabFilt.geo.includes(x.g) ? 'is-on' : ''}" onclick="cabFiltGeo('${x.g}')"
        title="${x.n} cabinet(s) with ${x.g} active or spent today">${flag(x.g)}<b>${x.g}</b><span>${x.n}</span></button>`).join('')}</div>`
      : '<p class="cab-filt-none">No geo labels yet — they come from the active ads in the snapshot.</p>'}
    ${cabFiltOn() ? '<button type="button" class="cab-filt-clear" onclick="cabFiltClear()">Clear filter</button>' : ''}`;
  cabPopAt(document.getElementById('cab-filt-btn'), box);
}
function cabFiltApply() { cabFiltSave(); cabRender(); cabFiltMenu(true); }
window.cabFiltSpend = function () { cabFilt.spend = !cabFilt.spend; cabFiltApply(); };
window.cabFiltGeo = function (g) {
  cabFilt.geo = cabFilt.geo.includes(g) ? cabFilt.geo.filter(x => x !== g) : [...cabFilt.geo, g];
  cabFiltApply();
};
window.cabFiltClear = function () { cabFilt = { geo: [], spend: false }; cabFiltApply(); };
window.cabFiltMenu = cabFiltMenu;

async function cabGeoMode(m) {
  const was = cabView.geo;
  cabView.geo = m;
  cabRender();
  cabColsMenu(true);
  if (!await cabViewSave()) { cabView.geo = was; cabRender(); cabColsMenu(true); }
}

/* Число зі знімка. null означає «не знаємо» — знімка ще немає або
   кабінет у ньому не згадується; нуль означав би «порахували, вийшло
   нуль», а це різні відповіді. */
function cabSnapRes(c) {
  const o = cabSnap[String(c.id || '')];
  return o && typeof cdCabResult === 'function' ? cdCabResult(o) : null;
}

function cabSnapOf(c, key) {
  const o = cabSnap[String(c.id || '')];
  return o ? o[key] : null;
}

/* Ціна за подію — зі знімка, а не з наших грошей: ділити спенд із
   одного джерела на події з іншого означало б число, яке не сходиться
   ні з тим, ні з тим. Нуль подій — не нескінченність, а прочерк: ми не
   ділимо, бо ділити нема на що. */
function cabSnapPer(c, key) {
  const o = cabSnap[String(c.id || '')];
  if (!o) return null;
  const n = Number(o[key]) || 0;
  return n > 0 ? o.spend / n : null;
}
const cabSnapMoney = (v, c) => v == null ? null : cabMoneyCur(v, c.fb && c.fb.currency);

/* ЧИЄ «СЬОГОДНІ». Це й була вада: fb-sync кладе день у fb_spend_daily
   за часовим поясом САМОГО КАБІНЕТА (todayIn(tz)), а таблиця питала
   дату браузера. Коли пояси розходяться — а вночі вони розходяться
   щодня — фільтр просив твою дату, якої в кабінета ще немає, і на
   екран ішов учорашній підсумок. У дереві кампаній цього не було, бо
   воно питає Facebook наживо й теж у поясі кабінета.

   Без пояса (поле ще не приїхало) лишається локальна дата: це та сама
   відповідь, що була, і краща за порожнечу. */
/* ЧИЙ ДЕНЬ ПІД ЦИМ ЧИСЛОМ — словами, на самому числі.

   «в мене щось не так з одним акаунтом, він підтягує не сьогоднішні
   дані». Найчастіше це не вада, а різниця поясів: Facebook рахує
   витрати ТІЛЬКИ в поясі самого кабінета, іншого розрізу він не
   віддає. Кабінет у Ташкенті вночі справді стоїть на іншій даті, ніж
   ти, — і це те саме число, що в його Ads Manager.

   Але відрізнити це від справжньої вади з екрана було неможливо:
   число як число. Тому кажемо, за який день і в якому поясі воно
   порахувало, — і окремо, якщо поясу ми не знаємо й узяли твій. */
function cabDayNote(fb) {
  if (cabRange.key !== 'today' && cabRange.key !== 'yest') return '';
  const tz = (fb && fb.timezone_name) || '';
  const day = cabRange.key === 'yest'
    ? cabShiftDay(cabTzDay(tz), -1) : cabTzDay(tz);
  const mine = cabTzDay('');
  return tz
    /* Різницю з твоїм днем називаємо лише коли вона є: щоденне
       «збігається з твоїм» привчило б не читати цей рядок. */
    ? day + ' in ' + tz + (day === mine ? '' : ' — not your date (' + mine + ')')
    : day + ' — Facebook has not sent this cabinet a timezone, so this is YOUR date. '
      + 'Press Sync now; if it stays empty, the cabinet is not coming through.';
}

/* Форматер на кожен пояс — один: створювати Intl на кожен рядок дорого. */
const cabTzFmt = {};
const cabTzDay = tz => {
  try { const f = cabTzFmt[tz || ''] || (cabTzFmt[tz || ''] = new Intl.DateTimeFormat('en-CA',
    tz ? { timeZone: tz } : {})); return f.format(new Date()); }
  catch (_e) { return cabDay(0); }
};

// Зсув дати-рядка. Через UTC-опівніч, щоб переведення годинника не
// з'їло й не подвоїло день.
const cabShiftDay = (day, n) => {
  const [y, m, d] = String(day).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + n)).toISOString().slice(0, 10);
};

/* ═══ СЬОГОДНІШНІЙ СПЕНД ДЛЯ ПЛАШКИ cab-sum ═══

   «тут показуй тотал спенд за сьогодні, не дивлячись який статус
   виставлений у фільтрі». Плашка рахувала видиме за вибраний період —
   тобто під «Banned» чи «за тиждень» показувала зовсім інше число, ніж
   «скільки ми сьогодні витратили».

   Окремий вузький запит (вчора–сьогодні–завтра), бо вибраний період
   сьогоднішнього дня може й не містити. «Сьогодні» — у поясі кожного
   кабінета, як і в решті сторінки. fb_spend_daily, а не
   fb_accounts.spend_today: останнє в кабінета, якого сьогодні не
   синкали, лишається вчорашнім (на 07.11 це $564 замість $116). */
let cabTodayBy = {}, cabTodayErr = '';

async function cabTodayLoad() {
  cabTodayBy = {}; cabTodayErr = '';
  const t = cabDay(0);
  try {
    const rows = await sbFetchAll('fb_spend_daily',
      q => q.gte('day', cabShiftDay(t, -1)).lte('day', cabShiftDay(t, 1)));
    rows.forEach(r => {
      if (r.team_name && r.team_name !== currentTeam) return;
      const id = String(r.account_id || '');
      if (!id) return;
      const o = cabTodayBy[id] || (cabTodayBy[id] = {});
      o[String(r.day || '')] = (o[String(r.day || '')] || 0) + (Number(r.spend) || 0);
    });
  } catch (e) { cabTodayErr = e.message || 'error'; }
}

function cabSpendToday(fb) {
  if (!fb) return null;
  if (!cabTodayErr) return (cabTodayBy[String(fb.account_id || '')] || {})[cabTzDay(fb.timezone_name)] || 0;
  /* Немає таблиці історії — беремо fb_accounts, але лише коли кабінет
     синкали сьогодні: інакше там учорашні гроші. */
  if (fb.missing_since || !fb.synced_at) return null;
  return new Date(fb.synced_at).toDateString() === new Date().toDateString()
    ? (Number(fb.spend_today) || 0) : null;
}

async function cabDaysLoad() {
  // Плашка «сьогодні» — разом із будь-яким перечитуванням днів.
  await cabTodayLoad();
  cabDays = {};
  cabDaysErr = '';
  const [since, until] = cabRangeDates();
  try {
    /* Беремо на добу ширше з обох боків: «сьогодні» кабінета може
       бути як учорашньою, так і завтрашньою датою відносно твоєї, і
       потрібний рядок має вже лежати тут, коли ми його питатимемо. */
    const rows = await sbFetchAll('fb_spend_daily',
      q => q.gte('day', cabShiftDay(since, -1)).lte('day', cabShiftDay(until, 1))
             .order('day', { ascending: true }));
    rows.forEach(r => {
      if (r.team_name && r.team_name !== currentTeam) return;
      const id = String(r.account_id || '');
      if (!id) return;
      /* Беремо не лише гроші. Покази й кліки по днях лежать у тій
         самій таблиці — fb-sync кладе їх одним запитом, — і без них
         CTR із CPC лишались би «сьогоднішніми» на будь-якому періоді,
         тобто числом, під яким написано не те, що порахували.

         Тепер зберігаємо ще й ПО ДНЯХ: сума за період і окремий день
         потрібні обидві, і рахувати другу з першої вже не можна. */
      const o = cabDays[id] || (cabDays[id] = { spend: 0, imps: 0, clicks: 0, by: {} });
      const day = String(r.day || '');
      const d = o.by[day] || (o.by[day] = { spend: 0, imps: 0, clicks: 0 });
      const add = (k, v) => { d[k] += v; if (day >= since && day <= until) o[k] += v; };
      add('spend', Number(r.spend) || 0);
      add('imps', Number(r.impressions) || 0);
      add('clicks', Number(r.clicks) || 0);
    });
  } catch (e) {
    cabDaysErr = CAB_NO_TABLE.test(e.message || '') ? 'not-set-up' : (e.message || 'error');
  }
}

/* Число за вибраний період для ОДНОГО кабінета.

   Для «сьогодні» й «вчора» день беремо в поясі цього кабінета — саме
   там вада й була. Для довших періодів лишається сума за вікно: там
   один день з краю не міняє відповіді на питання, яке ставлять, а
   рахувати кожному кабінету власне вікно означало б, що «цей місяць»
   у сусідніх рядках охоплює різні дні. */
function cabFrom(fb, key) {
  const o = cabDays[String(fb && fb.account_id || '')];
  if (!o) return 0;
  if (cabRange.key === 'today' || cabRange.key === 'yest') {
    const today = cabTzDay(fb && fb.timezone_name);
    const day = cabRange.key === 'yest' ? cabShiftDay(today, -1) : today;
    return (o.by[day] || {})[key] || 0;
  }
  return o[key] || 0;
}

/* Покази й кліки за той самий період, що й гроші.

   Запасний шлях той самий, що й у грошей: поки історії немає, у нас є
   лише сьогоднішні числа з fb_accounts — і віддаємо ми їх РІВНО тоді,
   коли вгорі вибрано «сьогодні». За тиждень вони означали б не те, що
   написано над стовпчиком. */
function cabStatIn(fb, key) {
  if (!fb) return null;
  if (!cabDaysErr) return cabFrom(fb, key);
  if (fb.missing_since) return null;
  if (cabRange.key !== 'today') return null;
  return Number(key === 'imps' ? fb.impressions_today : fb.clicks_today) || 0;
}

/* Скільки цей кабінет відкрутив за вибраний період.

   null означає «не знаємо», і це не нуль: коли таблиці історії ще
   немає, показати 0 було б брехнею про кабінет, який цілком може
   крутити. Єдиний виняток — «сьогодні»: це число лежить і в самому
   fb_accounts, тож на нього і спираємось, поки історії немає. */
function cabSpendIn(fb) {
  if (!fb) return null;
  if (!cabDaysErr) return cabFrom(fb, 'spend');
  /* Запасний шлях, коли історії ще немає: сьогоднішнє число беремо з
     самого fb_accounts. Але в кабінета, якого токен уже не бачить, воно
     заморожене — і видати його за «сьогодні» означало б додати вчорашні
     гроші до сьогоднішньої суми. Ми цього не знаємо, отже null. */
  if (fb.missing_since) return null;
  return cabRange.key === 'today' ? (Number(fb.spend_today) || 0) : null;
}

/* Сказати, чому кабінетів немає.

   Найдорожча помилка попередньої версії була не в запиті, а тут: її не
   було. cabFbErr проставлявся й нікуди не виводився, тож кабінети
   просто зникали мовчки. Порожній екран без причини — найгірше, що
   сторінка може показати: незрозуміло навіть, це зламалось чи так і
   має бути. */
/* Останнє, що вже сказали. cabFbNote() кличеться з КОЖНОГО
   перемальовування — без цього те саме повідомлення вилітало б
   тостом на кожен клік по фільтру. */
let cabNoteSaid = '';

function cabFbNote() {
  const say = (html, kind) => {
    if (html === cabNoteSaid) return;
    cabNoteSaid = html;
    if (html) toast(html, kind, undefined, true);
  };
  if (cabFbErr === 'not-set-up') {
    say('Facebook data is not set up yet — run <span class="font-mono">FB_SYNC.sql</span>, '
      + 'deploy <span class="font-mono">fb-sync</span>, then press Sync now.', 'warn');
  } else if (cabFbErr) {
    say('Could not read Facebook data: ' + cabEsc(cabFbErr), 'error');
  } else if (cabFbOld) {
    say('Your database is a few columns behind this page, so some numbers are missing. '
      + 'Run the <span class="font-mono">alter table</span> block from '
      + '<span class="font-mono">FB_SYNC.sql</span>. Everything else works.', 'warn');
  } else if (cabDaysErr === 'not-set-up') {
    /* Той самий урок, що й з колонками: пусті клітинки без пояснення
       читаються як «кабінет нічого не крутить», а це протилежне
       правді. Кажемо, чого бракує і що з цим робити. */
    say('Spend history is not set up yet, so only <b>Today</b> has numbers. '
      + 'Run the <span class="font-mono">fb_spend_daily</span> block from '
      + '<span class="font-mono">FB_SYNC.sql</span>, redeploy '
      + '<span class="font-mono">fb-sync</span>, then press Sync now.', 'warn');
  } else if (cabDaysErr) {
    say('Could not read spend history: ' + cabEsc(cabDaysErr), 'error');
  } else if (cabFbMine.length) {
    /* ТВІЙ ТОКЕН ПИШЕ ПІД ІНШОЮ НАЗВОЮ — і це найтихіша з поломок:
       кабінети не зникли, вони просто підписані не тією командою, а
       сторінка ріже саме по ній. Повідомлення мусить спрацьовувати й
       тоді, коли решта кабінетів видна: саме так це й виглядає після
       перейменування — частина під новою назвою, частина під старою. */
    const names = [...new Set(cabFbMine.map(r => String(r.team_name)))];
    say(cabFbMine.length + ' cabinet(s) of your own token(s) are filed under <b>'
      + cabEsc(names.slice(0, 3).join(', ')) + '</b>'
      + (names.length > 3 ? '\u2026' : '')
      + ', not <b>' + cabEsc(currentTeam) + '</b> — so they are hidden here. '
      + 'A token keeps the team name it was saved with, and the sync writes '
      + 'everything under that name. Fix it in Settings → Facebook tokens: '
      + '<b>Move to ' + cabEsc(currentTeam) + '</b>.', 'warn');
  } else if (!cabFb.length && cabFbRaw > 0) {
    /* ПОРОЖНЬО ПІСЛЯ ВІДСІВУ — І ЦЕ ДВІ НОВИНИ, НЕ ОДНА.

       Рядки приїхали, але всі чужі: ти адмін, тому база віддає й
       кабінети інших баєрів, а сторінка показує лише свою команду.
       Сказати тут просто «кабінетів немає» означало б приховати
       половину відповіді — і саме через це минулого разу зробили
       висновок, що фільтр ламає сторінку, і прибрали його. */
    say('Nothing here for <b>' + cabEsc(currentTeam) + '</b> yet. '
      + cabFbRaw + ' cabinet(s) are visible to you, but they are filed under '
      + (cabFbTeams.length
          ? 'other team name(s): <b>' + cabEsc(cabFbTeams.slice(0, 4).join(', ')) + '</b>'
            + (cabFbTeams.length > 4 ? '…' : '')
          : 'another team')
      + ' \u2014 other buyers\u2019 cabinets, hidden here on purpose. '
      + 'Switch the team at the top to look at theirs. '
      + 'For your own: press <b>Sync now</b>; if nothing changes, '
      + '<span class="font-mono">fb-sync</span> is not deployed.', 'warn');
  } else if (!cabFb.length && Object.keys(cabTokens).length) {
    /* ТОКЕН Є, КАБІНЕТІВ НЕМАЄ — і це не помилка, а черга.

       Вікно збереження токена показує «Ad accounts: 12» — відповідь
       Facebook просто зараз, вона лягає в fb_tokens.accounts. А ця
       сторінка читає fb_accounts, яку наповнює тільки fb-sync. Тож без
       жодної помилки людина бачила 12 кабінетів у вікні й порожнечу
       тут, і зрозуміти з екрана це було неможливо. */
    say('The token is saved, but the sync has not brought its cabinets yet — '
      + 'they live in a different table than the token. Press <b>Sync now</b>; '
      + 'if nothing changes, <span class="font-mono">fb-sync</span> is not deployed.', 'warn');
  } else if (!cabFb.length) {
    say('No Facebook tokens yet — add one in Settings → Facebook tokens, '
      + 'and its cabinets appear here right after.', 'warn');
  } else {
    // Усе налагодилось — забуваємо сказане, щоб наступна поломка
    // не змовчала лише через те, що вона та сама, що й минулого разу.
    cabNoteSaid = '';
  }
}

/* Старий код казав колір, тости говорять видами. Перекладач між ними
   один на всю сторінку: інакше кожен виклик вирішував би сам, і
   «червоне» означало б різне в різних місцях. */
const cabKind = tone => tone === 'var(--bad)' ? 'error'
                      : tone === 'var(--warn)' ? 'warn'
                      : tone === 'var(--ok)' ? 'ok' : '';

/* Кнопка «Sync now» на цій сторінці. Сама синхронізація живе у fbtok.js
   разом із токенами — тут лише виклик і перемальовка: дублювати запит
   заради другої кнопки означало б мати два місця, де його чинити. */
/* ЗВУЖЕНИЙ ПРОГІН: ОДИН КАБІНЕТ АБО ОДИН БРАУЗЕР.

   «Sync now» ганяє весь парк, і коли треба подивитись один кабінет, це
   хвилини очікування заради одного рядка. Але звуження тут не просто
   зручність: fb-sync у цьому режимі навмисно НЕ робить висновків про
   кабінети, яких не питали — інакше прогін по одному оголосив би решту
   втраченими.

   Браузер беремо не з рядка, а з назви токена (Агент_Браузер_БМ) — там
   же, де його бере сама функція. Один розбір на обидва боки. */
async function cabSyncScope(what, opts) {
  if (typeof fbSync !== 'function') return;
  const step = toastStep();
  let last = { html: '', kind: '' };
  const say = (html, tone) => { last = { html, kind: cabKind(tone) }; step.say(html, last.kind, true); };
  say('Syncing ' + cabEsc(what) + '…');
  try {
    await fbSync(say, opts);
    await cabFbLoad();
    await cabDaysLoad();
    // Знімок оголошень переписує сама синхронізація — перечитуємо.
    await cabSnapLoad();
    step.done(last.html || ('Synced ' + cabEsc(what)), last.kind || 'is-ok', true);
    cabRender();
  } catch (e) {
    step.done('Could not sync ' + cabEsc(what) + ': ' + cabEsc(e.message || e), 'is-error', true);
  }
}

/* Один кабінет. fb-sync усе одно ходить токеном, якому він належить, —
   тож передаємо і токен (щоб не перебирати решту), і сам номер. */
window.cabSyncOne = async function (id) {
  const c = cabAll.find(x => String(x.id) === String(id));
  if (!c || !c.fb) return;
  await cabSyncScope(String(c.id), { token_id: c.fb.token_id, accounts: [String(c.id)] });
};

/* Одна група — те, по чому зараз згруповано. Для браузера це прямий
   відбір токенів; для решти (агент, стан, БМ) групу складають кабінети
   різних токенів, тож передаємо їхні номери поіменно. */
window.cabSyncGroup = async function (key) {
  const list = cabAll.filter(c => c.fb && cabGroupKey(c) === key);
  if (!list.length) return;
  if (cabGroup === 'profile') { await cabSyncScope(key, { browser: key }); return; }
  await cabSyncScope(key, { accounts: list.map(c => String(c.id)) });
};

window.cabSync = async function () {
  const btn = document.getElementById('cab-sync');
  if (!btn || typeof fbSync !== 'function') return;
  // Куди писати результат, вирішує той, хто кличе: сама fbSync про
  // розмітку нічого не знає й знати не мусить.
  const step = toastStep();
  /* Останнє сказане тримаємо окремо: fbSync повідомляє про хід роботи
     живим тостом, а коли все скінчилось, той самий текст має лишитись
     на екрані вже звичайним — і згаснути сам. */
  let last = { html: '', kind: '' };
  const say = (html, tone) => { last = { html, kind: cabKind(tone) }; step.say(html, last.kind, true); };
  btn.disabled = true;
  /* Кнопка тепер значок, а не слово, — отже й «іде синхронізація»
     показуємо обертанням, а не підписом «Syncing…». Текст, яким
     замінили б стрілку, розсував би ряд кнопок на кожен прогін.
     Що саме відбувається, і так пише живий тост. */
  btn.classList.add('is-busy');
  try {
    await fbSync(say);
    await cabFbLoad();
    await cabDaysLoad();
    await cabSnapLoad();
    if (typeof fpLoad === 'function') await fpLoad();
    /* Останнє, що сказала fbSync, лишаємо на екрані — але вже як
       звичайний тост, який згасне сам. Живий тост, забутий увімкненим,
       висів би до перезавантаження. */
    step.done(last.html, last.kind, true);
    cabRender();
  } finally {
    btn.disabled = false;
    btn.classList.remove('is-busy');
  }
};

/* Факти з грошей. «Крутить» звіряємо з останнім днем, який ВЗАГАЛІ є в
   даних, а не з сьогоднішньою датою: звіт за сьогодні ще не залитий, і
   інакше весь парк щоранку виглядав би мертвим.

   ДВА НАБОРИ ЧИСЕЛ, І ПЛУТАТИ ЇХ НЕ МОЖНА.

   spend/deps/regs — ЗА ВИБРАНИЙ ПЕРІОД. Доти вони складались за весь
   час, і виходило найгірше: вгорі стоїть «сьогодні», депозитів сьогодні
   не було, а в стовпчику Deps — число. Воно не було помилкою
   підрахунку, воно відповідало на інше питання, ніж те, що написано
   над таблицею. Разом із ними за період пішла й CPA: ділити річні
   гроші на вчорашні депозити не можна.

   all/first/last/byDay — ЗА ВЕСЬ ЧАС, і саме тому лишаються. На них
   тримається «чи крутив цей кабінет хоч колись», вік і графік за
   14 днів: ці три питання про історію, а не про вибрані дати. */
function cabFacts() {
  const daily = (typeof rawData !== 'undefined' && rawData) ? rawData : [];
  const [since, until] = cabRangeDates();
  const map = {};
  let lastDay = '';
  daily.forEach(r => {
    const acc = String(r.account || '').trim();
    const d = String(r.date || '');
    if (!acc || !d) return;
    if (d > lastDay) lastDay = d;
    const o = map[acc] || (map[acc] = { spend: 0, deps: 0, regs: 0, all: 0,
                                        first: d, last: d, byDay: {} });
    const s = Number(r.spend) || 0;
    o.all += s;
    /* Депозити й реги рахуємо тут же: вони з того самого рядка
       імпорту, і другий прохід по тих самих даних коштував би рівно
       стільки ж, скільки перший. */
    if (d >= since && d <= until) {
      o.spend += s;
      o.deps += Number(r.deposits) || 0;
      o.regs += Number(r.regs) || 0;
    }
    if (d < o.first) o.first = d;
    if (d > o.last) o.last = d;
    o.byDay[d] = (o.byDay[d] || 0) + s;
  });
  return { map, lastDay };
}

/* Стан кабінета. Джерел три, і порядок між ними не випадковий.

   Правило одне: проблему може ДОДАТИ будь-хто, а зняти чужу — ніхто.
   Facebook сказав «вимкнено» — жодна ручна позначка цього не стирає,
   бо бан це факт, а не думка. Людина позначила «проблема» — зелений
   статус із Facebook її не перебиває, бо Facebook не знає, що кабінет
   відклали свідомо.

   Те саме правило стоїть на доменах, і поставлене воно було не від
   доброго життя: автоматика, яка знімає мітку людини, одного разу вже
   стерла висновок, якого сама зробити не вміла. */
/* АРХІВ НЕ МОЖНА ЗАГУБИТИ.

   Довго він жив лише в тому рядку accounts_mapping, який ЗЧЕПИВСЯ з
   кабінетом Facebook. Не зчепився — і картка будувалась із порожнього
   рядка {account_id, _new}, де ніякого архіву немає. Людина клала
   кабінет в архів, а він після синхронізації виходив звідти й
   показував те, що каже Facebook.

   Зчеплення тут крихке навмисно: підпис може бути номером, може бути
   act_123…, може бути назвою кабінета. Будувати на ньому обіцянку
   «поклав в архів — лишиться в архіві назавжди» не можна.

   Тому архів рахується ОКРЕМО, по номерах, з УСІХ твоїх рядків — і
   тих, що зчепились, і тих, що ні. Поклав руками — лишається, хай там
   що каже Facebook і чи вгадало зчеплення. */
let cabArch = new Set();

function cabArchKeys(v) {
  const s2 = String(v == null ? '' : v).trim();
  if (!s2) return [];
  const d = s2.replace(/\D/g, '');
  // І як написано, і самими цифрами: підпис act_123… і номер 123… — це
  // один кабінет, і архів не має від цього залежати.
  return d && d !== s2 ? [s2, d] : [s2];
}

/* АРХІВ, ЯКИЙ ЗАГУБИВСЯ ДОРОГОЮ.

   Тричі поспіль кабінети «виходили з архіву», і тричі причина була
   різна: мовчазний запис, крихке зчеплення рядка з кабінетом,
   журнал, що судив із застарілого кеша. Спільне в них одне — з
   екрана не було видно НІЧОГО. Людина бачила кабінет не там, де
   поклала, і єдиним способом дізнатись причину був запит у базу.

   Тому тепер сторінка рахує це сама: скільки твоїх рядків позначені
   архівом проти того, скільки кабінетів справді показані архівними.
   Розійшлись — скажемо вголос і назвемо, котрі саме. Це не лікує
   жодну з причин, зате жодна більше не сховається. */
function cabArchLost() {
  const want = cabRows.filter(r => String(r.status || '').toLowerCase() === 'archive');
  if (!want.length) return [];
  /* Показаним вважається кабінет, який потрапив у cabAll зі станом
     archived. Рядок, що не зчепився з жодним кабінетом, сюди не
     рахуємо окремо: він видимий у «не привʼязані», і це інша розмова. */
  const shown = new Set();
  cabAll.forEach(c => { if (c.state === 'archived') {
    cabArchKeys(c.id).forEach(k => shown.add(k));
    if (c.fb) cabArchKeys(c.fb.account_id).forEach(k => shown.add(k));
  } });
  return want.filter(r => {
    const keys = cabArchKeys(r.account_id).concat(cabArchKeys(r.fb_account_id));
    if (!keys.length) return false;
    if (keys.some(k => shown.has(k))) return false;
    // Рядок без живого кабінета — не втрата архіву, а відсутній кабінет.
    return !!cabFbFor(r);
  }).map(r => String(r.account_id || r.id));
}

/* ЗАСУВКА.

   Тричі поспіль кабінети «виходили з архіву», і тричі причина була
   інша: мовчазний запис, крихке зчеплення рядка з кабінетом, журнал
   із застарілого кеша. Шукати четверту — марна робота, бо хиба щоразу
   та сама: архів тримався на тому, що потрібний рядок ДОЇДЕ. Не
   доїхав з будь-якої причини — і кабінет виринав там, звідки його
   прибрали.

   Тому архів більше не виводиться щоразу наново. Він ЗАПАМʼЯТОВУЄТЬСЯ
   і знімається рівно одним способом — рукою: натиснувши OK, Issue чи
   Ban. Жоден збій, жодне невдале зчеплення, жодна порожня відповідь
   кабінета звідти не виймають.

   Памʼять браузера може бути недоступна (інкогніто, заборонені дані
   сайту) — тоді засувка просто не переживе перезавантаження, а все
   інше працює як раніше. */
const CAB_ARCH_KEY = 'cab_archived';
const CAB_ARCH_MAX = 2000;

function cabArchLoad() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAB_ARCH_KEY) || '[]');
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch (e) { return []; }
}
function cabArchSave() {
  try {
    localStorage.setItem(CAB_ARCH_KEY,
      JSON.stringify([...cabArch].slice(0, CAB_ARCH_MAX)));
  } catch (e) { /* немає памʼяті — працюємо без неї */ }
}

function cabArchBuild() {
  // Починаємо з того, що вже знали: засувка переживає перезавантаження.
  cabArch = new Set(cabArchLoad());
  cabRows.forEach(r => {
    const keys = cabArchKeys(r.account_id).concat(cabArchKeys(r.fb_account_id));
    if (!keys.length) return;
    /* Рядок ПРИЇХАВ і каже «не архів» — це свідомий стан, поставлений
       рукою, і він засувку знімає. Саме так її й належить знімати.
       А от рядок, якого немає (не зчепився, не завантажився, чужа
       команда), не каже нічого — і мовчання не має права нічого
       скасовувати. */
    const isArch = String(r.status || '').toLowerCase() === 'archive';
    keys.forEach(k => { if (isArch) cabArch.add(k); else cabArch.delete(k); });
  });
  cabArchSave();
}

function cabIsArch(row, fb) {
  if (String(row && row.status || '').toLowerCase() === 'archive') return true;
  if (!cabArch.size) return false;
  return cabArchKeys(row && row.account_id).some(k => cabArch.has(k))
      || cabArchKeys(fb && fb.account_id).some(k => cabArch.has(k));
}

function cabStateOf(row, f, fb) {
  /* Архів — перший і найсильніший: його поставила людина, і поставила
     саме для того, щоб більше цей кабінет не бачити. Якби нижче його
     перебивало «No token» чи «Banned», архівувати старий забанений
     кабінет — найчастіший випадок — було б неможливо взагалі. */
  if (cabIsArch(row, fb)) return 'archived';
  /* Далі: чи ми взагалі ще бачимо цей кабінет. Поки токен його не
     бачить, усе інше в рядку — вчорашня газета, і стан мусить казати
     саме це, а не показувати «Running» за замороженим спендом. */
  if (fb && fb.missing_since) return 'notoken';
  const byFb = fb ? CAB_FB_STATE[String(fb.status || 'unknown')] : '';
  /* Закритий кабінет — це архів, а НЕ бан. Різниця одна й перевірна:
     disable_reason. Facebook заповнює його, коли закрив кабінет сам і
     за щось конкретне — політика, ризик, платіж. Порожній при
     закритому означає, що його закрили навмисно.

     Плутати ці двоє дорого в обидва боки: власний архів лякає як бан,
     а справжній бан губиться серед архівів, і шукати його доводиться
     очима. */
  if (byFb === 'closed') return fb.disable_reason ? 'banned' : 'archived';
  if (byFb === 'banned') return 'banned';
  const st = String(row.status || 'active').toLowerCase();
  if (st === 'ban') return 'banned';
  /* ПРОБЛЕМА З ОПЛАТОЮ БІЛЬШЕ НЕ РОБИТЬ СТАНУ.
     Доти byFb === 'issue' перебивав усе нижче — і кабінет, у якого
     Facebook позначив оплату, але оголошення крутяться й гроші
     списуються, підписувався як Issue, тобто як непрацюючий. Мітка
     лишається, але в підказці статусу (cabReason), а стан беруть
     гроші й живі оголошення. */
  /* Кабінет САМ на перевірці — це інше: поки вона триває, Facebook
     може спинити і доставку, і платежі, тож це стан, а не примітка. */
  if (String(fb && fb.status) === 'review') return 'review';
  /* Щойно запущений кабінет: усередині вже щось є, але Facebook не
     пропустив ще жодного оголошення. Вимагаємо нуль доставлених:
     кілька оголошень на перевірці є майже в кожного, хто щось міняв
     сьогодні, і перефарбовувати через них робочий кабінет означало б
     зробити цей стан шумом. */
  if (fb && cabPending(fb) > 0 && Number(fb.ads_active) === 0) return 'review';
  /* ВІДПОВІДЬ FACEBOOK СИЛЬНІША ЗА ВЧОРАШНІ ГРОШІ.

     Доти першим питанням було «чи відкручено сьогодні», і кабінет, у
     якого зранку списалось трохи, а потім усе пішло в реджект, цілий
     день стояв як Running. Гроші кажуть, що він крутив; питання ж на
     екрані інше — чи крутить ЗАРАЗ. І на нього є пряма відповідь:
     скільки оголошень Facebook доставляє цієї хвилини.

     Тому: коли розбивка по оголошеннях у нас є, вирішує саме вона.
     Нуль доставлених — це Idle, хоч би скільки грошей було списано
     раніше; чому саме нуль (реджект, ліміт, пауза), пише підказка
     статусу й блок у панелі.

     Гроші лишаються запасним шляхом — рівно для випадку, коли Facebook
     про оголошення нічого не сказав (запит не дійшов, стара база). Без
     цього робочий кабінет до першої вдалої синхронізації виглядав би
     тихим. */
  const told = fb && fb.ads != null;
  if (told) return Number(fb.ads_active) > 0 ? 'running' : 'idle';
  if (fb && Number(fb.spend_today) > 0) return 'running';
  const x = f.map[String(row.account_id || '').trim()];
  /* Гроші були — значить кабінет робочий. Раніше тут розрізнялось, чи
     вони були саме в останній імпортований день, і якщо ні — кабінет
     ставав Silent. На практиці це майже завжди означало не «затих», а
     «вечірній імпорт ще не приїхав». */
  if (x && x.spend > 0) return 'running';
  return 'idle';
}

/* ЧОМУ КАБІНЕТ НЕ КРУТИТЬ (або крутить, але з міткою).

   Станів три, і це навмисно: у таблиці потрібен один погляд, а не сім
   підписів. Але різниця між «просто стоїть» і «не приймає оплату»
   коштує грошей, тому вона не викинута — вона тут, і її показує
   підказка статусу.

   Порядок важливий: першим іде те, через що решта рядка — вчорашня
   газета (немає токена), далі те, що зупиняє доставку (оплата, бан
   кабінета на перевірці), і лише потім те, що просто чекає. */
function cabReason(c) {
  const fb = c.fb;
  const st = String((c.row && c.row.status) || '').toLowerCase();
  const fbSt = fb ? String(fb.status || '') : '';
  /* Те, що вже є станом (No token, In review), тут не повторюємо:
     підказка має додавати, а не переписувати підпис поруч. */
  if (CAB_FB_STATE[fbSt] === 'issue' && fbSt !== 'review') return { key: 'billing', word: fbSt,
    tip: 'Facebook says the cabinet is ' + fbSt
       + '. It clears here the moment Facebook says so — the next sync after that.' };
  if (st === 'problem') return { key: 'problem', word: 'marked by hand',
    tip: 'Somebody pressed Issue on this cabinet by hand'
       + (fb ? ', while Facebook says ' + fbSt : '')
       + '. Facebook cannot undo a human mark — clear it in Edit.' };
  if (fb && cabPending(fb) > 0) return { key: 'review',
    word: cabPending(fb) + ' in review',
    tip: 'Facebook has not finished checking ' + cabPending(fb) + ' ad(s) yet. '
       + 'Nothing to do but wait — usually minutes, sometimes hours.' };
  /* Гроші сьогодні були, а доставляється нуль. Стан каже Idle — і це
     правда про «зараз», але без причини він читається як «кабінет
     нічого не робив», хоч насправді його щойно зупинило. */
  if (fb && fb.ads != null && !Number(fb.ads_active) && Number(fb.spend_today) > 0)
    return { key: 'stopped', word: 'stopped today',
      tip: 'Money was spent today, but right now Facebook is delivering none of this '
         + 'cabinet\u2019s ads. Open the cabinet to see what happened to them — '
         + 'usually rejected, out of limit, or switched off.' };
  if (fb && fbSt === 'unknown') return { key: 'unknown', word: 'status unknown',
    tip: 'Facebook returned a status code this dashboard does not know yet. It is not '
       + 'treated as a problem — the state comes from the money and the live ads.' };
  if (fb && !fb.missing_since && !fb.token_id) return { key: 'notoken', word: 'token deleted',
    tip: 'The token this cabinet came from was deleted, so nothing can go to Facebook for it '
       + '— no export, no comments, no stopping campaigns. Add the token again in Settings.' };
  return null;
}

/* Числа цього рядка заморожені? Тоді вони малюються приглушено: $0.00,
   який насправді означає «ми не бачимо», — найдорожча тиша на екрані. */
const cabFrozen = c => !!(c.fb && c.fb.missing_since);

/* Чи крутив цей кабінет хоч колись. Потрібно рівно для підпису: стан
   idle означає «зараз нічого», а от «Never ran» — сильніше твердження,
   і для кабінета з історією витрат воно просто неправда.

   amount_spent — те, що Facebook витратив за весь час; воно лишається
   й тоді, коли в наших daily_stats по цьому кабінету нічого немає
   (підпис у витратах не збігається з номером — звичайна річ). */
function cabEverRan(x, fb) {
  /* САМЕ all, А НЕ spend. spend — за вибраний період, і кабінет, який
     крутив торік, а сьогодні мовчить, на фільтрі «сьогодні» отримав би
     підпис «Never ran» — твердження куди сильніше за Idle, і неправдиве. */
  if (x && x.all > 0) return true;
  return !!(fb && Number(fb.amount_spent) > 0);
}

/* Хто саме поставив цей стан — щоб на рядку було видно, чому він такий.
   Без цього «Banned» від Facebook і «Banned», який хтось клацнув рік
   тому, виглядають однаково, а варті вони різного. */
function cabWhy(c) {
  if (c.fb && c.fb.missing_since) {
    const last = String(c.fb.status || '') || 'nothing';
    return { mark: '\u2716',
      text: 'No token sees this cabinet since ' + String(c.fb.missing_since).slice(0, 16).replace('T', ' ')
          + '. Facebook last said: ' + last
          + (c.fb.disable_reason ? ' \u00b7 ' + c.fb.disable_reason : '')
          + '. The numbers below are frozen at that moment \u2014 nothing about this cabinet updates '
          + 'any more. Its spend history and your own notes stay as they are.' };
  }
  const byFb = c.fb ? CAB_FB_STATE[String(c.fb.status || 'unknown')] : '';
  if (byFb && (c.state === 'banned' || (cabReason(c) || {}).key === 'billing')) {
    const why = c.fb.disable_reason ? ' · ' + c.fb.disable_reason : '';
    return { mark: '\u27F3', text: 'Facebook: ' + (c.fb.status || '') + why };
  }
  const st = String(c.row.status || 'active').toLowerCase();
  if (st === 'ban' || st === 'problem')
    return { mark: '\u270E', text: 'Set by hand' + (c.fb ? ', Facebook says ' + c.fb.status : '') };
  return { mark: '\u27F3', text: 'Facebook: ' + (c.fb.status || '') };
}

function cabSetGroup(v) { cabGroup = v; cabRender(); }
function cabSetFilter(k) { cabFilter = (cabFilter === k) ? '' : k; cabSel = null; cabArchMax = CAB_ARCH_PAGE; cabRender(); }

/* ПРАВЕ МІСЦЕ ОДНЕ. Панель правил, відкриваючись, закриває картку
   кабінета — а от навпаки цього не робилось, і в зворотному порядку
   (спершу правила, потім кабінет) обидві лишались відкритими. Тоді
   таблицю тисне з двох боків одразу: з тисячі пікселів лишалось
   шістсот, стовпчики кампаній злипались, і виглядало це так, ніби
   правила налізли на них зверху.

   Симетрія: хто відкрився останнім, той і займає праве місце. */
function cabPick(id) {
  cabSel = (cabSel === id) ? null : id;
  if (cabSel && typeof rlPanel === 'function') {
    const rl = document.getElementById('rules-panel');
    if (rl && !rl.classList.contains('hidden')) rlPanel(false);
  }
  if (cabSel && typeof pgPanel === 'function') {
    const pg = document.getElementById('pages-panel');
    if (pg && !pg.classList.contains('hidden')) pgPanel(false);
  }
  cabRender();
}

// Спарклайн спенду за останні 14 днів — інлайновий SVG, без Chart.js:
// на сторінці таких графіків можуть бути десятки, і кожен інстанс
// Chart.js тут коштував би дорожче за всю решту рендера разом.
function cabSpark(byDay, lastDay, w, h) {
  if (!lastDay) return '';
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.parse(lastDay) - i * 86400000).toISOString().slice(0, 10);
    days.push(byDay[d] || 0);
  }
  const max = Math.max(...days, 1);
  const step = w / (days.length - 1);
  const pts = days.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * (h - 2) - 1).toFixed(1)}`);
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="1.5"
      stroke-linejoin="round" stroke-linecap="round" opacity=".85"/></svg>`;
}

function cabSortBy(k) {
  if (cabSort.key === k) cabSort.dir = -cabSort.dir;
  else cabSort = { key: k, dir: k === 'id' || k === 'agent' ? 1 : -1 };
  cabRender();
}

/* Один кабінет у тому вигляді, у якому його малює таблиця: рядок із
   accounts_mapping (твої підписи), рядок із fb_accounts (факти) і те,
   що порахували гроші. Будь-якого з трьох може не бути. */
function cabMake(row, fb, id, f) {
  const x = f.map[id] || { spend: 0, first: '', last: '', byDay: {} };
  const state = cabStateOf(row, f, fb);
  return { row, fb, id, x, state, tok: cabFromToken(fb),
           // скільки днів як токен його не бачить — щоб стояло в підписі стану
           lost: (fb && fb.missing_since)
             ? cabDayDiff(String(fb.missing_since).slice(0, 10), f.lastDay || new Date().toISOString().slice(0, 10))
             : 0,
           age: x.first ? cabDayDiff(x.first, x.last) + 1 : 0 };
}

/* ═════ СКІЛЬКИ ВІДКРУЧЕНО ═════

   Парк буває в різних валютах, і доти сума показувалась як «$136 ·
   €120 · 400 PLN» <<EM>> чесно, але на це не можна глянути й зрозуміти,
   багато це чи мало. Тому зводимо в долари.

   Курс беремо з ECB (frankfurter.app, без ключа), раз на добу, і
   кладемо в localStorage: дашборд <<EM>> статичний сайт, і ходити по курс
   на кожну перемальовку таблиці було б і повільно, і без потреби.

   Зведене число ЗАВЖДИ з позначкою «≈». Курс учорашній, банк списав
   за своїм, і видавати таке за точну суму означало б зробити
   найпомітніше число на сторінці єдиним, якому не можна вірити.
   Натиснув на кнопку <<EM>> бачиш, із чого воно складене, без жодних
   перерахунків. Курс не приїхав <<EM>> показуємо розкладку, а не вигадуємо
   число. */

const FX_KEY = 'fx_usd';
const FX_TTL = 22 * 3600 * 1000;   // трохи менше доби: курс ECB оновлюється раз на день
let fxRates = null, fxAt = '', fxTried = false;

try {
  const raw = JSON.parse(localStorage.getItem(FX_KEY) || 'null');
  if (raw && raw.rates && Date.parse(raw.at) > Date.now() - FX_TTL) {
    fxRates = raw.rates; fxAt = raw.day || '';
  }
} catch (e) {}

/* Дві безкоштовні служби з однаковою формою відповіді: { rates: { PLN:
   3.9, ... } } <<EM>> скільки одиниць валюти за один долар. Друга потрібна
   не для надійності курсу, а для надійності відповіді: коли перша
   мовчить, число все одно має зʼявитись. */
const FX_SRC = [
  ['https://api.frankfurter.app/latest?from=USD', j => [j.rates, String(j.date || '')]],
  ['https://open.er-api.com/v6/latest/USD', j => [j.rates, String(j.time_last_update_utc || '').slice(5, 16)]]
];

async function fxLoad() {
  if (fxRates || fxTried) return;
  fxTried = true;                    // одна спроба на завантаження сторінки
  for (const [url, pick] of FX_SRC) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const [rates, day] = pick(await res.json());
      // Перевіряємо саме те, чим будемо ділити: об'єкт із числами.
      if (!rates || typeof rates !== 'object') continue;
      const ok = Object.values(rates).filter(v => Number.isFinite(Number(v)) && Number(v) > 0);
      if (ok.length < 5) continue;
      fxRates = rates; fxAt = day;
      try {
        localStorage.setItem(FX_KEY, JSON.stringify({ at: new Date().toISOString(), day, rates }));
      } catch (e) {}
      cabRender();
      return;
    } catch (e) { /* наступне джерело */ }
  }
}

// Скільки це в доларах. null означає «не знаємо курсу» — і це не нуль.
function fxToUsd(v, cur) {
  const c = String(cur || 'USD').toUpperCase();
  if (c === 'USD') return v;
  const r = fxRates && Number(fxRates[c]);
  return (Number.isFinite(r) && r > 0) ? v / r : null;
}

let cabSumRaw = false;
try { cabSumRaw = localStorage.getItem('cab_sum_raw') === '1'; } catch (e) {}
window.cabSumToggle = function () {
  cabSumRaw = !cabSumRaw;
  try { localStorage.setItem('cab_sum_raw', cabSumRaw ? '1' : '0'); } catch (e) {}
  cabRender();
};

function cabSumPaint(shown, all) {
  const box = document.getElementById('cab-sum');
  if (!box) return;

  /* Сума по валютах — ЗА СЬОГОДНІ І ПО ВСІХ кабінетах. Раніше тут було
     «видиме за вибраний період»; людина просила інше: скільки витрачено
     сьогодні, хоч би який фільтр стояв. Див. cabSpendToday. */
  const by = new Map();
  all.forEach(c => {
    const v = Number(cabSpendToday(c.fb));
    if (!Number.isFinite(v) || v <= 0) return;
    const cur = String(c.fb.currency || 'USD').toUpperCase();
    by.set(cur, (by.get(cur) || 0) + v);
  });

  const parts = [...by.entries()].sort((a, b) => b[1] - a[1]);
  const split = () => parts.map(([cur, v]) => cabMoneyCur(v, cur)).join(' \u00b7 ');

  let txt, approx = false, tip;
  if (!parts.length) {
    txt = cabMoneyCur(0, 'USD');
  } else if (cabSumRaw) {
    txt = split();
    tip = 'Split by currency. Click to convert to dollars.';
  } else {
    let usd = 0;
    const lost = [];
    parts.forEach(([cur, v]) => {
      const x = fxToUsd(v, cur);
      if (x == null) lost.push([cur, v]); else { usd += x; if (cur !== 'USD') approx = true; }
    });
    // Валюта, курсу якої немає, до долара НЕ додається: вигадане число
    // гірше за видиме «плюс стільки-то злотих».
    /* «$0 + 360 PLN» читається як «нуль доларів», хоча доларів тут
       просто немає. Коли перевести не вдалось нічого, показуємо те, що
       є, без порожнього доданка. */
    const rest = lost.map(([cur, v]) => cabMoneyCur(v, cur));
    txt = (usd > 0 || !rest.length)
      ? [cabMoneyCur(usd, 'USD')].concat(rest).join(' + ')
      : rest.join(' + ');
    tip = (approx ? 'Converted to dollars at the ECB rate' + (fxAt ? ' of ' + fxAt : '')
                  : 'All in dollars, nothing converted')
        + (lost.length ? '. No rate for ' + lost.map(x => x[0]).join(', ') + ', left as is' : '')
        + '. Click to see it split by currency.';
  }

  box.title = 'Spent today across all cabinets, whatever the filter and period. '
    + (tip || '');
  box.innerHTML = `<span class="cab-sum-l">Spend</span>${approx ? '<span class="cab-sum-approx">\u2248</span>' : ''}
    <span class="cab-sum-n">${cabEsc(txt)}</span>
    <span class="cab-sum-k">Today</span>`;
  /* ПІДСУМКИ ДНЯ ПОРУЧ ІЗ СУМОЮ. «сподобались показники тотал в хедері».
     Ліди, інстали, реги й депи — зі знімка сьогодні (fb_ad_today) по всіх
     кабінетах, як і сума; CPL — спенд у доларах на ліди. */
  let k = document.getElementById('cab-kpis');
  if (!k) { k = document.createElement('span'); k.id = 'cab-kpis'; k.className = 'cab-kpis'; box.after(k); }
  const t = { leads: 0, installs: 0, regs: 0, buys: 0 };
  all.forEach(c => { const o = cabSnap && cabSnap[String(c.id)]; if (o) { t.leads += o.leads || 0; t.installs += o.installs || 0; t.regs += o.regs || 0; t.buys += o.buys || 0; } });
  const kv = (label, v, tipK) => `<span class="cab-kpi" title="${tipK}"><small>${label}</small><b>${v}</b></span>`;
  k.innerHTML = kv('Leads', t.leads, 'Leads today, all cabinets')
    + (t.installs ? kv('Installs', t.installs, 'App installs today') : '')
    /* «CPL видали звідси» */
    + kv('Regs', t.regs, 'Registrations today')
    + kv('Deps', t.buys, 'Deposits (purchases) today');
}

/* ЗГОРНУТА ШАПКА НА ТЕЛЕФОНІ.
   «А кнопки календар, пошук та інше, можливо якось компактніше?» —
   шапка займала 300 пікселів до першого кабінета. Тепер завжди видно
   один ряд; решту відкриває Filters. Стан памʼятаємо на пристрої. */
let cabFltReady = false;
function cabFltInit() {
  if (cabFltReady) return;
  cabFltReady = true;
  let open = false;
  try { open = localStorage.getItem('cab-flt-open') === '1'; } catch (e) {}
  cabFltSet(open);
}
function cabFltSet(open) {
  const sec = document.getElementById('cabinets-section');
  const btn = document.getElementById('cab-flt-btn');
  if (sec) sec.classList.toggle('cab-flt-open', !!open);
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
window.cabFltToggle = function () {
  const sec = document.getElementById('cabinets-section');
  const open = !(sec && sec.classList.contains('cab-flt-open'));
  cabFltSet(open);
  try { localStorage.setItem('cab-flt-open', open ? '1' : '0'); } catch (e) {}
};
window.cabQToggle = function () {
  const sec = document.getElementById('cabinets-section');
  const inp = document.getElementById('cab-search');
  if (!sec || !inp) return;
  const open = sec.classList.toggle('cab-q-open');
  if (open) inp.focus();
};

function cabRender() {
  const list = document.getElementById('cab-list');
  const tiles = document.getElementById('cab-tiles');
  if (!list) return;

  const f = cabFacts();
  /* Перед будь-яким рахуванням станів: архів береться з твоїх рядків,
     а вони щойно могли змінитись. */
  cabArchBuild();

  /* ── злиття джерел ──

     Рядки народжує ТІЛЬКИ Facebook. accounts_mapping до них
     приклеюється: спершу покажчик «номер кабінета — твій рядок», далі
     кожен живий кабінет забирає свій.

     Номер для грошей беремо з ТВОГО рядка, коли він є: daily_stats
     ведеться за твоїм підписом, а не за номером Facebook, і підмінити
     одне іншим означало б загубити історію витрат усім, у кого підпис
     не збігається з номером. */
  const mineBy = new Map();
  cabRows.forEach(r => {
    const fb = cabFbFor(r);
    if (fb) mineBy.set(String(fb.account_id), r);
  });
  /* ЗНИКЛИЙ КАБІНЕТ ЛИШАЄТЬСЯ В СПИСКУ.
     Тут стояв .filter(a2 => !a2.missing_since) — і кабінет, у якого
     токен втратив доступ, зникав з екрана разом зі своїм спендом.
     У базі рядок при цьому цілий (fb-sync навмисне його не видаляє),
     але побачити його було нізвідки: ні скільки він відкрутив, ні що
     Facebook казав про нього останнім. Виглядало як видалення.

     Тепер він у списку, зі станом «No token», і його числа підписані
     як заморожені. У «Working» він не потрапляє — цим і тримається
     обіцянка, що робочий зріз показує тільки живе. */
  cabAll = cabFb
    .map(a2 => {
      const row = mineBy.get(String(a2.account_id));
      const id = row ? String(row.account_id || '').trim() : String(a2.account_id);
      return cabMake(row || { account_id: String(a2.account_id), _new: true }, a2, id, f);
    });
  /* Твої рядки, які не зчепились із жодним живим кабінетом. Самі по
     собі вони більше не показуються, але прив'язати їх руками треба
     вміти: інакше агент і нотатка, записані під власним підписом,
     ніколи не доїдуть до кабінета. */
  cabFree = cabRows.filter(r => !cabFbFor(r));
  /* Кабінет, який зник із парку, не лишається у вибраному: число у
     смузі казало б про рядок, якого немає, а дія над ним усе одно не
     пройшла б. */
  if (cabMark.size) {
    const live = new Set(cabAll.map(c => String(c.id)));
    [...cabMark].forEach(id => { if (!live.has(id)) cabMark.delete(id); });
  }
  const all = cabAll;

  // ── плитки-лічильники, вони ж фільтр ──
  const counts = {};
  CAB_ORDER.forEach(k => counts[k] = 0);
  all.forEach(c => counts[c.state]++);
  // Плитки тримаємо низькими й в один рядок: це навігація, а не зміст.
  // auto-fit замість брейкпойнтів — переносяться самі, коли вузько.
  /* Колір передаємо змінними — і клас .flt однаково обслуговує цю
     сторінку й Domains. Нуль притлумлюємо: фільтр, який нічого не
     покаже, не має виглядати запрошувально. */
  const tile = (k, label, n, colour, soft, bd) => `
    <button type="button" onclick="cabSetFilter('${k}')"
      class="flt ${cabFilter === k ? 'is-on' : ''} ${n ? '' : 'is-zero'}"
      style="--flt:${colour};--flt-soft:${soft};--flt-bd:${bd}">
      <span class="flt-dot"></span>
      <span class="flt-name">${label}</span>
      <span class="flt-n">${n}</span></button>`;
  if (tiles) {
    /* Плитки «Working» більше немає: вона зводила running + issue +
       review в одне число, а станів тепер три, і «робочий» з них рівно
       один. Зведення, яке повторює сусідню плитку, лише питає щоразу,
       чим вони відрізняються. */
    /* ВКЛАДКИ ДЕРЕВА СТОЯТЬ ТУТ, а не над самим деревом.
       Над деревом вони забирали цілий рядок усередині таблиці й
       розривали її рівно там, де читають числа. Тут це ще один блок у
       ряду статусів — тобто серед того, що й так керує тим, ЩО
       показано. Плитки заради цього трохи вужчі.

       Показуємо лише коли дерево відкрите: три кнопки, які нічим не
       керують, гірші за три кнопки, яких немає. */
    /* «можемо не приховувати кнопки Camp, Ads only і список, просто
       зробити їх сірим прозорим, коли вони не доступні». Стоять завжди
       — ряд більше не стрибає, коли відкриваєш і закриваєш дерево. */
    const tools = typeof cdHeadBits === 'function'
      ? `<div class="flt-tools${cabTreeId ? '' : ' is-off'}"${cabTreeId ? ''
          : ' title="Open a cabinet (click its row) to use these" aria-disabled="true"'}>${cdHeadBits()}</div>` : '';

    /* ПРИБРАТИ ВСІ БЕЗ ТОКЕНА — ОДНІЄЮ ДІЄЮ.

       «No token» означає, що жоден токен цього кабінета вже не
       бачить: числа в рядку заморожені, зробити з ним нічого не
       можна, а місце в таблиці він займає нарівні з робочими. Таких
       назбирується десятками, і прибирати по одному — робота, якої
       ніхто не робить.

       Кнопка стоїть у самій плитці «No token», поруч із їх числом:
       саме дивлячись на це число й виникає бажання їх прибрати.

       Архів не видаляє нічого: історія витрат і твої нотатки
       лишаються, кабінет просто йде у свою плитку. Тому й питаємо
       один раз, а не лякаємо. */
    const noTok = all.filter(c => c.state === 'notoken');
    const sweep = noTok.length
      ? `<button type="button" class="flt-sweep" onclick="cabArchiveNoToken()"
           title="Move all ${noTok.length} cabinets that no token sees any more into Archive">
           \u21b4 archive ${noTok.length}</button>`
      : '';
    tiles.innerHTML = `<div class="flt-row flt-row-cab">
      ${CAB_TILES.map(k => k === 'live'
          ? tile('live', CAB_TILE_LIVE.label, all.filter(CAB_LIVE).length,
                 CAB_TILE_LIVE.dot, CAB_TILE_LIVE.soft, CAB_TILE_LIVE.bd)
          : tile(k, CAB_STATE[k].label, counts[k],
                 CAB_STATE[k].dot, CAB_STATE[k].soft, CAB_STATE[k].bd)).join('')}
      ${tile('all', 'All', all.length - counts.archived, 'var(--text-muted)', 'var(--surface-3)', 'var(--border)')}
      ${sweep}
      ${tools}
    </div>`
    /* Попередження стоїть ПІД плитками, тобто рівно там, куди людина
       дивиться, коли шукає свій кабінет. Ховати його в підказку чи в
       журнал означало б повторити те саме мовчання, через яке три
       рази поспіль причина лишалась невідомою. */
    + (() => {
        const lost = cabArchLost();
        if (!lost.length) return '';
        return `<p class="cab-archlost">
          \u26A0 ${lost.length} cabinet(s) are archived in your list but are not
          showing as Archived: ${cabEsc(lost.slice(0, 6).join(', '))}${
            lost.length > 6 ? ' …+' + (lost.length - 6) : ''}.
          The archive is stored, the screen is losing it \u2014 send this line over.</p>`;
      })();
  }

  /* Підказку про міграцію з екрана прибрано на прохання. Поля
     BM / profile / login / card зʼявляються самі, щойно ці колонки
     додадуть у accounts_mapping:
       ALTER TABLE public.accounts_mapping
         ADD COLUMN IF NOT EXISTS bm text,
         ADD COLUMN IF NOT EXISTS profile text,
         ADD COLUMN IF NOT EXISTS login text,
         ADD COLUMN IF NOT EXISTS card text;
     До того часу сторінка працює без них. */

  if (typeof evFeedPaint === 'function') evFeedPaint();

  // ── фільтр і пошук ──
  const q = (document.getElementById('cab-search')?.value || '').toLowerCase().trim();
  /* Архів у «All» не потрапляє — і це не примха. Архівують саме для
     того, щоб більше цей кабінет не бачити, а список, який усе одно
     його показує, робить архівування безглуздим. Побачити архів можна
     там, де його й просять: на власній плитці Archived. */
  const inFilter = c => (!cabFilter || cabFilter === 'all') ? c.state !== 'archived'
    /* 'working' міг зберегтись у чиємусь браузері з часів, коли така
       плитка була. Пускаємо його на 'running', а не ламаємо екран
       порожнім списком. */
    : cabFilter === 'working' ? c.state === 'running'
    : cabFilter === 'live' ? CAB_LIVE(c)
    /* Плиток In review й Idle більше немає, а вибір міг лишитись у
       чиємусь браузері — такі кабінети тепер у Live. */
    : (cabFilter === 'review' || cabFilter === 'idle') ? CAB_LIVE(c)
    : c.state === cabFilter;
  const inText = c => !q || [c.id, c.row.provider_name, c.row.status_note,
            c.fb && c.fb.name, c.fb && c.fb.card, c.fb && c.fb.status,
            c.tok.agent, c.tok.browser, c.tok.bm, c.tok.label,
            ...CAB_EXTRA.map(e => c.row[e.key])]
           .some(v => String(v || '').toLowerCase().includes(q));
  /* Кабінет, що не збігся власними полями, але має кампанію/адсет/
     оголошення з таким шматком назви, — теж у списку, з підказкою, де. */
  cabHits = {};
  const inAny = c => {
    if (inText(c)) return true;
    const h = q.length >= 2 ? cabNameHit(c.id, q) : null;
    if (h) cabHits[c.id] = h;
    return !!h;
  };
  let shown = all.filter(c => inFilter(c) && cabFiltOk(c) && inAny(c));
  cabFiltPaintBtn();
  /* Те, що намальовано, — і те, що візьме «вибрати все». Один список
     на обидва, інакше галочка в шапці колись почне брати не те, що
     стоїть під нею. */
  cabShown = shown;
  cabBulkPaint();

  cabFbNote();

  /* Коли востаннє ходили в Facebook — просто на кнопці. Окремий рядок
     під нею читали б раз і забували, а тут воно перед очима щоразу,
     коли виникає питання «а це свіже?». */
  const ago = document.getElementById('cab-sync-ago');
  if (ago) {
    const at = cabFbAt();
    ago.textContent = at ? cabAgoLive(at) : (cabFb.length ? '' : 'never');
    cabAgoTick();
    /* «5 годин тому» — не застаріле, а рівно те, що просили: кабінети
       оновлюються ЛИШЕ руками. Без цієї обмовки те саме число читається
       як збій синхронізації, і людина йде шукати ваду, якої немає. */
    ago.title = (at ? 'Last checked ' + new Date(at).toLocaleString() : 'Never synced yet')
      + '\n\nCabinets refresh only when you ask: press this button for all of them, '
      + 'or \u21bb in a row for one. Nothing walks them on a schedule.';
    ago.classList.add('is-manual');
    cabSyncTip();
  }

  /* Кнопка Filters на телефоні каже, який статус зараз вибрано: самі
     плитки під нею сховані, і без підпису фільтр працював би мовчки. */
  const fl = document.getElementById('cab-flt-lbl');
  if (fl) {
    fl.textContent = cabFilter && cabFilter !== 'all'
      ? (cabFilter[0].toUpperCase() + cabFilter.slice(1)).replace(/_/g, ' ') : 'Filters';
    cabFltInit();
  }

  if (!shown.length) {
    /* «Nothing here» на порожньому зрізі — найгірша з відповідей:
       людина бачить порожнечу й не знає, чи це фільтр, чи справді
       нічого немає. */
    const why = cabFbErr
        ? 'Facebook data could not be read — see the note above the tiles'
      : !cabFb.length
        ? 'No token sees any cabinet yet — add one in Settings, then press Sync now'
      : 'Nothing here';
    cabSumPaint(shown, all);
    list.innerHTML =
      `<p class="text-center opacity-30 py-16 text-xs font-black uppercase tracking-widest">${why}</p>`;
    cabDetail(null);
    return;
  }

  cabSumPaint(shown, all);
  /* АРХІВ — ПОРЦІЯМИ. «клікнув на архівед і в мене сайт завис». Архівних
     буває сотні, і малювати їх усіх разом нема для чого: їх відкривають
     знайти один-два. Показуємо перші CAB_ARCH_PAGE, решта — кнопкою. */
  const archCut = cabFilter === 'archived' && shown.length > cabArchMax;
  list.innerHTML = cabSection(archCut ? shown.slice(0, cabArchMax) : shown)
    + (archCut ? `<div class="cab-more"><button type="button" onclick="cabArchMax+=${CAB_ARCH_PAGE};cabRender()">Show ${
        Math.min(CAB_ARCH_PAGE, shown.length - cabArchMax)} more · ${shown.length - cabArchMax} left</button></div>` : '');
  /* Третій стан галочки в шапці — «вибрано частину» — в HTML не
     виражається: indeterminate ставиться лише з коду. Без нього
     половина вибраних виглядала б як «не вибрано нічого». */
  const mkAll = document.getElementById('cab-mkall');
  if (mkAll) {
    const n = shown.filter(c => cabMarked(c.id)).length;
    mkAll.indeterminate = n > 0 && n < shown.length;
  }

  cabDetail(shown.find(c => c.id === cabSel) || null);
  cabTreeRepaint(shown);
  cabColLock();
  cabFreeze();
}

/* «щоб коли відкривались компанії було все як є». Поки дерево закрите,
   запам'ятовуємо ширину кожного стовпця; відкрили — ставимо таблиці
   саме ці ширини (table-layout: fixed), і рядки кампаній вже не
   розсувають жодного стовпця, навіть на пару пікселів. Підпис (кількість
   стовпців + ширина вікна) змінився — ширини знову беруться з закритого
   стану при наступному малюванні. offsetWidth, а не rect: сторінка під
   zoom, а ширину ставимо в CSS-пікселях. */
let cabColW = null;
function cabColLock() {
  const tbl = document.querySelector('#cab-list .cab-tbl');
  if (!tbl) return;
  const ths = [...tbl.querySelectorAll('thead th')];
  const sig = ths.length + '|' + window.innerWidth;
  /* На телефоні таблиця — картки (рядок = flex): табличні ширини там не
     мають сенсу й лише виштовхують картку за екран. */
  const row = tbl.querySelector('tbody tr');
  const cards = row && getComputedStyle(row).display !== 'table-row';
  if (cards || !tbl.querySelector('tr.cd-r')) {
    tbl.classList.remove('is-locked'); tbl.style.width = '';
    ths.forEach(t => { t.style.width = ''; });
    if (tbl.offsetWidth && !cards) cabColW = { sig, w: ths.map(t => t.offsetWidth) };
    return;
  }
  /* Закритого стану не встигли виміряти (сторінка була схована, коли
     малювалась) — беремо ширини з першого відкритого малювання й далі
     тримаємо їх: перемикання Campaign / Ads only однаково не зсуне. */
  if (!cabColW || cabColW.sig !== sig) {
    if (!tbl.offsetWidth) return;
    cabColW = { sig, w: ths.map(t => t.offsetWidth) };
  }
  ths.forEach((t, i) => { t.style.width = cabColW.w[i] + 'px'; });
  tbl.style.width = cabColW.w.reduce((a, b) => a + b, 0) + 'px';
  tbl.classList.add('is-locked');
}

/* ═══ КАБІНЕТ І СТАТУС ЛИШАЮТЬСЯ НА МІСЦІ ═══

   Розгорнуте дерево ширше за екран, і таблицю доводиться гортати
   вбік. Разом із числами їхала й назва кабінета — тобто саме те, до
   чого ці числа належать. Далі першого екрана читати їх ставало
   нічим: цифри є, а чиї вони — уже за краєм.

   Зліва лишаються всі клітинки до статусу включно. Межу позначає
   клас cab-fz-end у розмітці, а не число в стилях: колонка, додана
   перед статусом, поїде разом з усіма сама собою.

   ВІДСТУПИ РАХУЄМО, А НЕ ЗАДАЄМО. Ширини цих клітинок різні й
   залежать від вмісту (назва кабінета росте, статус — ні). Жорсткі
   left у стилях розійшлися б із версткою на першому ж довгому імені,
   і то МОВЧКИ: стовпці просто налізли б один на одний.

   offsetLeft від прокрутки не залежить — це відстань у самій
   таблиці, — тож рахувати його можна будь-коли після малювання. */
function cabFreeze() {
  const tbl = document.querySelector('#cab-list .cab-tbl');
  if (!tbl) return;
  /* Спершу ВСІ виміри, потім УСІ записи. Раніше писали left і тут же
     читали offsetWidth наступної клітинки — браузер перераховував
     таблицю на кожну клітинку, і на 20+ кабінетах клік по фільтру
     відчутно гальмував. */
  const plan = [];
  tbl.querySelectorAll('tr').forEach(tr => {
    const end = tr.querySelector('.cab-fz-end');
    if (!end) return;
    const cells = []; let x = 0;
    for (const cell of tr.children) {
      cells.push([cell, x]);
      x += cell.offsetWidth;
      if (cell === end) break;
    }
    plan.push([end, cells]);
  });
  for (const [end, cells] of plan) {
    for (const [cell, x] of cells) { cell.classList.add('is-fz'); cell.style.left = x + 'px'; }
    end.classList.add('is-fz-last');
  }
}

/* Таблиця. Набір колонок один — секцій більше немає, бо ділити стало
   нічого: усе в списку однаково живе й однаково повне. */
function cabSection(items) {
  if (!items.length) return '';

  const arrow = k => cabSort.key === k ? (cabSort.dir < 0 ? ' ↓' : ' ↑') : '';
  const th = (k, label, cls, tip) => `<th class="${cls || ''}"${tip ? ` title="${cabEsc(tip)}"` : ''
    } onclick="cabSortBy('${k}')">${label}${arrow(k)}</th>`;

  // Типове сортування — за станом: зверху те, що вимагає дії.
  const rank = s2 => CAB_ORDER.indexOf(s2);
  const val = { state: c => rank(c.state), id: c => c.id,
                agent: c => String(c.row.provider_name || c.tok.agent || ''),
                today: c => (c.fb ? Number(cabSpendIn(c.fb)) || 0 : 0),
                spend: c => c.x.spend, age: c => c.age, last: c => c.x.last || '',
                geo: c => cabGeoList(c).join(' ') };
  CAB_COLS.forEach(col => { if (!val[col.key]) val[col.key] = c => {
    const v = col.get(c);
    return (v == null || v === false || Number.isNaN(v)) ? (typeof v === 'string' ? '' : -1) : v;
  }; });
  const get = val[cabSort.key] || val.state;
  const sorted = items.slice().sort((a, b) => {
    const A = get(a), B = get(b);
    const d = typeof A === 'string' ? A.localeCompare(B) : A - B;
    // За станом порядок фіксований (CAB_ORDER), тож напрямок не інвертуємо
    // всліпу — всередині однакового стану добиваємо спендом.
    return (cabSort.key === 'state' ? d : d * cabSort.dir) || b.x.spend - a.x.spend;
  });

  /* ── ЗАКРІПЛЕНІ — ОКРЕМОЮ ГРУПОЮ ЗВЕРХУ ──
     Якби вони просто сортувались першими всередині своєї групи, то в
     розрізі по агенту закріплений кабінет лишався б похованим серед
     двадцяти чужих — тобто закріплення не робило б рівно того, заради
     чого його тиснуть. */
  const pins = sorted.filter(c => cabPinned(c.id));
  const rest = sorted.filter(c => !cabPinned(c.id));

  // ── групування ──
  const keyOf = cabGroupKey;
  const groups = {};
  rest.forEach(c => (groups[keyOf(c)] = groups[keyOf(c)] || []).push(c));

  const cols = cabColsShown();
  // Скільки клітинок у рядку: галочка, стрілка, шпилька, крапка,
  // кабінет, світчер, статус, витрати за період, дії — і стільки ж,
  // скільки увімкнено колонок.
  // GEO забирає місце стовпця тумблерів (тумблери стоять у ньому), тож усього стовпців стільки ж.
  const COLS = 8 + cols.length;

  /* Галочка в шапці бере рівно те, що намальовано: під фільтром
     «Banned» це всі забанені, а не весь парк. Інакше вона тихо
     чіпала б рядки, яких на екрані немає. */
  const mkOn = items.length && items.every(c => cabMarked(c.id));
  const head = `<thead><tr>
      <th class="cab-x"><input type="checkbox" class="cd-mk" id="cab-mkall"
        ${mkOn ? 'checked' : ''} onclick="cabMarkAll(event)"
        title="Select all ${items.length} cabinet(s) shown here"></th>
      <th class="cab-x"></th>
      <th class="cab-x"></th>
      ${th('id', 'Cabinet', 'cab-name-h', 'Browser profile and agent, with the Facebook account number under them')}
      ${/* «перемістити тумблери під мітки»: коли є стовпець GEO, тумблери
           кампаній стоять у ньому (у рядках дерева він порожній), і окремий
           стовпець не потрібен — його місце забирає назва. Без GEO стовпець
           тумблерів лишається, як був. */ cabGeoOn() ? '' : '<th class="cab-x cab-sw-h" title="Switch campaigns, ad sets and ads on and off"></th>'}
      ${/* МЕЖА ЗАМОРОЖЕНОЇ ЧАСТИНИ. Усе до цієї клітинки включно
           лишається на місці, коли таблицю гортають убік. Позначка
           стоїть у розмітці, а не числом у стилях: додасться колонка
           перед статусом — поїде разом з усіма, додасться після —
           лишиться в прокрутці, і нічого не треба правити у двох
           місцях. */ ''}
      ${/* ГЕО — ОКРЕМИЙ СТОВПЧИК ПЕРЕД СТАТУСОМ. Ховається перемикачем
           у меню колонок (Flags / Codes / Hide). */
        cabGeoOn() ? th('geo', 'Geo', 'cab-geo-td', 'Countries of the ads that are active or have spent today') : ''}
      ${th('state', 'Status', 'cab-fz-end')}
      ${/* Підпис сталий — «Spend», — а період написаний у підказці.
           Дата в самій шапці міняла ширину стовпця на кожен фільтр, і
           «Oct 1 – Oct 7» розсувало таблицю заради того, що й так
           вибрано вгорі на кнопці періоду. */
        th('today', 'Spend', 'ta-r',
           'Spend over the selected period \u2014 ' + cabRangeLabel()
           + ', as Facebook counts the day for each cabinet')}
      ${cols.map(col => th(col.key, cabEsc(col.label), 'ta-' + col.ta, col.tip)).join('')}
      <th class="ta-r"></th>
    </tr></thead>`;

  const block = (name, list2, sync) => {
    const gh = !name ? '' : `<tr class="cab-grp"><td colspan="${COLS}">
        <span class="cab-grp-in">
          <span class="cab-grp-name">${name}</span>
          <span class="cab-grp-sub">${list2.length} · ${list2.filter(i => i.state === 'running').length} running ·
            ${cabMoney(list2.reduce((a2, i) => a2 + i.x.spend, 0))}</span>
          ${sync && list2.some(i => i.fb) ? `<button class="cab-grp-sync" onclick="cabSyncGroup('${cabEsc(name).replace(/'/g, "\\'")}')"
            title="Ask Facebook about this group only. Faster than the whole park — and the cabinets you did not ask about are left alone, not marked as lost.">↻ sync</button>` : ''}
        </span></td></tr>`;
    return gh + list2.map(c => cabRowHtml(c, COLS)).join('');
  };

  /* Обгортка заради телефона: таблиця там ширша за екран. */
  return `<div class="cab-scroll"><table class="cab-tbl">
    ${head}<tbody>
    ${pins.length ? block('📌 Pinned', pins, false) : ''}
    ${Object.entries(groups).map(([g, list2]) => block(g, list2, true)).join('')}
    </tbody></table></div>`;
}

/* Ключ групи рахується у двох місцях — при малюванні й при прогоні по
   групі. Друга копія розійшлася б із першою рівно тоді, коли її
   змінять, і кнопка прогнала б не ту групу, що написана поруч. */
function cabGroupKey(c) {
  return cabGroup === 'agent'   ? (c.row.provider_name || c.tok.agent || '— no agent —')
       : cabGroup === 'state'   ? CAB_STATE[c.state].label
       : cabGroup === 'profile' ? (c.row.profile || c.tok.browser || '— no browser —')
       : cabGroup === 'bm'      ? (c.row.bm || c.tok.bm || '— no BM —')
       /* Картка — як її назвав Facebook: «Mastercard *1736». Кабінети
          без картки (передплата, ще не привʼязана, токен її не бачить)
          збираються в одну групу, а не губляться. */
       : cabGroup === 'card'    ? (String((c.fb && c.fb.card) || '').trim() || '— no card —')
       : '';
}

function cabRowHtml(c, COLS) {
  const S = CAB_STATE[c.state];
  const why = cabReason(c);
  const idEnc = encodeURIComponent(c.id).replace(/'/g, '%27');
  const open = cabTreeId === c.id;
  const frozen = cabFrozen(c);

  /* «Never ran» — сильніше твердження, ніж Idle, і казати його
     кабінету з історією витрат не можна. */
  /* «Never ran» — сильніше твердження, ніж Idle, і казати його
     кабінету з історією витрат не можна. А кабінету без токена кажемо,
     скільки днів ми його вже не бачимо: саме це число й вирішує, чи
     йти по нього. */
  const label = (c.state === 'notoken' && c.lost > 0) ? `${S.label} \u00b7 ${c.lost}d`
    : (c.state === 'idle' && !cabEverRan(c.x, c.fb)) ? 'Never ran'
    : S.label;
  /* Причина, якщо вона не стала станом: проблема з оплатою, ручна
     мітка, невідомий код. У підказці, а не окремим стовпчиком — у
     рядку має бути один погляд. */
  const stTip = [why ? why.word.toUpperCase() + ' — ' + why.tip : '',
                 (c.state === 'idle' && !cabEverRan(c.x, c.fb))
                   ? 'Nothing has ever been spent from this cabinet, as far as we know.' : '',
                 String(why && why.text || '')].filter(Boolean).join('\n\n')
                 || String(cabWhy(c).text || '');

  /* ПЕРШИЙ РЯДОК — НАШ ПІДПИС, А НЕ НАЗВА З FACEBOOK.
     Назву вигадує той, хто заводив кабінет; вона нічого не каже про те,
     звідки цей кабінет запускають. Упізнають його за браузером і
     номером. Назва лишається в пошуку й у підказці — просто не
     займає рядок. */
  const browser = c.row.profile || c.tok.browser || '';
  const agent = c.row.provider_name || c.tok.agent || '';
  const who = [browser, agent].filter(Boolean).join(' · ') || '—';
  const whoTip = [browser ? '' : 'Browser profile is not filled in for this cabinet.',
                  agent ? '' : 'Agent is not filled in.',
                  c.fb && c.fb.name ? 'Facebook calls it: ' + c.fb.name : '']
                 .filter(Boolean).join('\n');

  /* Прочерк тут означає рівно «нуль за цей період». Коли ми взагалі не
     знаємо — історії ще немає — показуємо знак питання. */
  const inRange = cabSpendIn(c.fb);
  const dayTip = cabDayNote(c.fb);
  const today = inRange == null ? '<span class="cab-na" title="No spend history yet">?</span>'
    : inRange > 0 ? (dayTip
        ? `<span class="has-tip" title="${cabEsc(dayTip)}">${cabMoneyCur(inRange, c.fb.currency)}</span>`
        : cabMoneyCur(inRange, c.fb.currency))
    /* Прочерк підписуємо ТЕЖ, і саме він найчастіше й дивує: «нуль за
       сьогодні» в кабінета, що вночі ще живе вчорашньою датою. */
    : `<span class="cab-na${dayTip ? ' has-tip' : ''}"${
        dayTip ? ` title="${cabEsc(dayTip)}"` : ''}>—</span>`;

  const cell = col => {
    const v = col.get(c);
    const out = col.cell ? col.cell(v, c)
      : (v == null || v === '' || Number.isNaN(v)) ? null : String(v);
    const tip = col.tipOf ? col.tipOf(c) : '';
    /* Графіку потрібні свій тон і висота в піксель — інакше svg тягне
       рядок на всю свою висоту. Решті колонок це не заважає: обидва
       поля необов'язкові. */
    const extra = col.tdCls ? ' ' + col.tdCls(c) : '';
    const style = col.tdStyle ? ` style="${col.tdStyle}"` : '';
    return `<td class="ta-${col.ta} ${col.ta === 'l' ? 'cab-dim' : 'cab-num'}${extra}${
      tip ? ' has-tip' : ''}" data-l="${cabEsc(col.label)}"${tip ? ` title="${cabEsc(tip)}"` : ''}${style}>${
      out == null ? '<span class="cab-na">—</span>' : out}</td>`;
  };

  /* КЛІК ПО РЯДКУ = ДЕРЕВО.
     Доти він відкривав панель праворуч, а дерево вимагало влучити в
     стрілку. Питають же в кабінета майже завжди одне — що в ньому
     крутиться; панель із картками й полями потрібна рідше, і тепер у
     неї є власна кнопка. */
  const row = `<tr class="cab-tr ${cabSel === c.id ? 'is-sel' : ''} ${frozen ? 'is-frozen' : ''}${
      cabMarked(c.id) ? ' is-mk' : ''}"
      onclick="cabToggleTree(event, '${idEnc}')">
    <td class="cab-x"><input type="checkbox" class="cd-mk"
      ${cabMarked(c.id) ? 'checked' : ''} onclick="cabMarkAt(event, '${idEnc}')"
      title="Pick this cabinet to archive it together with others"></td>
    <td class="cab-x"><button type="button" class="cab-exp ${open ? 'is-on' : ''}"
      onclick="cabToggleTree(event, '${idEnc}')"
      title="Campaigns, ad sets and ads of this cabinet with today’s numbers">›</button></td>
    <td class="cab-x"><span class="cab-dot" style="background:${S.dot}"
      title="${cabEsc(label)}"></span></td>
    <td class="cab-name-td">
      <div class="cab-who"${whoTip ? ` title="${cabEsc(whoTip)}"` : ''}>${cabEsc(who)}</div>
      <div><span class="cab-id" onclick="cabCopyId(event, this)" data-v="${cabEsc(c.id)}"
        title="Click to copy">${cabEsc(c.id)}</span></div>
      ${/* мітки кабінета з Accounts — «в fb live просто додай в блок теги» */
        typeof accTagsMini === 'function' && c.row ? accTagsMini(c.row.tags) : ''}
      ${cabHits[c.id] ? `<div class="cab-hit" title="${cabEsc(cabHits[c.id].n)}">\u21b3 ${cabHits[c.id].k}: ${cabHl(cabHits[c.id].n, cabQ())}${
        cabHits[c.id].more > 0 ? ` <span class="cab-hit-more">+${cabHits[c.id].more}</span>` : ''}</div>` : ''}
    </td>
    ${cabGeoOn() ? `<td class="cab-geo-td">${cabGeoHtml(c)}</td>` : '<td class="cab-x cab-sw-h"></td>'}
    <td class="cab-fz-end"><span class="cab-st ${S.tone} ${why ? 'has-tip' : ''}" title="${cabEsc(stTip)}">${label}</span></td>
    <td class="ta-r cab-num cab-today" data-l="Spend">${today}</td>
    ${cabColsShown().map(cell).join('')}
    <td class="ta-r cab-act">
      ${c.fb ? `<button type="button" class="cab-mini" onclick="cabSyncRow(event, '${idEnc}')"
        title="Ask Facebook about this one cabinet">↻</button>` : ''}
      <button type="button" class="cab-mini" onclick="cabActions(event, '${idEnc}')"
        title="What can be done with this cabinet">⋯</button>
    </td>
  </tr>`;

  return row + (open ? cabTreeRows(COLS) : '');
}


/* ═══════════ ДЕРЕВО РЯДКАМИ САМОЇ ТАБЛИЦІ ═══════════

   Доти воно було вкладеною таблицею з власною шапкою — і шапок ставало
   дві, одна під одною, причому жодна колонка не збігалася з тією, що
   над нею. Тепер кампанії, групи й оголошення — це звичайні рядки
   таблиці кабінетів, у тих самих стовпцях.

   ЩО В ЯКИЙ СТОВПЕЦЬ ЛЯГАЄ. Назва кампанії йде в стовпець кабінета,
   статус — у Status, бюджет — у Limit (це і є ліміт на рівні
   кампанії), спенд — у стовпець періоду. Решта стовпців кабінета
   беруть те, що в кампанії справді є: кліки, покази, CTR, CPC, кількість
   оголошень. Чого в кампанії немає — лишається порожнім, а не
   вигадується: прочерк чесніший за нуль.

   СВІТЧЕР — ВЛАСНИЙ СТОВПЧИК, одразу перед статусом. Спершу він стояв
   у кінці клітинки назви, і виходило криво: назви різної довжини, тож
   і перемикачі стояли на різній відстані від краю — тягнутись до них
   доводилось щоразу в інше місце. У стовпчику вони стоять один під
   одним, а поруч читається стан, який вони й міняють. */
function cabTreeRows(COLS) {
  const v = (typeof cdView === 'function') ? cdView() : null;
  if (!v) return `<tr class="cab-treerow"><td colspan="${COLS}">
    <div class="sk-tree">${[70, 55, 62].map(w => `<div class="sk-line"><i class="sk" style="width:${w}%"></i><i class="sk sk-n"></i><i class="sk sk-n"></i></div>`).join('')}</div></td></tr>`;

  /* Вкладки звідси пішли в ряд статусів угорі. Лишається смуга
     мультивибору — вона зʼявляється, лише коли щось вибрано, і тоді
     рядок у таблиці справді потрібен. */
  const bar = v.bar || '';
  const head = bar ? `<tr class="cab-treebar"><td colspan="${COLS}">${bar}</td></tr>` : '';

  /* Смуга стоїть ВИЩЕ повідомлення й лишається з ним. Порожнім екран
     буває саме через вибір або фільтр — і прибрати разом із рядками
     єдину кнопку, якою вибір знімають, означало б зачинити двері
     зсередини. */
  if (v.msg) return head + `<tr class="cab-treerow"><td colspan="${COLS}">
    <p class="cd-empty">${cabEsc(v.msg)}</p></td></tr>`;

  const cols = cabColsShown();
  /* ПІДСУМКУ ТУТ НЕМАЄ. «Разом по кабінету» стоїть у самому рядку
     кабінета, прямо над деревом, — і повторювати його ще раз унизу
     означало б показати те саме число двічі, та ще й іншими словами. */
  /* АНІМАЦІЯ ПОЯВИ. «Хочу анімацію появлення кампаній і оголошень».
     Таблиця перемальовується цілком на кожен Sync, галочку, фільтр — і
     анімація на всіх рядках смикала б екран щоразу. Тому граються лише
     рядки, яких ДОСІ не було на екрані: відкрив кабінет — виїжджають
     кампанії, розгорнув кампанію — її адсети й оголошення. Затримка
     сходинкою, щоб список «розсипався» згори вниз, але не довше
     ~0.35 с на весь список. */
  const tree = String(cabTreeId || '');
  if (cabNodeSeenFor !== tree) { cabNodeSeen = new Set(); cabNodeSeenFor = tree; }
  let k = 0;
  const html = v.list.map(x => {
    const key = (x.n && (x.n.kind + ':' + x.n.id)) || '';
    const fresh = key && !cabNodeSeen.has(key);
    if (key) cabNodeSeen.add(key);
    return cabNodeRow(x.n, x.depth, x.band, cols, fresh ? Math.min(k++, 14) : -1);
  }).join('');
  return head + html;
}
let cabNodeSeen = new Set(), cabNodeSeenFor = '';
const cabReduceMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

/* Що з вузла йде в який стовпець кабінета. Ключ той самий, що й у
   CAB_COLS, — отже вмикання колонки в кабінетах одразу вмикає її і в
   дереві, і підписи ніколи не розійдуться зі вмістом. */
function cabNodeCell(f, key) {
  switch (key) {
    /* Лічильник у вузла один — скільки в ньому оголошень, — і він
       належить стовпцю Ads. Поставити те саме число ще й у Camp та
       Sets означало б сказати, що в кампанії три кампанії. */
    case 'ads': return f.ads;
    case 'clicks': return f.clicks;
    case 'impr':   return f.imps;
    case 'ctr':    return f.ctr;
    case 'cpc':    return f.cpc;
    case 'budget': return f.budget;
    case 'spend':  return f.spend;
    case 'result': return f.result;
    case 'cpr':    return f.per;
    case 'cpm':    return f.cpm;
    case 'leads':  return f.leads;
    case 'cpl':    return f.perLead;
    case 'regs':   return f.regs;
    case 'cpreg':  return f.perReg;
    case 'inst':   return f.installs;
    case 'cpi':    return f.perInstall;
    /* Балансу, депозитів, CPA, віку й 14-денного графіка в кампанії
       немає — і вигадувати їх з кабінета не можна: це числа різних
       рівнів. */
    default: return '';
  }
}

/* Підказки, які пояснюють число. Без них «3 ліди» не каже, що саме
   порахували, — а рахувати ліди можна трьома різними способами, і
   різниця між ними це різниця в рішенні. */
function cabNodeTip(f, key) {
  if (key === 'result' || key === 'cpr') return f.goalTip || '';
  if (key === 'leads') return f.leadTip || '';
  return '';
}

function cabNodeRow(n, depth, band, cols, enter = -1) {
  const f = cdFields(n, depth);
  const key = String(f.key || '').replace(/'/g, '&#39;');
  /* Розкриває вся клітинка назви, а не сам трикутник: цілитись у
     чотирнадцять пікселів на тісному рядку — заняття, а не клік. */
  const hit = f.kids ? ` onclick="cdToggle('${cabEsc(key)}')"` : '';
  const anim = enter >= 0 && !cabReduceMotion() ? ` cd-in" style="--cd-i:${enter}` : '';
  return `<tr class="cab-node cd-r cd-d${depth}${band ? ' is-band' : ''}${
      f.marked ? ' is-mk' : ''}${anim}">
    <!-- Перші стовпці (галочка, стрілка, кружок і назва кабінета) у дереві — одна клітинка назви:
         і це були ~70 пікселів пустого поля ліворуч від кожної назви,
         щодня. Забираємо їх під саму назву: colspan лишає сітку
         таблиці цілою, тож світчер, статус і числа стоять там, де й
         стояли, а назва починається від краю. -->
    <td class="cab-nd${f.kids ? ' cd-can' : ''}" colspan="4"${hit}>
      <span class="cab-nd-in">${f.name}</span></td>
    ${cabGeoOn() ? `<td class="cab-geo-td cab-nd-sw">${f.sw || ''}</td>` : `<td class="cab-nd-sw">${f.sw || ''}</td>`}
    <td class="cab-nd-st cab-fz-end">${f.status}</td>
    <td class="ta-r cab-num cab-today" data-l="Spend">${f.spend}</td>
    ${cols.map(col => { const tip = cabNodeTip(f, col.key);
      return `<td class="ta-${col.ta} ${col.ta === 'l' ? 'cab-dim' : 'cab-num'}${
        tip ? ' has-tip' : ''}" data-l="${cabEsc(col.label)}"${tip ? ` title="${cabEsc(tip)}"` : ''}>${
        cabNodeCell(f, col.key) || '<span class="cab-na">—</span>'}</td>`; }).join('')}
    <td class="ta-r"></td>
  </tr>`;
}

/* ЛІМІТ КАБІНЕТА — У ПАНЕЛІ, А НЕ В ТАБЛИЦІ.

   Стовпчиком він стояв і був прибраний на прохання: у таблиці на нього
   дивляться рідко, а ширину він їв у кожного рядка. Саме число нікуди
   не ділось — воно в панелі кабінета, поруч із карткою, валютою й
   балансом, тобто поруч із тим, що його й пояснює.

   Facebook зве це spend_cap: стеля витрат на кабінет за весь час, у
   центах, і 0 означає «ліміту немає». Залишок = стеля мінус те, що вже
   списано (amount_spent).

   Нуль і «немає поля» тут різні відповіді: перше — «ліміту немає»,
   друге — «ми не знаємо». Друге трапляється на базах, де колонки ще
   немає, і малювати там «No limit» означало б збрехати. */
function cabLimit(c) {
  const fb = c.fb;
  if (!fb || fb.spend_cap === undefined || fb.spend_cap === null)
    return { text: '<span class="cab-na">—</span>', left: null,
             tip: 'Facebook has not sent a spending limit for this cabinet yet.' };
  const cap = Number(fb.spend_cap) || 0;
  /* Без стелі показуємо той самий формат «стеля / залишок» нулями, а
     не слова: комірку з олівцем видно однаково в обох станах, і
     натиснути його можна там, де стелі ще немає — саме там він і
     потрібен найчастіше. */
  if (!cap) return { text: '<span class="cab-dim">0 / 0</span>', left: null,
                     tip: 'No spending limit is set on this cabinet.' };
  const spent = Number(fb.amount_spent) || 0;
  const left = Math.max(0, cap - spent);
  const cur = fb.currency;
  /* Менше десятої частини стелі — підсвічуємо: саме тут кабінет
     зупиняється посеред дня, і дізнаватись про це постфактум дорого. */
  const tight = cap > 0 && left / cap < 0.1;
  return {
    left, tight,
    /* СТЕЛЯ / ЗАЛИШОК. Два числа через скісну: перше — скільки
       дозволено всього, друге — скільки з цього ще не витрачено.
       Слово «left» прибране: коли числа стоять поруч у сталому
       порядку, воно не додає нічого, а місце в ряду їсть. */
    text: `${cabMoneyCur(cap, cur)} <span class="cab-dim">/</span> `
        + `<span class="${tight ? 'cab-lim-tight' : ''}">${cabMoneyCur(left, cur)}</span>`,
    tip: 'Spending limit ' + cabMoneyCur(cap, cur) + ', already spent against it '
       + cabMoneyCur(spent, cur) + ', left ' + cabMoneyCur(left, cur)
       + (tight ? '. Less than a tenth of the limit is left — it will stop when it runs out.' : '')
  };
}

async function cabCopyId(ev, el) {
  ev.stopPropagation();
  const v = el.getAttribute('data-v') || '';
  try { await navigator.clipboard.writeText(v); } catch (e) {
    const t = document.createElement('textarea');
    t.value = v; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } finally { t.remove(); }
  }
  el.style.boxShadow = 'inset 0 0 0 1.5px #22C55E';
  setTimeout(() => { el.style.boxShadow = ''; }, 900);
  if (typeof toast === 'function') toast('Copied: ' + v, 'ok', 1500);
}

/* ── ДЕРЕВО ПІД РЯДКОМ ──

   Воно те саме, що було під таблицею (cabdrill.js): ми лише переносимо
   його вузол у розгорнутий рядок. Відкритий рядок один — пам'ять
   дерева (що розгорнуто, що вибрано) теж одна на сторінку, і два
   дерева одночасно означали б, що галочки з одного кабінета
   показуються в іншому. */
let cabTreeId = '';

async function cabToggleTree(ev, idEnc) {
  ev.stopPropagation();
  const id = decodeURIComponent(idEnc || '');
  if (cabTreeId === id) {
    cabTreeId = '';
    if (typeof cdHide === 'function') cdHide();
    cabRender();
    return;
  }
  /* Ширини стовпців — з таблиці, якою вона є саме зараз (до відкриття):
     cabColLock тримає їх, поки дерево відкрите. Якщо інше дерево вже
     відкрите, беремо збережені раніше. */
  if (!cabTreeId) cabColLock();
  cabTreeId = id;
  /* Спершу малюємо рядок — інакше cabdrill не знайде, куди писати, і
     мовчки нічого не зробить. */
  cabRender();
  /* Було відкрито інший кабінет — закриваємо, щоб дерево не малювало
     його числа під чужим номером. */
  if (typeof cdIsOpen === 'function' && !cdIsOpen(id) && typeof cdHide === 'function') cdHide();
  if (typeof cdToggleOpen === 'function' && (typeof cdIsOpen !== 'function' || !cdIsOpen(id)))
    await cdToggleOpen(encodeURIComponent(id));
  else cabRender();
}

/* Рядки дерева малюються разом із таблицею, тож окремої перемальовки
   більше не треба. Лишилось одне: якщо розгорнутого кабінета на екрані
   вже немає — фільтр, пошук, інша сторінка — зняти позначку, інакше
   дерево лишилось би відкритим для рядка, якого не видно. */
function cabTreeRepaint(shown) {
  if (!cabTreeId) return;
  if (shown && shown.some(c => String(c.id) === String(cabTreeId))) return;
  cabTreeId = '';
  if (typeof cdHide === 'function') cdHide();
}

/* ДВА РЯДКИ ЗВІДСИ ПРИБРАНІ.

   Тут стояло «N campaign(s) switched on but not delivering» і «N ad(s)
   not running: 17 rejected · 2 paused». Прибрані на прохання: у картці
   кабінета вони стояли завжди й переважно повторювали те, що вже
   сказано статусом кабінета й деревом під рядком, де ті самі
   кампанії й оголошення видно поіменно — а не числом.

   Те, що НЕ повторює нічого, лишилось на місці: disable_reason (чому
   Facebook закрив кабінет) і sync_error (чому ми самі не змогли
   забрати дані). Їх нижче в цій же картці видно й далі.

   CAB_ST_BAD і CAB_ST_GONE жили тільки тут, тому пішли разом. */

function cabDetail(c) {
  const box = document.getElementById('cab-detail');
  if (!box) return;
  /* ДЕРЕВО БІЛЬШЕ НЕ ЙДЕ ЗА ВИБОРОМ КАБІНЕТА.

     Доти воно жило під таблицею й показувало те, що вибрано: вибрав
     інший кабінет — нутро закрилось саме. Тепер воно живе в
     розгорнутому рядку, і належить саме рядку, а не виділенню. Якби
     cdOpen лишився тут, вибір сусіднього кабінета стирав би вміст
     відкритого дерева, лишаючи рядок розгорнутим і порожнім. */
  if (!c) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  box.classList.remove('hidden');
  const S = CAB_STATE[c.state];
  const esc = v => String(v == null ? '' : v)
    .replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const enc = encodeURIComponent(c.id);
  const why = cabWhy(c);

  const cell = (k, v, tip) => `<div class="rounded-lg px-2 py-1.5"${
      tip ? ` title="${esc(tip)}"` : ''} style="background:var(--surface-2)">
      <p class="text-[9px] font-black uppercase tracking-widest" style="color:var(--text-muted)">${k}</p>
      <p class="text-[12px] font-black text-dynamic font-mono">${v}</p></div>`;

  /* Чи показуємо картку з памʼяті, а не з цієї синхронізації. Порівнюємо
   час, коли її бачили востаннє, з часом самої синхронізації: збіг —
   значить приїхала щойно. Запас у дві хвилини на те, що великий парк
   обходиться не миттєво і час у рядках може розійтись. */
function cabCardOld(fb) {
  if (!fb || !fb.card) return false;
  const seen = Date.parse(fb.card_last_seen || '');
  const sync = Date.parse(fb.synced_at || '');
  if (!seen || !sync) return false;          // стара база — мовчимо, а не вигадуємо
  if (seen >= sync - 120000) return false;
  const d = new Date(seen);
  return d.toISOString().slice(0, 10);
}

/* Живих зі скількох. Одне число без другого брехливе в обидва боки:
     «3 кампанії» не каже, чи решта сорока вимкнена свідомо, чи їх
     просто немає. */
  const pair = (live, all) => (live == null && all == null) ? '—'
    : (live == null ? '?' : live) + '/' + (all == null ? '?' : all);

  /* ШАПКА ПАНЕЛІ — як у макеті: назва (браузер · агент), номер кабінета,
     статус плашкою разом зі станом у Facebook. Пояснення стану — у
     підказці плашки. */
  const who = [c.row.profile || c.tok.browser, c.row.provider_name || c.tok.agent].filter(Boolean).join(' \u00b7 ');
  const head = `<div class="cab-ph">
      <div class="min-w-0">
        <p class="cab-ph-name">${esc(who || c.id)}</p>
        <p class="cab-ph-id" onclick="cabCopyId(event, this)" data-v="${esc(c.id)}" title="Click to copy">act_${esc(c.id)}</p>
        <span class="cab-ph-pill" style="--c:${S.dot}" title="${esc(why.text)}">${esc(S.label)}${
          c.fb && c.fb.status ? ' \u00b7 Facebook: ' + esc(c.fb.status) : ''}</span>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        ${c.fb ? `<button class="cab-grp-sync" onclick="cabSyncOne('${enc}')"
          title="Ask Facebook about this one cabinet. Seconds instead of the whole park \u2014 and the cabinets you did not ask about are left alone, not marked as lost.">\u21bb sync</button>` : ''}
        ${c.fb && c.fb.missing_since ? `<button class="cab-grp-sync is-drop" onclick="cabDrop('${enc}')"
          title="No token sees this cabinet any more, so nothing will bring the row back. Removing it is only for cabinets like this one \u2014 a live cabinet would reappear on the next sync, and the button would look broken.">\u2715 remove</button>` : ''}
        <button onclick="cabClosePanel()" class="cab-ph-x" aria-label="Close">&times;</button>
      </div>
    </div>`;

  // ── що каже Facebook ──
  const fbBlock = `<div class="cab-fb">
      <div class="grid grid-cols-2 gap-2">
        ${/* «today state в блоці видали»: спенд дня й стан Facebook уже видно —
              у рядку таблиці й на плашці в шапці панелі. */ ''}
        ${/* Ліміт. Переїхав сюди зі стовпчика таблиці: у рядку на нього
              дивляться рідко, а ширину він їв у кожного. Тут він стоїть
              поруч із балансом і карткою — тобто поруч із тим, що його
              пояснює. Залишок менший за десяту частину стелі
              підсвічуємо: саме тут кабінет спиняється посеред дня. */
          (() => { const l = cabLimit(c);
            /* Олівець стоїть у самій комірці, а не окремою кнопкою в
               ряду: стелю міняють, дивлячись саме на неї й на залишок
               поруч, а не згадуючи про неї десь збоку. Без токена
               міняти нічим — тоді й олівця немає. */
            const can = c.fb && c.fb.token_id;
            /* \u23f0 \u2014 \u0442\u0430 \u0441\u0430\u043c\u0430 \u0437\u043c\u0456\u043d\u0430, \u0430\u043b\u0435 \u0432 \u0437\u0430\u0434\u0430\u043d\u0438\u0439 \u0447\u0430\u0441 (FB_LIMIT_PLAN.sql).
               \u0417\u0430\u043f\u043b\u0430\u043d\u043e\u0432\u0430\u043d\u0435 \u0432\u0438\u0434\u043d\u043e \u0442\u0443\u0442 \u0436\u0435, \u043f\u0456\u0434 \u043b\u0456\u043c\u0456\u0442\u043e\u043c, \u0456 \u043a\u043e\u0436\u043d\u0435 \u043c\u043e\u0436\u043d\u0430
               \u0441\u043a\u0430\u0441\u0443\u0432\u0430\u0442\u0438: \u043f\u043b\u0430\u043d, \u044f\u043a\u043e\u0433\u043e \u043d\u0435 \u0432\u0438\u0434\u043d\u043e, \u2014 \u0446\u0435 \u0441\u044e\u0440\u043f\u0440\u0438\u0437 \u043e 19:00. */
            const plans = cabPlansFor(c);
            const lad = cabLadderFor(c);
            /* \u041e\u0431\u0438\u0434\u0432\u0456 \u043a\u043d\u043e\u043f\u043a\u0438 \u2014 \u041e\u0414\u041d\u0418\u041c \u0440\u044f\u0434\u043a\u043e\u043c \u043f\u0456\u0434 \u0441\u0443\u043c\u043e\u044e: \u043f\u043e\u0440\u0443\u0447 \u0456\u0437 \u0447\u0438\u0441\u043b\u043e\u043c
               \u0432\u043e\u043d\u0438 \u043f\u0435\u0440\u0435\u043d\u043e\u0441\u0438\u043b\u0438\u0441\u044c \u043f\u043e \u043e\u0434\u043d\u0456\u0439, \u0456 \u270e \u0441\u0442\u043e\u044f\u0432 \u0432 \u043e\u0434\u043d\u043e\u043c\u0443 \u0440\u044f\u0434\u043a\u0443, \u0430
               \u23f0 \u0432 \u0456\u043d\u0448\u043e\u043c\u0443. */
            /* «кнопки не подобаються, зроби нормально, ladder видали, а
               кнопки в другий стовпчик постав, і круглу діаграму по ліміту».
               Ліворуч кільце (скільки стелі вже витрачено) і числа, праворуч
               стовпчиком Edit / Schedule. Активну драбинку, якщо вона є,
               видно й далі — і її можна зупинити. */
            const cap = Number(c.fb && c.fb.spend_cap) || 0;
            const spentL = Number(c.fb && c.fb.amount_spent) || 0;
            const used = cap ? Math.min(1, spentL / cap) : 0;
            const ringC = !cap ? 'var(--border)' : l.tight ? '#f59e0b' : '#8b5cf6';
            const ico = d => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
            const ring = `<span class="cab-lim-ring" aria-label="${cap ? Math.round(used * 100) + '% of the limit spent' : 'No limit'}">
                <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="var(--surface-3)" stroke-width="4.5"/>${
                  cap ? `<circle cx="18" cy="18" r="15" fill="none" stroke="${ringC}" stroke-width="4.5" stroke-linecap="round"
                    stroke-dasharray="${(used * 94.25).toFixed(1)} 94.25" transform="rotate(-90 18 18)"/>` : ''}</svg>
                <b>${cap ? Math.round(used * 100) + '%' : '—'}</b></span>`;
            return `<div class="cab-lim-cell" title="${esc(l.tip)}">
                ${ring}
                <span class="cab-lim-txt"><small>Limit · left</small><b>${l.text}</b>${
                  cap ? `<small>spent ${esc(cabMoneyCur(spentL, c.fb.currency))}</small>` : '<small>no limit set</small>'}</span>
                ${can ? `<span class="cab-lim-acts">
                  <button type="button" class="cab-lim-btn" onclick="cabLimitEdit('${enc}')" title="Change the spending limit in Facebook now">${ico('<path d="M11.2 2.6l2.2 2.2-7.6 7.6-2.9.7.7-2.9z"/>')}Edit</button>
                  <button type="button" class="cab-lim-btn" onclick="cabLimitPlan('${enc}')" title="Change the limit at a set time">${ico('<circle cx="8" cy="8.6" r="5.4"/><path d="M8 5.8v3l2 1.4"/>')}Schedule</button>
                </span>` : ''}
              </div>`
              + (lad ? `<span class="cab-plan">Ladder ${Number(lad.steps_done)}/${Number(lad.steps_total)} · ${
                  esc(cabMoneyCur(Number(lad.step_major), c.fb.currency))} each · ≤ ${
                  esc(cabMoneyCents(Number(lad.max_cost), c.fb.currency))}<button type="button"
                  class="cab-plan-x" onclick="cabLadderDrop(${Number(lad.id)})" title="Stop this ladder">✕</button></span>` : '')
              + plans.map(p => `<span class="cab-plan">⏰ ${esc(cabPlanWhen(p.run_at))} → ${
                  esc(cabMoneyCur(Number(p.set_major), c.fb.currency))}<button type="button"
                  class="cab-plan-x" onclick="cabPlanDrop(${Number(p.id)})" title="Cancel this scheduled change">✕</button></span>`).join('');
          })()}
        ${/* За чиїм годинником цей кабінет вважає «сьогодні». Без цього
              рядка розбіжність зі спендом в Ads Manager виглядає як
              поламаний підрахунок, а це просто інша доба. */
          cell('Timezone', c.fb.timezone_name
                 ? esc(String(c.fb.timezone_name).split('/').pop().replace(/_/g, ' '))
                   + (cabTzLabel(c.fb.timezone_name)
                      ? ` <span class="cab-cur">${esc(cabTzLabel(c.fb.timezone_name).split(' \u00b7 ')[0])}</span>`
                      : '')
                 : '—',
               c.fb.timezone_name
                 ? c.fb.timezone_name + '\n' + cabTzLabel(c.fb.timezone_name)
                   + '\n\nFacebook counts this cabinet\u2019s day by this clock, not yours. '
                   + 'That is why «today» here can differ from «today» in your own reports.'
                 : 'The sync has not brought this cabinet yet, so its clock is unknown \u2014 '
                   + 'this is not UTC, it is «we do not know».')}
        ${/* НАРАХОВАНО Й ЩЕ НЕ СПИСАНО. Facebook віддає це полем balance,
              і воно вже лежало в базі — просто ніде не показувалось. Це
              єдине, що він каже про гроші по картці: списань списком у
              Marketing API немає (перевірено кнопкою нижче: ребер
              transactions, invoices, adspaymentcycle не існує).

              Нуль і «не знаємо» тут різні речі: нуль означає «щойно
              списали, борг закрито», а прочерк — що поля не приїхало. */
          cell('Not charged yet', c.fb.balance == null ? '—'
                 : cabMoneyCents(c.fb.balance, c.fb.currency),
               c.fb.balance == null
                 ? 'Facebook did not send the balance for this cabinet'
                 : 'Spent but not yet taken from the card. Facebook charges it '
                   + 'when it reaches the billing threshold, or on the monthly date.')}
        ${''/* «Bought for це з блоку видали» — ціна лишилась у стовпці Cab cost */}
        ${cell('Campaigns', pair(c.fb.campaigns_active, c.fb.campaigns),
               cabByStatus(c.fb.campaigns_by_status))}
        ${cell('Ad sets', pair(c.fb.adsets_active, c.fb.adsets),
               cabByStatus(c.fb.adsets_by_status))}
        ${cell('Ads', pair(c.fb.ads_active, c.fb.ads),
               cabByStatus(c.fb.ads_by_status))}
        ${/* Валюта стоїть поруч із карткою навмисно: обидва рядки про
              те, ЧИМ платить кабінет. Окремою клітинкою вона з'їдала б
              місце заради трьох літер, які й так потрібні лише поруч із
              сумою. */
          (() => {
            /* Картка, яку Facebook уже не віддає, — не прочерк. Він
               перестає її показувати, щойно кабінет забанили або токен
               втратив доступ, а питання «чим цей кабінет платив»
               виникає саме тоді. fb-sync тепер памʼятає останню відому;
               тут лишається не видати її за теперішню. */
            const old = cabCardOld(c.fb);
            return cell('Card', (c.fb.card
                ? `<span${old ? ' style="opacity:.65"' : ''}>${esc(c.fb.card)}</span>${
                    old ? '<span class="cab-cur">was</span>' : ''}`
                : '—')
              + (c.fb.currency ? ` <span class="cab-cur">${esc(c.fb.currency)}</span>` : ''),
              (old ? 'Facebook no longer reports a card for this cabinet. This is the last '
                   + 'one we saw' + (old === true ? '' : ', on ' + old) + '.\n\n'
                 : '')
              + (c.fb.currency ? 'This cabinet is billed in ' + c.fb.currency : ''));
          })()}
      </div>
      ${typeof fpForCab === 'function' ? fpForCab(c) : ''}
      ${c.fb.disable_reason ? `<p class="cab-fb-note">${esc(c.fb.disable_reason)}</p>` : ''}
      ${c.fb.sync_error ? `<p class="cab-fb-warn">${esc(c.fb.sync_error)}</p>` : ''}
    </div>`;

  /* Кабінет, який приїхав із токена, а в accounts_mapping його немає.
     Редагувати тут нічого: рядка, куди писати агента й профіль, ще не
     існує. Заводимо його одним натисканням, а не змушуємо йти в іншу
     вкладку й переписувати номер руками. */
  if (c.row._new) {
    /* Твої рядки, які не дістались жодного живого кабінета. Здебільшого
       це той самий кабінет під власним підписом, який автоматика не
       впізнала: підпис свій, а Facebook знає його під номером. Завести
       новий рядок замість того, щоб причепити старий, означало б
       залишити агента й нотатку висіти в порожнечі. */
    const link = (!cabFree.length || !cabCols.fb_account_id) ? ''
      : `<label class="block text-[9px] font-black uppercase tracking-widest mb-1 mt-3"
              style="color:var(--text-muted)">Or link a row you already have</label>
         <select onchange="cabLinkTo(this.value, '${esc(c.fb.account_id)}')"
           class="w-full bg-black/25 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] font-bold text-dynamic outline-none focus:border-violet-500">
           <option value="">${cabFree.length} row(s) not linked to any cabinet</option>
           ${cabFree.map(r => `<option value="${esc(r.id)}">${
             esc(r.account_id)}${r.provider_name ? ' \u00b7 ' + esc(r.provider_name) : ''}</option>`).join('')}
         </select>`;
    box.innerHTML = `<div class="card p-4 rounded-2xl">
      ${head}${fbBlock}
      <p class="text-[10px] font-bold mt-3 mb-2" style="color:var(--text-muted)">
        This one came from the token and is not in your list yet. Add it to write down
        the agent, profile, login and notes — Facebook knows none of that.</p>
      <button onclick="cabAdopt('${enc}')"
        class="w-full px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition
               bg-violet-600 text-white hover:brightness-110">Add to my list</button>
      <!-- Відкласти кабінет можна й НЕ заводячи його вручну: рядок
           заведеться сам, бо архіву треба десь лежати. Без цього
           «Archive» тут просто не існувало, і кабінет, який не хочеш
           бачити, лишався на екрані назавжди. -->
      <button onclick="cabArchiveNew('${enc}')"
        class="w-full mt-2 px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition
               text-muted-dynamic hover:text-white"
        style="background:var(--surface-2);border:1px solid var(--border)"
        title="Adds it to your list and puts it straight into the archive">Archive it</button>
      ${link}
    </div>`;
    cabPanelFit(); return;
  }

  /* Що можна взяти з назви токена й від Facebook. Своє завжди
     головніше: підставляємо це лише в ПОРОЖНІ поля, і то підказкою, а
     не значенням — щоб було видно, що воно ще не збережене. */
  const auto = { bm: c.tok.bm, profile: c.tok.browser };
  const field = e => cabCols[e.key]
    ? `<div class="mb-2">
         <label class="block text-[9px] font-black uppercase tracking-widest mb-1" style="color:var(--text-muted)">${
           e.key === 'profile' && c.tok.browser ? 'Browser' : e.label}</label>
         <input value="${String(c.row[e.key] || '').replace(/"/g, '&quot;')}"
           placeholder="${auto[e.key] ? cabEsc(auto[e.key]) + ' (from token)' : ''}"
           onchange="cabSaveField('${c.row.id}','${e.key}',this.value)"
           class="w-full bg-black/25 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] font-bold text-dynamic outline-none focus:border-violet-500"></div>`
    : '';

  /* КНОПКИ «Fill from the token name» БІЛЬШЕ НЕМА.

     Вона питала дозволу на те, що й так однозначне: другий шматок
     назви токена — це браузер, і іншим він не буде. Поки дозволу не
     дали, дані вже були, а на екрані їх не було. Тепер cabAutoFill
     дописує порожні поля сам, одразу після завантаження. */


  /* ВКЛАДКИ ПАНЕЛІ — «от таке давай перенесемо в оригінал». Facebook:
     ліміт, факти, графік за 14 днів. My notes: статус і твої поля.
     History: журнал кабінета. Знизу — Comments і Archive; рідші дії
     (звіт, правила, зупинка всього) — під ними дрібніше. */
  const tab = cabPanelTab;
  const tb = (k, l) => `<button type="button" role="tab" aria-selected="${tab === k}"
      class="${tab === k ? 'is-on' : ''}" onclick="cabPanelTabSet('${k}')">${l}</button>`;
  const arch = String(c.row.status || '').toLowerCase() === 'archive';
  const chart = `<div class="cab-ch">
      <div class="cab-ch-h"><small>14 days</small><span>${c.x.all > 0 ? 'all time ' + esc(cabMoney(c.x.all)) : 'no spend yet'}${
        c.age ? ' · ' + esc(c.age) + ' live' : ''}</span></div>
      <div class="${S.tone}">${cabSpark(c.x.byDay, c.x.last, 300, 44)}</div>
      ${c.x.first ? `<div class="cab-ch-f"><span>first ${esc(c.x.first)}</span><span>last ${esc(c.x.last || '—')}</span></div>` : ''}
    </div>`;
  const mine = `
    <label class="cab-pl">Status</label>
    <div class="flex gap-1 mb-3">
      ${[['active', 'OK'], ['problem', 'Issue'], ['ban', 'Ban'], ['archive', 'Archive']].map(([k, l]) => `
        <button onclick="cabSetStatus('${c.row.id}','${k}')"
          class="flex-1 px-2 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition
                 ${String(c.row.status || 'active') === k ? 'bg-violet-600 text-white' : 'text-muted-dynamic hover:text-white'}"
          style="${String(c.row.status || 'active') === k ? '' : 'background:var(--surface-2)'}">${l}</button>`).join('')}
    </div>
    ${c.fb && CAB_FB_STATE[String(c.fb.status || '')] ? `<p class="cab-fb-warn mb-3">
        Facebook says this one is ${esc(c.fb.status)} — the buttons above cannot undo that.</p>` : ''}
    ${CAB_EXTRA.map(field).join('')}
    <label class="cab-pl">Note</label>
    <textarea rows="3" onchange="cabSaveField('${c.row.id}','status_note',this.value)"
      class="w-full bg-black/25 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] font-bold text-dynamic outline-none focus:border-violet-500"
      placeholder="What was launched here, which card, anything worth remembering">${String(c.row.status_note || '')}</textarea>`;
  const log = (typeof evForAccount === 'function' ? evForAccount(c.id, 40) : '')
    || '<p class="cab-pl-empty">Nothing has happened to this cabinet yet — bans, state changes and your edits show up here.</p>';

  box.innerHTML = `<div class="card p-4 rounded-2xl cab-panel">
    ${head}
    <div class="cab-ptabs" role="tablist">${tb('fb', 'Facebook')}${tb('mine', 'My notes')}${tb('log', 'History')}</div>
    <div class="cab-pbody">
    ${tab === 'mine' ? mine : tab === 'log' ? log : (c.fb ? fbBlock : '') + chart}
    ${typeof fcmBlock === 'function' && typeof fcmFor !== 'undefined' && fcmFor === c.id ? fcmBlock(c) : ''}
    </div>
    <div class="cab-pacts">
      ${c.fb ? `<button type="button" class="is-main" onclick="fcmToggle('${enc}')"
        title="Read and moderate the comments under this cabinet's ads">${typeof fcmFor !== 'undefined' && fcmFor === c.id ? 'Hide comments' : 'Comments'}</button>` : ''}
      <button type="button" onclick="cabSetStatus('${c.row.id}','${arch ? 'active' : 'archive'}')"
        title="${arch ? 'Back into the list' : 'Move it out of the list — spend history and notes stay'}">${arch ? 'Out of archive' : 'Archive'}</button>
    </div>
    <!-- «export report, rules, pause це в блоці видали» -->
  </div>`;
  cabPanelFit();
}

/* «хочу щоб цей блок був на всю висоту екрану вниз, і не мінявся розмір
   при переході в нотатки чи історію». Висота — від верху панелі до низу
   вікна, однакова на всіх вкладках; довге — прокручується всередині,
   кнопки внизу стоять на місці. */
function cabPanelFit() {
  const box = document.getElementById('cab-detail');
  if (!box || box.classList.contains('hidden') || getComputedStyle(box).position !== 'absolute') {
    if (box) box.style.height = ''; return;
  }
  /* Сторінка живе під body { zoom: .9 }: rect і innerHeight — у
     пікселях екрана, а style.height — у CSS-пікселях до зуму. Без
     ділення панель не діставала до низу на ті самі 10%. */
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const top = box.getBoundingClientRect().top;
  /* До низу екрана — або до низу картки FB LIVE, якщо вона кінчається
     раніше: картка обрізає все, що вилазить за її край. */
  const sec = document.getElementById('cabinets-section');
  const floor = Math.min(window.innerHeight - 16, sec ? sec.getBoundingClientRect().bottom - 14 : Infinity);
  box.style.height = Math.max(320, (floor - Math.max(top, 0)) / z) + 'px';
}
window.addEventListener('resize', () => cabPanelFit());

/* Вкладка панелі — одна на всі кабінети: перемкнувся на «My notes» —
   наступний кабінет теж відкривається там. */
let cabPanelTab = 'fb';
window.cabPanelTabSet = function (k) { cabPanelTab = k; cabRender(); };

/* Завести кабінет, який приїхав із токена, у свій список. Номер і
   прив'язку ставимо самі — переписувати його руками означає рано чи
   пізно переставити цифру. */
window.cabAdopt = async function (idEnc) {
  const id = decodeURIComponent(idEnc);
  const c = cabAll.find(x => x.id === id);
  if (!c || !c.fb) return;
  const patch = { team_name: currentTeam, account_id: id };
  if (cabCols.fb_account_id) patch.fb_account_id = id;
  /* Заводимо вже підписаним: агент і браузер лежать у назві токена,
     БМ сказав Facebook. Змушувати переписувати це руками — єдиний
     спосіб отримати тут одруківку. */
  if (c.tok.agent) patch.provider_name = c.tok.agent;
  if (c.tok.browser && cabCols.profile) patch.profile = c.tok.browser;
  if (c.tok.bm && cabCols.bm) patch.bm = c.tok.bm;
  const { data, error } = await sb.from('accounts_mapping').insert(patch).select();
  if (error) return alert('Could not add: ' + error.message);
  if (data && data[0]) cabRows.push(data[0]);
  cabRender();
};

/* Покласти в архів кабінет, якого ще немає у твоєму списку.

   Архіву треба десь лежати: у синтетичного рядка {account_id, _new}
   немає ні id, ні місця під статус. Тому спершу заводимо рядок, потім
   ставимо архів — одним натисканням, бо ззовні це одна дія. */
window.cabArchiveNew = async function (idEnc) {
  await cabAdopt(idEnc);
  const id = decodeURIComponent(idEnc);
  const row = cabRows.find(r => String(r.account_id || '').trim() === id);
  if (!row) { alert('Could not archive: the row was not created.'); return; }
  await cabSetStatus(row.id, 'archive');
};

window.cabLinkTo = function (id, fbId) { return cabSaveField(id, 'fb_account_id', fbId); };


/* Зупинка всіх кампаній кабінета.

   Зупиняємо КАМПАНІЇ, і тільки їх: пауза на кампанії глушить усе, що
   під нею. Адсети й оголошення чіпати не треба, і на кабінеті з
   десятьма кампаніями це десять записів замість двохсот.

   Сам похід у Facebook — у функції fb-pause: токен закритий навіть від
   власника, і зі сторінки написати ним нічого не можна. Це не перешкода,
   яку варто обходити, а те, заради чого все й зроблено.

   Зворотної кнопки «увімкнути все» немає навмисно: вмикати треба
   вибірково й свідомо, інакше одна кнопка підніме те, що глушили
   спеціально. */
async function cabStopAll(idEnc) {
  const id = decodeURIComponent(idEnc);
  const c = cabAll.find(x => x.id === id);
  if (!c || !c.fb) return alert('This cabinet is not covered by a token — nothing to stop from here.');

  const n = cabCounts(c.fb);
  const what = n && n.campaigns != null ? `${n.campaigns} active campaign(s)` : 'every active campaign';
  /* Називаємо номером, а не назвою з Facebook: у списку людина бачить
     номер, і підтвердження мусить питати про ТЕ САМЕ, що в неї перед
     очима. Інакше зупиняєш «Main acc», а в таблиці такого немає. */
  const name = id;
  if (!await ask({ title: 'Stop everything?', danger: true, ok: 'Stop them',
    body: `Stop ${what} in ${name}?\n\n`
      + 'They will be paused in Facebook. Turning them back on is a separate, deliberate step '
      + '— there is no button for it here.' })) return;

  /* Поки зупиняємо — живий тост; усе, що йде далі, це вже
     результат, і він має згаснути сам. */
  const step = toastStep();
  const say = (html, tone) => step.done(html, cabKind(tone), true);
  step.say(`Pausing campaigns in ${cabEsc(name)}…`, '', true);

  let j;
  try {
    const { data: sess } = await sb.auth.getSession();
    const token = sess && sess.session && sess.session.access_token;
    if (!token) throw new Error('not signed in');
    const res = await fetch(SUPABASE_URL + '/functions/v1/fb-pause', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token, 'apikey': SUPABASE_KEY,
                 'content-type': 'application/json' },
      body: JSON.stringify({ account_id: c.fb.account_id })
    });
    if (res.status === 404 && !res.headers.get('content-type')?.includes('json'))
      throw Object.assign(new Error('not deployed'), { code: 'missing' });
    j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || 'HTTP ' + res.status);
  } catch (e) {
    const net = /failed to fetch|networkerror|load failed/i.test(e.message || '');
    return say(e.code === 'missing' || net
      ? 'The fb-pause function did not answer. Either it is not deployed yet '
        + '(<span class="font-mono">supabase functions deploy fb-pause</span>), '
        + 'or JWT verification is on for it.'
      : 'Could not stop: ' + cabEsc(e.message), 'var(--bad)');
  }

  if (!j.total) return say(cabEsc(j.note || 'Nothing was running in this cabinet.'));

  /* Часткова невдача — не виняток, а очікуваний результат, і мовчати про
     неї найгірше: людина натиснула кнопку й вважає, що кабінет стоїть. */
  const bits = [`Paused ${j.paused} of ${j.total} campaign(s)`];
  if (j.failed) bits.push(`${j.failed} did not stop`);
  if (j.stopped) bits.push(cabEsc(j.stopped));
  say(bits.join(' · ')
    + (j.problems && j.problems.length
        ? '<br><span class="opacity-70">' + j.problems.map(cabEsc).join('<br>') + '</span>' : ''),
    j.failed ? 'var(--bad)' : 'var(--ok)');

  /* Числа в базі щойно застаріли. Не вгадуємо їх, а питаємо Facebook
     заново — і саме по цьому токену, щоб не ганяти весь парк. */
  if (typeof fbSync === 'function' && c.fb.token_id) {
    await fbSync(null, { token_id: c.fb.token_id });
    await cabFbLoad();
    cabRender();
  }
}

/* ПРИБРАТИ КАБІНЕТ ЗІ СПИСКУ.

   Рядки у fb_accounts пише лише fb-sync, і доти сторінка їх лише
   читала. Але після тестів у парку лишаються чужі кабінети: токен
   давно видалено, а рядок стоїть, псує лічильники й лізе в око.

   Прибирати можна ТІЛЬКИ те, чого вже не бачить жоден токен. Живий
   кабінет видалився б і повернувся найближчим прогоном — кнопка
   виглядала б зламаною, а людина думала б, що щось не так із правами.
   Та сама умова стоїть і в політиці бази, щоб обіцянка кнопки й
   дозвіл збігались, а не трималися на тому, що сторінка чемна.

   DELETE, що не зачепив жодного рядка, PostgREST віддає як порожній
   успіх — рівно та сама мовчанка, що й з UPDATE нижче. Тому питаємо
   .select(): рядок повернувся — прибрали; ні — кажемо чому. */
window.cabDrop = async function (id) {
  const c = cabAll.find(x => String(x.id) === String(id));
  if (!c || !c.fb || !c.fb.missing_since) return;
  if (!await ask({ title: 'Remove cabinet ' + c.id + ' from the list?', ok: 'Remove',
      body: 'Only the row here goes away. Nothing changes in Facebook, and your own '
          + 'notes in Accounts stay.\n\nIf a token ever sees this cabinet again, '
          + 'the row comes back with it.' })) return;
  const step = toastStep();
  try {
    const { data, error } = await sb.from('fb_accounts')
      .delete().eq('account_id', String(c.id)).select('account_id');
    if (error) throw error;
    if (!(data && data.length)) {
      /* Найчастіша причина — не виконаний блок прав. Називаємо файл, бо
         «нічого не сталось» без адреси коштує півгодини пошуку. */
      step.done('Nothing was removed. Run the <span class="font-mono">own_delete_lost</span> '
        + 'block from <span class="font-mono">FB_SYNC.sql</span> \u2014 without it the page '
        + 'may only read this table.', 'is-warn', true);
      return;
    }
    cabSel = null;
    await cabFbLoad();
    cabRender();
    step.done('Cabinet ' + cabEsc(c.id) + ' removed from the list', 'is-ok', true);
  } catch (e) {
    step.done('Could not remove: ' + cabEsc(e.message || e), 'is-error', true);
  }
};

/* ЗАПИС, ЯКИЙ НІЧОГО НЕ ЗАПИСАВ.

   PostgREST на UPDATE, що не зачепив жодного рядка, повертає НЕ
   помилку, а порожній успіх. Не той id, RLS не пустила, рядок в іншій
   команді — назовні все три виглядають як «збережено».

   Саме через це архів «витягувало» назад: кнопка малювала Archived,
   у базі не мінялось нічого, і після першого ж перезавантаження
   статус повертався туди, звідки його бере Facebook. Причому
   НЕ ОДРАЗУ — а значить, і звʼязку з натисканням не видно.

   Тому питаємо .select(): рядок повернувся — записали; не повернувся
   — кажемо про це вголос і відкочуємо те, що намалювали. Мовчазна
   невдача тут гірша за будь-яку помилку: людина впевнена, що кабінет
   відкладено, і повертається до нього через тиждень. */
async function cabWrite(id, patch) {
  const { data, error } = await sb.from('accounts_mapping')
    .update(patch).eq('id', id).select('id');
  if (error) return error.message;
  if (!(data && data.length))
    return 'the row was not saved — it is not yours, or it belongs to another team (id ' + id + ')';
  /* Той самий рядок лежить ще й в accRows — окремому кеші вікна
     Accounts. Лишити його старим означає, що дві частини сторінки
     думають про кабінет різне.

     Статус вікно більше звідси не читає: у нього власна колонка
     acc_status, і сторінка кабінета її не чіпає. Але в рядку є й
     спільне — агент, браузер, БМ, нотатка, — і ось його кеш мусить
     бачити таким, яким воно щойно стало. */
  if (typeof accRows !== 'undefined' && Array.isArray(accRows)) {
    const twin = accRows.find(r => String(r.id) === String(id));
    if (twin) Object.assign(twin, patch);
  }
  return '';
}

async function cabSaveField(id, key, value) {
  const row = cabRows.find(r => String(r.id) === String(id));
  /* Рядка немає в памʼяті — писати нікуди, і мовчати про це не можна:
     зовні це виглядає як звичайне збереження. */
  if (!row) { alert('Could not save: this cabinet is not in your list yet — press '
    + '“Add to my list” first.'); return; }
  const prev = row[key];
  row[key] = value;
  const patch = {}; patch[key] = value;
  const why = await cabWrite(id, patch);
  if (why) { row[key] = prev; alert('Could not save: ' + why); }
  cabRender();
}

/* opts.quiet — для пачки. Різниця не косметична:

     1. помилку ВЕРТАЄ, а не показує. Двадцять невдалих записів дали б
        двадцять alert’ів поспіль, і закрити їх було б єдиним, що
        людина зробить;
     2. не перемальовує таблицю на кожному рядку — за пачку це сотня
        перемальовок замість однієї в кінці.

   Поодинокий виклик веде себе як раніше. */
async function cabSetStatus(id, status, opts) {
  const quiet = !!(opts && opts.quiet);
  const row = cabRows.find(r => String(r.id) === String(id));
  if (!row) {
    const m = 'this cabinet is not in your list yet — press “Add to my list” first.';
    if (quiet) return m;
    alert('Could not save: ' + m); return;
  }
  const prev = row.status;
  // Стан рахуємо до і після: ручний статус — це такий самий перехід, як
  // і той, що ми ловимо з грошей, і в журналі він має лежати поруч.
  const f = cabFacts();
  const fb = cabFbFor(row);
  const was = cabStateOf(row, f, fb);
  row.status = status;
  // Набір архівних щойно змінився — інакше журнал записав би перехід
  // «archived → archived» або навпаки проґавив би його.
  cabArchBuild();
  const now = cabStateOf(row, f, fb);
  if (!quiet) cabRender();
  const why = await cabWrite(id, { status });
  /* Відкочуємо саме те, що намалювали. Лишити на екрані Archived, якого
     немає в базі, — це та сама тиша, тільки відкладена до наступного
     перезавантаження. */
  /* Відкочуємо й набір архівних, не лише рядок: інакше засувка
     тримала б кабінет архівним після запису, якого не було. */
  if (why) {
    row.status = prev;
    cabArchBuild();
    if (quiet) return why;
    cabRender(); alert('Could not save: ' + why); return;
  }
  if (typeof evLog === 'function') await evLog(String(row.account_id || '').trim(), was, now, '', 'manual');
  /* Повернули з архіву — рядків його знімка на сторінці немає (архівні
     не тягнемо, див. cabSnapLoad). Дочитуємо, щоб числа з'явились
     одразу, а не після перезавантаження. */
  if (String(prev || '').toLowerCase() === 'archive' && String(status).toLowerCase() !== 'archive') {
    await cabSnapLoad();
    if (!quiet) cabRender();
  }
  return '';
}

// Дані дашборда приїжджають після того, як сторінка вже намальована:
// зайшов одразу на #/cabinets — і весь парк показало б як «ніколи не
// крутив», бо rawData на той момент ще порожній. Тому loadData у кінці
// смикає перемальовку. Саме перемальовку, не перезавантаження списку.
/* Перемальовка таблиці створює вузол дерева заново — порожнім. Тому
   кожна з них закінчується тим, що дерево малюється ще раз. */
function cabRefresh() {
  if (!cabLoaded) return;
  if (!document.getElementById('cab-list')) return;
  cabRender();
}


/* ═══════════ ДІЇ НАД КАБІНЕТОМ ═══════════

   Список короткий навмисно. Усе, що тут є, або веде до екрана, де це
   роблять (Rules), або міняє рівно одну річ (Edit), або спиняє гроші
   (Pause) — і тоді питає.

   «Open in Ads Manager» тут немає на прохання, «Copy ID» — теж: номер
   копіюється кліком по ньому в самому рядку, і друга кнопка на ту саму
   дію лише забирає місце в тих трьох, що справді щось роблять. */
window.cabSyncRow = async function (ev, idEnc) {
  ev.stopPropagation();
  cabPopHide();
  await cabSyncOne(decodeURIComponent(idEnc || ''));
};

/* КНОПКА ДІЙ ВІДКРИВАЄ ПАНЕЛЬ КАБІНЕТА.

   Плаваючого списку з чотирьох пунктів тут більше немає. Усе, що в
   ньому було, уже живе в панелі праворуч — разом із карткою, BM,
   таймзоною, нотаткою й історією; список же показував ті самі дії
   вдруге, тільки без жодного з чисел, якими їх вирішують. */
window.cabActions = function (ev, idEnc) {
  ev.stopPropagation();
  cabPopHide();
  const id = decodeURIComponent(idEnc || '');
  cabSel = (cabSel === id) ? null : id;
  cabRender();
};

/* Закрити панель. Окремою функцією, бо клік по рядку тепер зайнятий
   деревом, і хрестик мусить мати власний шлях. */
window.cabClosePanel = function () { cabSel = null; cabRender(); };





/* ЗУПИНКА — ЄДИНА ДІЯ ЗВІДСИ, ЩО МІНЯЄ ЩОСЬ У FACEBOOK, і вона вже
   написана: cabStopAll питає числом, ходить у fb-pause, чесно каже про
   часткову невдачу й пересинхронізовує кабінет. Друга копія цього
   розійшлася б із першою рівно тоді, коли одну з них виправлять. */

/* ── РЕДАГУВАННЯ: БРАУЗЕР І СТАТУС РУКАМИ ──
   Решта підписів (агент, BM, логін, картка) лишається в картці
   кабінета: два редактори на ті самі поля розходяться рівно тоді, коли
   один із них забудуть оновити. */

/* Клік повз список — закрити. Інакше він живе на екрані доти, доки не
   натиснеш ту саму кнопку, і перекриває рядки під собою. */
document.addEventListener('click', e => {
  const box = document.getElementById('cab-pop');
  if (!box || box.classList.contains('hidden')) return;
  if (box.contains(e.target)) return;
  cabPopHide();
}, true);

window.cabInit = cabInit;
window.cabRefresh = cabRefresh;


/* ═══════════ СТЕЛЯ ВИТРАТ — ЗМІНА ═══════════

   Міняє spend_cap у Facebook через функцію fb-limit. Сам токен сюди
   не потрапляє: звідси йде лише номер кабінета й число.

   ТРИ РЕЧІ, ЯКІ ТУТ ВАЖАТЬ БІЛЬШЕ ЗА ЗРУЧНІСТЬ:

   1. Видно БУЛО і СТАНЕ. Зайвий нуль у цьому полі — це гроші, і
      єдине, що стоїть між друкарською помилкою й витратами, — екран,
      де обидва числа поруч.

   2. Підняти й опустити — різні дії. Підняття дозволяє витрачати
      більше, тому воно червоне; опускання лише гальмує.

   3. Кабінет без стелі питається окремо: поставити ми вміємо,
      прибрати назад — ні, і мовчки залишати кабінет із лімітом,
      якого в нього не було, не можна.

   Одиниці звіряє сама функція: пише, читає назад і виправляє, якщо
   Facebook зрозумів число інакше. Сюди це доходить уже як результат,
   а не як питання. */
window.cabLimitEdit = async function (enc) {
  const id = decodeURIComponent(enc || '');
  const c = cabAll.find(x => String(x.id) === String(id));
  if (!c || !c.fb) return;

  /* ЛІМІТ — ВІД НУЛЯ, ЯК У ADS MANAGER.
     «Я ставлю 5$ значить я хочу щоб 5$ відкрутило і зупинилось …
     раніше я в срм ставив 5$ і в фб в лімітах також ставилось 5$».

     Стелю Facebook порівнює з лічильником витраченого, а той рахує від
     останнього скидання. Поки лічильник малий, «5» і було п'ятьма; на
     кабінеті, де він доріс до 215, те саме «5» означало «стань негайно»,
     і поле відмовляло. Тепер разом із лімітом скидаємо лічильник
     (reset: true — те саме, що кнопка Reset біля ліміту в Ads Manager):
     ввів 5 — у Facebook стоїть «0 з 5», кабінет відкручує п'ять і стає.

     Скидання, тимчасову стелю для кабінета без ліміту й перевірку, що
     лічильник справді обнулився, робить функція fb-limit: вони мусять
     іти одним ланцюжком, і розривати його між браузером і сервером не
     можна.

     ОДИНИЦІ. У базі spend_cap і amount_spent — у ЦІЛІЙ ВАЛЮТІ (fb-sync
     ділить відповідь Graph на сто). Функція віддає мінорні одиниці —
     ділимо на сто на поверненні. На запис Facebook бере лише цілу
     валюту, тому дробове число округлюємо й кажемо про це у вікні. */
  const cur = c.fb.currency || '';
  const cap = Number(c.fb.spend_cap) || 0;        // валюта, не центи
  const spent = Number(c.fb.amount_spent) || 0;   // так само
  const m = v => cabMoneyCur(v, cur);
  const mc = v => (typeof cabMoneyCents === 'function' ? cabMoneyCents(v, cur) : cabMoneyCur(v, cur));

  const raw = await ask({ title: 'Spending limit · ' + id, ok: 'Next',
    body: (cap ? 'Now ' + m(cap) + ', spent against it ' + mc(spent) + '.'
               : 'No limit on this cabinet right now.')
        + '\n\nType how much the cabinet may spend from now. The spent counter is reset to '
        + 'zero, so it spends this much and stops.'
        + '\n\nFacebook allows 10 limit changes per cabinet per day.',
    input: { value: '', placeholder: '5' } });
  if (raw === false) return;

  const typed = Number(String(raw).replace(',', '.').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(typed) || typed <= 0) {
    toast('Not a limit: ' + raw, 'error');
    return;
  }
  const want = Math.max(1, Math.round(typed));     // Facebook бере лише цілу валюту

  const go = await ask({ title: 'Set the limit?', ok: 'Set', danger: true,
    body: id + '\n\nLimit: ' + (cap ? m(cap) + ' (spent ' + mc(spent) + ')' : 'no limit')
        + '  →  ' + m(want) + ' from zero'
        + (Math.abs(want - typed) >= 0.005
            ? '\nFacebook takes whole ' + (cur || 'units') + ' only: ' + m(want) + '.' : '')
        + '\n\nThe cabinet spends ' + m(want) + ' more and stops. Facebook’s spent counter for '
        + 'this cabinet goes back to zero.'
        + (cap ? '' : '\n\nThis cabinet has no limit now. Setting one is possible; '
                      + 'removing it again is not — that was never tested.') });
  if (!go) return;

  const step = toastStep();
  step.say('Asking Facebook…');
  try {
    const { data: s } = await sb.auth.getSession();
    const jwt = s && s.session && s.session.access_token;
    const res = await fetch(SUPABASE_URL + '/functions/v1/fb-limit', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + jwt, apikey: SUPABASE_KEY,
                 'content-type': 'application/json' },
      body: JSON.stringify({ account_id: String(id), set_major: want,
                             allow_new_cap: !cap, reset: true })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 404
      ? 'Function fb-limit is not deployed yet: supabase functions deploy fb-limit'
      : (j.error || 'HTTP ' + res.status));
    /* Стара функція слова reset не знає й поставила б стелю БЕЗ
       скидання. Вона ж і відмовить, якщо стеля нижча за витрачене, —
       але сказати, що сталось, мусимо ми: відповідь без reset означає,
       що лічильник не чіпали. */
    if (j.reset !== true)
      toast('The limit is set, but this server function is old and did not reset the spent '
        + 'counter — deploy fb-limit.', 'warn', 12000);

    /* Показуємо те, що Facebook ВІДДАВ, а не те, що ми просили: вони
       збігаються майже завжди, і саме тому розбіжність варто бачити. */
    /* cap_after і spent_after_reset приходять такими, як їх віддав
       Graph — у мінорних одиницях. Ділимо: у базі й на екрані валюта. */
    const back = Number(j.cap_after);
    c.fb.spend_cap = Number.isFinite(back) ? back / 100 : want;
    const left = Number(j.spent_after_reset);
    if (j.reset === true && Number.isFinite(left)) c.fb.amount_spent = left / 100;
    step.done('Limit is now ' + m(c.fb.spend_cap) + ', spent against it '
      + mc(Number(c.fb.amount_spent) || 0)
      + (j.fixed ? ' · units corrected on the second try' : ''), 'ok');
    if (j.warning) toast(String(j.warning), 'warn', 12000);
    cabRender();
    if (typeof cabDetail === 'function') cabDetail(c);

    /* ПЕРЕЧИТУЄМО КАБІНЕТ САМІ, а не просимо натиснути Sync: поруч зі
       стелею стоїть залишок, і без прогону картка показувала б нову
       стелю зі старим залишком. Прогін тихий і лише по цьому кабінету —
       помилка в ньому не скасовує того, що стеля вже змінена. */
    if (typeof cabSyncOne === 'function') {
      try { await cabSyncOne(String(id)); } catch (_e) {}
    }
  } catch (e) {
    step.done(String(e.message || e), 'error');
  }
};

/* ═══════════ ЛІМІТ ЗА РОЗКЛАДОМ ═══════════

   «штука, яка міняє саме ліміт, щоб можна було виставляти, в котрій
   годині це міняти … прям там, де руками міняємо, додати кнопку».

   Кнопка ⏰ поруч з олівцем: сума → час → підтвердження → запис у
   fb_limit_plan. Виконує розклад (fb-limit, той самий код, що й
   олівець) і пише результат у Telegram. Час — за годинником цього
   браузера. Таблиці може ще не бути: тоді кнопка каже, що виконати. */
let cabPlans = [], cabPlansErr = '';
const CAB_PLAN_DAY_MAX = 10;   // Facebook: 10 змін стелі на кабінет за добу

async function cabPlansLoad() {
  try {
    const { data, error } = await sb.from('fb_limit_plan')
      .select('id,account_id,set_major,run_at,status').eq('status', 'pending')
      .order('run_at', { ascending: true });
    if (error) throw new Error(error.message);
    cabPlans = data || []; cabPlansErr = '';
  } catch (e) {
    cabPlans = [];
    cabPlansErr = /fb_limit_plan|does not exist|schema cache/i.test(e.message || '')
      ? 'not-set-up' : (e.message || 'error');
  }
}

const cabPlansFor = c => (cabPlans || []).filter(p =>
  String(p.account_id).replace(/\D/g, '') === String(c.id).replace(/\D/g, ''));

function cabPlanWhen(iso) {
  const d = new Date(iso);
  const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? t
    : d.toLocaleDateString([], { day: '2-digit', month: '2-digit' }) + ' ' + t;
}

/* «19:00» — сьогодні, а якщо вже минуло — завтра; «09.11 19:00» —
   того дня. Інше — не час, а помилка, і ми так і кажемо. */
function cabPlanParse(s) {
  const t = String(s || '').trim();
  let m = /^(\d{1,2})[:.](\d{2})$/.exec(t);
  const now = new Date();
  if (m) {
    const d = new Date(now); d.setHours(+m[1], +m[2], 0, 0);
    if (+m[1] > 23 || +m[2] > 59) return null;
    if (d <= now) d.setDate(d.getDate() + 1);
    return d;
  }
  m = /^(\d{1,2})\.(\d{1,2})\s+(\d{1,2})[:.](\d{2})$/.exec(t);
  if (m) {
    const d = new Date(now.getFullYear(), +m[2] - 1, +m[1], +m[3], +m[4], 0, 0);
    if (isNaN(d) || d.getMonth() !== +m[2] - 1 || +m[3] > 23 || +m[4] > 59) return null;
    return d;
  }
  return null;
}

window.cabLimitPlan = async function (enc) {
  const id = decodeURIComponent(enc || '');
  const c = cabAll.find(x => String(x.id) === String(id));
  if (!c || !c.fb) return;
  if (cabPlansErr === 'not-set-up') {
    toast('Scheduling is not set up yet — run FB_LIMIT_PLAN.sql in Supabase.', 'warn', 9000);
    return;
  }
  const cur = c.fb.currency || '';
  const cap = Number(c.fb.spend_cap) || 0;
  const spent = Number(c.fb.amount_spent) || 0;
  const m = v => cabMoneyCur(v, cur);
  const mine = cabPlansFor(c);

  const raw = await ask({ title: 'Schedule a limit · ' + id, ok: 'Next',
    body: (cap ? 'Now ' + m(cap) + ', already spent ' + m(spent) + '.' : 'No limit on this cabinet right now.')
      + (mine.length ? '\n\nAlready scheduled: ' + mine.map(p => cabPlanWhen(p.run_at) + ' → '
          + m(Number(p.set_major))).join(', ') : '')
      + '\n\nThe limit to set:',
    input: { value: cap ? String(cap) : '', placeholder: '1000' } });
  if (raw === false) return;
  const want = Number(String(raw).replace(',', '.').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(want) || want <= 0) { toast('Not a limit: ' + raw, 'error'); return; }

  const next = new Date(Date.now() + 60 * 60000);
  const hint = String(next.getHours()).padStart(2, '0') + ':00';
  const rawT = await ask({ title: 'When? · ' + id, ok: 'Next',
    body: 'Your time, as on this computer.\n\n“19:00” — today (tomorrow if it has passed)\n'
      + '“09.11 19:00” — that day',
    input: { value: hint, placeholder: '19:00' } });
  if (rawT === false) return;
  const at = cabPlanParse(rawT);
  if (!at) { toast('Not a time: ' + rawT + ' — use 19:00 or 09.11 19:00', 'error', 7000); return; }
  if (at <= new Date()) { toast('That time has already passed', 'error'); return; }

  /* Межу витраченого кажемо зараз, а не о 19:00 листом про невдачу.
     До того часу витрачене ще зросте — тому це лише перша перевірка;
     остаточну зробить функція в момент зміни. */
  if (want <= spent) {
    toast('A limit of ' + m(want) + ' is already at or below the ' + m(spent)
      + ' spent — the cabinet would stop.', 'error', 9000);
    return;
  }
  const sameDay = mine.filter(p => new Date(p.run_at).toDateString() === at.toDateString()).length;
  if (sameDay >= CAB_PLAN_DAY_MAX) {
    toast('Already ' + sameDay + ' changes scheduled for that day — Facebook allows '
      + CAB_PLAN_DAY_MAX + ' per cabinet per day.', 'error', 9000);
    return;
  }

  const go = await ask({ title: 'Schedule this change?', ok: 'Schedule', danger: want > cap,
    body: id + '\n\n' + cabPlanWhen(at.toISOString()) + ':  ' + (cap ? m(cap) : 'no limit') + '  →  ' + m(want)
      + '\n\nYou get a Telegram message when it is done, or if it fails.'
      + (!cap ? '\n\nThis cabinet has no limit now. Setting one is possible; removing it again is not.' : '') });
  if (!go) return;

  const { error } = await sb.from('fb_limit_plan').insert({
    account_id: String(id).replace(/^act_/, ''), team_name: currentTeam,
    set_major: want, allow_new: !cap, run_at: at.toISOString()
  });
  if (error) { toast('Could not schedule: ' + error.message, 'error', 9000); return; }
  toast('Scheduled: ' + cabPlanWhen(at.toISOString()) + ' → ' + m(want), 'ok');
  await cabPlansLoad();
  cabRender();
  if (typeof cabDetail === 'function') cabDetail(c);
};

window.cabPlanDrop = async function (planId) {
  const p = (cabPlans || []).find(x => Number(x.id) === Number(planId));
  if (!p) return;
  const go = await ask({ title: 'Cancel this scheduled change?', ok: 'Cancel it', danger: true,
    body: p.account_id + '\n\n' + cabPlanWhen(p.run_at) + ' → ' + p.set_major });
  if (!go) return;
  const { error } = await sb.from('fb_limit_plan').update({ status: 'cancelled' })
    .eq('id', Number(planId)).eq('status', 'pending');
  if (error) { toast('Could not cancel: ' + error.message, 'error'); return; }
  await cabPlansLoad();
  cabRender();
  const c = cabAll.find(x => String(x.id).replace(/\D/g, '') === String(p.account_id).replace(/\D/g, ''));
  if (c && typeof cabDetail === 'function') cabDetail(c);
};

/* ═══════════ ДРАБИНКА ЛІМІТІВ ═══════════

   «Цікава ідея давай додамо». Кабінет дістає ліміт сходинками: відкрутив
   сходинку з ціною ліда чи інсталу не вищою за задану — дістає наступну;
   ціна не вклалась — лишається стояти.

   Сторінка лише кладе рядок у fb_limit_ladder і показує його стан. Самі
   сходинки видає fb-limit за розкладом (той самий код, що й олівець зі
   скиданням лічильника), а про кожну пише в Telegram. Таблиці може ще
   не бути — тоді кнопка каже, що виконати. */
let cabLadders = [], cabLaddersErr = '';
const CAB_LADDER_MAX = 8;      // Facebook: 10 змін ліміту на кабінет за добу

async function cabLaddersLoad() {
  try {
    const { data, error } = await sb.from('fb_limit_ladder')
      .select('id,account_id,step_major,steps_total,steps_done,max_cost,status,note')
      .eq('status', 'active');
    if (error) throw new Error(error.message);
    cabLadders = data || []; cabLaddersErr = '';
  } catch (e) {
    cabLadders = [];
    cabLaddersErr = /fb_limit_ladder|does not exist|schema cache/i.test(e.message || '')
      ? 'not-set-up' : (e.message || 'error');
  }
}

const cabLadderFor = c => (cabLadders || []).find(l =>
  String(l.account_id).replace(/\D/g, '') === String(c.id).replace(/\D/g, '')) || null;

window.cabLadderAdd = async function (enc) {
  const id = decodeURIComponent(enc || '');
  const c = cabAll.find(x => String(x.id) === String(id));
  if (!c || !c.fb) return;
  if (cabLaddersErr === 'not-set-up') {
    toast('The limit ladder is not set up yet — run FB_LIMIT_LADDER.sql in Supabase.', 'warn', 9000);
    return;
  }
  if (cabLadderFor(c)) {
    toast('This cabinet already has a ladder. Cancel it first.', 'warn', 6000);
    return;
  }
  const cur = c.fb.currency || '';
  const m = v => cabMoneyCur(v, cur);
  const v = await ask({ title: 'Limit ladder · ' + id, ok: 'Next',
    body: 'The cabinet gets its limit in steps. When a step is spent and a lead or install cost no more '
        + 'than your maximum, it gets the next step. Otherwise it stays at its limit.'
        + '\n\nEach step resets Facebook’s spent counter, like the pencil does.',
    fields: [
      { key: 'step', label: 'Each step, ' + (cur || 'amount'), type: 'number', need: true, placeholder: '10' },
      { key: 'steps', label: 'Steps', type: 'number', need: true, placeholder: '5', value: 5 },
      { key: 'cost', label: 'Max cost per lead / install', type: 'number', need: true, full: true,
        placeholder: '4', hint: 'Counted from Facebook: leads and app installs of this cabinet during the step.' }
    ] });
  if (!v) return;
  const num = x => Number(String(x == null ? '' : x).replace(',', '.').replace(/[^\d.]/g, ''));
  const step = Math.round(num(v.step)), steps = Math.round(num(v.steps)), cost = num(v.cost);
  if (!(step >= 1)) { toast('Each step must be at least 1.', 'error'); return; }
  if (!(steps >= 1 && steps <= CAB_LADDER_MAX)) {
    toast('Steps: from 1 to ' + CAB_LADDER_MAX + ' — Facebook allows 10 limit changes per cabinet per day.', 'error', 8000);
    return;
  }
  if (!(cost > 0)) { toast('Set the maximum cost per lead or install.', 'error'); return; }

  const go = await ask({ title: 'Start the ladder?', ok: 'Start', danger: true,
    body: id + '\n\n' + steps + ' step(s) of ' + m(step) + ' — up to ' + m(step * steps) + ' in total'
        + '\nNext step only if a lead or install cost ' + cabMoneyCents(cost, cur) + ' or less'
        + '\n\nThe first step starts within a minute: the spent counter is reset and the limit becomes '
        + m(step) + '. Changing the limit by hand stops the ladder.' });
  if (!go) return;

  const { error } = await sb.from('fb_limit_ladder').insert({
    team_name: currentTeam, account_id: String(id).replace(/\D/g, ''),
    step_major: step, steps_total: steps, max_cost: cost
  });
  if (error) {
    toast(/fb_limit_ladder_one_active|duplicate/i.test(error.message)
      ? 'This cabinet already has a ladder.' : 'Could not start: ' + error.message, 'error', 9000);
    return;
  }
  toast('Ladder started: ' + steps + ' × ' + m(step) + '. The first step comes within a minute.', 'ok', 6000);
  await cabLaddersLoad();
  cabRender();
  if (typeof cabDetail === 'function') cabDetail(c);
};

window.cabLadderDrop = async function (ladderId) {
  const l = (cabLadders || []).find(x => Number(x.id) === Number(ladderId));
  if (!l) return;
  const go = await ask({ title: 'Stop this ladder?', ok: 'Stop it', danger: true,
    body: l.account_id + '\n\nStep ' + l.steps_done + ' of ' + l.steps_total
        + '. The cabinet keeps the limit it has now; no further steps are given.' });
  if (!go) return;
  const { error } = await sb.from('fb_limit_ladder').update({ status: 'cancelled' })
    .eq('id', Number(ladderId)).eq('status', 'active');
  if (error) { toast('Could not stop: ' + error.message, 'error'); return; }
  await cabLaddersLoad();
  cabRender();
  const c = cabAll.find(x => String(x.id).replace(/\D/g, '') === String(l.account_id).replace(/\D/g, ''));
  if (c && typeof cabDetail === 'function') cabDetail(c);
};

/* ═══════════ ПАЧКОЮ: АРХІВ І ПОВЕРНЕННЯ З НЬОГО ═══════════

   Галочка в рядку, смуга дії над таблицею — і одне підтвердження на
   всю пачку. Двадцять підтверджень поспіль перестають читати вже на
   другому, тож питаємо раз і називаємо число.

   Дві дії, а не одна: з архіву теж виходять не по одному. Яка з них
   показана, вирішує сам вибір — кнопка для нуля рядків гірша за
   кнопку, якої немає. */

window.cabMarkAt = function (ev, idEnc) {
  /* Клік по рядку розкриває дерево кампаній, і без цього кожна
     галочка відкривала б його заодно. */
  if (ev) ev.stopPropagation();
  const id = decodeURIComponent(idEnc || '');
  if (!id) return;
  const on = !cabMark.has(id);
  if (on) cabMark.add(id); else cabMark.delete(id);
  /* «Коли виділяю кабінет і відкриті кампанії чи оголошення — хай
     виділяються всі, щоб не по одному». Рядки дерева цього кабінета —
     ті, що стоять у таблиці одразу під ним, до наступного кабінета. */
  if (ev && ev.target && typeof cdMarked !== 'undefined') {
    let tr = ev.target.closest('tr.cab-tr');
    const ids = [];
    for (tr = tr && tr.nextElementSibling; tr && !tr.classList.contains('cab-tr'); tr = tr.nextElementSibling) {
      const b = tr.querySelector('input.cd-mk[onchange*="cdMark("]');
      const m = b && String(b.getAttribute('onchange') || '').match(/cdMark\('([^']+)'/);
      if (m) ids.push(m[1]);
    }
    ids.forEach(x => { if (on) cdMarked.add(x); else cdMarked.delete(x); });
  }
  cabRender();
  if (typeof cdMarkFloat === 'function') cdMarkFloat();
};

/* Галочка в шапці: тисне рівно те, що намальовано. Другий клік по
   повному зрізу знімає — те саме місце, та сама дія назад. */
window.cabMarkAll = function (ev) {
  if (ev) ev.stopPropagation();
  const ids = (cabShown || []).map(c => String(c.id));
  if (!ids.length) return;
  const on = ids.every(id => cabMark.has(id));
  ids.forEach(id => { if (on) cabMark.delete(id); else cabMark.add(id); });
  cabRender();
};

window.cabMarkClear = function () { cabMark.clear(); cabRender(); };

/* Смуга дії. Зʼявляється лише коли щось вибрано: постійна смуга з
   нулем вибраних забирає висоту й нічого не каже. */
/* Док для плаваючих смуг вибору — один на кабінети й на кампанії. */
function mkDock() {
  let d = document.getElementById('mk-dock');
  if (!d) { d = document.createElement('div'); d.id = 'mk-dock'; document.body.appendChild(d); }
  return d;
}

/* Смуга тепер ВНИЗУ ЕКРАНА, як у кампаній: «щоб 1 picked був так само
   внизу». Над таблицею її не було видно, щойно вибирали щось нижче. */
function cabBulkPaint() {
  const old = document.getElementById('cab-bulk');
  if (old) old.innerHTML = '';
  let box = document.getElementById('cab-mkfloat');
  const picked = cabAll.filter(c => cabMarked(c.id));
  if (!box) {
    if (!picked.length) return;
    box = document.createElement('div');
    box.id = 'cab-mkfloat'; box.className = 'mk-float';
    mkDock().appendChild(box);
  }
  if (!picked.length) { box.classList.remove('is-on'); box.innerHTML = ''; return; }
  requestAnimationFrame(() => { if (cabAll.some(c => cabMarked(c.id))) box.classList.add('is-on'); });

  const arch = picked.filter(c => c.state === 'archived');
  const live = picked.filter(c => c.state !== 'archived');
  /* ВИБРАНЕ ПОЗА ФІЛЬТРОМ — ВГОЛОС. Вибір переживає зміну фільтра, і
     це правильно: інакше він тихо губився б посеред роботи. Але тоді
     число в смузі буває більшим за те, що видно на екрані, — і
     сказати про це мусимо ДО дії, а не після. */
  const seen = new Set((cabShown || []).map(c => String(c.id)));
  const away = picked.filter(c => !seen.has(String(c.id))).length;

  box.innerHTML = `<div class="cd-mkbar">
    <span class="cd-mkn">${picked.length} picked</span>
    ${away ? `<span class="cab-mkaway"
      title="They stay picked and the action takes them too — clear the search or the status filter to see them">
      ${away} not shown here</span>` : ''}
    ${live.length ? `<button type="button" class="cd-tab" onclick="cabBulkArch('archive')"
      title="Move them out of the list — spend history and notes stay">↴ Archive ${live.length}</button>` : ''}
    ${arch.length ? `<button type="button" class="cd-tab" onclick="cabBulkArch('active')"
      title="Back into the list with the state Facebook reports for them">↱ Out of archive ${arch.length}</button>` : ''}
    <button type="button" class="cd-tab" onclick="cabMarkClear()">Clear</button>
  </div>`;
}

/* Засувка без рядка. Архів тримається двома речами — статусом у
   твоєму рядку й засувкою в памʼяті браузера, — і рядок могли вже
   видалити. Тоді знімати нічого, крім засувки. */
function cabArchForget(c) {
  cabArchKeys(c.id).forEach(k => cabArch.delete(k));
  if (c.fb) cabArchKeys(c.fb.account_id).forEach(k => cabArch.delete(k));
  cabArchSave();
}

/* Сам прогін. Один на обидві дії й на «прибрати всі без токена»:
   тримати три копії циклу з прогресом і підрахунком невдач означало б
   три різні поведінки на помилці.

   Невдача не спиняє решту: у пачці на сорок рядків зупинка на
   третьому — найгірше з можливого. Але й не зникає: число невдалих
   стоїть у підсумку, а самі вони лишаються вибраними. */
async function cabArchRun(list, to) {
  const step = toastStep();
  const word = to === 'archive' ? 'Archiving' : 'Returning';
  const past = to === 'archive' ? 'Archived' : 'Returned';
  let done = 0, failed = 0;
  for (let i = 0; i < list.length; i++) {
    step.say(word + ' ' + (i + 1) + ' of ' + list.length + '\u2026');
    const c = list[i];
    try {
      const enc = encodeURIComponent(String(c.id));
      let why = '';
      if (c.row && c.row.id) why = await cabSetStatus(c.row.id, to, { quiet: true });
      /* Архіву треба десь лежати: у кабінета, якого ще немає у твоєму
         списку, немає ні рядка, ні місця під статус. Заводить рядок і
         ставить архів cabArchiveNew. */
      else if (to === 'archive') await cabArchiveNew(enc);
      else cabArchForget(c);
      if (why) failed++;
      else { done++; cabMark.delete(String(c.id)); }
    } catch (_e) { failed++; }
  }
  step.done(failed
    ? past + ' ' + done + ', ' + failed + ' did not go \u2014 try those again'
    : past + ' ' + done, failed ? 'warn' : 'ok');
  cabRender();
}

window.cabBulkArch = async function (to) {
  const want = to === 'archive' ? 'archive' : 'active';
  const list = cabAll.filter(c => cabMarked(c.id)
    && (want === 'archive' ? c.state !== 'archived' : c.state === 'archived'));
  if (!list.length) return;

  const go = await ask(want === 'archive'
    ? { title: 'Archive ' + list.length + ' cabinet(s)?', ok: 'Archive',
        body: 'Archiving only moves them out of the way: spend history and your notes '
            + 'stay, and the Archived tile still holds them.\n\nThey leave every other '
            + 'tile, so the list stops showing them.' }
    : { title: 'Return ' + list.length + ' cabinet(s) from Archive?', ok: 'Return',
        body: 'Their status goes back to OK, so they show up in the list again with '
            + 'whatever state Facebook reports for them.' });
  if (!go) return;

  await cabArchRun(list, want);
};

/* ПРИБРАТИ ВСІ БЕЗ ТОКЕНА — ОДНІЄЮ ДІЄЮ.

   «No token» означає, що жоден токен цього кабінета вже не бачить:
   числа в рядку заморожені, зробити з ним нічого не можна, а місце в
   таблиці він займає нарівні з робочими. Таких назбирується
   десятками.

   Кнопка стоїть у самій плитці «No token», поруч із їх числом: саме
   дивлячись на це число й виникає бажання їх прибрати. Вибирати їх
   галочками при цьому не треба — плитка вже знає, котрі вони. */
window.cabArchiveNoToken = async function () {
  const list = cabAll.filter(c => c.state === 'notoken');
  if (!list.length) return;

  const go = await ask({ title: 'Archive ' + list.length + ' cabinet(s) without a token?',
    ok: 'Archive',
    body: 'No token sees them any more, so their numbers are frozen and nothing can be '
        + 'done with them from here.\n\nArchiving only moves them out of the way: spend '
        + 'history and your notes stay, and the Archived tile still holds them.' });
  if (!go) return;

  await cabArchRun(list, 'archive');
};
