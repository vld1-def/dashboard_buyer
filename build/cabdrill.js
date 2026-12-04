<script>
/* ══════════════════════════════════════════════════════════════════
   ЩО ВСЕРЕДИНІ КАБІНЕТА — дерево кампанія → адсет → оголошення

   Досі сторінка кабінетів відповідала на питання «чи крутить» і
   «скільки всього». На питання «а що саме з'їдає гроші» відповіді не
   було ніде: числа по кожному оголошенню вже лежали в базі (їх складає
   fb-sync для правил), але подивитись на них можна було тільки запитом
   у Supabase.

   Тому цей блок і читає той самий знімок, яким користуються правила.
   Одні й ті самі числа в обох місцях — інакше «правило вимкнуло, а я
   тут бачив інше» стало б питанням без відповіді.

   ДЕРЕВО, А НЕ ТРИ ОКРЕМІ ВКЛАДКИ. Кампанія, під нею адсети, під ними
   оголошення — так, як у репорт-білдері. Вкладки змушували тримати в
   голові, до чого належить рядок; дерево показує це саме.

   ЛІД — ЦЕ ПОДІЯ ПІКСЕЛЯ, і більше нічого. Довго тут був список із
   галочками, і кожна галочка додавала свою подію: лід-форми, інстали
   застосунку, згруповані ліди. Виходило число, яке не сходилось ні з
   чим — ні з Ads Manager, ні з очікуванням, — а знайти, яка саме
   галочка його роздула, можна було лише перебором.

   Тепер одна подія, та сама на екрані й у правилах (fb-rules тримає
   таку саму константу). Налаштування немає навмисно: вибір, який
   мовчки міняє число в десяти місцях, коштує дорожче за гнучкість,
   якою користуються раз на рік.
   ══════════════════════════════════════════════════════════════════ */

/* Усі імена, якими Facebook зве ОДИН І ТОЙ САМИЙ лід.

   Тут був лише offsite_conversion.fb_pixel_lead — і це була моя
   помилка. Боявся потрійного рахунку, а він і так неможливий:
   cdLeadCount зводить усі три імені до базової події й бере ОДНЕ
   значення (див. cdLeadBase нижче). Звуження нічого не лікувало, зате
   обнуляло колонку всім, у кого лід приїжджає під іншим іменем — а
   приїжджає він під тим, яке обере Facebook, і вибір цей не наш.

   mobile_app_install сюди НЕ повертаємо: інстал застосунку — інша
   подія, і скласти її з лідом означало б отримати число, яке ні про
   що. Кому потрібні інстали — це окрема колонка, а не домішка. */
const CD_LEAD_DEFAULT = ['lead', 'onsite_conversion.lead_grouped',
                         'offsite_conversion.fb_pixel_lead'];

/* ОДНУ Й ТУ САМУ ПОДІЮ FACEBOOK ВІДДАЄ КІЛЬКОМА ІМЕНАМИ ОДРАЗУ.

   Три ліди приїжджають так:
     lead                              3
     onsite_conversion.lead_grouped    3
     offsite_conversion.fb_pixel_lead  3
   — це не дев'ять лідів, а ті самі три, порахованих трьома способами.
   Поки ми просто складали все, що відмічене галочкою, стовпчик Lead
   показував утричі більше, а ціна ліда — утричі менше. Реєстрації цієї
   вади не мали, бо там cdPick бере ОДНЕ значення; сюди те саме не
   поширили, і саме тому клацання сходилось, а ліди — ні.

   Складати все одно треба: 'lead' і 'mobile_app_install' — це різні
   події, і людина може хотіти обидві. Тому зводимо тип до БАЗОВОЇ
   події, беремо по одному значенню на подію й лише тоді складаємо
   різні події.

   Яке саме значення на подію: якщо в списку є сама базова назва
   ('lead'), беремо її — у Facebook це загальне число, що вже містить
   і піксельні, і лід-форми. Якщо її не відмітили, а відмітили окремі
   джерела — складаємо їх: людина попросила саме ці джерела. */
const cdLeadBase = (t) => String(t || '')
  .replace(/^offsite_conversion\.fb_pixel_/, '')
  .replace(/^onsite_conversion\./, '')
  .replace(/^offsite_conversion\./, '')
  .replace(/_grouped$/, '');

/* ЩО САМЕ ПОРАХУВАЛИ. Число без розкладу не перевірити: коли на екрані
   на один лід більше, ніж в Ads Manager, питання завжди одне — який
   рядок зайвий. Тому тримаємо поруч із числом усі відмічені події з
   їхніми значеннями й позначкою, чи потрапили вони в суму. */
function cdLeadWhy(actions, want) {
  if (!Array.isArray(actions)) return [];
  const rows = [];
  const by = new Map();
  actions.forEach(x => {
    const t = String(x.action_type || '');
    if (!want.includes(t)) return;
    const b = cdLeadBase(t);
    if (!by.has(b)) by.set(b, []);
    by.get(b).push({ t, v: Number(x.value) || 0 });
  });
  by.forEach((list, b) => {
    const total = list.find(x => x.t === b);
    list.forEach(x => rows.push({ t: x.t, v: x.v, used: !total || x.t === b }));
  });
  return rows;
}

function cdLeadCount(actions, want) {
  if (!Array.isArray(actions)) return 0;
  const by = new Map();                     // базова подія → [{ type, value }]
  actions.forEach(x => {
    const t = String(x.action_type || '');
    if (!want.includes(t)) return;
    const b = cdLeadBase(t);
    if (!by.has(b)) by.set(b, []);
    by.get(b).push({ t, v: Number(x.value) || 0 });
  });
  let n = 0;
  by.forEach((list, b) => {
    const total = list.find(x => x.t === b);
    n += total ? total.v : list.reduce((a, x) => a + x.v, 0);
  });
  return n;
}

/* РЕЗУЛЬТАТ — це не «якась подія», а та сама, на яку оптимізується
   адсет. Facebook показує в Ads Manager саме її, тож і ми беремо ціль
   адсета (optimization_goal), а для конверсій — подію пікселя
   (promoted_object.custom_event_type). Обидва поля приїжджають тим
   самим підзапитом fb-sync, окремих звернень це не коштує.

   Без цього стовпчик «Result» довелось би вгадувати — і на кабінеті з
   реєстраціями він показував би ліди, тобто просто брехав. */
const CD_GOAL = {
  LEAD_GENERATION: 'lead', QUALITY_LEAD: 'lead',
  LINK_CLICKS: 'link_click', LANDING_PAGE_VIEWS: 'landing_page_view',
  APP_INSTALLS: 'mobile_app_install',
  APP_INSTALLS_AND_OFFSITE_CONVERSIONS: 'mobile_app_install',
  THRUPLAY: 'video_view', TWO_SECOND_CONTINUOUS_VIDEO_VIEWS: 'video_view',
  POST_ENGAGEMENT: 'post_engagement', PAGE_LIKES: 'like',
  EVENT_RESPONSES: 'rsvp', VALUE: 'purchase',
  CONVERSATIONS: 'messaging_conversation_started_7d',
  REPLIES: 'messaging_conversation_started_7d',
  IMPRESSIONS: 'impressions',
  /* REACH — ОКРЕМО, і не 'impressions'. У Ads Manager під ціллю Reach
     стоїть охоплення: скільки РІЗНИХ людей побачили. Покази — скільки
     разів показали, і на тій самій кампанії це число більше, часом
     утричі. Підставляти одне замість іншого означало б показувати
     чуже число під правильним підписом.

     Самого охоплення синхронізація поки не привозить (у запиті
     insights його немає), тож показуємо покази — але підписуємо чесно,
     що це не те, що рахує Facebook. Краще видима розбіжність, ніж
     тиха. */
  REACH: 'reach_as_impressions'
  /* OFFSITE_CONVERSIONS тут навмисно немає: за неї відповідає подія
     пікселя нижче — саме вона й відрізняє реєстрацію від покупки. */
};
const CD_EVENT = {
  LEAD: 'lead', COMPLETE_REGISTRATION: 'complete_registration',
  PURCHASE: 'purchase', ADD_TO_CART: 'add_to_cart',
  INITIATED_CHECKOUT: 'initiate_checkout', ADD_PAYMENT_INFO: 'add_payment_info',
  SUBSCRIBE: 'subscribe', START_TRIAL: 'start_trial', DONATE: 'donate',
  CONTENT_VIEW: 'view_content', SEARCH: 'search', CONTACT: 'contact',
  SUBMIT_APPLICATION: 'submit_application', SCHEDULE: 'schedule'
};
const CD_REG = 'complete_registration';

/* ІНСТАЛИ АПКИ — ОКРЕМИМ СТОВПЧИКОМ, І ТІЛЬКИ КОЛИ ВОНИ Є.

   Досі інстали бачив лише той адсет, який на них і оптимізується: вони
   падали в «Result» разом з усім іншим. Але кабінет з апкою майже
   завжди змішаний — частина адсетів на інстали, частина на події
   всередині, — і в такому дереві «Result» складає різні одиниці, а
   інсталів як окремого числа не видно ніде.

   Стовпчик ставимо САМ, коли в дереві є хоч один інстал: порожня
   колонка на кожному PWA-кабінеті — це шум, а відсутня на APP-кабінеті
   — та сама вада, що й була. */
const CD_INST = 'mobile_app_install';
/* ПОКУПКА. Те, заради чого все й крутиться: Facebook зве її purchase,
   і вона приходить у тих самих actions, що ліди й реєстрації. Доти її
   рахували тільки тоді, коли на неї оптимізується адсет (вона падала в
   «результат»), — тож кабінет, де частина адсетів на лід, а частина на
   покупку, свого числа покупок не мав ніде. */
const CD_BUY = 'purchase';

/* Чи є в знімку інстали — питають уже в cdHasInstalls, і прямо в
   сирих рядків: відповідь потрібна ДО того, як складено дерево. */

/* Як називати одиницю результату в комірці. Коротко: місця там на
   одне слово, а довге зіпхне число за край. */
const CD_UNIT = {
  lead: 'leads', complete_registration: 'regs', purchase: 'purchases',
  link_click: 'clicks',
  /* Не «LPV»: три великі літери на телефоні читаються як завгодно, і
     одного разу прочитались як «ipv». Довше, зате однозначно. */
  landing_page_view: 'LP views', impressions: 'impr.',
  mobile_app_install: 'installs', video_view: 'views',
  post_engagement: 'engage', like: 'likes', rsvp: 'RSVP',
  add_to_cart: 'carts', initiate_checkout: 'checkouts',
  add_payment_info: 'pay info', subscribe: 'subs', start_trial: 'trials',
  donate: 'donations', view_content: 'views', search: 'searches',
  contact: 'contacts', submit_application: 'applications',
  schedule: 'bookings',
  'messaging_conversation_started_7d': 'chats',
  // Підпис навмисно незручний: він має впадати в око, поки охоплення
  // не привозиться по-справжньому.
  reach_as_impressions: 'impr. (not reach)'
};
const cdUnitWord = (u) => CD_UNIT[u] || String(u || '').replace(/_/g, ' ');

/* СТАН ОГОЛОШЕННЯ. У знімку лежить те, що ввімкнене, — а ввімкнене не
   означає «крутиться»: реджект теж ввімкнений, просто Facebook його не
   показує. Без цього стовпчика такий рядок виглядав як звичайний із
   нульовим спендом, тобто як «погано працює», а не «не працює зовсім».

   Порядок у списку — від найгіршого: саме він вирішує, що показати на
   кампанії, коли всередині різне. */
const CD_STATE = [
  { k: 'DISAPPROVED',          s: 'bad',  t: 'Rejected',
    why: 'Facebook rejected it — switched on, showing nothing' },
  { k: 'WITH_ISSUES',          s: 'bad',  t: 'Issues',
    why: 'Facebook has a problem with it — switched on, showing nothing' },
  { k: 'PENDING_BILLING_INFO', s: 'bad',  t: 'No billing',
    why: 'No valid payment method on the cabinet' },
  { k: 'PENDING_REVIEW',       s: 'wait', t: 'In review',
    why: 'Waiting for Facebook review' },
  { k: 'IN_PROCESS',           s: 'wait', t: 'Processing',
    why: 'Facebook is still processing it' },
  { k: 'PREAPPROVED',          s: 'wait', t: 'Pre-approved',
    why: 'Running while review finishes' },
  /* У Facebook такого effective_status немає: запланований адсет каже
     ACTIVE. Ads Manager пише «Scheduled», бо дата старту ще попереду, —
     і ми рахуємо так само (cdStartsLater). */
  { k: 'SCHEDULED',            s: 'wait', t: 'Scheduled',
    why: 'Switched on, waiting for its ad set start date' },
  /* Вимкнене — не біда, а рішення. Тому окремий колір, не червоний і
     не жовтий: це не те, що треба лагодити, а те, що треба бачити.
     CAMPAIGN_PAUSED і ADSET_PAUSED кажуть, що вимкнули НЕ це, а щось
     над ним, — і без цієї різниці людина шукала б вимикач не там. */
  { k: 'PAUSED',               s: 'off',  t: 'Off',
    why: 'Switched off — the switch on this row is the one that did it' },
  { k: 'CAMPAIGN_PAUSED',      s: 'off',  t: 'Campaign off',
    why: 'Its campaign is switched off — the switch is one level up' },
  { k: 'ADSET_PAUSED',         s: 'off',  t: 'Ad set off',
    why: 'Its ad set is switched off — the switch is one level up' },
  { k: 'ARCHIVED',             s: 'off',  t: 'Archived',
    why: 'Archived in Facebook' },
  /* «Active» — як у Facebook. Доти тут стояло «On», щоб не плутати
     стан із перемикачем; плутати більше нема з чим: перемикач виїхав
     у власний стовпчик і стоїть окремо від слова. А в Ads Manager цей
     стан називається Active, і два різні слова на один стан — зайвий
     переклад у голові. */
  { k: 'ACTIVE',               s: 'ok',   t: 'Active',
    why: 'Switched on and running' }
];
const cdState = (k) => CD_STATE.find(x => x.k === String(k || '').toUpperCase());

/* УВІМКНЕНИЙ — ЦЕ ПРО ВЛАСНИЙ ВИМИКАЧ, а не про те, чи щось показують.
   Різниця тут не теоретична: у реджекта вимикач увімкнений, просто
   Facebook його не показує; в оголошення під вимкненою кампанією
   вимикач теж увімкнений — вимкнули не його.

   Тому вимкненими вважаємо рівно два стани: PAUSED (вимкнули саме це)
   та ARCHIVED. CAMPAIGN_PAUSED і ADSET_PAUSED — ні: вимикач цієї
   сутності стоїть в «увімкнено», і натиснути його ще раз означало б
   нічого не зробити. Саме так показує й Facebook. */
const CD_OFF = ['PAUSED', 'ARCHIVED', 'DELETED'];
const cdIsOn = (k) => !CD_OFF.includes(String(k || '').toUpperCase());

/* А ЦЕ ІНШЕ ПИТАННЯ, і плутати їх не можна.

   cdIsOn каже, чи ввімкнений вимикач САМОГО рядка — і читає для цього
   status, справжнє положення вимикача. cdLive каже, чи щось узагалі
   крутиться, і читає effective_status.

   Довго перемикач вгадував своє положення з effective_status, бо
   status ми просто не питали. На реджектах здогадка виявилась хибною:
   вимкнене оголошення показувалось як ввімкнене. Тепер обидва поля
   приїжджають із Facebook, і вгадувати нема чого.

   «ТІЛЬКИ АКТИВНІ» — ЦЕ АКТИВНІ, А НЕ ВВІМКНЕНІ.

   Спершу цей фільтр ховав лише вимкнене, а реджекти лишав — навмисно:
   гроші на них виділені, і саме їх треба побачити. На живому кабінеті
   вийшло навпаки. Увімкнених із реджектом бувають десятки, вони
   забивають список, і серед них не видно тих кількох, що справді
   крутяться, — тобто фільтр не відповідав на єдине питання, заради
   якого його вмикають.

   Реджекти при цьому нікуди не зникають із очей: є стовпчик Status, є
   «N not running» у шапці, і є рядок про те, скільки саме сховано і на
   яку суму (cdHidden нижче). Сховане, про яке сказано числом, — не те
   саме, що сховане молча.

   Список БІЛИЙ, а не чорний, і це важливіше за самий зміст фільтра.
   Чорний означав би, що кожен новий стан Facebook за замовчуванням
   вважається живим, — а нові стани зʼявляються, і жоден із них ще не
   був живим: ні DISAPPROVED, ні WITH_ISSUES, ні PENDING_BILLING_INFO
   не крутяться, хоч вимикач у них і стоїть на «так». */
