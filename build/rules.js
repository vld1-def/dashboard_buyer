<script>
/* ══════════════════════════════════════════════════════════════════
   ПРАВИЛА АВТОМАТИЧНОГО ВИМИКАННЯ — сторона дашборда

   Тут лише редактор і журнал. Рішення ухвалює функція fb-rules за
   розкладом: браузер для цього не годиться — його закривають.

   Правила лежать у team_settings під ключем fb_rules, одним об'єктом:
   { rules: [...] }. Окремої таблиці немає навмисно
   — правил одиниці, вони цілком налаштування, і зайвий SQL-крок при
   встановленні коштував би дорожче за користь.

   ІМЕНА МЕТРИК МУСЯТЬ ЗБІГАТИСЬ із METRICS у функції. Розійдуться — і
   правило тихо перестане перевірятись: функція просто відкине умову з
   незнайомою метрикою. Тому список тут один і той самий, і будь-яка
   зміна робиться в двох місцях одночасно.
   ══════════════════════════════════════════════════════════════════ */

/* Підказки тут не прикраса. Під словом CTR у Facebook живуть дві різні
   цифри: «CTR (all)» рахує будь-який клік по оголошенню, «CTR (link
   click-through rate)» — лише переходи за посиланням. Ми міряємо друге,
   і воно в рази менше. Поріг, виставлений за першою міркою, вимикає
   геть усе, що перейшло поріг спенду, — і виглядає це як поломка
   правил, хоч правило чесно зробило, що написано. */
const RL_METRICS = [
  { k: 'cpc_link',    label: 'Cost per link click', money: true,
    tip: 'Spend ÷ link clicks' },
  { k: 'cpl',         label: 'Cost per lead',       money: true,
    tip: 'Spend ÷ leads. A lead is the pixel lead event' },
  { k: 'cpm',         label: 'CPM',                 money: true,
    tip: 'Spend per 1000 impressions' },
  { k: 'spend',       label: 'Spend today',         money: true,
    tip: 'Spent today, in the account currency' },
  { k: 'ctr_link',    label: 'Link CTR, %',
    tip: 'Link clicks ÷ impressions, in percent — not Facebook’s “CTR (all)”, '
       + 'which also counts likes and clicks on the page. Usually under 5%, '
       + 'so a threshold like 30 matches almost everything' },
  { k: 'leads',       label: 'Leads',
    tip: 'Pixel lead events today' },
  /* Реєстрація й покупка — ті самі числа, що в колонках Reg і Result
     у Кампаніях. Facebook віддає кожну з них кількома іменами одразу
     (complete_registration і offsite_conversion.fb_pixel_complete_
     registration — це та сама реєстрація), тож рахується найточніший
     збіг і тільки він: складені, вони дали б подвійне число. */
  { k: 'cpr',         label: 'Cost per registration', money: true,
    tip: 'Spend ÷ registrations. Spent something and got none — the cost is ∞, '
       + 'so a rule like “> $5” catches it' },
  { k: 'regs',        label: 'Registrations',
    tip: 'Completed registrations today. No registration event at all counts as 0, '
       + 'not as “unknown”' },
  { k: 'cpp',         label: 'Cost per purchase', money: true,
    tip: 'Spend ÷ purchases. Spent something and got none — the cost is ∞' },
  { k: 'purchases',   label: 'Purchases',
    tip: 'Purchase events today' },
  /* ІНСТАЛИ ОКРЕМО ВІД ЛІДІВ. Facebook віддає апковій кампанії подію
     mobile_app_install і не віддає 'lead' ніколи — тож міряти апку
     ціною ліда означало міряти її нулем. Доти цих двох рядків тут не
     було взагалі, і правило на апку написати було ніяк. */
  { k: 'cpi',         label: 'Cost per install', money: true,
    tip: 'Spend ÷ app installs. An app campaign has no lead events at all, '
       + 'so this is the one to measure it by \u2014 not cost per lead' },
  { k: 'installs',    label: 'App installs',
    tip: 'Mobile app install events today' },
  { k: 'link_clicks', label: 'Link clicks',
    tip: 'Clicks that went to the link, not every click on the ad' },
  { k: 'imps',        label: 'Impressions' }
];
const RL_OPS = ['>', '>=', '<', '<=', '='];
const RL_LEVELS = [
  { k: 'ad',       label: 'Ad' },
  { k: 'adset',    label: 'Ad set' },
  { k: 'campaign', label: 'Campaign' }
];
/* Те, що Facebook називає конверсіями. Список навмисно короткий: усе
   інше (перегляди, реакції) лідом не є, і мовчки додавати його в
   знаменник ціни ліда означало б робити правила безглуздими. */
let rlRules = [], rlEdit = null, rlLog = [], rlLoaded = false;
/* КАБІНЕТИ, ЯКІ ПРАВИЛА НЕ ПЕРЕВІРЯЮТЬ. «додав би в rules, які каби не
   перевіряти». Один список на всі правила (а не поле в кожному): кабінет
   на тесті чи під ручним контролем виключають цілком, і правити заради
   цього кожне правило — зайве. Лежить поруч із правилами, у тому самому
   записі fb_rules: { rules, skip }. fb-rules такі кабінети пропускає. */
let rlSkip = [];

/* ═══ ПРАВИЛО ПІД КРЕАТИВ ═══
   Пара до fb-rules (crKey/crHit там): правило з полем Creatives діє
   лише на оголошення цих креативів, а загальні правила такі оголошення
   пропускають — вимикати їх може тільки власне правило. Звіряння те
   саме, що на сервері: без регістру, «-» = «_», без розширення файлу,
   цілим шматком (KG_JS_674_1 не чіпає KG_JS_674_10). */
const rlCrKey = v => String(v == null ? '' : v).trim().toLowerCase()
  .replace(/\.(mp4|mov|m4v|webm|avi|jpe?g|png|gif|webp)$/, '').replace(/[-\s]+/g, '_');