const CD_DELIVERS = ['ACTIVE'];
/* «оголошення й кампанії, що на review, теж підтягувати в Live» — вони
   увімкнені й от-от підуть: на перевірці (PENDING_REVIEW), ще
   обробляються (IN_PROCESS) або вже схвалені наперед (PREAPPROVED). */
const CD_LIVE_SHOW = CD_DELIVERS.concat(['PENDING_REVIEW', 'IN_PROCESS', 'PREAPPROVED']);
const cdLive = (k) => CD_LIVE_SHOW.includes(String(k || '').toUpperCase());

let cdAcc = '', cdRows = [];
/* Чому в дереві немає ока: '' — усе гаразд, 'sql' — немає колонки,
   'sync' — колонка є, але знімок старий. Мовчазна відсутність кнопки
   читається як «розробник її загубив», і саме так її й прочитали. */
let cdNoDom = '';
// Список подій-лідів більше не налаштовується — див. CD_LEAD_DEFAULT.
const cdLeads = CD_LEAD_DEFAULT;
let cdErr = '', cdBusy = false, cdSeen = 0, cdOpenIds = new Set();

/* ЩО ПОКАЗУВАТИ — ОДИН СПИСОК, А НЕ НАБІР ГАЛОЧОК.

   Була одна галочка «Only live». Тепер питань два — «що зараз
   крутиться» і «що взагалі коштувало грошей», — і вони різні:
   реджект, який устиг відкрутити зранку, живим не є, але саме він і
   цікавить, коли рахують, куди пішли гроші. Дві галочки поруч
   питали б, чи можна їх поєднати; список каже прямо, що вибір один.

     ''      усе
     live    тільки те, що Facebook доставляє зараз
     spend   тільки те, на чому є витрати

   Памʼятаємо між заходами: це не режим перегляду, а налаштування
   робочого місця — хто його вмикає, той майже завжди хоче його й
   завтра. Памʼять браузера може бути недоступна (інкогніто,
   заборонені дані сайту), тож читання й запис у try.

   Стару галочку читаємо теж: у кого вона стояла, той лишається на
   Live, а не отримує мовчки повний список. */
let cdFilt = (() => {
  try {
    const v = localStorage.getItem('cd_filter');
    if (v === 'live' || v === 'spend' || v === '') return v;
    return localStorage.getItem('cd_only_live') === '1' ? 'live' : '';
  } catch (e) { return ''; }
})();

/* МУЛЬТИВИБІР. Вимкнути пʼять оголошень п'ятьма кліками з п'ятьма
   підтвердженнями — це не робота, а покарання. Тому галочки на рядках
   і одна дія на всіх.

   Тримаємо саме id, а не посилання на вузли: дерево перебудовується
   при кожному перемальовуванні, і вузол, збережений у Set, наступної
   ж секунди стає чужим об'єктом. */
let cdMarked = new Set();

/* ГАЛОЧКА — МИТТЄВО. «коли вибираю кампанію, воно секунду думає, і
   тоді вже зверху 1 picked». Доти кожна галочка перемальовувала всю
   таблицю FB LIVE з усім деревом — на великому парку це й була та
   секунда. Тепер галочка міняє лише свій рядок і плаваючу смугу дії.
   Повна перемальовка лишається тільки там, де вибір справді міняє
   список: у режимі «лише оголошення» вибрана кампанія чи адсет звужує
   показане (cdScope). */
window.cdMark = function (id, on) {
  const before = cdFlat ? cdScopeWords() : '';
  if (on) cdMarked.add(String(id)); else cdMarked.delete(String(id));
  if (cdFlat && cdScopeWords() !== before) return cdPaint();
  const sel = 'input.cd-mk[onchange*="cdMark(\'' + String(id).replace(/["\\]/g, '') + '\'"]';
  document.querySelectorAll(sel).forEach(b => {
    b.checked = !!on;
    const tr = b.closest('tr');
    if (tr) tr.classList.toggle('is-mk', !!on);
  });
  cdMarkFloat();
};
window.cdMarkClear = function () {
  const scoped = cdFlat && cdScopeWords();
  cdMarked = new Set();
  if (scoped) return cdPaint();
  document.querySelectorAll('#cab-list tr.cd-r.is-mk').forEach(tr => {
    tr.classList.remove('is-mk');
    const b = tr.querySelector('input.cd-mk'); if (b) b.checked = false;
  });
  cdMarkFloat();
};

window.cdSetFilt = function (key) {
  cdFilt = (key === 'live' || key === 'spend') ? key : '';
  try { localStorage.setItem('cd_filter', cdFilt); } catch (e) {}
  /* Галочки з рядків, яких більше не видно, знімаємо. Інакше смуга
     каже «5 picked», на екрані їх два, а «Switch off» перемкне всі
     пʼять — дія над тим, чого людина зараз не бачить. Відколи фільтр
     ховає й реджекти, це перестало бути теорією: саме реджекти й
     відмічають, щоб вимкнути пачкою. */
  if (cdFilt && cdMarked.size) {
    const live = new Set(cdShown().map(r => String(r.ad_id)));
    /* Знімаємо лише з ОГОЛОШЕНЬ: вибраною буває й кампанія, а її id
       серед ad_id немає — вона нікуди не зникла. */
    cdRows.forEach(r => {
      const id = String(r.ad_id);
      if (!live.has(id)) cdMarked.delete(id);
    });
  }
  cdPaint();
};
/* Стара назва лишається: нею користуються стенди й стара розмітка,
   а робить вона те саме — вмикає й вимикає Live. */
window.cdSetOnly = function (v) { cdSetFilt(v ? 'live' : ''); };

/* Фільтруємо ВХІДНІ рядки, а не готові. Інакше кампанія показувала б
   суму, в якій половина рядків прихована, — тобто число, що не
   сходиться з тим, що під ним видно. */
function cdShown() {
  if (!cdFilt) return cdRows;
  /* Витрати питаємо в самого рядка: «коштувало грошей» — це факт
     знімка, і стан оголошення тут ні до чого. */
  if (cdFilt === 'spend') return cdRows.filter(r => (Number(r.spend) || 0) > 0);
  /* Рядок без стану лишаємо: ми не знаємо, що з ним, а мовчки ховати
     те, чого не знаєш, — найгірший з варіантів. */
  return cdRows.filter(r => {
    /* Власний вимикач перевіряємо ОКРЕМО, і після переходу на білий
       список він потрібен не менше: рядок без effective_status ми
       лишаємо видимим (див. нижче), і без цієї перевірки разом із ним
       лишилось би й вимкнене, про стан якого база просто не знає. */
    if (r.own_status && !cdIsOn(r.own_status)) return false;
    return !r.effective_status || cdLive(r.effective_status);
  });
}
// База старіша за сторінку: немає колонок зі станом кампанії й адсета.
let cdOld = '';

/* Саме по собі нутро не відкривається. Кабінет відкривають не тільки
   заради нього: частіше — щоб скачати експорт або дописати нотатку, а
   таблиця на пів екрана в такі хвилини просто заважає. Тому вибір
   кабінета більше нічого не вантажить — ні запиту, ні малювання, — а
   показує його кнопка в картці.

   ВІДКРИТО — ЦЕ ПРО КОНКРЕТНИЙ КАБІНЕТ, а не про сторінку взагалі. Тому
   ніякого окремого «хочу бачити» тут немає: відкритий кабінет і є
   cdAcc. Спершу цей прапорець був — мовляв, раз відкривши, людина
   дивитиметься так і наступний кабінет, — і вийшло найгірше: клік по
   кабінету то розгортав таблицю на пів екрана, то ні, залежно від
   невидимого стану. Правило мусить бути одне й просте: клік по
   кабінету НІКОЛИ не відкриває нутро, відкриває тільки кнопка, і
   тільки для того кабінета, на якому її натиснули. */

/* Дерево чи просто список оголошень. Дерево відповідає на «де саме
   гроші», список — на «яке оголошення найдорожче»; це різні питання, і
   вигравати має те, яке зараз. */
let cdFlat = false;
/* ═══════════ КАРТИНКА — З DRIVE, А НЕ З FACEBOOK ═══════════

   Facebook віддає те, що лежить у самому оголошенні, і це не завжди
   той файл, який заливали: дарк-пост, старий креатив, пост іншої
   Сторінки — і посилання в нього підписані, тобто живуть годинами.

   У Drive лежить ТВІЙ файл, під твоєю назвою, і він нікуди не
   дінеться. Те саме джерело, що й у превʼю Creative Analyzer — отже
   одна картинка на одну назву в усьому дашборді, а не дві різні.

   Скан папки спільний із холодним списком креативів (crDriveAllOnce):
   обхід із підпапками це десятки запитів, і робити їх двічі за одне
   відкриття сторінки не можна. */
let cdDrive = null;      // null — ще не шукали; [] — шукали, порожньо
let cdDriveErr = '';
let cdDriveBusy = false;
const cdPicBy = new Map();   // назва оголошення → файл або null

async function cdDriveLoad() {
  if (cdDrive !== null || cdDriveBusy) return;
  if (typeof crDriveAllOnce !== 'function') { cdDrive = []; return; }
  cdDriveBusy = true;
  try {
    cdDrive = await crDriveAllOnce();
    cdDriveErr = '';
  } catch (e) {
    cdDrive = [];
    cdDriveErr = String((e && e.message) || e || 'Drive error');
  }
  cdDriveBusy = false;
  cdPicBy.clear();
  if (cdAcc) cdPaint();
}

/* З назви оголошення — можливі назви креатива, від найдовшої до
   найкоротшої. Ріжемо ЛИШЕ по межі «не буквоцифра», як це робить
   Creative Analyzer: інакше «KG_JS_674_10» зійшовся б за «KG_JS_674_1».

   Короткі шматки відкидаємо навмисно. «KG» підійшло б до будь-якого
   файлу гео, і в рядку стояв би чужий креатив — а чуже тут гірше за
   порожнє: на нього подивляться й ухвалять рішення. Тому беремо лише
   те, що схоже на справжню назву: щонайменше дві частини й цифра. */
function cdCids(name) {
  const base = String(name || '').replace(/\.[^.]+$/, '').trim().toLowerCase();
  if (!base) return [];
  const out = [];
  const add = v => {
    const t = v.replace(/[^0-9a-zа-яіїєґ]+$/i, '');
    if (t.length < 4 || out.includes(t)) return;
    if (!/\d/.test(t)) return;                       // без числа це не назва
    if (t.split(/[^0-9a-zа-яіїєґ]+/i).filter(Boolean).length < 2) return;
    out.push(t);
  };
  add(base);
  for (let i = base.length - 1; i > 0; i--) {
    if (/[0-9a-zа-яіїєґ]/i.test(base[i])) continue;
    add(base.slice(0, i));
  }
  return out;
}

/* Файл під це оголошення. Памʼятаємо й невдачу теж: дерево
   перемальовується часто, а перебирати сотню файлів на кожен рядок
   щоразу — робота на порожньому місці. */
function cdPicOf(name) {
  if (cdPicBy.has(name)) return cdPicBy.get(name);
  let hit = null;
  if (Array.isArray(cdDrive) && cdDrive.length && typeof _drivePickExact === 'function') {
    const cids = cdCids(name);
    for (const cid of cids) { hit = _drivePickExact(cdDrive, cid); if (hit) break; }
  }
  cdPicBy.set(name, hit);
  return hit;
}

/* Мініатюру просимо в Drive сталим посиланням, а не тим, що приїхало
   в thumbnailLink: воно приходить із розміром =s220 у хвості, і для
   превʼю це замало. За id Drive віддає будь-який розмір. */
const cdPicUrl = (f, w) => f
  ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(f.id) + '&sz=w' + w
  : '';

window.cdIsOpen = (acc) => !!cdAcc && String(acc || '') === cdAcc;
window.cdBtnLabel = (acc) => cdIsOpen(acc) ? 'Hide campaigns & ads' : 'Campaigns & ads';

/* Кнопка живе внизу блока кабінетів, а не в картці: відкриває вона те,
   що зʼявиться просто під нею. Малюємо її тут же, поруч зі станом —
   інакше підпис рано чи пізно розійдеться зі справою, і «Hide»
   ховатиме те, чого вже немає. */
let cdFor = '';

/* ОДИН РЯДОК НА ВСЕ. Раніше їх було два: смуга з кнопкою «Hide
   campaigns & ads» і окрема шапка таблиці зі стрічкою стану та
   вкладками. Два рядки коштували близько сорока пікселів висоти —
   рівно тієї, якої бракує самій таблиці, заради якої сюди й заходять.

   Вкладки й фільтр живуть тут, а не в таблиці, ще й тому, що вони про
   те саме, що й кнопка: що саме показано. Кнопка відкриває список,
   вкладки перемикають його вигляд, галочка ховає рядки — одна думка,
   один рядок. */
/* СМУГА НАД ДЕРЕВОМ СХУДЛА ДО ВКЛАДОК.

   У ній стояли: кнопка «Hide campaigns & ads», номер кабінета й рядок
   стану — «46 min ago · Only live hides 208: 179 rejected… · no
   domains: sync once». Кнопки більше не треба: дерево відкриває й
   закриває сам рядок у таблиці. Номер повторював той, що стоїть у
   рядку над деревом. А рядок стану встиг розростись до трьох речень і
   забирав висоту, якої бракує кампаніям.

   Свіжість знімка не викидаємо — вона вирішує, чи вірити нулям, — але
   переносимо в підказку вкладок: хто питає, той наведе. */
window.cdBar = function (account) {
  const bar = document.getElementById('cab-inside-bar');
  if (!bar) return;
  cdFor = String(account || '').trim();
  if (!cdFor || !cdIsOpen(cdFor)) { bar.classList.add('hidden'); bar.innerHTML = ''; return; }
  bar.classList.remove('hidden');
  bar.innerHTML = cdHeadBits();
};

/* Стрічка стану й вкладки. Окремо від cdBar, бо перемальовуються вони
   з різних приводів: смуга — коли змінився кабінет, ці — коли
   змінився вигляд таблиці. */
function cdHeadBits() {
  const age = cdSeen ? Math.round((Date.now() - cdSeen) / 60000) : null;
  const when = age == null ? ''
    : age < 2 ? 'just synced' : age + ' min ago';
  /* Те, що раніше стояло окремим рядком, тепер пояснює самі вкладки:
     коли знято знімок, скільки рядків ховає «Only live» і чи приїхали
     домени. Текст той самий, місця не займає. */
  const tip = [when ? 'Snapshot: ' + when : '', cdPlain(cdBad()),
               cdPlain(cdHidden()), cdPlain(cdDomNote())]
    .filter(Boolean).join(' \u00b7 ');
  /* «Expand all» і «Collapse» прибрані: розкриття живе в самих
     трикутниках рядків, а дві кнопки на цю ж дію щоразу питали, чим
     вони відрізняються від кліку по рядку. */
  /* ПЕРЕМИКАЧІ, А НЕ ОКРЕМІ КНОПКИ. «редизайнути, щоб красивіше
     виглядали, можливо як перемикач». Два перемикачі з бігунком:
       • вигляд — Campaign | Ads only (акцентний);
       • рядки — All | Live | Spend (спокійніший: він не міняє вигляд,
         а ховає рядки, і плутати ці дві речі не варто).
     Випадайка All/Live/Spend стала перемикачем на три положення: так
     видно всі варіанти одразу, а не лише вибраний.
     Бігунок переїжджає плавно (cdSwGo): спершу рухаємо його, і лише
     потім перемальовуємо дерево — інакше нова розмітка з'являлась би
     одразу на місці, без руху. */
  const FILT = [['', 'All'], ['live', 'Live'], ['spend', 'Spend']];
  const fi = Math.max(0, FILT.findIndex(f => f[0] === (cdFilt || '')));
  const sw = (cls, i, n, label, items, w) => `<div class="cd-seg2${cls}" style="--n:${n};--i:${i};--w:${w}px"
      role="radiogroup" aria-label="${label}">${items.join('')}</div>`;
  const opt = (on, i, call, text, title) => `<button type="button" role="radio" aria-checked="${on}"
      class="${on ? 'is-on' : ''}" onclick="cdSwGo(this, ${i}, () => ${call})" title="${cdEsc(title)}">${text}</button>`;
  return `<div class="cd-tabs"${tip ? ` title="${cdEsc(tip)}"` : ''}>
      ${sw('', cdFlat ? 1 : 0, 2, 'View', [
        opt(!cdFlat, 0, 'cdSetFlat(false)', 'Campaign', 'Campaign, then its ad sets, then their ads'),
        opt(cdFlat, 1, 'cdSetFlat(true)', 'Ads only', 'Just the ads, most expensive first'
          + (cdScopeWords() ? ' \u2014 of what you picked, while something is picked' : ''))], 92)}
      ${/* Межа від вибору — ТІЛЬКИ тут: у дереві вибір нічого не ховає,
           і підпис про звуження там брехав би. */ ''}
      ${cdFlat && cdScopeWords() ? `<span class="cd-scope"
        title="Only the ads of what you picked. Clear the selection below to see every ad again.">
        \u21b3 ${cdScopeWords()}</span>` : ''}
      ${sw(' is-quiet' + (fi ? ' is-narrowed' : ''), fi, 3, 'Rows', FILT.map((f, i) => opt(fi === i, i,
        `cdSetFilt('${f[0]}')`, f[1],
        i === 0 ? 'Everything in the snapshot'
        : i === 1 ? 'Only what Facebook is actually showing: rejected, blocked, in-review and switched-off rows are hidden'
        : 'Only rows that have cost something, whatever state they are in now')), 56)}
    </div>`;
}

/* Бігунок перемикача — спершу переїжджає, потім дія. Без цього нова
   розмітка з'являлась би одразу з бігунком на новому місці. */
window.cdSwGo = function (btn, i, go) {
  const box = btn && btn.closest('.cd-seg2');
  if (!box || btn.classList.contains('is-on')) { if (box && !btn.classList.contains('is-on')) go(); return; }
  box.style.setProperty('--i', i);
  box.querySelectorAll('button').forEach(b => {
    const on = b === btn;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-checked', on);
  });
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(go, reduce ? 0 : 190);
};

// Рядок стану збирався з розмітки — у підказку йде сам текст.
function cdPlain(html) {
  return String(html || '').replace(/<[^>]*>/g, '').replace(/^\s*·\s*/, '').trim();
}

/* Одним рядком, поруч із «3 not running»: це та сама категорія —
   те, що варто знати, не шукаючи. */
/* Що сказала синхронізація про домени минулого разу. Читаємо один раз
   і тримаємо: причина міняється не частіше, ніж раз на прогін. */
let cdLinkNote = null;
async function cdLinkWhy() {
  if (cdLinkNote !== null) return;
  cdLinkNote = '';
  try {
    if (typeof getTeamSetting === 'function')
      cdLinkNote = String((await getTeamSetting('fb_link_note')) || '');
  } catch (e) { cdLinkNote = ''; }
  if (cdLinkNote && cdAcc) cdPaint();
}


function cdDomNote() {
  if (!cdNoDom) return '';
  const sep = (cdSeen || cdBad()) ? ' · ' : '';
  /* Причина від самої синхронізації важливіша за нашу здогадку: вона
     каже, що ВІДПОВІВ Facebook, а не що ми припускаємо. */
  if (cdNoDom === 'sync' && cdLinkNote)
    return sep + '<span class="cd-nodom" title="' + cdEsc('This is what the last sync reported. '
      + 'Press Sync now after deploying fb-sync to refresh it.')
      + '">no domains: ' + cdEsc(cdLinkNote) + '</span>';
  const text = cdNoDom === 'sql' ? 'no domains: run DOMAIN_GUARD.sql'
                                 : 'no domains: sync once';
  const tip = cdNoDom === 'sql'
    ? 'The link_domain column is missing. Run DOMAIN_GUARD.sql in Supabase, deploy fb-sync, then press Sync now.'
    : 'The column is there, but no ad carries a domain yet. Deploy fb-sync and press Sync now.';
  return sep + '<span class="cd-nodom" title="' + cdEsc(tip) + '">' + text + '</span>';
}

/* Кнопки «Campaigns & ads» більше немає — дерево перемикає рядок
   таблиці. Функція лишається порожньою обгорткою: її кличуть із трьох
   місць, і прибирати їх усі заради одного рядка — більше ризику, ніж
   користі. */
function cdBtnSync() {}

window.cdToggleOpen = function (accEnc) {
  const acc = decodeURIComponent(accEnc || '').trim();
  if (!acc) return;
  if (cdIsOpen(acc)) return cdHide();
  /* Повертаємо саму обіцянку: так кнопку можна дочекатись — і в тесті,
     і там, де після відкриття треба щось зробити. */
  return cdLoad(acc);
};

const cdEsc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const cdMoney = (v) => '$' + (Math.round((Number(v) || 0) * 100) / 100)
  .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

window.cdHide = function () {
  /* Вибір теж скидаємо. Галочки, які пережили закриття панелі, — це
     пастка: смуги дії на екрані немає, людина про них не памʼятає, а
     наступний «Switch off» вимкне те, чого вона зараз не бачить. */
  cdAcc = ''; cdRows = []; cdErr = ''; cdOpenIds = new Set(); cdMarked = new Set();
  cdMarkFloat();
  // Відкриється знову — кампанії знову виїдуть з анімацією.
  if (typeof cabNodeSeenFor !== 'undefined') cabNodeSeenFor = '';
  /* Відкрите око не переживає закриття: інакше показаний домен
     дочекався б наступної людини за цим екраном. */
  cdEyed = new Set();
  /* Смугу з кнопкою не чіпаємо: кабінет вибраний, просто нутро
     закрите. Прибирає її той, хто зняв вибір, — cdBar(''). */
  /* Прибирати вміст більше нема де: рядки дерева зникають разом із
     перемальовкою таблиці, щойно cabTreeId спорожнів. */
  cdBtnSync();
};

/* Картку кабінета перемальовують і без нас — збереглось поле, приїхала
   синхронізація. Нутро при цьому має лишатись як було, якщо кабінет той
   самий, і зникати, якщо вибрали інший. */
window.cdOpen = function (account) {
  const id = String(account || '').trim();
  cdBar(id);
  if (id !== cdAcc) cdHide();
  else cdBtnSync();
};

async function cdLoad(account) {
  /* Власного вузла в дерева більше немає — воно малюється рядками
     таблиці кабінетів. Доти тут стояла перевірка «є куди малювати?», і
     після переїзду вона означала рівно одне: нічого не вантажити
     взагалі. */
  const id = String(account || '').trim();
  if (!id) return cdHide();
  if (id !== cdAcc) { cdRows = []; cdErr = ''; cdOpenIds = new Set(); cdMarked = new Set(); cdMarkFloat(); }
  cdAcc = id;
  cdBtnSync();
  cdPaint();
  cdBplLoad().then(() => { if (cdAcc === id) cdPaint(); });

  /* СТОВПЧИК «STATUS» ДОВГО БУВ ПОРОЖНІЙ, і причина була тут: колонку
     effective_status додали і в таблицю, і в fb-sync, а в цей select —
     ні. Код нижче чесно читав r.effective_status, отримував undefined і
     малював «unknown» для всього, що є. Тобто стовпчик працював рівно
     так, ніби Facebook нічого не сказав, хоч сказав.

     campaign_status і adset_status — ВЛАСНИЙ стан кампанії та адсета.
     Вивести його з оголошень не можна: кампанія буває PAUSED сама по
     собі, а її оголошення при цьому ACTIVE. */
  const CD_CORE = 'ad_id,name,adset_id,adset_name,campaign_id,campaign_name,'
    + 'effective_status,optimization_goal,custom_event_type,'
    + 'spend,impressions,clicks,link_clicks,actions,seen_at';
  const CD_NEW = 'campaign_status,adset_status,'
    + 'campaign_daily_budget,campaign_lifetime_budget,'
    + 'adset_daily_budget,adset_lifetime_budget,'
    + 'own_status,campaign_own_status,adset_own_status';
  /* Окремим ярусом, а не в CD_NEW. Ярус — це все або нічого: якби
     link_domain лежав поруч із бюджетами, невиконаний DOMAIN_GUARD.sql
     забрав би з собою й бюджети, й вимикачі. Так брак однієї колонки
     коштує рівно її. */
  const CD_DOM = 'link_domain';
  /* Дата старту/кінця адсета — для «Scheduled». Наймолодший ярус. */
  const CD_SCHED = 'adset_start_time,adset_end_time';
  /* КАРТИНОК ТУТ БІЛЬШЕ НЕМАЄ, і це свідомо: їх беруть із Drive
     (див. cdPicCell), а не зі знімка. Колонки thumb_url/image_url у
     fb_ad_today лишаються — синк їх пише, просто сторінка не читає.

     Урок із них лишається теж: колонку мусять знати ОБА боки. Поки
     сторінка їх не просила, вона читала undefined і малювала порожню
     рамку, хоч картинки лежали в базі. */
  cdNoDom = '';
  const CD_NO_COLUMN = /column .* does not exist|schema cache|42703|PGRST204/i;

  try {
    /* ЯРУСИ, А НЕ ТРИ ЗАПИТИ ПОСПІЛЬ.

       База може бути старішою за сторінку: блок із новими колонками
       ще не виконали. Ярус — усе або нічого, і відпадають вони по
       одному З КІНЦЯ, тобто наймолодший перший: саме в тому порядку
       колонки й додавали, тож наймолодшого найімовірніше й бракує.

       Так брак однієї колонки коштує рівно свого яруса, а не всього
       розбору кабінета. Четвертий ярус додався рівно одним рядком —
       заради цього ладанка й переписана. */
    const TIERS = [CD_CORE, CD_NEW, CD_DOM, CD_SCHED];
    let res = null, drop = 0;
    for (; drop < TIERS.length; drop++) {
      res = await sb.from('fb_ad_today')
        .select(TIERS.slice(0, TIERS.length - drop).join(','))
        .eq('account_id', id).limit(1000);
      if (!res.error || !CD_NO_COLUMN.test(res.error.message || '')) break;
      /* Сам ярус ядра не скидаємо ніколи: без нього немає чого
         показувати, і це вже не «база старіша», а інша поломка. */
      if (drop === TIERS.length - 1) break;
    }
    if (drop >= 2) cdNoDom = 'sql';
    cdOld = drop >= 3 ? String((res && res.error && res.error.message) || 'old database') : '';
    const { data, error } = res || {};
    if (error) throw new Error(error.message);
    cdRows = data || [];
    cdErr = '';
    cdSeen = cdRows.reduce((a, r) => Math.max(a, Date.parse(r.seen_at || '') || 0), 0);
    /* Колонка є, а доменів немає — значить синхронізація ще не ходила
       з новою fb-sync. Ззовні це не відрізнити від «ока не існує», і
       саме тому про це треба сказати вголос, а не мовчати. */
    if (!cdNoDom && cdRows.length
        && !cdRows.some(r => String(r.link_domain || '').trim())) { cdNoDom = 'sync'; cdLinkWhy(); }
  } catch (e) {
    cdRows = [];
    cdErr = /fb_ad_today|does not exist|schema cache/i.test(e.message)
      ? 'no-table' : e.message;
  }
  if (cdAcc === id) cdPaint();
}

window.cdSetFlat = function (v) { cdFlat = !!v; cdPaint(); };

/* Перемалювати дерево там, де воно зараз живе. Потрібне кабінетам:
   таблиця перемальовується цілком, разом із вузлом дерева, і без
   цього виклику розгорнутий рядок після будь-якої перемальовки
   лишався б порожнім. Даних не питає — малює те, що вже в пам'яті. */
window.cdRepaint = cdPaint;

/* УВАГА: це розгортання дерева, а не вимикач. Ім'я коротке й
   спокусливе — перемикач стану вже одного разу назвали так само й
   мовчки затерли цю функцію: дерево перестало розкриватись, а помилки
   не було жодної. Вимикач тепер зветься cdFlip. */
window.cdToggle = function (k) {
  if (cdOpenIds.has(k)) cdOpenIds.delete(k); else cdOpenIds.add(k);
  cdPaint();
};

/* Розгорнути все / згорнути все. На кабінеті з тридцятьма кампаніями
   розкривати по одній — робота, а не перегляд. */
window.cdAll = function (open) {
  cdOpenIds = new Set();
  if (open) cdRows.forEach(r => {
    cdOpenIds.add('campaign:' + (r.campaign_id || ''));
    cdOpenIds.add('ad set:' + (r.adset_id || ''));
  });
  cdPaint();
};

/* Одна подія, а не сума всіх схожих. Facebook на ту саму реєстрацію
   часто віддає і complete_registration, і offsite_conversion.fb_pixel_
   complete_registration; склавши їх, ми показали б подвійне число. Тому
   беремо найточніший збіг і тільки його. */
function cdPick(actions, suf) {
  if (!suf || !Array.isArray(actions)) return null;
  let best = null, rank = 99;
  actions.forEach(x => {
    const t = String(x.action_type || '');
    const r = t === suf ? 0
      : t === 'offsite_conversion.fb_pixel_' + suf ? 1
      : t === 'onsite_conversion.' + suf ? 2
      : (t.endsWith('.' + suf) || t.endsWith('_' + suf)) ? 3 : 99;
    if (r < rank) { rank = r; best = Number(x.value) || 0; }
  });
  return rank === 99 ? null : best;
}

/* На що оптимізується це оголошення. Порожньо — значить fb-sync ще не
   привезла ціль (стара версія функції або стара колонка в базі), і
   тоді «Result» покаже прочерк: вигадане число тут гірше за чесне
   «не знаю». */
function cdSuffix(r) {
  const g = String(r.optimization_goal || '').toUpperCase();
  if (CD_GOAL[g]) return CD_GOAL[g];
  return CD_EVENT[String(r.custom_event_type || '').toUpperCase()] || '';
}

/* Адсет стартує пізніше, ніж зараз — значить ще не крутиться. */
const cdStartsLater = r => (Date.parse(r && r.adset_start_time || '') || 0) > Date.now();
/* Коротко, у часі браузера: «10.11 09:00». */
const cdWhen = v => {
  const d = new Date(v);
  if (isNaN(d)) return '';
  const p = x => String(x).padStart(2, '0');
  return p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
};

function cdMetrics(r) {
  const acts = Array.isArray(r.actions) ? r.actions : [];
  const suf = cdSuffix(r);
  const imps = Number(r.impressions) || 0;
  return {
    spend: Number(r.spend) || 0,
    imps,
    clicks: Number(r.link_clicks) || 0,
    leads: cdLeadCount(acts, cdLeads),
    leadWhy: cdLeadWhy(acts, cdLeads),
    regs: cdPick(acts, CD_REG) || 0,
    installs: cdPick(acts, CD_INST) || 0,
    buys: cdPick(acts, CD_BUY) || 0,
    result: !suf ? null
          : (suf === 'impressions' || suf === 'reach_as_impressions') ? imps
          : (cdPick(acts, suf) || 0),
    /* ОДИНИЦЯ результату — не прикраса. «Result 1240» на адсеті, який
       оптимізується на кліки, читається точно так само, як 1240
       депозитів. Число без своєї одиниці — найтихіший спосіб збрехати. */
    unit: suf || '',
    goal: String(r.optimization_goal || r.custom_event_type || ''),
    state: cdStartsLater(r) && String(r.effective_status || '').toUpperCase() === 'ACTIVE'
      ? 'SCHEDULED' : String(r.effective_status || '').toUpperCase(),
    host: String(r.link_domain || '').trim()
  };
}

/* Дерево кампанія → адсет → оголошення. Числа батька — сума дітей, і
   рахуються вони тут, а не в SQL: правило на рівні кампанії складає їх
   так само, тож розійтись вони не можуть. */
function cdNode(id, name, kind) {
  /* own — ВЛАСНИЙ стан вузла, як його каже Facebook. Для оголошення це
     те саме, що в state; для кампанії й адсета — інша річ, і саме вона
     відповідає на «чому воно не витрачає». Складене з дітей на це
     питання не відповідає: у вимкненої кампанії оголошення можуть бути
     хоч усі ACTIVE, просто їх ніхто не показує. */
  /* own — що ПОКАЗУЄ Facebook (effective_status): з нього підписи в
     стовпчику Status. sw — положення самого вимикача (status): з нього
     перемикач. Два різні поля, два різні питання. */
  return { id: String(id || ''), name: name || '', kind, own: '', sw: '', budget: null,
           leadBy: new Map(),        // подія → { v, used } по всіх дітях
           spend: 0, imps: 0, clicks: 0, leads: 0, regs: 0, installs: 0, buys: 0,
           result: 0, hasResult: false, goals: new Set(),
           /* ЯКІ саме одиниці склались у result. Набором, бо під
              кампанією бувають адсети з різними цілями, і тоді їхня
              сума — не число, а каша: кліки плюс покупки. */
           units: new Set(),
           /* Набором, а не рядком: під кампанією цілком законно стоять
              оголошення на різні домени, і схлопнути це в одне значення
              означало б показати перше-ліпше як «той самий». */
           hosts: new Set(),
           state: new Map(), ads: 0, kids: [] };
}
function cdAdd(n, m) {
  (m.leadWhy || []).forEach(x => {
    const cur = n.leadBy.get(x.t) || { v: 0, used: x.used };
    cur.v += x.v;
    // Якщо хоч десь подія пішла в суму — так і кажемо: саме цей рядок
    // і відповідає за число, яке людина бачить.
    cur.used = cur.used || x.used;
    n.leadBy.set(x.t, cur);
  });
  n.spend += m.spend; n.imps += m.imps; n.clicks += m.clicks;
  n.leads += m.leads; n.regs += m.regs; n.installs += m.installs;
  n.buys += m.buys || 0; n.ads++;
  if (m.result != null) { n.result += m.result; n.hasResult = true;
                          if (m.unit) n.units.add(m.unit); }
  if (m.goal) n.goals.add(m.goal);
  if (m.host) n.hosts.add(m.host);
  n.state.set(m.state, (n.state.get(m.state) || 0) + 1);
}

function cdTree() {
  const camps = new Map();
  cdShown().forEach(r => {
    const m = cdMetrics(r);
    const cid = String(r.campaign_id || ''), sid = String(r.adset_id || '');
    let c = camps.get(cid);
    if (!c) { c = cdNode(cid, r.campaign_name, 'campaign'); c.by = new Map(); camps.set(cid, c); }
    // Власний стан беремо з першого рядка, де він узагалі є: у всіх
    // оголошень однієї кампанії він той самий, а порожній буває тоді,
    // коли база ще без цих колонок.
    if (!c.own) c.own = String(r.campaign_status || '').toUpperCase();
    if (!c.sw) c.sw = String(r.campaign_own_status || '').toUpperCase();
    if (!c.budget) c.budget = cdBudget(r.campaign_daily_budget, r.campaign_lifetime_budget);
    let s = c.by.get(sid);
    if (!s) { s = cdNode(sid, r.adset_name, 'ad set'); c.by.set(sid, s); c.kids.push(s); }
    if (!s.own) s.own = String(r.adset_status || '').toUpperCase();
    if (!s.sw) s.sw = String(r.adset_own_status || '').toUpperCase();
    if (!s.budget) s.budget = cdBudget(r.adset_daily_budget, r.adset_lifetime_budget);
    /* Старт адсета; кампанія бере НАЙРАНІШИЙ із своїх — «Scheduled» на
       ній лише тоді, коли жоден адсет ще не стартував. */
    const st0 = Date.parse(r.adset_start_time || '') || 0;
    if (st0) {
      s.start = st0;
      if (!c.start || st0 < c.start) c.start = st0;
    }
    const a = cdNode(r.ad_id, r.name, 'ad');
    a.own = m.state;
    a.sw = String(r.own_status || '').toUpperCase();
    cdAdd(a, m); cdAdd(s, m); cdAdd(c, m);
    a.ads = 0;
    s.kids.push(a);
  });
  const bySpend = (a, b) => b.spend - a.spend;
  const list = [...camps.values()].sort(bySpend);
  list.forEach(c => {
    c.kids.sort(bySpend);
    c.kids.forEach(s => s.kids.sort(bySpend));
  });
  return list;
}

/* Скільки з них ввімкнені, але не крутяться. У шапці, бо це те, заради
   чого сюди й заходять, — а не те, що треба шукати очима по дереву. */
function cdBad() {
  const bad = cdShown().filter(r => {
    const st = cdState(r.effective_status);
    return st && st.s === 'bad';
  }).length;
  if (!bad) return '';
  // Крапку ставимо лише тоді, коли ліворуч від неї щось є: без
  // заголовка стрічка інакше починалась би з розділового знака.
  const sep = cdSeen ? ' · ' : '';
  return sep + '<span class="cd-warn">' + bad + ' not running</span>';
}

/* ЩО САМЕ СХОВАВ ФІЛЬТР — і на яку суму.

   Коротший список сам по собі не новина. Новина — ЧОМУ він коротший.
   Без цього рядка «Only live» виглядав би як поломка або як «у
   кабінеті більше нічого немає», а десятки реджектів зникли б з очей
   зовсім — тобто ми поміняли б одну сліпу пляму на іншу.

   Спенд тут не для краси: сховані рядки не йдуть і в підсумок, і без
   цього числа різниця між «$14» під фільтром і «$28» без нього
   лишалась би без відповіді. */
const CD_HID_WORD = {
  bad: 'rejected or blocked', wait: 'waiting on review',
  off: 'switched off',
  /* Стан каже ACTIVE, а власний вимикач — ні. Суперечність із
     Facebook, але вирішує вимикач: не крутиться. */
  ok: 'switched off'
};

function cdHidBits() {
  if (!cdFilt) return null;
  const live = new Set(cdShown().map(r => String(r.ad_id)));
  const hid = cdRows.filter(r => !live.has(String(r.ad_id)));
  if (!hid.length) return null;
  const by = {};
  let spend = 0;
  hid.forEach(r => {
    const st = cdState(r.effective_status);
    /* Стану немає в словнику — отже сховав його вимикач, бо лише він і
       може сховати рядок із незнайомим станом. */
    const k = st ? st.s : 'off';
    by[k] = (by[k] || 0) + 1;
    spend += Number(r.spend) || 0;
  });
  return { n: hid.length, by, spend };
}

const cdHidWords = (h) => ['bad', 'wait', 'off', 'ok']
  .filter(k => h.by[k]).map(k => h.by[k] + ' ' + CD_HID_WORD[k]).join(', ');

function cdHidden() {
  const h = cdHidBits();
  if (!h) return '';
  const words = cdHidWords(h);
  // Крапку ставимо лише тоді, коли ліворуч від неї щось є.
  const sep = (cdSeen || cdBad()) ? ' \u00b7 ' : '';
  return sep + '<span class="cd-warn">Only live hides ' + h.n
    + (words ? ': ' + words : '')
    + (h.spend ? ' \u00b7 ' + cdMoney(h.spend) + ' spent' : '') + '</span>';
}

/* Просто оголошення, без батьків. Сортуємо так само за спендом: у
   списку це єдиний спосіб відповісти на «що найдорожче», а батьків
   лишаємо підписом, щоб рядок не втратив адресу. */
/* ═══════════ ВИБРАНА КАМПАНІЯ ЗВУЖУЄ «ADS ONLY» ═══════════

   «Ads only» — це погляд «покажи самі оголошення, найдорожчі
   зверху». Поки він показував ВСІ оголошення кабінета, питання «а що
   саме крутиться в цій кампанії» відповіді тут не мало: у дереві
   треба було розкрити кампанію, потім кожен адсет, і читати по
   чотири рядки крізь відступи.

   Тепер межу ставить галочка: відмітив кампанію — «Ads only» показує
   оголошення з неї. Те саме для адсета, бо це така сама коробка.

   ВІДМІЧЕНЕ ОГОЛОШЕННЯ межі НЕ ставить. Галочки на оголошеннях
   тиснуть, щоб вимкнути їх пачкою, і якби вибір заодно ховав решту,
   список згортався б під рукою просто від того, що ти його
   позначаєш. Коробка — це межа, лист — це дія. */
function cdScope() {
  if (!cdMarked.size) return null;
  const camps = new Set(), sets = new Set();
  cdRows.forEach(r => {
    const c = String(r.campaign_id || ''), s2 = String(r.adset_id || '');
    if (c && cdMarked.has(c)) camps.add(c);
    if (s2 && cdMarked.has(s2)) sets.add(s2);
  });
  return (camps.size || sets.size) ? { camps, sets } : null;
}

/* Скільки коробок тримає межу — для підпису над списком. Межа, яка
   ховає рядки й не каже про себе, читається як порожній кабінет. */
function cdScopeWords() {
  const sc = cdScope();
  if (!sc) return '';
  const bits = [];
  if (sc.camps.size) bits.push(sc.camps.size + ' campaign(s)');
  if (sc.sets.size) bits.push(sc.sets.size + ' ad set(s)');
  return bits.join(' · ');
}

function cdScoped() {
  const sc = cdScope();
  if (!sc) return cdShown();
  return cdShown().filter(r =>
    sc.camps.has(String(r.campaign_id || '')) || sc.sets.has(String(r.adset_id || '')));
}

function cdAds() {
  return cdScoped().map(r => {
    const n = cdNode(r.ad_id, r.name, 'ad');
    const m = cdMetrics(r);
    n.own = m.state;
    n.sw = String(r.own_status || '').toUpperCase();
    cdAdd(n, m);
    n.ads = 0;
    /* НАЗВИ КАМПАНІЇ ТУТ НЕМА. Імʼя оголошення майже завжди
       починається з неї ж, і в підписі вона повторювала сама себе,
       займаючи місце. Лишається адсет — єдине, чого з назви рядка не
       видно. */
    n.where = String(r.adset_name || '').trim();
    return n;
  }).sort((a, b) => b.spend - a.spend);
}


/* ═══════════ ДЕРЕВО ВІДДАЄ ДАНІ, А МАЛЮЄ ЇХ ТАБЛИЦЯ КАБІНЕТІВ ═══════════

   Доти воно малювало власну таблицю з власною шапкою: «Campaign / ad
   set / ad · Status · Budget · Spend · …». Шапок ставало дві, одна під
   одною, і жодна колонка не збігалася з тією, що над нею, — числа
   кампанії стояли не під тими підписами, під якими стоять числа
   кабінета.

   Тепер дерево віддає СПИСОК ВУЗЛІВ і готові клітинки до них, а рядки
   складає cabinets.js — тими самими стовпцями, що й кабінети. Логіка
   (що показати, що сховати, що порахувати) лишається тут: вона
   нетривіальна, і другої її копії бути не має. */
window.cdView = function () {
  if (cdErr === 'no-table') return { msg: 'The snapshot table does not exist yet — run '
    + 'block 1 of FB_RULES.sql, then press Sync now.' };
  if (cdErr) return { msg: 'Could not read: ' + cdEsc(cdErr) };
  if (!cdRows.length) return { msg: 'Nothing active in the snapshot. '
    + 'Either this cabinet is not running anything, or the sync has not filled it yet '
    + '— press Sync now.' };
  /* Смугу вибору віддаємо РАЗОМ із будь-яким повідомленням. Інакше на
     порожньому екрані зникала б єдина кнопка, якою вибір знімають, —
     а порожнім екран буває саме через вибір або фільтр. */
  const bar = cdMarkBar();
  if (cdFilt && !cdShown().length) {
    if (cdFilt === 'spend') return { bar, msg: 'Nothing here has spent anything yet. '
      + 'Switch the list above back to “All” to see it all.' };
    const h = cdHidBits();
    const words = h ? cdHidWords(h) : '';
    return { bar, msg: 'Nothing is live here right now' + (words ? ' — ' + words : '')
      + '. Switch the list above back to “All” to see it all.' };
  }
  /* Вибір звузив список до нуля. Сказати треба саме це: порожнеча
     через власну галочку найлегше читається як «кабінет мертвий». */
  if (cdFlat && cdScope() && !cdScoped().length)
    return { bar, msg: 'What you picked has no ads in this view. '
      + 'Either the list above (' + (cdFilt || 'All') + ') is hiding them, or the '
      + 'picked rows have no ads at all — clear the selection below to see every ad.' };

  const top = cdFlat ? cdAds() : cdTree();
  const list = [];
  /* Смуга чергується по КАМПАНІЯХ, а не по рядках: рядків у кампанії
     скільки завгодно, і чергування по них розрізало б саме ту групу,
     яку ми й намагаємось показати цілою. */
  let band = 0;
  if (cdFlat) top.forEach((a, k) => list.push({ n: a, depth: 0, band: k % 2 }));
  else top.forEach(c => {
    const b = band++ % 2;
    list.push({ n: c, depth: 0, band: b });
    if (!cdOpenIds.has('campaign:' + c.id)) return;
    c.kids.forEach(s => {
      list.push({ n: s, depth: 1, band: b });
      if (!cdOpenIds.has('ad set:' + s.id)) return;
      s.kids.forEach(a => list.push({ n: a, depth: 2, band: b }));
    });
  });
  return { list, bar };
};

/* ПІДСУМКОВОГО РЯДКА НЕМАЄ. Разом по кабінету стоїть у самому рядку
   кабінета — над деревом, у тих самих стовпцях. Другий підсумок унизу
   показував би те саме число вдруге. */

/* Готові клітинки одного вузла. Віддаємо саме HTML, а не числа: усе,
   що тут рахується — підказки, пунктир «не знаємо», валюта, — уже
   написане, і переписувати його в кабінетах означало б завести другу
   версію тих самих правил. */
window.cdFields = function (n, depth) {
  const res = cdResultCell(n);
  const cpm = n.imps > 0 ? cdMoney(n.spend / n.imps * 1000) : cdNone;
  const ctr = n.imps > 0
    ? (Math.round(n.clicks / n.imps * 10000) / 100).toFixed(2) + '%' : cdNone;
  return {
    name: cdNameCell(n, depth),
    status: cdChips(n, depth),
    sw: cdSwitch(n, String(n.name || '').trim()),
    budget: cdBudgetCell(n),
    spend: cdMoney(n.spend),
    result: res.text, per: res.per, goalTip: res.tip,
    cpm, ctr,
    clicks: String(n.clicks), cpc: cdPer(n.spend, n.clicks),
    imps: String(n.imps),
    leads: String(n.leads), perLead: cdPer(n.spend, n.leads), leadTip: cdLeadTip(n),
    regs: String(n.regs), perReg: cdPer(n.spend, n.regs),
    installs: String(n.installs || 0), perInstall: cdPer(n.spend, n.installs),
    buys: String(n.buys || 0), perBuy: cdPer(n.spend, n.buys),
    ads: n.kind === 'ad' ? '' : String(n.ads),
    marked: cdMarked.has(String(n.id)),
    kids: n.kids && n.kids.length > 0,
    open: cdOpenIds.has(n.kind + ':' + n.id),
    key: n.kind + ':' + n.id
  };
};

/* ЩО ЗНІМОК КАЖЕ ПРО ЦІЛИЙ КАБІНЕТ.

   Таблиця кабінетів показувала депозити тільки з нашого імпорту, і поки
   файл за сьогодні не залитий, стовпчик стояв порожній — хоч Facebook
   усе це вже порахував і ми це бачили в дереві кампаній того самого
   кабінета. Тобто одне й те саме число було в одному місці й не було в
   сусідньому.

   fb_ad_today лежить у базі по ВСІХ кабінетах команди — дерево просто
   читає з неї свій шматок. Тож підсумок на кабінет складається з тих
   самих рядків і не коштує жодного запиту до Facebook. */
window.cdSumRows = function (rows) {
  const by = {};
  (Array.isArray(rows) ? rows : []).forEach(r => {
    const id = String(r.account_id || '').trim();
    if (!id) return;
    const o = by[id] || (by[id] = { spend: 0, imps: 0, clicks: 0,
                                    leads: 0, regs: 0, installs: 0, buys: 0, ads: 0,
                                    res: {}, resSpend: {}, goals: new Set() });
    const m = cdMetrics(r);
    o.spend += m.spend; o.imps += m.imps; o.clicks += m.clicks;
    o.leads += m.leads; o.regs += m.regs; o.installs += m.installs;
    o.buys += m.buys; o.ads++;
    /* Result по кабінету — окремо за кожною одиницею (лід, інстал, клік…):
       скласти різні цілі в одне число означало б кашу. Спенд теж за
       одиницею — з нього ціна результату саме цієї цілі. */
    if (m.result != null) {
      const u = m.unit || '';
      o.res[u] = (o.res[u] || 0) + m.result;
      o.resSpend[u] = (o.resSpend[u] || 0) + m.spend;
    }
    if (m.goal) o.goals.add(m.goal);
  });
  return by;
};

/* RESULT У РЯДКУ КАБІНЕТА. «в кабінеті не показується result, тільки
   окремо по кампаніях». Порожньо було свідомо: у кабінеті адсети можуть
   рахувати різне, і їхня сума — не число. Тепер так:
     • одна ціль на весь кабінет — число з одиницею і ціна, як у кампанії;
     • кілька — прочерк (і в ціні теж); що там намішано — у підказці. */
window.cdCabResult = function (o) {
  const units = Object.keys((o && o.res) || {});
  if (!units.length) return null;
  const goals = [...(o.goals || [])];
  const said = goals.length ? '\nFacebook calls the goal: ' + goals.join(', ') : '';
  const word = u => cdUnitWord(u) || 'result';
  if (units.length === 1) {
    const u = units[0], n = o.res[u];
    return { text: String(n) + (u ? '<span class="cd-unit">' + cdEsc(word(u)) + '</span>' : ''),
             per: cdPer(o.resSpend[u], n),
             tip: 'Today, all ads of the cabinet from the latest snapshot. Counted: ' + word(u) + said };
  }
  /* Різні цілі — прочерк і в Result, і в ціні: «просто прочерк». Що
     саме там намішано й почім кожне — у підказці. */
  units.sort((a, b) => o.res[b] - o.res[a]);
  return {
    text: '<span class="cd-na">—</span>',
    per: '<span class="cd-na">—</span>',
    tip: 'Ad sets of this cabinet optimize for different things, so there is no single result:\n'
      + units.map(u => word(u) + ': ' + o.res[u] + ' · cost '
        + (o.res[u] > 0 ? '$' + (o.resSpend[u] / o.res[u]).toFixed(2) : '—')).join('\n') + said
  };
};

/* Чи є в знімку хоч один інстал. Питаємо СИРІ рядки, а не складене
   дерево: колонку в шапці треба вирішити раніше, ніж намальовані
   рядки, — отже прапорець, виставлений під час їх малювання,
   спізнився б рівно на одну перемальовку. */
window.cdHasInstalls = function () {
  return cdRows.some(r =>
    (cdPick(Array.isArray(r.actions) ? r.actions : [], CD_INST) || 0) > 0);
};

/* Назва вузла: галочка вибору, трикутник, сам підпис, домен і
   лічильник оголошень. Те саме, що стояло в першій клітинці власної
   таблиці дерева. */
function cdNameCell(n, depth) {
  const key = n.kind + ':' + n.id;
  const kids = n.kids.length > 0;
  const open = cdOpenIds.has(key);
  const twist = `<span class="cd-twist${kids ? (open ? ' is-on' : '') : ' cd-leaf'}"></span>`;
  const named = String(n.name || '').trim();
  const label = named
    ? `<span class="cd-lbl" title="${cdEsc(named)}">${typeof cabHl === 'function' ? cabHl(named, cabQ()) : cdEsc(named)}</span>`
    : `<span class="cd-lbl cd-noname" title="The sync has not brought the name yet — deploy fb-sync, then press Sync now">#${cdEsc(n.id)}</span>`;
  const mark = `<input type="checkbox" class="cd-mk" ${cdMarked.has(String(n.id)) ? 'checked' : ''}
      onclick="event.stopPropagation()"
      onchange="cdMark('${cdEsc(n.id)}', this.checked)"
      title="Pick this ${n.kind} to switch together with others">`;

  /* ОКО ХОВАЄ АДРЕСУ ЦІЛКОМ — і домен, і кампанію з адсетом.

     У списку оголошень під назвою стояв підпис «кампанія · адсет», і
     він займав рівно те місце, якого бракувало самій назві. При цьому
     питають його рідко: дивляться на числа, а куди саме веде рядок —
     лише коли вже вибрали рядок. Тепер це одне питання «де це
     крутиться» й одна відповідь на нього.

     Око стоїть ПРАВОРУЧ у клітинці, а не одразу за назвою. Назви різної
     довжини, тож за назвою воно щоразу опинялось на іншій відстані від
     краю, і влучати в нього доводилось щоразу в іншому місці. */
  const where = (n.kind === 'ad' && n.where)
    ? `<span class="cd-where">${cdEsc(n.where)}</span>` : '';
  const dom = cdDom(n, key);
  const side = (where || dom)
    ? `<span class="cd-side${dom ? ' has-eye' : ''}${cdEyed.has(key) ? ' is-on' : ''}">${
        where}${dom}</span>`
    : '';
  const count = n.kind === 'ad' ? ''
    : `<span class="cd-cnt">${n.ads} ad${n.ads === 1 ? '' : 's'}</span>`;
  /* Копія кампанії в інші кабінети. Лише на рядку кампанії: копіюється
     вона цілком, з адсетами й оголошеннями. Див. cdCopy.
     ПОКИ ЩО ВИМКНЕНО на прохання («давай поки що її видалимо»): кнопки
     в рядку немає, а cdCopy і функція fb-launch лишаються — повернути
     можна, поставивши CD_COPY_ON = true. */
  const copy = CD_COPY_ON && n.kind === 'campaign'
    ? `<button type="button" class="cd-copy" onclick="event.stopPropagation();cdCopy('${cdEsc(n.id)}','${
        encodeURIComponent(n.name || '').replace(/'/g, '%27')}')"
        title="Copy this campaign to other cabinets \u2014 created paused">\u29C9 Copy</button>`
    : '';
  /* «☆ Template» переїхав на смугу вибору (cdMarkBarHtml): у рядку він
     закривав назву кампанії. */
  return mark + twist + cdPicCell(n) + label + count + copy + side;
};
/* ═══════════ ІКОНКА КРЕАТИВА ═══════════

   У списку стояли назви — а назву креативу дає людина, і дві різні
   картинки часто звуться однаково з точністью до номера. Іконка
   відповідає на «що це взагалі» швидше, ніж будь-який підпис.

   РАМКА СТОЇТЬ У КОЖНОГО ОГОЛОШЕННЯ, навіть коли картинки немає.
   Інакше назви в сусідніх рядках починались би з різних місць —
   список, у якому половина рядків зсунута, читається як зламаний. А
   порожня рамка ще й каже в підказці, чому вона порожня.

   Превʼю під курсором — те саме, що в Creative Analyzer
   (showImgPreview): другий механізм показу картинки означав би дві
   різні поведінки на ту саму дію. Для відео це кадр, а не плеєр: з
   кадру видно те, за чим і дивляться, а плеєр у таблиці — зайвий
   клік і зайвий шум.

   Клік по іконці НЕ розкриває рядок: клік по клітинці назви розкриває
   вузол, і картинка не має робити того, чого від неї не чекають. */
function cdPicCell(n) {
  if (n.kind !== 'ad') return '';
  const name = String(n.name || n.id || '');
  /* Скан починаємо з першої ж намальованої іконки, не раніше: папка
     команди це десятки запитів, і платити їх тому, хто дерево навіть
     не відкривав, не можна. */
  if (cdDrive === null) cdDriveLoad();
  const f = cdPicOf(name);
  if (!f) return `<span class="cd-thumb is-none" title="${cdEsc(cdPicWhy(name))}"></span>`;
  return `<img class="cd-thumb" src="${cdEsc(cdPicUrl(f, 48))}" alt="" loading="lazy"
    referrerpolicy="no-referrer"
    data-prev="${cdEsc(cdPicUrl(f, 640))}" data-name="${cdEsc(name)}"
    data-open="${cdEsc(f.webViewLink || '')}"
    onclick="cdPicOpen(event, this)"
    onmouseenter="cdPic(event, this)" onmouseleave="cdPicOut()"
    onerror="cdPicDead(this)"
    title="${cdEsc(f.name)} \u2014 hover for a preview, click to open it in Drive">`;
}

/* ЧОМУ РАМКА ПОРОЖНЯ — чотири різні причини й чотири різні дії. Одне
   спільне «немає картинки» відсилало б три чверті людей не туди. */
function cdPicWhy(name) {
  if (typeof teamDriveFolderId !== 'undefined' && !teamDriveFolderId)
    return 'Google Drive is not set up \u2014 add the team folder and the API key in '
         + 'Settings \u2192 Integrations, then reopen this cabinet.';
  if (cdDrive === null)
    return 'Looking in your Drive folder\u2026';
  if (cdDriveErr)
    return 'Drive did not answer: ' + cdDriveErr;
  if (!cdDrive.length)
    return 'Your Drive folder has no files in it.';
  const cids = cdCids(name);
  return cids.length
    ? 'No file in your Drive folder is named ' + cids[0] + '. The name of the ad has to '
      + 'match the name of the file \u2014 that is the only thing tying them together.'
    : 'The ad name does not look like a creative name, so there is nothing to look for '
      + 'in Drive. Names like KG_JS_674 are what gets matched.';
}

/* Превʼю показуємо тим самим вікном, що й Creative Analyzer. Якщо
   його на сторінці немає — нічого не робимо: іконка лишається
   іконкою, а не ламає рядок. */
window.cdPic = function (ev, el) {
  if (!el) return;
  const url = el.getAttribute('data-prev') || el.getAttribute('src') || '';
  if (!url) return;
  if (typeof showImgPreview === 'function')
    showImgPreview(ev, url, el.getAttribute('data-name') || '');
};
window.cdPicOut = function () {
  if (typeof hideImgPreview === 'function') hideImgPreview();
};
/* Клік — сам файл у Drive, а не картинка: там і відео грається, і
   видно, що це за файл. Превʼю під курсором має стелю й зникає,
   щойно відвів мишу, — коли треба роздивитись креатив, цього мало.

   stopPropagation лишається: клік по клітинці назви розкриває вузол,
   і картинка не має робити того, чого від неї не чекають. */
window.cdPicOpen = function (ev, el) {
  if (ev) ev.stopPropagation();
  const url = (el && (el.getAttribute('data-open')
    || el.getAttribute('data-prev') || el.getAttribute('src'))) || '';
  if (url) window.open(url, '_blank', 'noopener');
};
/* Drive не віддав мініатюру (файл щойно залили, формат без прев'ю).
   Рамку лишаємо: назви розʼїдуться без неї. */
window.cdPicDead = function (el) {
  if (!el) return;
  el.removeAttribute('src');
  el.className = 'cd-thumb is-none';
  el.title = 'Drive has no preview for this file yet.';
};

window.cdMarkedCount = () => cdMarked.size;

/* Дерево більше не має власного місця на сторінці: його рядки стоять
   у таблиці кабінетів. Тож «перемалюй» означає рівно одне — хай
   перемалюється таблиця. */
function cdPaint() {
  if (typeof cabRender === 'function') cabRender();
}

/* РЯДКА-ЗАПОВНЮВАЧА ТУТ БІЛЬШЕ НЕМА. Він тримав підсумок притиснутим
   до низу власного блока дерева — а блока більше немає: рядки стоять
   у таблиці кабінетів, і підсумок стоїть останнім рядком серед них, бо
   йому там і місце. Липкість із підпіркою разом і пішли. */

/* Смуга дії. Зʼявляється лише коли щось вибрано: постійна смуга з
   нулем вибраних забирає висоту й нічого не каже. */
/* СМУГА ДІЇ — ПЛАВАЮЧА, ВНИЗУ ЕКРАНА. «і можливо десь краще це
   перенести?» Над деревом її не було видно, щойно вибирали щось нижче
   першого екрана: галочку ставиш унизу, а «Switch off» десь угорі.
   Тепер вона виїжджає знизу по центру й лишається на місці, хоч як
   гортай. У дереві під неї більше нічого не малюємо. */
function cdMarkBar() {
  Promise.resolve().then(cdMarkFloat);
  return '';
}
function cdMarkFloat() {
  let el = document.getElementById('cd-mkfloat');
  const n = cdAcc ? cdMarked.size : 0;
  if (!el) {
    if (!n) return;
    el = document.createElement('div');
    el.id = 'cd-mkfloat';
    el.className = 'mk-float';
    mkDock().appendChild(el);
  }
  if (!n) { el.classList.remove('is-on'); return; }
  el.innerHTML = cdMarkBarHtml(n);
  // Наступний кадр — щоб перехід спрацював і на першій появі.
  // Перевіряємо ще раз: за цей кадр вибір могли зняти або дерево закрити.
  requestAnimationFrame(() => { if (cdAcc && cdMarked.size) el.classList.add('is-on'); });
}
/* Вибрані КАМПАНІЇ з назвами — для «Save as template» на смузі. */
function cdPickedCampaigns() {
  const out = new Map();
  (cdRows || []).forEach(r => {
    const id = String(r.campaign_id || '');
    if (id && cdMarked.has(id) && !out.has(id)) out.set(id, String(r.campaign_name || id));
  });
  return [...out.entries()];
}
window.cdSaveTemplates = async function () {
  for (const [id, name] of cdPickedCampaigns()) await ltSave(id, encodeURIComponent(name));
};

function cdMarkBarHtml(n) {
  const camps = typeof ltSave === 'function' ? cdPickedCampaigns() : [];
  return `<div class="cd-mkbar">
      <span class="cd-mkn">${n} picked</span>
      ${camps.length ? `<button type="button" class="cd-tab cd-tab-tpl" onclick="cdSaveTemplates()"
        title="Save the picked campaign${camps.length > 1 ? 's' : ''} as launch template${camps.length > 1 ? 's' : ''} — launch into other cabinets later">\u2606 Save as template${camps.length > 1 ? 's (' + camps.length + ')' : ''}</button>` : ''}
      ${cdBudgetTargets().length ? `<button type="button" class="cd-tab" ${cdBusy ? 'disabled' : ''}
        onclick="cdBudgetMany()" title="Change the budget of every picked campaign / ad set at once">Budget (${cdBudgetTargets().length})</button>
      <button type="button" class="cd-tab" ${cdBusy ? 'disabled' : ''}
        onclick="cdBudgetSchedule()" title="Raise (or change) the budget at set times — like the scheduled limit">\u23F0 Schedule budget</button>` : ''}
      <button type="button" class="cd-tab" ${cdBusy ? 'disabled' : ''}
        onclick="cdFlipMany(false)">Switch off</button>
      <button type="button" class="cd-tab" ${cdBusy ? 'disabled' : ''}
        onclick="cdFlipMany(true)">Switch on</button>
      <button type="button" class="cd-tab" onclick="cdMarkClear()">Clear</button>
    </div>`;
}

/* Перемкнути все вибране однією дією. Facebook приймає до двохсот
   адрес за раз, і fb-pause тримає ту саму стелю — тож ділити на пачки
   тут нема чого.

   Питаємо один раз на всю пачку, а не на кожен рядок: пʼять
   підтверджень поспіль перестають читати вже на другому. */
window.cdFlipMany = async function (on) {
  const ids = [...cdMarked];
  if (!ids.length) return;
  const what = ids.length + ' item(s)';
  const go = typeof ask === 'function'
    ? await ask(on
        ? { title: 'Switch them on?', ok: 'Switch on',
            body: `Switch on ${what} in Facebook?\n\n`
                + 'They start spending again. Anything switched off ABOVE them stays off.' }
        : { title: 'Switch them off?', danger: true, ok: 'Switch off',
            body: `Switch off ${what} in Facebook?\n\nEverything under them stops too.` })
    : confirm((on ? 'Switch on ' : 'Switch off ') + what + '?');
  if (!go) return;

  cdBusy = true; ids.forEach(x => cdPending.add(String(x))); cdPaint();
  const step = typeof toastStep === 'function' ? toastStep() : null;
  if (step) step.say('Switching ' + (on ? 'on' : 'off') + ' ' + ids.length + ' item(s)…');
  try {
    const { data: s } = await sb.auth.getSession();
    const res = await fetch(SUPABASE_URL + '/functions/v1/fb-pause', {
      method: 'POST',
      headers: { 'content-type': 'application/json',
                 Authorization: 'Bearer ' + (s?.session?.access_token || '') },
      body: JSON.stringify({ account_id: cdAcc, ids, on: !!on })
    });
    if (step) step.done('');
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || 'HTTP ' + res.status);
    const done = Number(j.paused) || 0;
    /* Правимо стан у себе лише тоді, коли пройшли ВСІ. Скільки саме
       пройшло, Facebook каже числом, а не списком, — тож на частковому
       успіху чесніше не чіпати нічого й дочекатись синхронізації, ніж
       розфарбувати навмання.

       З тієї ж причини вибір на частковому успіху НЕ скидаємо: людина
       бачить ті самі галочки й може спробувати ще раз. Повторне
       вимкнення вже вимкненого нічого не ламає, а от втрачений список
       із пʼяти рядків довелось би збирати наново. */
    if (done === ids.length) {
      ids.forEach(id => cdSetOwn(id, on ? 'ACTIVE' : 'PAUSED'));
      cdMarked = new Set();
    }
    if (typeof toast === 'function') {
      if (done === ids.length) toast('Switched ' + (on ? 'on' : 'off') + ': ' + done);
      else if (done) toast('Switched ' + done + ' of ' + ids.length
        + ' — ' + ((j.problems || [])[0] || 'Facebook refused the rest'), 'warn');
      else toast('Nothing switched: '
        + ((j.problems || [])[0] || j.note || 'Facebook refused'), 'error');
    }
  } catch (e) {
    if (step) step.done('');
    if (typeof toast === 'function') toast('Could not switch: ' + e.message, 'error');
  }
  ids.forEach(x => cdPending.delete(String(x)));
  cdBusy = false;
  cdPaint();
};