function rlCrHit(crs, name) {
  const n = rlCrKey(name);
  if (!n || !crs || !crs.length) return false;
  return crs.some(c => { const k = rlCrKey(c);
    return n === k || new RegExp('(^|[^a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      + '([^a-z0-9]|$)').test(n); });
}
const rlOwn = r => r && r.on !== false && Array.isArray(r.crs) && r.crs.length > 0;
/* Які ввімкнені правила стережуть цей креатив — для значка 🛡 у
   Creative Analyzer. Повертає індекси в rlRules. */
window.rlRulesFor = function (cid) {
  return rlRules.map((r, i) => rlOwn(r) && rlCrHit(r.crs, cid) ? i : -1).filter(i => i >= 0);
};
/* Правила для значка в Creative Analyzer — без панелі, без журналу й
   без кабінетів: лише сам список. rlLoaded не чіпаємо, тож коли панель
   відкриють, вона завантажить усе своє як звичайно. */
let rlPeek = null;
window.rlRulesPeek = function () {
  if (rlLoaded) return Promise.resolve();
  if (!rlPeek) rlPeek = (async () => {
    try {
      const raw = await getTeamSetting('fb_rules');
      const v = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
      if (!rlLoaded) rlRules = Array.isArray(v.rules) ? v.rules : [];
    } catch (e) { /* немає правил — значка не буде */ }
  })();
  return rlPeek;
};
/* Відкрити правило з іншої сторінки: FB LIVE → Rules → форма. */
window.rlOpenRule = async function (i) {
  if (typeof navGo === 'function') navGo('cabinets');
  rlPanel(true);
  await rlInit();
  if (rlRules[i] && typeof rlOpen === 'function') rlOpen(i);
};
/* Рядки про сам прогін (level='run'). Лежать у тому самому журналі,
   але показуються окремо: вони не дія, а відповідь на питання «а чи
   воно взагалі ходить». */
let rlRuns = [];

const rlEsc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/* ── ПАНЕЛЬ ПРАВОРУЧ, а не сторінка ──
   Правила про той самий парк кабінетів, тож і живуть на його сторінці —
   поруч із карткою кабінета й тим самим рухом: натиснув, воно виїхало.
   Праве місце одне, тому картка кабінета при цьому закривається: дві
   панелі поруч розчавили б таблицю, заради якої сторінку й відкривали. */
window.rlPanel = function (want) {
  const box = document.getElementById('rules-panel');
  if (!box) return;
  const open = want === undefined ? box.classList.contains('hidden') : !!want;
  box.classList.toggle('hidden', !open);
  document.getElementById('cab-rules-btn')?.classList.toggle('is-on', open);
  if (open) {
    // Праве місце одне: Сторінки й правила взаємно виключаються.
    if (typeof pgPanel === 'function') pgPanel(false);
    if (typeof cabSel !== 'undefined' && cabSel) { cabSel = null; cabRender(); }
    rlInit();
  }
};

window.rlInit = async function () {
  if (rlLoaded) { rlPaint(); return; }
  rlLoaded = true;
  try {
    const raw = await getTeamSetting('fb_rules');
    const v = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
    rlRules = Array.isArray(v.rules) ? v.rules : [];
    rlSkip = Array.isArray(v.skip) ? v.skip.map(x => String(x).replace(/^act_/, '').trim()).filter(Boolean) : [];
  } catch (e) { /* немає налаштування — починаємо з чистого */ }
  rlPaint();
  rlLogLoad();
  rlCabsLoad();
};

/* ══ ЧИ Є ТАКИЙ КАБІНЕТ ══

   Поле «Cabinets» — вільний текст, і помилка в ньому нічим не
   видна: назва замість ID, зайва цифра — і правило мовчки не діє
   НІДЕ, а в списку стоїть спокійне «1 cabinet(s)». Функція бере
   кабінети лише свого автора, тож і звіряємо з тими самими: твоїми.

   null — ще не завантажили (тоді й не лякаємо попередженням). */
let rlCabs = null;

async function rlCabsLoad() {
  try {
    let q = sb.from('fb_accounts').select('account_id,name,status,missing_since,created_by');
    if (window.myUid) q = q.eq('created_by', window.myUid);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    rlCabs = new Map();
    (data || []).forEach(r => {
      if (r.missing_since) return;
      rlCabs.set(String(r.account_id || '').replace(/^act_/, ''),
                 { name: String(r.name || ''), status: String(r.status || '') });
    });
  } catch (e) { rlCabs = null; }
  rlPaint();
  rlCabNote();
}

/* Ті самі стани, за якими стежить функція (CAB_WATCH у fb-rules).
   Кабінет поза ними правила пропускають — і про це теж кажемо. */
const RL_CAB_WATCH = ['active', 'grace', 'unsettled'];

/* Розбір списку: хто знайшовся, кого немає, хто вибув (бан тощо). */
function rlCabCheck(ids) {
  const out = { known: [], unknown: [], off: [] };
  if (!rlCabs) return out;
  ids.forEach(id => {
    const c = rlCabs.get(id);
    if (!c) out.unknown.push(id);
    else if (!RL_CAB_WATCH.includes(c.status)) out.off.push(id);
    else out.known.push(id);
  });
  return out;
}
const rlCabLabel = id => {
  const c = rlCabs && rlCabs.get(id);
  return c && c.name ? c.name + ' (…' + id.slice(-4) + ')' : id;
};

window.rlCabNote = function () {
  const el = document.getElementById('rl-cab-note');
  const inp = document.getElementById('rl-f-cabs');
  if (!el || !inp) return;
  const ids = String(inp.value || '').split(/[,\s]+/)
    .map(x => x.replace(/^act_/, '').trim()).filter(Boolean);
  if (!ids.length) { el.className = 'rl-note'; el.textContent = ''; return; }
  if (!rlCabs) { el.className = 'rl-note'; el.textContent = ''; return; }
  const r = rlCabCheck(ids);
  const parts = [];
  if (r.unknown.length) parts.push('⚠ ' + r.unknown.join(', ')
    + (r.unknown.length > 1 ? ' — not your cabinets' : ' — not one of your cabinets')
    + ': the rule will never touch ' + (r.unknown.length > 1 ? 'them' : 'it'));
  if (r.off.length) parts.push('⚠ ' + r.off.map(id => rlCabLabel(id) + ' is '
    + rlCabs.get(id).status).join(', ') + ' — rules skip it until it is back');
  if (r.known.length) parts.push('✓ ' + r.known.map(rlCabLabel).join(', '));
  el.className = 'rl-note' + (r.unknown.length || r.off.length ? ' is-warn' : '');
  el.textContent = parts.join(' · ');
};

async function rlSave() {
  await setTeamSetting('fb_rules', JSON.stringify({ rules: rlRules, skip: rlSkip }));
  if (typeof setSaved === 'function') setSaved();
}

/* Журнал. Таблиці може ще не бути — тоді просто кажемо про це, а не
   ховаємо порожній блок: інакше «чому тут нічого» лишилось би без
   відповіді. */
async function rlLogLoad() {
  const box = document.getElementById('rl-log');
  if (!box) return;
  try {
    const { data, error } = await sb.from('fb_rule_log')
      .select('at,rule_name,level,entity_name,entity_id,account_id,metrics,dry,ok,error')
      .order('at', { ascending: false }).limit(40);
    if (error) throw new Error(error.message);
    const all = data || [];
    rlRuns = all.filter(r => String(r.level) === 'run');
    rlLog = all.filter(r => String(r.level) !== 'run');
  } catch (e) {
    box.innerHTML = /fb_rule_log|does not exist|schema cache/i.test(e.message)
      ? '<p class="rl-empty">No history table yet — run FB_RULES.sql and it starts filling by itself.</p>'
      : '<p class="rl-empty">Could not read the history: ' + rlEsc(e.message) + '</p>';
    rlRunPaint();
    return;
  }
  rlRunPaint();
  rlLogPaint();
}

/* КОЛИ ПРАВИЛА ПРОХОДИЛИ ОСТАННІЙ РАЗ.

   Доти порожній журнал казав «Nothing yet. Either no rule matched, or
   none of them ran» — тобто сторінка сама зізнавалась, що не вміє
   відрізнити дві протилежні новини. У першій робити нічого не треба,
   у другій — деплой, секрет або розклад.

   Тепер прогін лишає по собі слід навіть коли не зробив нічого, і
   відповідь однозначна. */
function rlRunPaint() {
  const box = document.getElementById('rl-run');
  if (!box) return;
  const r = (rlRuns || [])[0];
  if (!r) {
    box.innerHTML = '<p class="rl-run-no">\u26A0 The rules have never run.'
      + ' Three things, in this order: <b>fb-rules</b> is deployed,'
      + ' <b>RULES_CRON_SECRET</b> is set in its secrets (and in fb-sync too \u2014 it runs'
      + ' them after every sync), and the schedule from <b>FB_RULES.sql</b> exists.'
      + ' <b>Check now</b> above runs them by hand: if that works, it is the schedule'
      + ' that does not.</p>';
    return;
  }
  const m = r.metrics || {};
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(r.at || '')) / 60000));
  const when = mins < 1 ? 'just now' : mins < 60 ? mins + ' min ago'
    : Math.round(mins / 60) + ' h ago';
  const n = v => Number(v) || 0;
  /* Пропущені через застарілий знімок — окремо й голосно: саме вони
     найчастіше й означають «нічого не вимкнулось». */
  const stale = n(m.stale)
    ? ' \u00b7 <b class="rl-run-warn">' + n(m.stale)
      + ' skipped: the snapshot was too old</b>'
    : '';
  /* НА ЧОМУ СУДИЛИ. Правило бере числа просто з Facebook; коли він
     відмовив, воно судить по знімку, який лишив останній Sync now.
     Мовчати про це не можна: «вимкнули по свіжому» і «вимкнули по
     годинному» — різні за вагою новини, а виглядали б однаково.

     Кажемо тільки про відкат. Дописувати «за свіжими даними» до
     кожного прогону означало б привчити не читати цей рядок. */
  const fell = n(m.fell_back)
    ? ' \u00b7 <b class="rl-run-warn">' + n(m.fell_back)
      + ' judged on the last snapshot: Facebook refused</b>'
    : '';
  /* ЗАБАНЕНІ — ОКРЕМО ВІД ВІДКАТУ НА ЗНІМОК. «Facebook відмовив»
     означає «спробуємо наступного разу», а «кабінет забанено» —
     «більше не спробуємо, і це не вада правил». Одним рядком вони
     читались би як одна й та сама неприємність. */
  const gone = n(m.dead)
    ? ' \u00b7 <b class="rl-run-warn">' + n(m.dead)
      + ' cabinet(s) turned out banned \u2014 skipped and marked</b>'
    : '';
  const did = n(m.paused) ? ' \u00b7 ' + n(m.paused) + ' switched off'
    : n(m.would) ? ' \u00b7 ' + n(m.would) + ' reported'
    : ' \u00b7 nothing matched';
  /* \u0423\u0421\u0406 \u041f\u0420\u0410\u0412\u0418\u041b\u0410 \u0412\u0418\u041c\u041a\u041d\u0415\u041d\u0406 \u2014 \u0426\u0415 \u041d\u0415 \u0417\u041b\u0410\u041c\u0410\u041d\u0418\u0419 \u0420\u041e\u0417\u041a\u041b\u0410\u0414. fb-rules \u0431\u0435\u0437
     \u0443\u0432\u0456\u043c\u043a\u043d\u0435\u043d\u0438\u0445 \u043f\u0440\u0430\u0432\u0438\u043b \u0432\u0438\u0445\u043e\u0434\u0438\u0442\u044c \u043e\u0434\u0440\u0430\u0437\u0443 \u0439 \u0441\u043b\u0456\u0434\u0443 \u043f\u0440\u043e \u043f\u0440\u043e\u0433\u0456\u043d \u043d\u0435 \u043b\u0438\u0448\u0430\u0454, \u0442\u043e\u0436
     \u043e\u0441\u0442\u0430\u043d\u043d\u0456\u0439 \u0441\u043b\u0456\u0434 \u0441\u0442\u0430\u0440\u0456\u0454, \u0456 \u0441\u0442\u043e\u0440\u0456\u043d\u043a\u0430 \u043a\u0430\u0437\u0430\u043b\u0430 \u00abthe schedule may have
     stopped\u00bb \u2014 \u0445\u043e\u0447\u0430 \u0440\u043e\u0437\u043a\u043b\u0430\u0434 \u043f\u0440\u0430\u0446\u044e\u0454, \u0430 \u0441\u043f\u0438\u043d\u0438\u043b\u0438 \u043f\u0440\u0430\u0432\u0438\u043b\u0430 \u0440\u0443\u043a\u0430\u043c\u0438. */
  const anyOn = (rlRules || []).some(r => r && r.on !== false);
  const late = mins <= 90 ? ''
    : !anyOn && (rlRules || []).length
      ? ' \u2014 <b class="rl-run-warn">all rules are switched off, so nothing is'
        + ' being checked now</b>'
      : ' \u2014 <b class="rl-run-warn">that is a while ago; the schedule may have'
        + ' stopped</b>';
  /* Коротко: коли, скільки, що зроблено. Довгі пояснення (чому
     пропущено, на чому судили) — у підказці; видно лише короткі
     попередження, щоб рядок не перетворювався на абзац. */
  const warn = [n(m.stale) ? n(m.stale) + ' stale' : '', n(m.fell_back) ? n(m.fell_back) + ' on snapshot' : '',
    n(m.dead) ? n(m.dead) + ' banned' : ''].filter(Boolean).join(' · ');
  const full = ('Checked ' + when + ': ' + n(m.cabinets) + ' cabinet(s), ' + n(m.ads) + ' ad(s)'
    + did + gone + fell + stale + late).replace(/<[^>]*>/g, '');
  box.innerHTML = '<p class="rl-run-ok" title="' + rlEsc(full) + '">\u2713 <b>' + when + '</b> · '
    + n(m.cabinets) + ' cabs · ' + n(m.ads) + ' ads' + did
    + (warn ? ' · <b class="rl-run-warn">' + warn + '</b>' : '')
    + (late ? ' · <b class="rl-run-warn">' + (!anyOn && (rlRules || []).length ? 'all rules off' : 'schedule late?') + '</b>' : '') + '</p>';
}