/* СМУГИ ПІД КАМПАНІЮ.

   У дереві три рівні, і на екрані вони зливаються в суцільну стіну:
   де скінчилась одна кампанія й почалась наступна, видно хіба по
   відступу назви — а відступ ліворуч, коли очі вже поїхали вправо, до
   чисел. Через це рядок легко прочитати не під тією кампанією.

   Тому кожна наступна кампанія отримує іншу яскравість тла, а її
   адсети й оголошення — ту саму, що й вона. Виходить блок, який видно
   одним поглядом, не читаючи назв.

   Це НЕ оцінка. Спершу тут фарбувалось «дорожче/дешевше за середнє», і
   це відповідало на питання, якого не ставили: у таблиці й так є
   числа, щоб судити, а бракувало саме межі між групами. */

/* ПІДСУМОК. Рахуємо з верхнього рівня — кампаній у дереві, оголошень у
   списку: нижні рівні вже складені в них, і брати обидва означало б
   порахувати все двічі.

   Похідні числа (CPM, CTR, ціна за щось) рахуються ІЗ СУМ, а не як
   середнє по рядках. Середнє з середніх — інше число: кампанія на
   три долари важила б у ньому стільки ж, скільки кампанія на триста. */
/* РІЗНІ ОДИНИЦІ НЕ СКЛАДАЮТЬСЯ.

   Кампанія, де один адсет оптимізується на кліки, а інший на покупки,
   складала їх в одне число — і воно виходило велике. Зрозуміти з
   екрана, що воно безглузде, було неможливо: колонка не казала, ЩО
   рахує. Саме так «результатів багато» й бралось там, де депозитів
   бути не могло.

   Тепер: одна одиниця — число з її назвою; кілька — «mixed» і перелік
   у підказці. Прочерк замість суми тут не втрата, а відмова брехати. */
function cdResultCell(n) {
  /* ЩО СКАЗАВ САМ FACEBOOK. Колонка показує подію, на яку
     оптимізується адсет, — і коли число виглядає дивним, перше
     питання завжди одне: а яка там ціль? Доки відповідь лежала тільки
     в коді, перевірити її з екрана було нічим, і спір «у Facebook
     інакше» не мав де закінчитись. Тепер ціль стоїть у підказці як є,
     її ж словами. */
  const goals = [...(n.goals || [])];
  const said = !goals.length ? ''
    : '\nFacebook calls the goal: ' + goals.join(', ');
  if (!n.hasResult) return { text: cdNone, per: cdNone,
                             tip: 'The sync has not brought the goal yet' + said };
  const u = [...(n.units || [])];
  if (u.length > 1) return {
    text: 'mixed', per: cdNone,
    tip: 'Different ad sets count different things: '
       + u.map(cdUnitWord).join(', ') + '. Adding them up would mean nothing — '
       + 'open the ad sets to see each on its own.' + said
  };
  const word = u.length ? cdUnitWord(u[0]) : '';
  /* Ціль Reach — єдиний випадок, де ми свідомо показуємо не те, що
     Facebook: охоплення синхронізація не привозить. Мовчати про це
     не можна. */
  const warn = u[0] === 'reach_as_impressions'
    ? '\nFacebook counts Reach here — unique people. The sync brings '
      + 'impressions only, and on the same ad set that number is larger.' : '';
  return {
    text: String(n.result) + (word ? '<span class="cd-unit">' + cdEsc(word) + '</span>' : ''),
    per: cdPer(n.spend, n.result),
    tip: (word ? 'Counted: ' + word : 'What the ad set optimizes for') + warn + said
  };
}