function rlLogPaint() {
  const box = document.getElementById('rl-log');
  if (!box) return;
  if (!rlLog.length) {
    /* Порожній список тепер означає рівно одне, і яке саме — вирішує
       слід про прогін, а не здогадка. */
    box.innerHTML = (rlRuns || []).length
      ? '<p class="rl-empty">Nothing here: the rules do run, nothing has matched them yet.</p>'
      : '<p class="rl-empty">Nothing yet \u2014 see the line above.</p>';
    return;
  }
  const money = v => '$' + (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('en-US');
  box.innerHTML = rlLog.map(r => {
    const m = r.metrics || {};
    const cpc = Number(m.linkClicks) > 0 ? money(m.spend / m.linkClicks) : '∞';
    const cpl = Number(m.leads) > 0 ? money(m.spend / m.leads) : '∞';
    const mark = r.dry ? '\u{1F441}' : r.ok ? '⛔' : '⚠';
    /* Рядок на дію: знак, назва, спенд, час. Решта — у підказці. */
    const mins = Math.max(0, Math.round((Date.now() - Date.parse(r.at || '')) / 60000));
    const ago = !Number.isFinite(mins) ? '' : mins < 60 ? mins + 'm' : mins < 1440 ? Math.round(mins / 60) + 'h' : Math.round(mins / 1440) + 'd';
    const tip = [r.entity_name || r.entity_id, r.level + (r.account_id ? ' · cab ' + r.account_id : ''),
      'Rule: ' + (r.rule_name || ''), money(m.spend) + ' · click ' + cpc + ' · lead ' + cpl + ' · ' + (Number(m.leads) || 0) + ' lead(s)',
      String(r.at || '').slice(0, 16).replace('T', ' '), r.error ? '⚠ ' + r.error : '',
      r.dry ? 'Report only — nothing was touched' : ''].filter(Boolean).join('\n');
    /* Рішення фул стопу — окремим рядком: креатив і «погано N з M». */
    if (r.level === 'fullstop') {
      const t2 = ['FULL STOP · ' + (r.entity_name || r.entity_id), 'Rule: ' + (r.rule_name || ''),
        'Bad ' + (m.bad || 0) + ' of ' + (m.campaigns || 0) + ' campaigns (' + (m.pct || 0) + '%) ≥ ' + (m.limit || 0) + '%',
        (r.dry ? 'Would stop ' : 'Stopped ' + (m.stopped || 0) + ' of ') + (m.targets || 0) + ' ' + (m.what === 'campaigns' ? 'campaigns' : 'ads') + ' in ' + (m.cabinets || 0) + ' cabinet(s)',
        money(m.spend) + ' · ' + (Number(m.leads) || 0) + ' lead(s) · ' + (Number(m.installs) || 0) + ' install(s)',
        String(r.at || '').slice(0, 16).replace('T', ' '), r.error ? '⚠ ' + r.error : ''].filter(Boolean).join('\n');
      return `<div class="rl-log-row ${r.dry ? 'is-dry' : r.ok ? '' : 'is-bad'}" title="${rlEsc(t2)}">
      <span class="rl-log-m">${r.dry ? '\u{1F9EA}' : r.ok ? '⛔' : '⚠'}</span>
      <span class="rl-log-n"><b>FULL STOP</b> ${rlEsc(r.entity_name || r.entity_id)} · ${m.bad || 0}/${m.campaigns || 0}</span>
      <span class="rl-log-x">${money(m.spend)}</span>
      <span class="rl-log-t">${ago}</span>
    </div>`;
    }
    return `<div class="rl-log-row ${r.dry ? 'is-dry' : r.ok ? '' : 'is-bad'}" title="${rlEsc(tip)}">
      <span class="rl-log-m">${mark}</span>
      <span class="rl-log-n">${rlEsc(r.entity_name || r.entity_id)}</span>
      <span class="rl-log-x">${money(m.spend)}</span>
      <span class="rl-log-t">${ago}</span>
    </div>`;
  }).join('');
}

/* Людською мовою — щоб список правил читався, а не розшифровувався. */
function rlWords(r) {
  const one = (c) => {
    const m = RL_METRICS.find(x => x.k === c.m);
    const v = m && m.money ? '$' + c.v : c.v;
    return (m ? m.label : c.m) + ' ' + c.op + ' ' + v;
  };
  return (r.when || []).map(one).join(r.match === 'any' ? '  OR  ' : '  AND  ')
    + (r.act !== 'cut' && r.level === 'ad' && r.fs && r.fs.on ? '  ·  full stop ≥ ' + r.fs.pct + '%' : '')
    + (r.act === 'cut' && r.cut ? '  →  cut budget ' + (r.cut.unit === '$' ? '$' + r.cut.v : r.cut.v + '%') : '');
}

/* Блок «Never check» угорі панелі: чипи кабінетів і рядок з
   підказками з твоїх кабінетів. Додати — Enter, вибір підказки або
   кнопка; прибрати — ✕ на чипі. Зберігається одразу. */
function rlSkipPaint() {
  const box = document.getElementById('rl-skip');
  if (!box) return;
  const opts = rlCabs ? [...rlCabs.entries()].filter(([id]) => !rlSkip.includes(id))
    .sort((a, b) => String(a[1].name).localeCompare(String(b[1].name), 'en', { numeric: true })) : [];
  box.title = 'Cabinets no rule looks at';
  box.innerHTML = `<div class="rl-skip-row"><span class="rl-skip-h">Never check</span>${rlSkip.map(id => `<span class="rl-skip-chip" title="${rlEsc(id)}">${
        rlEsc(rlCabLabel(id))}<button type="button" onclick="rlSkipDrop('${rlEsc(id)}')" aria-label="Remove">✕</button></span>`).join('')}
      <input id="rl-skip-in" list="rl-skip-all" placeholder="${rlSkip.length ? '+ cabinet' : 'Cabinet name or ID…'}"
        onkeydown="if(event.key==='Enter'){event.preventDefault();rlSkipAdd(this)}" onchange="rlSkipAdd(this)">
      <datalist id="rl-skip-all">${opts.map(([id, c]) =>
        `<option value="${rlEsc(id)}">${rlEsc(c.name || id)}</option>`).join('')}</datalist>
    </div>`;
}
window.rlSkipAdd = async function (inp) {
  const raw = String(inp && inp.value || '').trim();
  if (!raw) return;
  /* Вписали назву, а не ID — шукаємо кабінет за назвою. */
  let ids = raw.split(/[,\s]+/).map(x => x.replace(/^act_/, '').trim()).filter(Boolean);
  if (rlCabs && !ids.every(id => /^\d+$/.test(id))) {
    const hit = [...rlCabs.entries()].find(([, c]) => String(c.name || '').toLowerCase() === raw.toLowerCase());
    ids = hit ? [hit[0]] : ids.filter(id => /^\d+$/.test(id));
  }
  ids = ids.filter(id => !rlSkip.includes(id));
  inp.value = '';
  if (!ids.length) return;
  rlSkip.push(...ids);
  await rlSave();
  rlSkipPaint();
  const bad = rlCabCheck(ids).unknown;
  if (bad.length && typeof toast === 'function')
    toast('Saved, but ' + bad.join(', ') + ' is not one of your cabinets', 'warn');
  document.getElementById('rl-skip-in')?.focus();
};
window.rlSkipDrop = async function (id) {
  rlSkip = rlSkip.filter(x => x !== id);
  await rlSave();
  rlSkipPaint();
};

function rlPaint() {
  rlSkipPaint();
  const box = document.getElementById('rl-list');
  if (!box) return;
  if (!rlRules.length && rlEdit == null) {
    box.innerHTML = '<p class="rl-empty">No rules yet. Press “+ Rule” — the first one starts in report-only mode.</p>';
    return;
  }
  /* КОМПАКТНО. «інформативний шум у цьому блоці». Правило — два рядки:
     вимикач · назва · мітка live/report · рівень, і під ними умова.
     Поріг спенду, гео, кабінети й креативи — у підказці рядка (вони
     потрібні, коли питають «чому», а не щоразу). Edit і Delete —
     іконками при наведенні. Попередження (невідомий кабінет) лишається
     видимим: його мовчання й ховало правило, що не діяло ніде. */
  const plain = h => String(h || '').replace(/<[^>]*>/g, '').replace(/^\s*·\s*/, '');
  box.innerHTML = rlRules.map((r, i) => {
    if (i === rlEdit) return rlForm(r, i);
    const lvl = (RL_LEVELS.find(l => l.k === r.level) || RL_LEVELS[0]).label;
    const scope = ['from $' + (r.minSpend == null ? 10 : r.minSpend) + ' spent',
      (r.geo || []).length ? 'geo ' + r.geo.join('/') : 'any geo',
      r.nameHas ? 'FB name has “' + r.nameHas + '”' : '',
      plain(rlCabScope(r.cabs)), plain(rlCrScope(r))].filter(Boolean).join(' · ');
    const bad = (r.cabs || []).length ? rlCabCheck(r.cabs).unknown.length : 0;
    const geo = (r.geo || []).length ? r.geo.join('/') : '';
    return `<div class="rl-row ${r.on === false ? 'is-off' : ''}" title="${rlEsc(scope)}">
      <div class="rl-row-top">
        <button type="button" class="rl-tog${r.on === false ? '' : ' is-on'}" onclick="rlToggle(${i})"
          role="switch" aria-checked="${r.on !== false}" title="${r.on === false ? 'Switched off — click to switch on' : 'Switched on — click to switch off'}"><i></i></button>
        <span class="rl-name">${rlEsc(r.name || 'rule')}</span>
        <span class="rl-mode ${r.dry === false ? 'is-live' : ''}" title="${r.dry === false
          ? (r.act === 'cut' ? 'Live: changes budgets' : 'Live: switches things off') : 'Report only: writes a line, touches nothing'}">${r.dry === false ? 'live' : 'report'}</span>
        ${rlCutBadge(r) ? `<span class="rl-lvl is-cut" title="Cuts the daily budget once (again only after it was changed by hand)">${rlEsc(rlCutBadge(r))}</span>` : ''}
        <span class="rl-lvl">${rlEsc(lvl)}</span>
        ${geo ? `<span class="rl-lvl">${rlEsc(geo)}</span>` : ''}
        ${rlOwn({ ...r, on: true }) ? '<span class="rl-lvl is-own" title="Only these creatives — general rules leave them alone">🎨 ' + r.crs.length + '</span>' : ''}
        ${bad ? `<span class="rl-warn" title="${bad} cabinet ID(s) are not yours — the rule will not touch them">⚠</span>` : ''}
        <span class="rl-row-acts">
          <button type="button" class="rl-ico" onclick="rlOpen(${i})" title="Edit" aria-label="Edit"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 2.8l2.7 2.7-7.4 7.4H3.1v-2.7z"/></svg></button>
          <button type="button" class="rl-ico is-bad" onclick="rlDrop(${i})" title="Delete" aria-label="Delete"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M6.3 4.5V3h3.4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg></button>
        </span>
      </div>
      <div class="rl-when">${rlEsc(rlWords(r))}</div>
    </div>`;
  }).join('') + (rlEdit === -1 ? rlForm(rlBlank(), -1) : '');
}

/* У списку правил — назви кабінетів, а не «2 cabinet(s)», і голосно
   про ті, яких немає: саме такий рядок і ховав мовчазне правило. */
function rlCabScope(cabs) {
  if (!cabs || !cabs.length) {
    /* «своє правило кабінета перебиває загальне» — як під креатив. */
    const own = new Set();
    (rlRules || []).forEach(o => { if (o && o.on !== false && !o.dry && Array.isArray(o.cabs)) o.cabs.forEach(c => own.add(String(c))); });
    return ' · all cabinets'
      + (rlSkip.length ? ' except ' + rlSkip.length + ' in Never check' : '')
      + (own.size ? ' · <span class="rl-run-warn" title="These cabinets have their own rule — general rules leave them alone">' + own.size + ' with their own rule</span>' : '');
  }
  const r = rlCabCheck(cabs);
  const names = rlCabs ? cabs.filter(id => rlCabs.has(id)).map(rlCabLabel) : [];
  const label = names.length ? names.join(', ') : cabs.length + ' cabinet(s)';
  return ' · ' + rlEsc(label)
    + (r.unknown.length ? ' · <b class="rl-run-warn">⚠ ' + r.unknown.length
        + ' unknown cabinet ID' + (r.unknown.length > 1 ? 's' : '') + '</b>' : '');
}

/* Креативи в рядку правила. Своє правило каже, які саме; загальне —
   скільки креативів воно НЕ чіпає, бо в них своє правило. Без цього
   «чому загальне правило не вимкнуло KG_JS_674» не мало б відповіді. */
function rlCrScope(r) {
  if (Array.isArray(r.crs) && r.crs.length) {
    const shown = r.crs.slice(0, 3).map(rlEsc).join(', ');
    return ' · creatives <b>' + shown + '</b>' + (r.crs.length > 3 ? ' +' + (r.crs.length - 3) : '');
  }
  const kept = new Set();
  rlRules.forEach(o => { if (rlOwn(o)) o.crs.forEach(c => kept.add(rlCrKey(c))); });
  return kept.size ? ' · <span class="rl-skipcr" title="'
    + rlEsc([...kept].join(', ')) + '">skips ' + kept.size + ' creative' + (kept.size > 1 ? 's' : '')
    + ' with their own rule</span>' : '';
}

/* Поле Creatives у формі: чипи + рядок із підказками з бази креативів.
   Enter, кома чи вибір із підказки додає чип, ✕ — прибирає. */
function rlCrChip(c) {
  return `<span class="rl-cr" data-v="${rlEsc(c)}">${rlEsc(c)}<button type="button"
    onclick="this.parentElement.remove(); rlCrNote()" aria-label="Remove">✕</button></span>`;
}
window.rlCrAdd = function (inp) {
  const box = document.getElementById('rl-f-crs');
  if (!box || !inp) return;
  const have = new Set([...box.querySelectorAll('.rl-cr')].map(x => rlCrKey(x.dataset.v)));
  String(inp.value || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean).forEach(v => {
    if (have.has(rlCrKey(v))) return;
    have.add(rlCrKey(v));
    inp.insertAdjacentHTML('beforebegin', rlCrChip(v));
  });
  inp.value = '';
  rlCrNote();
};
window.rlCrKeyDown = function (ev) {
  if (ev.key === 'Enter' || ev.key === ',') { ev.preventDefault(); rlCrAdd(ev.target); }
  else if (ev.key === 'Backspace' && !ev.target.value) {
    const chips = document.querySelectorAll('#rl-f-crs .rl-cr');
    if (chips.length) { chips[chips.length - 1].remove(); rlCrNote(); }
  }
};
window.rlCrNote = function () {
  const el = document.getElementById('rl-cr-note');
  if (!el) return;
  const n = document.querySelectorAll('#rl-f-crs .rl-cr').length;
  el.textContent = n ? 'Only ads of these creatives — and general rules will leave them alone.'
    : '';
};
function rlCrList() {
  const all = (window.creativesRawDataAll || window.creativesRawData || []).map(d => String(d.cid || '').trim());
  return [...new Set(all.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

/* ═══ FULL STOP — розділ форми, лише для правила на оголошення ═══

   «якщо воно налаштоване на ad — додаємо нашу нову функцію, якщо ні —
   вона не активна». Перемикач «Stop the creative everywhere» вимкнений
   за замовчуванням: доки його не ввімкнули, правило працює як і було.
   Пояснення — підказкою при наведенні («?»), не текстом у блоці:
   «в самому блоці не пояснюй пункти, це займає місце». */
const RL_FS_DEF = { on: false, pct: 50, min: 3, what: 'ads' };
const RL_FS_TIP = {
  on: 'Looks at every active ad with the same creative (the key in the ad name, e.g. KG_000) across all your cabinets, campaign by campaign. A campaign is bad when this rule\'s conditions are true on that creative\'s numbers in it — the "Only from spend" threshold does not apply here. Campaigns with no spend yet are counted, but are never bad.',
  pct: 'Share of bad campaigns among ALL active campaigns with this creative. 9 of 10 = 90% ≥ 50% → the creative is stopped everywhere, including the campaign where it has not started spending.',
  min: 'Stop only when the creative is in at least this many active campaigns, so 1 bad of 1 (100%) does not stop it at once. Set 1 to allow that.',
  what: 'Ads with this creative — only the ads carrying it; the campaigns and other creatives keep running. Whole campaigns — every campaign where it runs, with everything in it.'
};
const rlTip = (k, label) => `<span class="rl-tipq" data-tip="${rlEsc(RL_FS_TIP[k])}">${label} <i class="rl-tipi">?</i></span>`;
function rlFsSec(r) {
  const f = { ...RL_FS_DEF, ...(r.fs || {}) };
  return `<div class="rl-sec${rlSecShut('fs') ? ' is-shut' : ''}" data-sec="fs">
      <h4 class="rl-sec-h" onclick="rlSecToggle(this)" title="Click to hide / show">Full stop</h4>
      <label class="rl-ax is-fs"><input type="checkbox" id="rl-f-fs" ${f.on ? 'checked' : ''} onchange="rlFsFlip()">
        ${rlTip('on', 'Stop the creative everywhere')}</label>
      <div class="rl-form-bot rl-fs-box${f.on ? '' : ' hidden'}" id="rl-fs-box">
        <label class="rl-f"><span class="rl-f-l">${rlTip('pct', 'Bad campaigns ≥ %')}</span>
          <input class="rl-in is-num" id="rl-f-fs-pct" type="number" min="1" max="100" step="1" value="${rlEsc(f.pct)}"></label>
        <label class="rl-f"><span class="rl-f-l">${rlTip('min', 'At least campaigns')}</span>
          <input class="rl-in is-num" id="rl-f-fs-min" type="number" min="1" step="1" value="${rlEsc(f.min)}"></label>
        <label class="rl-f"><span class="rl-f-l">${rlTip('what', 'What to stop')}</span>
          <select class="rl-in" id="rl-f-fs-what">
            <option value="ads" ${f.what !== 'campaigns' ? 'selected' : ''}>Ads with this creative</option>
            <option value="campaigns" ${f.what === 'campaigns' ? 'selected' : ''}>Whole campaigns</option>
          </select></label>
      </div>
    </div>`;
}
window.rlFsFlip = function () {
  const on = !!document.getElementById('rl-f-fs')?.checked;
  document.getElementById('rl-fs-box')?.classList.toggle('hidden', !on);
};
function rlFsFromForm(prev) {
  const box = document.getElementById('rl-f-fs');
  if (!box) return prev || null;          // розділу немає (не Ad) — лишаємо як було
  const n = (id, lo, hi, d) => { const v = Number(document.getElementById(id)?.value); return Number.isFinite(v) && v >= lo && v <= hi ? v : d; };
  return { on: !!box.checked,
           pct: n('rl-f-fs-pct', 1, 100, RL_FS_DEF.pct),
           min: Math.round(n('rl-f-fs-min', 1, 100000, RL_FS_DEF.min)),
           what: document.getElementById('rl-f-fs-what')?.value === 'campaigns' ? 'campaigns' : 'ads' };
}

/* ═══ ДІЯ ПРАВИЛА: ВИМКНУТИ АБО ЗМЕНШИТИ БЮДЖЕТ ═══

   «не стопати, а просто бюджет зменшувати… на якийсь відсоток, чи
   свій вказувати». Одне правило — одна дія, щоб не було плутанини: що
   стоїть у цьому розділі, те правило й робить. Ріже один раз; удруге —
   лише коли бюджет змінили (повернули руками), а оголошення досі погане.
   Full stop вимикає, тож у правилі на бюджет його немає. */
function rlActSec(r) {
  const cut = r.act === 'cut';
  const c = { v: 30, unit: '%', ...(r.cut || {}) };
  return `<div class="rl-sec${rlSecShut('act') ? ' is-shut' : ''}" data-sec="act">
      <h4 class="rl-sec-h" onclick="rlSecToggle(this)" title="Click to hide / show">Action</h4>
      <div class="rl-seg" id="rl-f-act" data-v="${cut ? 'cut' : 'stop'}">
        <button type="button" class="${cut ? '' : 'is-on is-red'}" data-a="stop" onclick="rlActSet('stop')">⛔ Stop the ad</button>
        <button type="button" class="${cut ? 'is-on is-amb' : ''}" data-a="cut" onclick="rlActSet('cut')">📉 Cut the budget</button>
      </div>
      <div class="rl-form-bot rl-cut-box${cut ? '' : ' hidden'}" id="rl-cut-box">
        <label class="rl-f"><span class="rl-f-l" title="Cut once. Again only when the budget was changed after that (e.g. put back by hand) and the ad is still bad. The budget is cut where it lives: the campaign (CBO) or the ad set (ABO); several bad ads under one budget = one cut per check.">Cut by <i class="rl-tipi">?</i></span>
          <span class="rl-cut-in"><input class="rl-in is-num" id="rl-f-cut-v" type="number" min="0.01" step="1" value="${rlEsc(c.v)}">
          <span class="rl-mini-seg" id="rl-f-cut-u" data-v="${c.unit === '$' ? '$' : '%'}">
            <b class="${c.unit === '$' ? '' : 'is-on'}" onclick="rlCutUnit('%')">%</b><b class="${c.unit === '$' ? 'is-on' : ''}" onclick="rlCutUnit('$')">$</b></span></span></label>
      </div>
    </div>`;
}
window.rlActSet = function (a) {
  const seg = document.getElementById('rl-f-act'); if (!seg) return;
  seg.dataset.v = a;
  seg.querySelectorAll('button').forEach(b => {
    const on = b.dataset.a === a;
    b.classList.toggle('is-on', on);
    b.classList.toggle('is-red', on && a === 'stop');
    b.classList.toggle('is-amb', on && a === 'cut');
  });
  document.getElementById('rl-cut-box')?.classList.toggle('hidden', a !== 'cut');
  document.querySelector('.rl-sec[data-sec="fs"]')?.classList.toggle('hidden', a === 'cut');
  const lab = document.getElementById('rl-f-live-l');
  if (lab) lab.textContent = a === 'cut' ? 'Allowed to change budgets' : 'Allowed to switch things off';
};
window.rlCutUnit = function (u) {
  const seg = document.getElementById('rl-f-cut-u'); if (!seg) return;
  seg.dataset.v = u;
  seg.querySelectorAll('b').forEach(b => b.classList.toggle('is-on', b.textContent === u));
};
function rlCutFromForm() {
  const u = document.getElementById('rl-f-cut-u')?.dataset.v === '$' ? '$' : '%';
  const v = Number(document.getElementById('rl-f-cut-v')?.value);
  const ok = Number.isFinite(v) && v > 0 && (u === '$' || v <= 90);
  return { v: ok ? v : (u === '%' ? 30 : 10), unit: u };
}
/* Мітка в списку: «📉 −30%» / «📉 −$20». */
function rlCutBadge(r) {
  if (r.act !== 'cut' || !r.cut) return '';
  return '📉 −' + (r.cut.unit === '$' ? '$' + r.cut.v : r.cut.v + '%');
}

function rlBlank() {
  return { id: 'r' + Date.now().toString(36), name: '', on: true, dry: true,
           level: 'ad', match: 'all', minSpend: 10,
           when: [{ m: 'cpc_link', op: '>', v: 1.5 }], cabs: [], nameHas: '', geo: [], crs: [] };
}

/* «пункти можна було приховувати і відкривати». Клік по заголовку
   розділу ховає його вміст; що згорнуто — пам'ятаємо в браузері
   (налаштування робочого місця, не дані команди). За замовчуванням
   усе відкрите: нове правило мусить бути видно цілим. */
let rlShut = null;
function rlShutGet() {
  if (rlShut) return rlShut;
  try { rlShut = new Set(JSON.parse(localStorage.getItem('rl_shut') || '[]')); } catch (e) { rlShut = new Set(); }
  return rlShut;
}
function rlSecShut(k) { return rlShutGet().has(k); }
window.rlSecToggle = function (h) {
  const sec = h.closest('.rl-sec'); if (!sec) return;
  const k = sec.getAttribute('data-sec'), s = rlShutGet();
  const shut = sec.classList.toggle('is-shut');
  if (k) { shut ? s.add(k) : s.delete(k); try { localStorage.setItem('rl_shut', JSON.stringify([...s])); } catch (e) {} }
};

function rlForm(r, i) {
  /* Звʼязка між умовами стоїть МІЖ ними, а не лише в селекті нагорі:
     правило читають згори вниз, і «усі одразу» чи «будь-яка» —
     найважливіше слово в цьому читанні. */
  const join = r.match === 'any' ? 'or' : 'and';
  const cond = (c, k) => `${k ? `<div class="rl-join">${join}</div>` : ''}<div class="rl-cond">
      <select class="rl-in" data-f="m" data-k="${k}"
        title="${rlEsc((RL_METRICS.find(m => m.k === c.m) || {}).tip || '')}">
        ${RL_METRICS.map(m => `<option value="${m.k}" ${c.m === m.k ? 'selected' : ''}>${m.label}</option>`).join('')}
      </select>
      <select class="rl-in is-op" data-f="op" data-k="${k}">
        ${RL_OPS.map(o => `<option value="${o}" ${c.op === o ? 'selected' : ''}>${o}</option>`).join('')}
      </select>
      <input class="rl-in is-num" data-f="v" data-k="${k}" type="number" step="0.01" value="${rlEsc(c.v)}">
      ${(r.when.length > 1) ? `<button type="button" class="rl-mini is-bad" title="Remove this condition" onclick="rlCondDrop(${k})">✕</button>` : ''}
    </div>`;
  return `<div class="rl-form" id="rl-form">

    <div class="rl-sec${rlSecShut('rule') ? ' is-shut' : ''}" data-sec="rule">
      <h4 class="rl-sec-h" onclick="rlSecToggle(this)" title="Click to hide / show">The rule</h4>
      <div class="rl-form-top">
        <input class="rl-in is-full" id="rl-f-name" placeholder="Rule name — e.g. Expensive link clicks" value="${rlEsc(r.name)}">
        <label class="rl-f"><span class="rl-f-l">Looks at</span>
          <select class="rl-in" id="rl-f-level" onchange="rlMatchFlip()">
            ${RL_LEVELS.map(l => `<option value="${l.k}" ${r.level === l.k ? 'selected' : ''}>${l.label}</option>`).join('')}
          </select></label>
        <label class="rl-f"><span class="rl-f-l">Conditions must</span>
          <select class="rl-in" id="rl-f-match" onchange="rlMatchFlip()">
            <option value="all" ${r.match !== 'any' ? 'selected' : ''}>all match</option>
            <option value="any" ${r.match === 'any' ? 'selected' : ''}>any match</option>
          </select></label>
      </div>
    </div>

    <div class="rl-sec${rlSecShut('when') ? ' is-shut' : ''}" data-sec="when">
      <h4 class="rl-sec-h" onclick="rlSecToggle(this)" title="Click to hide / show">When</h4>
      <div class="rl-conds" id="rl-conds">${r.when.map(cond).join('')}</div>
      <button type="button" class="rl-mini" onclick="rlCondAdd()">+ condition</button>
    </div>
${rlActSec(r)}
${r.level === 'ad' ? rlFsSec(r).replace('<div class="rl-sec', r.act === 'cut' ? '<div class="hidden rl-sec' : '<div class="rl-sec') : ''}

    <div class="rl-sec${rlSecShut('where') ? ' is-shut' : ''}" data-sec="where">
      <h4 class="rl-sec-h" onclick="rlSecToggle(this)" title="Click to hide / show">Where it applies</h4>
      <div class="rl-form-bot">
        <label class="rl-f"><span class="rl-f-l">Only from spend</span>
          <span class="rl-pre"><input class="rl-in is-num" id="rl-f-min" type="number" step="0.5" min="0.01" value="${rlEsc(r.minSpend == null ? 10 : r.minSpend)}"></span></label>
        <label class="rl-f"><span class="rl-f-l">Geo (blank = any)</span>
          <input class="rl-in" id="rl-f-geo" placeholder="KG, UZ"
            title="Two-letter country codes. Taken from the name in Facebook — the ad's, its ad set's or its campaign's — because Facebook does not report a country on an ad row. The code must stand on its own: Mostbet_KG and KG_15323 match, MostbetKG does not."
            oninput="rlGeoNote()" value="${rlEsc((r.geo || []).join(', '))}"></label>
        <!-- Назва правила ні на що не впливає, а виглядає як
             налаштування: «BR CLICK» без кодів торкнеться всіх гео. Одне
             таке правило вже вимкнуло TJ, і зрозуміти це ззовні було
             неможливо. Тому поле каже про себе саме. -->
        <span id="rl-geo-note" class="rl-note"></span>
        ${r.nameHas ? `<label class="rl-f"><span class="rl-f-l">Old name filter</span>
          <span class="rl-in" style="display:flex;align-items:center;gap:.5rem">
            <span class="font-mono truncate" title="This rule still only looks at names containing this text. The field was replaced by Geo; the filter is kept so the rule does not silently start covering everything.">“${rlEsc(r.nameHas)}”</span>
            <button type="button" class="rl-mini is-bad" onclick="rlDropHas()">✕</button>
          </span></label>` : ''}
        <label class="rl-f"><span class="rl-f-l">Cabinets (blank = all)</span>
          <input class="rl-in is-wide" id="rl-f-cabs" placeholder="1149896616961527, 778"
            oninput="rlCabNote()" value="${rlEsc((r.cabs || []).join(', '))}"></label>
        <span id="rl-cab-note" class="rl-note"></span>
        <label class="rl-f"><span class="rl-f-l">Creatives (blank = all)</span>
          <span class="rl-in is-wide rl-crs" id="rl-f-crs" onclick="this.querySelector('input').focus()">${
            (r.crs || []).map(rlCrChip).join('')}<input list="rl-cr-all" placeholder="KG_JS_674, …"
              onkeydown="rlCrKeyDown(event)" onchange="rlCrAdd(this)" onblur="rlCrAdd(this)"></span></label>
        <datalist id="rl-cr-all">${rlCrList().map(c => `<option value="${rlEsc(c)}">`).join('')}</datalist>
        <span id="rl-cr-note" class="rl-note"></span>
      </div>
    </div>

    <div class="rl-sec${rlSecShut('may') ? ' is-shut' : ''}" data-sec="may">
      <h4 class="rl-sec-h" onclick="rlSecToggle(this)" title="Click to hide / show">What it may do</h4>
      <!-- Єдиний перемикач у формі, після якого реклама справді
           вимикається. Підпис під ним каже, що буде, якщо його НЕ
           чіпати: без цього «report only» лишалось жаргоном. -->
      <label class="rl-ax"><input type="checkbox" id="rl-f-live" ${r.dry === false ? 'checked' : ''}>
        <span id="rl-f-live-l">${r.act === 'cut' ? 'Allowed to change budgets' : 'Allowed to switch things off'}</span></label>
    </div>

    <div class="rl-form-acts">
      <button type="button" class="rl-btn is-main" onclick="rlPut(${i})">Save</button>
      <button type="button" class="rl-btn" onclick="rlCancel()">Cancel</button>
    </div>
  </div>`;
}

/* Читаємо форму щоразу з DOM, а не тримаємо чернетку в пам'яті: одне
   джерело правди й жодних розбіжностей між тим, що бачить людина, і
   тим, що збережеться. */
function rlFromForm() {
  const conds = [...document.querySelectorAll('#rl-conds .rl-cond')].map(el => ({
    m: el.querySelector('[data-f="m"]').value,
    op: el.querySelector('[data-f="op"]').value,
    v: Number(el.querySelector('[data-f="v"]').value)
  })).filter(c => Number.isFinite(c.v));
  const min = Number(document.getElementById('rl-f-min')?.value);
  return {
    name: String(document.getElementById('rl-f-name')?.value || '').trim(),
    level: document.getElementById('rl-f-level')?.value || 'ad',
    match: document.getElementById('rl-f-match')?.value === 'any' ? 'any' : 'all',
    minSpend: Number.isFinite(min) && min > 0 ? min : 10,
    dry: !document.getElementById('rl-f-live')?.checked,
    /* Спадкове поле лишаємо як є: мовчки його прибрати означало б
       розширити правило, яке вміє вимикати оголошення. Прибрати можна
       кнопкою — свідомо. */
    nameHas: String((rlEdit >= 0 ? (rlRules[rlEdit] || {}) : {}).nameHas || '').trim(),
    geo: String(document.getElementById('rl-f-geo')?.value || '')
      .split(/[,\s]+/).map(x => x.trim().toUpperCase())
      .filter(x => /^[A-Z]{2}$/.test(x)),
    cabs: String(document.getElementById('rl-f-cabs')?.value || '')
      .split(/[,\s]+/).map(x => x.replace(/^act_/, '').trim()).filter(Boolean),
    /* Креативи — і з чипів, і те, що ще лишилось недописаним у рядку:
       натиснути Save, не тиснучи Enter, — звична річ. */
    crs: [...new Set([...document.querySelectorAll('#rl-f-crs .rl-cr')].map(x => x.dataset.v)
      .concat(String(document.querySelector('#rl-f-crs input')?.value || '').split(/[,;\n]+/))
      .map(x => String(x || '').trim()).filter(Boolean))],
    when: conds,
    act: document.getElementById('rl-f-act')?.dataset.v === 'cut' ? 'cut' : 'stop',
    cut: document.getElementById('rl-f-act')?.dataset.v === 'cut' ? rlCutFromForm() : null,
    fs: rlFsFromForm((rlEdit >= 0 ? (rlRules[rlEdit] || {}) : {}).fs)
  };
}

/* Прибрати спадковий фільтр по назві — свідомо й окремою дією.
   Він обмежував правило, тож зникнути сам, разом із полем, не мав
   права: правило, яке вміє вимикати оголошення, мовчки розширювати
   не можна. */
/* ЩО САМЕ ЗРОБИТЬ ЦЕ ПОЛЕ.

   Два випадки, які ззовні виглядають однаково, а значать протилежне:

     порожньо        правило торкнеться ВСІХ гео. Назва «BR CLICK» тут
                     не рахується — вона просто підпис;
     «BRA», «br1»    не код гео. Раніше такі токени мовчки викидались,
                     і людина була певна, що фільтр стоїть, а фільтра
                     не було зовсім.

   Перший випадок нормальний, якщо його вибрали свідомо; другий —
   майже завжди помилка. Тому пишемо обидва, під полем, поки друкують. */
window.rlGeoNote = function () {
  const el = document.getElementById('rl-geo-note');
  const inp = document.getElementById('rl-f-geo');
  if (!el || !inp) return;
  const raw = String(inp.value || '').split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
  const good = raw.filter(x => /^[A-Za-z]{2}$/.test(x));
  const bad = raw.filter(x => !/^[A-Za-z]{2}$/.test(x));
  if (bad.length) {
    el.className = 'rl-note is-warn';
    el.textContent = bad.join(', ') + (bad.length > 1 ? ' — не коди гео' : ' — не код гео')
      + ' (треба дві літери), їх пропущено'
      + (good.length ? '. Лишиться: ' + good.join(', ').toUpperCase()
                     : '. Фільтра не буде — правило візьме всі гео');
    return;
  }
  if (!good.length) {
    el.className = 'rl-note';
    el.textContent = '';
    return;
  }
  // «ці текста видали» — коли все гаразд, під полем нічого не пишемо.
  el.className = 'rl-note';
  el.textContent = '';
};

window.rlDropHas = function () {
  if (rlEdit >= 0 && rlRules[rlEdit]) { rlRules[rlEdit].nameHas = ''; rlPaint(); }
};

window.rlAdd = function () { rlEdit = -1; rlPaint(); rlGeoNote(); rlCabNote(); rlCrNote(); };
window.rlOpen = function (i) { rlEdit = i; rlPaint(); rlGeoNote(); rlCabNote(); rlCrNote(); };
window.rlCancel = function () { rlEdit = null; rlPaint(); };

/* AND/OR підписаний між умовами, тож зміна селекта мусить перемалювати
   форму: інакше поруч із «or» лишиться стояти «and». */
window.rlMatchFlip = function () { rlDraft(rlFromForm()); };

window.rlCondAdd = function () {
  const draft = rlFromForm();
  draft.when.push({ m: 'cpl', op: '>', v: 2.5 });
  rlDraft(draft);
};
window.rlCondDrop = function (k) {
  const draft = rlFromForm();
  draft.when.splice(k, 1);
  if (!draft.when.length) draft.when = [{ m: 'cpc_link', op: '>', v: 1.5 }];
  rlDraft(draft);
};
// Перемальовуємо саму лише форму: список правил під нею не змінювався.
function rlDraft(draft) {
  const i = rlEdit;
  const keep = i >= 0 ? { ...rlRules[i], ...draft } : { ...rlBlank(), ...draft };
  const box = document.getElementById('rl-form');
  if (box) box.outerHTML = rlForm(keep, i);
  rlGeoNote(); rlCabNote(); rlCrNote();
}

window.rlPut = async function (i) {
  const v = rlFromForm();
  if (!v.when.length) { if (typeof toast === 'function') toast('A rule needs at least one condition', 'warn'); return; }
  if (!v.name) v.name = rlWords(v) || 'rule';
  /* Зберігаємо все одно — може, кабінет ще не синхронізували. Але
     мовчки не зберігаємо: правило з чужим ID не діятиме там ніде. */
  const bad = rlCabCheck(v.cabs).unknown;
  if (bad.length && typeof toast === 'function')
    toast('Saved, but ' + bad.join(', ') + (bad.length > 1 ? ' are' : ' is')
      + ' not your cabinet — the rule will not touch ' + (bad.length > 1 ? 'them' : 'it'), 'warn');
  const base = i >= 0 ? rlRules[i] : rlBlank();
  const next = { ...base, ...v, on: base.on !== false };
  if (i >= 0) rlRules[i] = next; else rlRules.push(next);
  rlEdit = null;
  await rlSave();
  rlPaint();
};

window.rlToggle = async function (i) {
  rlRules[i].on = rlRules[i].on === false;
  await rlSave();
  rlPaint();
};

window.rlDrop = async function (i) {
  const r = rlRules[i];
  const go = typeof ask === 'function'
    ? await ask({ title: 'Delete the rule?', danger: true, ok: 'Delete',
                  body: `Delete “${r.name || 'rule'}”?\n\nWhat it already switched off stays switched off — `
                      + 'deleting the rule does not turn anything back on.' })
    : confirm('Delete this rule?');
  if (!go) return;
  rlRules.splice(i, 1);
  rlEdit = null;
  await rlSave();
  rlPaint();
};


/* «Check now» рахує й нічого не чіпає — dry:true поверх правил. Це
   свідомо: кнопка, яка вимикає рекламу з першого кліку, рано чи пізно
   буде натиснута випадково. Справжні вимкнення робить розклад. */
window.rlCheck = async function () {
  const note = document.getElementById('rl-note');
  if (note) note.textContent = 'Asking Facebook…';
  try {
    const { data: s } = await sb.auth.getSession();
    const res = await fetch(SUPABASE_URL + '/functions/v1/fb-rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json',
                 Authorization: 'Bearer ' + (s?.session?.access_token || '') },
      body: JSON.stringify({ dry: true })
    });
    const j = await res.json().catch(() => ({}));
    if (res.status === 404) throw new Error('the fb-rules function is not deployed yet');
    if (!res.ok) throw new Error(j.error || 'HTTP ' + res.status);
    /* stale кажемо окремо й першим: «нічого не вимкнулось» через
       застарілий знімок і «нічого не підпало під правила» — це різні
       відповіді, і плутати їх не можна. */
    if (note) note.textContent = `${j.rules || 0} rule(s) · ${j.cabinets || 0} cabinet(s) · `
      + `${j.ads || 0} ad(s) looked at · ${j.would_pause || 0} would be switched off`
      + (j.stale ? ` · ${j.stale} cabinet(s) skipped: the numbers are stale, Facebook was not synced` : '')
      + (j.problems && j.problems.length ? ' · ' + j.problems[0] : '');
    if (typeof toast === 'function')
      toast((j.would_pause || 0) + ' would be switched off — nothing was touched');
    rlLogLoad();
  } catch (e) {
    if (note) note.textContent = 'Could not check: ' + e.message;
    if (typeof toast === 'function') toast('Could not check: ' + e.message, 'error');
  }
};
</script>