/* Ціна — нескінченність, коли витрати є, а результату немає. Прочерк
   тут означав би «нуль», а це різні речі: саме ці рядки й вимикають
   правила. */
/* БЮДЖЕТ. У Facebook він стоїть АБО на кампанії (CBO), АБО на кожному
   адсеті (ABO) — ніколи на обох. Тому порожньо тут означає не «нуль», а
   «бюджет на іншому рівні», і малювати замість нього нуль не можна.

   Числа приїжджають у дрібних одиницях: 5000 — це 50.00. Так само, як
   баланс кабінета, який колись через це показував $0 замість $0.43. */
function cdBudget(daily, life) {
  const d = daily === null || daily === undefined || daily === '' ? null : Number(daily);
  const l = life === null || life === undefined || life === '' ? null : Number(life);
  if (Number.isFinite(d) && d > 0) return { v: d / 100, kind: 'daily' };
  if (Number.isFinite(l) && l > 0) return { v: l / 100, kind: 'lifetime' };
  return null;
}

/* Денний бюджет підписуємо, довічний теж: «$50» без слова читалось би
   як те саме число в обох випадках, а це дві різні величини — одна за
   добу, друга за весь час. */
const cdBudgetText = (b) => !b ? cdNone
  : b.kind === 'daily' ? cdMoney(b.v) + ' <span class="cd-bq">/day</span>'
  : cdMoney(b.v) + ' <span class="cd-bq">total</span>';

/* Розклад під підказкою. Читається як відповідь на питання «чому саме
   стільки»: що Facebook прислав, що з цього порахували, а що прибрали
   як те саме іншим іменем.

   Подія, яку НЕ порахували, теж у списку — саме вона найчастіше і є
   відповіддю: побачивши «app installs 1 — counted», людина зніме
   галочку й отримає своє число, а не гадатиме. */
function cdLeadTip(n) {
  const rows = [...n.leadBy.entries()].filter(([, x]) => x.v !== 0);
  if (!rows.length) return 'Nothing Facebook calls a lead came in for this row.';
  const out = rows.map(([t, x]) =>
    t + ' ' + x.v + (x.used ? ' — counted' : ' — same event under another name, not added'));
  return 'Lead = ' + n.leads + '\n' + out.join('\n')
       + '\n\nFacebook reports the same lead under several names; only one of them is counted. The dashboard and the rules count it identically.';
}

const cdPer = (spend, n) => n > 0 ? cdMoney(spend / n)
  : (spend > 0 ? '<span class="cd-inf" title="Money spent, nothing back yet">∞</span>'
               : '<span class="cd-na">—</span>');
const cdNone = '<span class="cd-na">—</span>';

/* Один значок на оголошенні; на кампанії — розклад. Показуємо не
   «більшість», а найгірше: одна кампанія з трьох робочих і одним
   реджектом — це кампанія, у якій є реджект, і саме його треба бачити.

   Порожнє замість вигаданого «Active»: рядок зі старого знімка стану не
   знає, і домальовувати йому «все добре» — та сама брехня, що нуль
   замість прочерка. */
/* ВИМКНЕНО ЗВЕРХУ — КАЖЕМО ОДИН РАЗ, А НЕ НА КОЖНОМУ РЯДКУ.

   Facebook дає оголошенням під вимкненою кампанією стан
   CAMPAIGN_PAUSED, а під вимкненим адсетом — ADSET_PAUSED. Поки ці
   стани малювались як є, розгорнута вимкнена кампанія виглядала так:
   сама кампанія «Off», під нею кожен адсет «1 campaign off», під
   кожним адсетом кожне оголошення «Campaign off». Один і той самий
   факт, переписаний стільки разів, скільки в кампанії рядків, —
   причому поруч із рядком, який його вже сказав.

   Тому всередині дерева, де батьківський рядок видно, ці стани
   стають простим «off»: рядок не крутиться — це лишається, а де
   шукати вимикач, уже написано вище. Пояснення нікуди не зникло — воно
   в підказці того ж значка.

   БЕЗ БАТЬКА НАД РЯДКОМ нічого не міняємо: у режимі «тільки
   оголошення» кампанії на екрані немає, і «Campaign off» там —
   єдина відповідь на питання, чому воно стоїть. */
const CD_UPSTREAM = ['CAMPAIGN_PAUSED', 'ADSET_PAUSED'];
const cdFromAbove = k => CD_UPSTREAM.indexOf(k) >= 0;

function cdChips(n, depth) {
  const ad = n.kind === 'ad';
  const parts = [];
  /* Чи видно над цим рядком того, хто його вимкнув. depth 0 — це
     верхній рівень розгортання: над ним лише сам кабінет. */
  const nested = Number(depth) > 0;
  /* ВЛАСНИЙ СТАН ВУЗЛА — ПЕРШИМ І ЗАВЖДИ. Раніше в кампанії стояв лише
     розклад її оголошень, і вимкнена кампанія з активними оголошеннями
     виглядала робочою: «5 active» — і все. Тепер спершу видно, що
     вимкнена саме вона, а розклад дітей лишається поруч.

     Для оголошення own і є його стан, тож дублювати не треба: нижній
     цикл намалює те саме. */
  /* ВЛАСНИЙ ЗНАЧОК — ЛИШЕ КОЛИ ВІН ПОЯСНЮЄ, ЧОМУ НЕ КРУТИТЬСЯ.

     Він тут заради вимкненої кампанії з активними оголошеннями: без
     нього вона виглядала робочою. Але коли вимикач УВІМКНЕНИЙ, значок
     «Active» не каже нічого нового й займає місце:

       • діти теж активні — поруч стоїть «5 active», тобто те саме,
         тільки з числом;
       • усі діти в реджектах — «Active» прямо бреше: кампанія
         ввімкнена, а не крутиться нічого, і саме це питання людина й
         ставить, дивлячись на рядок.

     Тож власний значок лишається рівно там, де він відповідь:
     вимкнено, архівовано, незнайомий стан. */
  const ownSt = (!ad && n.own) ? cdState(n.own) : null;
  /* ЗАПЛАНОВАНО — як у Ads Manager: увімкнено, але дата старту ще
     попереду. Власним значком із датою; тоді «N scheduled» дітей нижче
     не дублюємо. */
  const sched = !ad && n.start && n.start > Date.now()
    && (!n.own || n.own === 'ACTIVE');
  if (sched) parts.push({ s: 'wait', self: true, text: 'Scheduled · ' + cdWhen(n.start),
    why: 'Starts ' + new Date(n.start).toLocaleString() });
  if (!ad && n.own && !(ownSt && ownSt.k === 'ACTIVE')) {
    const quiet = nested && ownSt && cdFromAbove(ownSt.k);
    parts.push(ownSt
      ? { s: ownSt.s, why: ownSt.why, text: quiet ? 'off' : ownSt.t, self: true }
      : { s: 'wait', why: 'Facebook reports this state',
          text: String(n.own).toLowerCase().replace(/_/g, ' '), self: true });
  }
  /* Стани, вимкнені рівнем вище, зводимо в одне «off» РАЗОМ із
     власною паузою: «1 off, 2 campaign off» — це три вимкнені рядки,
     і рахувати їх окремо означає змусити людину додавати в голові. */
  let offUp = 0;
  CD_STATE.forEach(st => {
    const cnt = n.state.get(st.k) || 0;
    if (!cnt) return;
    if (sched && st.k === 'SCHEDULED') return;
    if (nested && cdFromAbove(st.k)) { offUp += cnt; return; }
    // Один підпис на всі стани: «2 active», «1 rejected», «3 off».
    parts.push({ s: st.s, why: st.why,
      text: ad ? st.t : cnt + ' ' + st.t.toLowerCase() });
  });
  if (offUp) {
    const own = parts.find(x => !x.self && /\boff$/.test(x.text));
    if (own && !ad) {
      // Уже є «N off» — додаємо до нього, а не ставимо другий значок.
      const was = parseInt(own.text, 10) || 0;
      own.text = (was + offUp) + ' off';
    } else if (!ad) {
      parts.push({ s: 'off', text: offUp + ' off',
        why: 'Switched off — the switch is on a row above this one' });
    } else {
      parts.push({ s: 'off', text: 'Off',
        why: 'Switched off — the switch is on a row above this one' });
    }
  }
  const other = [...n.state.entries()].filter(([k]) => k && !cdState(k));
  if (other.length) parts.push({ s: 'wait', why: 'Facebook reports this state',
    text: ad ? String(other[0][0]).toLowerCase().replace(/_/g, ' ')
             : other.reduce((a, [, v]) => a + v, 0) + ' other' });
  const none = n.state.get('') || 0;
  if (none) parts.push({ s: 'na', text: ad ? '—' : none + ' unknown',
    why: 'The sync has not brought the status yet — deploy fb-sync, then press Sync now' });

  /* Більше двох значків у рядок не влазить, а перенос робить рядок
     удвічі вищим — на тридцяти кампаніях це вже інша таблиця. Тому
     показуємо два найгірші, а повний розклад лишаємо в підказці: він
     потрібен рідко, а висота рядка — завжди.

     «+N» звідси прибрано. Воно коштувало стільки ж місця, скільки
     справжній значок, а казало лише «є ще щось» — не що саме і не
     скільки чого. Повний розклад і так у підказці на всьому рядку
     значків, тобто за тим самим рухом миші. */
  const show = parts.slice(0, 2);
  const all = parts.map(x => x.text).join(', ');
  return `<span class="cd-sts" title="${cdEsc(all)}">`
    + show.map(x => `<span class="cd-st cd-st-${x.s}${x.self ? ' is-self' : ''}" title="${
        cdEsc(x.why)}">${cdEsc(x.text)}</span>`).join('')
    + '</span>';
}

/* ── ДОМЕН, НА ЯКИЙ ВЕДЕ ОГОЛОШЕННЯ ──

   За замовчуванням прихований, і це не примха. Дерево кампаній
   відкривають на зустрічах, у демонстрації екрана і на скриншотах у
   чат — а домен це рівно те, чого показувати стороннім не варто:
   зібравши їх, людина ззовні бачить усю сітку. Тому домен лежить під
   оком, і відкривається той рядок, який справді потрібен.

   Ховаємо не стилем, а текстом: приховане через CSS лишається в
   розмітці — на скриншоті його немає, зате в коді сторінки є. */
let cdEyed = new Set();

const CD_DOTS = '\u2022\u2022\u2022\u2022\u2022';
const CD_EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">'
  + '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
const CD_EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">'
  + '<path d="M17.9 17.9A10.7 10.7 0 0 1 12 20c-7 0-11-8-11-8a19.8 19.8 0 0 1 5.1-5.9m3.6-1.7A10.7'
  + ' 10.7 0 0 1 12 4c7 0 11 8 11 8a19.8 19.8 0 0 1-2.2 3.2m-6.7-1.1a3 3 0 1 1-4.2-4.2"/>'
  + '<line x1="1" y1="1" x2="23" y2="23"/></svg>';

/* Домени беремо з даних у момент кліку, а НЕ кладемо в розмітку
   заздалегідь. Це не дрібниця: і data-атрибут, і title у підказці —
   та сама витока, просто на крок далі. Прихований напис, який видно в
   коді сторінки, нікого не захищає. */
function cdHostsFor(key) {
  const i = key.indexOf(':');
  const kind = key.slice(0, i), id = key.slice(i + 1);
  const field = kind === 'ad' ? 'ad_id' : kind === 'campaign' ? 'campaign_id' : 'adset_id';
  const out = new Set();
  cdShown().forEach(r => {
    if (String(r[field] || '') !== id) return;
    const h = String(r.link_domain || '').trim();
    if (h) out.add(h);
  });
  return [...out];
}

function cdDomText(hosts) {
  /* Під кампанією цілком законно стоять оголошення на різні домени.
     Показати перший із них як «домен кампанії» — саме та напівправда,
     через яку потім шукають не там. */
  return hosts.length === 1 ? hosts[0] : hosts.length + ' domains';
}

window.cdEye = function (key, el) {
  if (cdEyed.has(key)) cdEyed.delete(key); else cdEyed.add(key);
  const on = cdEyed.has(key);
  /* Перемальовуємо ОДИН рядок, а не все дерево: cdPaint згорнув би
     прокрутку й зняв фокус, а змінився рівно один напис. */
  /* Клітинка назви тепер належить таблиці кабінетів (.cab-nd) —
     стару .cd-name лишаємо в пошуку, щоб не зламати нічого, що її ще
     тримає. Без цього око перемикалось, а домен лишався крапками. */
  const cell = el.closest('.cab-nd, .cd-name');
  /* Разом із доменом показуємо й «кампанія · адсет»: це одна відповідь
     на одне питання — де саме крутиться цей рядок. */
  const side = cell && cell.querySelector('.cd-side');
  if (side) side.classList.toggle('is-on', on);
  const box = cell && cell.querySelector('.cd-dom');
  if (box) {
    const hosts = cdHostsFor(key);
    box.className = 'cd-dom' + (on ? ' is-on' : '');
    box.textContent = on ? cdDomText(hosts) : CD_DOTS;
    box.title = on && hosts.length > 1 ? hosts.join(', ') : '';
  }
  el.innerHTML = on ? CD_EYE_OFF : CD_EYE;
  el.classList.toggle('is-on', on);
  el.title = on ? 'Hide where it runs' : 'Show where this runs: campaign, ad set and domain';
};

function cdDom(n, key) {
  /* Око — ТІЛЬКИ на оголошенні. На кампанії воно чесно відповідало
     «2 domains» — і саме тому було ні про що: питання завжди про
     конкретне оголошення, а не про те, скільки доменів набралось
     під гілкою. А ще кожен зайвий рядок з оком — це ще одна кнопка
     в комірці назви, якої на телефоні і так бракує. */
  if (n.kind !== 'ad') return '';
  if (!n.hosts.size) return '';
  const on = cdEyed.has(key);
  const k = cdEsc(key).replace(/'/g, '&#39;');
  /* Підказка НЕ називає домени, поки око закрите: інакше досить
     навести мишу — і ховати не було чого. */
  const tip = on ? 'Hide where it runs' : 'Show where this runs: campaign, ad set and domain';
  const body = on ? cdEsc(cdDomText([...n.hosts])) : CD_DOTS;
  /* Спершу відповідь, потім око. Око стоїть останнім у клітинці, тобто
     на сталому місці в кожному рядку, а домен росте ліворуч від нього. */
  return `<span class="cd-dom${on ? ' is-on' : ''}">${body}</span>`
    + `<button type="button" class="cd-eye${on ? ' is-on' : ''}"
      onclick="event.stopPropagation();cdEye('${k}', this)"
      title="${tip}" aria-label="Show where this runs">${on ? CD_EYE_OFF : CD_EYE}</button>`;
}

/* ПЕРЕМИКАЧ, а не кнопка «Stop». Кнопка вміла одне — вимкнути, — і
   після натискання рядок виглядав так само, як до нього: незрозуміло
   було навіть те, чи спрацювало. Перемикач показує стан і міняє його в
   обидва боки, як в Ads Manager.

   Стан беремо з власного вимикача вузла, а не з того, чи щось
   показують: реджект увімкнений, оголошення під вимкненою кампанією
   теж увімкнене. */
function cdSwitch(n, named) {
  /* Положення вимикача беремо з status, а не з effective_status. Поки
     бази ще без цієї колонки, sw порожній — тоді чесно показуємо
     «не знаємо» пунктиром, а не вгадуємо, як робили раніше. */
  const known = !!n.sw;
  const on = known && cdIsOn(n.sw);
  const title = !known
    ? 'Facebook has not told us the switch position of this ' + n.kind
      + ' yet — deploy fb-sync, run block 1 of FB_RULES.sql, then press Sync now'
    : on ? 'Switched on. Click to switch off in Facebook'
         : 'Switched off. Click to switch on in Facebook';
  /* ОЧІКУВАННЯ ВИДНО НА САМОМУ ВИМИКАЧІ. «я клікаю включити чи
     виключити і не розумію, чи воно працює». Поки Facebook відповідає,
     вимикач уже стоїть у новому положенні, але блідий і з крутилкою в
     повзунку — видно, що запит пішов і чого чекати. */
  const wait = cdPending.has(String(n.id));
  const shown = wait ? !on : on;
  return `<button type="button" class="cd-sw${shown ? ' is-on' : ''}${known ? '' : ' is-na'}${wait ? ' is-wait' : ''}"
      role="switch" aria-checked="${shown}" aria-busy="${wait}" ${cdBusy ? 'disabled' : ''}
      onclick="cdFlip('${cdEsc(n.id)}', '${n.kind}', '${encodeURIComponent(named || n.id)}', ${on})"
      title="${cdEsc(title)}"><span class="cd-sw-k"></span></button>`;
}

/* Перемкнути одну сутність руками. Ходить у ту саму функцію, що й
   кнопка «зупинити кабінет», — єдине місце в проєкті, яке щось міняє у
   Facebook від імені людини.

   Питаємо щоразу, і в обидва боки. Вимкнення зупиняє те, що працює;
   увімкнення починає витрачати гроші. Жодна з цих дій не є тією, яку
   можна зробити випадковим кліком по рядку таблиці. */
window.cdFlip = async function (id, kind, nameEnc, isOn) {
  const name = decodeURIComponent(nameEnc);
  const off = !!isOn;                     // зараз увімкнене → вимикаємо
  const go = typeof ask === 'function'
    ? await ask(off
        ? { title: 'Switch it off?', danger: true, ok: 'Switch off',
            body: `Switch off the ${kind} “${name}” in Facebook?\n\n`
                + 'Everything under it stops too.' }
        : { title: 'Switch it on?', ok: 'Switch on',
            body: `Switch on the ${kind} “${name}” in Facebook?\n\n`
                + 'It starts spending again. Anything switched off ABOVE it stays off — '
                + 'then nothing will show until that is switched on too.' })
    : confirm((off ? 'Switch off ' : 'Switch on ') + kind + ' "' + name + '"?');
  if (!go) return;

  cdBusy = true; cdPending.add(String(id)); cdPaint();
  const step = typeof toastStep === 'function' ? toastStep() : null;
  if (step) step.say('Switching ' + (off ? 'off' : 'on') + ': ' + name + '…');
  try {
    const { data: s } = await sb.auth.getSession();
    const res = await fetch(SUPABASE_URL + '/functions/v1/fb-pause', {
      method: 'POST',
      headers: { 'content-type': 'application/json',
                 Authorization: 'Bearer ' + (s?.session?.access_token || '') },
      body: JSON.stringify({ account_id: cdAcc, ids: [id], on: !off })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || 'HTTP ' + res.status);
    const word = off ? 'off' : 'on';
    if (step) step.done('');
    if (j.paused) {
      /* Знімок про це ще не знає — він приїде наступною синхронізацією.
         Але лишити рядок у старому положенні означало б показати
         людині, що нічого не сталось. Тому правимо його в себе: це не
         вигадане число, а те, що Facebook щойно підтвердив. */
      cdSetOwn(id, off ? 'PAUSED' : 'ACTIVE');
      if (typeof toast === 'function') toast('Switched ' + word + ': ' + name);
    } else if (typeof toast === 'function') {
      toast('Not switched ' + word + ': '
        + ((j.problems || [])[0] || j.note || 'Facebook refused'), 'error');
    }
  } catch (e) {
    if (step) step.done('');
    if (typeof toast === 'function')
      toast('Could not switch ' + (off ? 'off' : 'on') + ': ' + e.message, 'error');
  }
  cdPending.delete(String(id));
  cdBusy = false;
  cdPaint();
};
// Що зараз перемикається у Facebook (id) — вимикач показує очікування.
const cdPending = new Set();

/* Правимо стан у себе, у знімку в памʼяті. Рядків на одну кампанію
   багато — по одному на кожне оголошення, — тож правити треба всі, що
   її стосуються, інакше наступне ж перемальовування візьме стан із
   сусіднього рядка й поверне вимикач назад. */
/* ═══════════ ЗМІНА БЮДЖЕТУ ═══════════

   Міняти можна рівно там, де бюджет СВІЙ. Facebook тримає його на
   одному рівні: або на кампанії (CBO), або на адсетах (ABO) — і в
   таблиці це вже видно, бо порожня клітинка означає «бюджет на іншому
   рівні». Тому клікабельна лише заповнена: пропонувати «постав
   бюджет» там, де його немає, означало б пропонувати перебудову
   кабінета під виглядом зміни числа.

   В оголошень бюджету немає ніколи — їх не чіпаємо взагалі. */
function cdBudgetCell(n) {
  const txt = cdBudgetText(n.budget);
  if (!n.budget || (n.kind !== 'campaign' && n.kind !== 'ad set')) return txt;
  const nameEnc = encodeURIComponent(n.name || n.id);
  const pl = cdBplFor(n.id);
  return `<button type="button" class="cd-bud" onclick="event.stopPropagation();`
    + ` cdBudgetEdit('${cdEsc(n.id)}', '${cdEsc(nameEnc)}')"`
    + ` title="Change this ${n.kind} budget in Facebook">${txt}</button>`
    + (pl.length ? `<button type="button" class="cd-bud-plan" onclick="event.stopPropagation(); cdBplShow('${cdEsc(n.id)}')"`
      + ` title="${cdEsc(pl.map(p => cdBplWhen(p.run_at) + ' ' + cdBplHow(p)).join(' · '))}">\u23F0${pl.length > 1 ? pl.length : ''}</button>` : '');
}

/* Ввід і підтвердження — окремими кроками, як у cdFlip. Тут це не
   формальність: зайвий нуль у цьому полі витрачає справжні гроші, і
   єдине, що стоїть між друкарською помилкою й витратами, — екран, де
   видно БУЛО і СТАНЕ.

   Саму межу («не більше ніж удесятеро за крок») тримає функція
   fb-pause, а не ця сторінка: сторінку можна обійти, функцію ні. */
window.cdBudgetEdit = async function (id, nameEnc) {
  const name = decodeURIComponent(nameEnc);
  const cur = cdBudgetOf(id);
  if (!cur) return;
  const per = cur.kind === 'daily' ? 'per day' : 'total';

  const raw = await ask({
    title: 'New ' + cur.kind + ' budget',
    body: name + '\n\nNow ' + cur.v.toFixed(2) + ' ' + per + '.',
    ok: 'Next', input: { value: String(cur.v), placeholder: cur.v.toFixed(2) } });
  /* false — це скасування, а не порожнє поле: порожнє піде далі й
     чесно впреться в «Not a budget», бо нуль тут теж відповідь. */
  if (raw === false) return;
  const v = Number(String(raw).replace(',', '.').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(v) || v <= 0) {
    if (typeof toast === 'function') toast('Not a budget: ' + raw, 'error');
    return;
  }
  if (Math.abs(v - cur.v) < 0.005) return;        // те саме число

  const up = v > cur.v;
  /* Більше ніж удесятеро за раз — функція пропускає лише з цим
     підтвердженням. Кажемо про це вголос: зайвий нуль коштує грошей. */
  const big = cur.v > 0 && (v > cur.v * 10 || v * 10 < cur.v);
  const times = cur.v > 0 ? (v > cur.v ? v / cur.v : cur.v / v) : 0;
  const go = typeof ask === 'function'
    ? await ask({ title: big ? 'A ' + Math.round(times) + '× change — sure?' : 'Change the budget?', danger: up || big, ok: 'Change',
        body: `${name}\n\n${cur.kind} budget ${per}:\n`
            + `${cur.v.toFixed(2)}  →  ${v.toFixed(2)}\n\n`
            + (big ? '⚠ That is ' + (up ? 'more' : 'less') + ' than ten times the current budget — check there is no extra or missing zero.\n\n' : '')
            + (up ? 'It starts spending more as soon as Facebook accepts this.'
                  : 'Delivery may slow down right away.') })
    : confirm(`Change ${cur.kind} budget of "${name}" from ${cur.v.toFixed(2)} to ${v.toFixed(2)}?`);
  if (!go) return;

  cdBusy = true; cdPaint();
  const step = typeof toastStep === 'function' ? toastStep() : null;
  if (step) step.say('Changing the budget: ' + name + '…');
  try {
    const { data: s } = await sb.auth.getSession();
    const res = await fetch(SUPABASE_URL + '/functions/v1/fb-pause', {
      method: 'POST',
      headers: { 'content-type': 'application/json',
                 Authorization: 'Bearer ' + (s?.session?.access_token || '') },
      body: JSON.stringify({ account_id: cdAcc, ids: [id], budget: v, big })
    });
    const j = await res.json().catch(() => ({}));
    if (step) step.done('');
    if (!res.ok) throw new Error(j.error || 'HTTP ' + res.status);
    if (j.changed) {
      /* Знімок про це ще не знає — він приїде наступною синхронізацією.
         Правимо рядок у себе: це не вигадане число, а те, що Facebook
         щойно підтвердив. Так само, як після перемикача. */
      cdSetBudget(id, j.now);
      if (typeof toast === 'function')
        toast(`Budget: ${Number(j.was).toFixed(2)} → ${Number(j.now).toFixed(2)} · ${name}`);
    } else if (typeof toast === 'function') {
      toast(j.note || 'Budget not changed', 'error');
    }
  } catch (e) {
    if (step) step.done('');
    if (typeof toast === 'function') toast('Budget not changed: ' + (e.message || e), 'error');
  } finally {
    cdBusy = false; cdPaint();
  }
};

/* ═══ БЮДЖЕТ КІЛЬКОХ ОДРАЗУ ═══

   «Коли я вибираю декілька компаній можеш додати в picked ще зміна
   бюджету, щоб не по одному». Беремо все вибране, у чого є свій
   бюджет. Вибрана кампанія без свого бюджету (ABO) — тоді її адсети з
   бюджетом: людина вибирала кампанію, а гроші живуть рівнем нижче.
   Оголошення бюджету не мають — пропускаємо.

   Одне поле на всіх, і воно розуміє чотири записи:
     50     — поставити 50;
     +20%   / -20%  — змінити на відсоток від поточного;
     +10$   / -10$  — змінити на суму.
   Перед зміною — екран БУЛО → СТАНЕ по кожному. Сервер (fb-pause)
   міняє по одному id за запит, тож ідемо по черзі. */
function cdBudgetTargets() {
  if (!cdAcc || !cdMarked || !cdMarked.size) return [];
  const out = new Map();
  const add = (id, kind, name, b) => { if (b && !out.has(id)) out.set(id, { id, kind, name, cur: b }); };
  (cdRows || []).forEach(r => {
    const cid = String(r.campaign_id || ''), sid = String(r.adset_id || '');
    const cb = cdBudget(r.campaign_daily_budget, r.campaign_lifetime_budget);
    const sb_ = cdBudget(r.adset_daily_budget, r.adset_lifetime_budget);
    if (cid && cdMarked.has(cid)) {
      if (cb) add(cid, 'campaign', String(r.campaign_name || cid), cb);
      else if (sid) add(sid, 'ad set', String(r.adset_name || sid), sb_);
    }
    if (sid && cdMarked.has(sid)) add(sid, 'ad set', String(r.adset_name || sid), sb_);
  });
  return [...out.values()];
}
/* «50» / «-20%» / «+10$» → нове число для поточного, або null. */
function cdBudgetCalc(expr, cur) {
  const t = String(expr || '').replace(/\s+/g, '').replace(',', '.');
  const m = t.match(/^([+-]?)(\d+(?:\.\d+)?)(%|\$)?$/);
  if (!m) return null;
  const n = Number(m[2]);
  if (!Number.isFinite(n)) return null;
  let v;
  if (!m[1] && !m[3]) v = n;                                  // 50 — поставити
  else if (m[3] === '%') v = cur * (1 + (m[1] === '-' ? -n : n) / 100);
  else if (!m[1] && m[3] === '$') v = n;                      // 50$ — теж «поставити»
  else v = cur + (m[1] === '-' ? -n : n);
  v = Math.round(v * 100) / 100;
  return v >= 1 ? v : 1;                                      // менше 1.00 Facebook не прийме
}
window.cdBudgetMany = async function () {
  const list = cdBudgetTargets();
  if (!list.length) return;
  const raw = await ask({
    title: 'Budget for ' + list.length + ' item(s)',
    body: '50 — set 50 · -20% / +20% — change by percent · -10$ / +10$ — change by amount',
    ok: 'Next', input: { value: '', placeholder: '50  ·  -20%  ·  +10$' } });
  if (raw === false) return;
  const plan = list.map(x => ({ ...x, v: cdBudgetCalc(raw, x.cur.v) }));
  if (plan.some(x => x.v === null)) { toast('Not a budget: ' + raw, 'error'); return; }
  const todo = plan.filter(x => Math.abs(x.v - x.cur.v) >= 0.005);
  if (!todo.length) { toast('Nothing to change — the budgets are already that'); return; }
  const big = todo.some(x => x.v > x.cur.v * 10 || x.v * 10 < x.cur.v);
  const up = todo.some(x => x.v > x.cur.v);
  const lines = todo.slice(0, 12).map(x => (x.name.length > 34 ? '…' + x.name.slice(-33) : x.name)
    + ' (' + x.kind + (x.cur.kind === 'lifetime' ? ', total' : '') + ')\n   '
    + x.cur.v.toFixed(2) + '  →  ' + x.v.toFixed(2)).join('\n');
  const go = await ask({ title: (big ? '⚠ ' : '') + 'Change ' + todo.length + ' budget(s)?', danger: up || big, ok: 'Change',
    body: lines + (todo.length > 12 ? '\n…and ' + (todo.length - 12) + ' more' : '')
      + (big ? '\n\n⚠ Some change more than ten times — check there is no extra or missing zero.' : '') });
  if (!go) return;

  cdBusy = true; cdPaint();
  const step = typeof toastStep === 'function' ? toastStep() : null;
  let good = 0; const bad = [];
  try {
    const { data: s } = await sb.auth.getSession();
    for (let i = 0; i < todo.length; i++) {
      const x = todo[i];
      if (step) step.say('Budgets ' + (i + 1) + '/' + todo.length + ': ' + x.name + '…');
      try {
        const res = await fetch(SUPABASE_URL + '/functions/v1/fb-pause', {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + (s?.session?.access_token || '') },
          body: JSON.stringify({ account_id: cdAcc, ids: [x.id], budget: x.v, big })
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || 'HTTP ' + res.status);
        if (j.changed) { cdSetBudget(x.id, j.now); good++; }
        else bad.push(x.name + ': ' + (j.note || 'not changed'));
      } catch (e) { bad.push(x.name + ': ' + (e.message || e)); }
    }
  } finally {
    if (step) step.done('');
    cdBusy = false; cdPaint();
  }
  if (!bad.length) toast('Budgets changed: ' + good);
  else toast('Changed ' + good + ' of ' + todo.length + ' — ' + bad[0], good ? 'warn' : 'error', 10000);
};

/* Поточний бюджет — з тих самих рядків знімка, з яких його бере
   cdTree. Окремої мапи вузлів немає: дерево збирається заново на
   кожен рендер, і тримати поруч другу копію означало б мати два місця,
   які можуть розійтися. */
function cdBudgetOf(id) {
  for (const r of cdRows) {
    if (String(r.campaign_id) === String(id))
      return cdBudget(r.campaign_daily_budget, r.campaign_lifetime_budget);
    if (String(r.adset_id) === String(id))
      return cdBudget(r.adset_daily_budget, r.adset_lifetime_budget);
  }
  return null;
}

/* Те саме, що cdSetOwn, тільки для бюджету: правимо рядки знімка, з
   яких дерево збирається заново. Пишемо в копійки, бо саме з них
   cdBudget рахує показане число. */
function cdSetBudget(id, units) {
  const minor = Math.round(Number(units) * 100);
  cdRows.forEach(r => {
    if (String(r.campaign_id) === String(id)) {
      if (Number(r.campaign_daily_budget) > 0) r.campaign_daily_budget = minor;
      else if (Number(r.campaign_lifetime_budget) > 0) r.campaign_lifetime_budget = minor;
    }
    if (String(r.adset_id) === String(id)) {
      if (Number(r.adset_daily_budget) > 0) r.adset_daily_budget = minor;
      else if (Number(r.adset_lifetime_budget) > 0) r.adset_lifetime_budget = minor;
    }
  });
}

function cdSetOwn(id, state) {
  cdRows.forEach(r => {
    if (String(r.campaign_id) === String(id)) {
      r.campaign_status = state; r.campaign_own_status = state;
    }
    if (String(r.adset_id) === String(id)) {
      r.adset_status = state; r.adset_own_status = state;
    }
    if (String(r.ad_id) === String(id)) {
      r.effective_status = state; r.own_status = state;
    }
  });
}

/* ═══════════ ЗАПУСК ІЗ CRM: КОПІЯ КАМПАНІЇ ═══════════

   «щоб воно просто робило копію, і я міг міняти назву. Але щоб не
   публікувало».

   Кнопка ⧉ Copy на рядку кампанії. Вікно питає нову назву й кабінети;
   далі сторінка по одному кабінету кличе fb-launch, а та відтворює
   кампанію з адсетами й оголошеннями — УСЕ НА ПАУЗІ. Увімкнути може
   лише людина, і це межа самої функції, а не галочка тут.

   По одному кабінету на виклик: так видно, що вийшло в кожному, і одна
   відмова не зупиняє решту. */
// Кнопка Copy на рядку кампанії (див. cdNodeLabel). Вимкнено на прохання.
const CD_COPY_ON = false;

function cdCopyTargets(srcAcc) {
  const num = v => String(v == null ? '' : v).replace(/\D/g, '');
  const all = (typeof cabAll !== 'undefined' && Array.isArray(cabAll)) ? cabAll : [];
  const live = all.filter(c => c && c.fb && (typeof CAB_LIVE !== 'function' || CAB_LIVE(c)));
  const src = num(srcAcc);
  // Свій кабінет першим: «зробити ще одну таку саму тут» — найчастіша копія.
  return live.slice().sort((a, b) => Number(num(b.id) === src) - Number(num(a.id) === src))
    .map(c => ({ id: num(c.id), here: num(c.id) === src,
                 label: num(c.id) + (c.fb.name ? ' · ' + c.fb.name : '')
                      + (num(c.id) === src ? ' · this cabinet' : '') }))
    .filter(t => t.id);
}

window.cdCopy = async function (id, nameEnc) {
  const name = decodeURIComponent(nameEnc || '');
  const srcAcc = cdAcc;
  if (!srcAcc || !id) return;
  const targets = cdCopyTargets(srcAcc);
  if (!targets.length) { toast('No live cabinets to copy into.', 'warn'); return; }

  const v = await ask({ title: 'Copy campaign', ok: 'Copy paused',
    body: '“' + name + '”\n\nThe campaign is re-created with its ad sets and ads in every cabinet you tick. '
        + 'Everything is created PAUSED — nothing runs until you switch it on yourself.',
    fields: [{ key: 'name', label: 'Name of the copy', need: true, full: true, value: name }]
      .concat(targets.map((t, i) => ({ key: 't' + i, type: 'checkbox', full: true, label: t.label }))) });
  if (!v) return;
  const picked = targets.filter((t, i) => v['t' + i]);
  if (!picked.length) { toast('Tick at least one cabinet.', 'warn'); return; }
  const newName = String(v.name || '').trim() || name;

  const step = typeof toastStep === 'function' ? toastStep() : null;
  const lines = [];
  let good = 0;
  const { data: s } = await sb.auth.getSession();
  for (let i = 0; i < picked.length; i++) {
    const t = picked[i];
    if (step) step.say('Copying to ' + t.id + ' (' + (i + 1) + '/' + picked.length + ')…');
    try {
      const res = await fetch(SUPABASE_URL + '/functions/v1/fb-launch', {
        method: 'POST',
        headers: { 'content-type': 'application/json',
                   Authorization: 'Bearer ' + (s?.session?.access_token || '') },
        body: JSON.stringify({ source_account: srcAcc, campaign_id: String(id),
                               target_account: t.id, name: newName })
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 404 && !j.error) throw new Error('the copy function is not deployed yet — deploy fb-launch');
      if (!res.ok || !j.ok) throw new Error(j.error || 'HTTP ' + res.status);
      good++;
      lines.push((j.complete ? '✅ ' : '⚠ ') + t.id + ' — ' + j.adsets.made + '/' + j.adsets.of
        + ' ad sets, ' + j.ads.made + '/' + j.ads.of + ' ads, paused'
        + ((j.problems || []).length ? '\n' + j.problems.map(x => '   • ' + x).join('\n') : ''));
    } catch (e) {
      lines.push('⛔ ' + t.id + ' — not copied: ' + e.message);
    }
  }
  if (step) step.done(good + ' of ' + picked.length + ' cabinet(s) copied', good ? 'ok' : 'error');
  await ask({ title: 'Copy finished', only: true,
    body: '“' + newName + '”\n\n' + lines.join('\n\n')
        + '\n\nThe copies are paused. Press Sync now to see them here, then switch on what you need.' });
};


/* ═══════════ БЮДЖЕТ ЗА РОЗКЛАДОМ ═══════════

   «так як лімітку ставимо scheduled, так само ставити час, коли
   піднімати бюджет». Вибрати кампанії / адсети → «⏰ Schedule budget»:
     на скільки — +20% · +10$ · 50 (поставити рівно);
     о котрій   — «10:00» або кілька: «10:00, 14:00, 18:00», або «05.12 09:30»;
     стеля      — «не вище $X», необовʼязково.
   Кожен обʼєкт × кожен час — рядок у fb_budget_plan. Виконує fb-limit
   щохвилинним розкладом, від ЖИВОГО бюджету в момент виконання, і пише
   в Telegram. Біля бюджету в дереві — ⏰, клік показує і скасовує. */
let cdBpl = [];
async function cdBplLoad() {
  if (!cdAcc || typeof sb === 'undefined') { cdBpl = []; return; }
  try {
    const { data, error } = await sb.from('fb_budget_plan')
      .select('id,obj_id,obj_name,mode,val,cap_major,run_at')
      .eq('status', 'pending').eq('account_id', String(cdAcc).replace(/^act_/, ''))
      .order('run_at', { ascending: true });
    cdBpl = error ? [] : (data || []);
  } catch (_e) { cdBpl = []; }
}
const cdBplFor = id => (cdBpl || []).filter(p => String(p.obj_id) === String(id));
function cdBplWhen(iso) {
  const d = new Date(iso);
  const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? t
    : d.toLocaleDateString([], { day: '2-digit', month: '2-digit' }) + ' ' + t;
}
function cdBplHow(p) {
  const v = Number(p.val);
  return (p.mode === 'set' ? '= ' + v : (v >= 0 ? '+' : '') + v + (p.mode === 'pct' ? '%' : '$'))
    + (p.cap_major ? ' (max ' + Number(p.cap_major) + ')' : '');
}
/* «+20%» → {mode:'pct', val:20}; «-10$» → add −10; «50» / «50$» → set 50. */
function cdBplParse(expr) {
  const t = String(expr || '').replace(/\s+/g, '').replace(',', '.');
  const m = t.match(/^([+-]?)(\d+(?:\.\d+)?)(%|\$)?$/);
  if (!m) return null;
  const n = Number(m[2]);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (!m[1]) return m[3] === '%' ? { mode: 'pct', val: n } : { mode: 'set', val: n };
  const v = m[1] === '-' ? -n : n;
  return m[3] === '%' ? { mode: 'pct', val: v } : { mode: 'add', val: v };
}
/* Те, що зробить сервер (bplCalc у fb-limit), — для екрана «було → стане». */
function cdBplStep(pl, cur, cap) {
  let v = pl.mode === 'pct' ? cur * (1 + pl.val / 100) : pl.mode === 'add' ? cur + pl.val : pl.val;
  v = Math.max(1, Math.round(v * 100) / 100);
  if (cap && v > cur && v > cap) v = cur >= cap ? cur : cap;
  return v;
}
/* «10:00, 14:00» / «05.12 09:30» → дати в майбутньому, по зростанню. */
function cdBplTimes(raw) {
  const parse = typeof cabPlanParse === 'function' ? cabPlanParse : null;
  if (!parse) return null;
  const out = [];
  for (const part of String(raw || '').split(/[;,]+/).map(x => x.trim()).filter(Boolean)) {
    const d = parse(part);
    if (!d || d <= new Date()) return { bad: part };
    out.push(d);
  }
  out.sort((a, b) => a - b);
  return out.length ? { at: out } : null;
}

window.cdBudgetSchedule = async function () {
  const list = cdBudgetTargets();
  if (!list.length) return;
  const raw = await ask({ title: '⏰ Schedule budget · ' + list.length + ' item(s)', ok: 'Next',
    body: 'How much at each time?\n\n+20%  — raise by 20%\n+10$  — raise by $10\n50  — set exactly 50\n(-20% / -10$ lower it)',
    input: { value: '+20%', placeholder: '+20%  ·  +10$  ·  50' } });
  if (raw === false) return;
  const pl = cdBplParse(raw);
  if (!pl) { toast('Not a budget change: ' + raw, 'error'); return; }

  const next = new Date(Date.now() + 60 * 60000);
  const rawT = await ask({ title: 'When?', ok: 'Next',
    body: 'Your time, as on this computer. Several times — separate with commas.\n\n'
      + '“10:00” — today (tomorrow if it has passed)\n“10:00, 14:00, 18:00” — each time\n“05.12 09:30” — that day',
    input: { value: String(next.getHours()).padStart(2, '0') + ':00', placeholder: '10:00, 14:00' } });
  if (rawT === false) return;
  const tm = cdBplTimes(rawT);
  if (!tm || tm.bad) { toast('Not a time: ' + (tm?.bad || rawT) + ' — use 10:00 or 05.12 10:00', 'error', 7000); return; }
  if (tm.at.length > 12) { toast('Up to 12 times at once', 'error'); return; }

  let cap = null;
  if (pl.mode !== 'set' && (pl.val > 0)) {
    const rawC = await ask({ title: 'Not above?', ok: 'Next',
      body: 'Stop raising once a budget reaches this. Empty — no cap.',
      input: { value: '', placeholder: 'e.g. 300' } });
    if (rawC === false) return;
    if (String(rawC).trim()) {
      cap = Number(String(rawC).replace(',', '.').replace(/[^\d.]/g, ''));
      if (!Number.isFinite(cap) || cap < 1) { toast('Not a cap: ' + rawC, 'error'); return; }
    }
  }

  // Прев'ю — ланцюжком, як зробить сервер, якщо ніхто не чіпатиме руками.
  const lines = list.slice(0, 10).map(x => {
    let v = x.cur.v; const chain = [v.toFixed(2)];
    for (let i = 0; i < tm.at.length; i++) { v = cdBplStep(pl, v, cap); chain.push(v.toFixed(2)); }
    return (x.name.length > 34 ? '…' + x.name.slice(-33) : x.name) + (x.cur.kind === 'lifetime' ? ' (total)' : '')
      + '\n   ' + (chain.length > 6 ? chain.slice(0, 2).join(' → ') + ' → … → ' + chain[chain.length - 1] : chain.join(' → '));
  });
  const up = pl.mode === 'set' ? list.some(x => pl.val > x.cur.v) : pl.val > 0;
  const go = await ask({ title: 'Schedule ' + (list.length * tm.at.length) + ' change(s)?', ok: 'Schedule', danger: up,
    body: tm.at.map(d => cdBplWhen(d.toISOString())).join(', ') + ':  ' + cdBplHow({ ...pl, cap_major: cap })
      + '\n\n' + lines.join('\n') + (list.length > 10 ? '\n…and ' + (list.length - 10) + ' more' : '')
      + '\n\nCounted from the live budget at that moment — a change by hand in between is respected.'
      + '\nYou get a Telegram message after each run.' });
  if (!go) return;

  const rows = [];
  for (const d of tm.at) for (const x of list) rows.push({
    account_id: String(cdAcc).replace(/^act_/, ''), team_name: typeof currentTeam !== 'undefined' ? currentTeam : null,
    obj_id: String(x.id), obj_kind: x.kind === 'campaign' ? 'campaign' : 'ad set', obj_name: x.name,
    mode: pl.mode, val: pl.val, cap_major: cap, run_at: d.toISOString() });
  const { error } = await sb.from('fb_budget_plan').insert(rows);
  if (error) {
    toast(/fb_budget_plan|does not exist|schema cache/i.test(error.message || '')
      ? 'Scheduling is not set up yet — run FB_BUDGET_PLAN.sql in Supabase.' : 'Could not schedule: ' + error.message, 'error', 9000);
    return;
  }
  toast('Scheduled ' + rows.length + ' budget change(s)', 'ok');
  await cdBplLoad();
  cdPaint();
};

window.cdBplShow = async function (id) {
  const pl = cdBplFor(id);
  if (!pl.length) return;
  const name = pl[0].obj_name || id;
  const go = await ask({ title: '⏰ ' + (name.length > 40 ? '…' + name.slice(-39) : name), ok: 'Cancel all', danger: true,
    body: pl.map(p => cdBplWhen(p.run_at) + '   ' + cdBplHow(p)).join('\n') + '\n\nCancel these scheduled changes?' });
  if (!go) return;
  const { error } = await sb.from('fb_budget_plan').update({ status: 'cancelled' })
    .in('id', pl.map(p => Number(p.id))).eq('status', 'pending');
  if (error) { toast('Could not cancel: ' + error.message, 'error'); return; }
  toast('Cancelled ' + pl.length, 'ok');
  await cdBplLoad();
  cdPaint();
};
</script>
