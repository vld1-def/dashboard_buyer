/* ═══════════ ЗАПУСК ІЗ CRM: КОПІЯ КАМПАНІЇ В ІНШИЙ КАБІНЕТ ═══════════

   «щоб воно просто робило копію, і я міг міняти назву. Але щоб не
   публікувало».

   Facebook уміє копіювати кампанію лише в межах одного кабінета. Тому
   тут вона ВІДТВОРЮЄТЬСЯ: читаємо зразок (кампанія → адсети →
   оголошення з креативами) і створюємо те саме в цільовому кабінеті.

   УСЕ СТВОРЮЄТЬСЯ НА ПАУЗІ — кампанія, кожен адсет і кожне оголошення.
   Увімкнути може лише людина. Це не налаштування, а межа функції:
   параметра «створити активним» тут немає.

   КРЕАТИВ. Найнадійніший шлях між кабінетами — готовий пост Сторінки:
   у кожного оголошення є effective_object_story_id, і новий креатив
   посилається на нього. Відео й картинки при цьому не перезаливаються,
   лайки й коментарі лишаються спільними. Якщо поста немає (динамічний
   креатив), пробуємо перенести опис креатива як є — Facebook може
   відмовити, і тоді це оголошення пропускається з його ж поясненням.
   У тому самому кабінеті креатив просто береться за його ID.

   ЩО МОЖЕ НЕ ПЕРЕНЕСТИСЬ, і функція тут ні до чого: піксель або апка
   не видані цільовому кабінету, Сторінка недоступна його токену,
   валюти різні (бюджет — це число у валюті кабінета, тож між різними
   валютами відмовляємо одразу).

   НІЧОГО НЕ ВИДАЛЯЄМО. Якщо частина не створилась, уже створене
   лишається на паузі, а відповідь каже, чого бракує.

   ЯК КЛИКАТИ:
     {"source_account":"1","campaign_id":"2"}                      — лише прочитати зразок
     {"source_account":"1","campaign_id":"2","target_account":"3",
      "name":"New name"}                                            — створити копію на паузі
     {"source_account":"1","campaign_id":"2","snapshot":true}      — знімок для ШАБЛОНУ
     {"spec":{…},"target_account":"3","name":"…",
      "overrides":{"daily_budget":20,"countries":["KG"]},
      "check":true}                                                 — перевірка перед запуском
     те саме без check                                              — запуск шаблону на паузі

   ШАБЛОНИ. «ми пробували, але щось нічого не вийшло». Копія між
   кабінетами ламається не в нашому коді, а на доступах: Сторінка поста
   не видана новому кабінету, піксель чи апка не розшарені, аудиторії
   належать старому кабінету. Facebook каже про це лише ПІСЛЯ спроби —
   і кампанія вже наполовину створена. Тому перед запуском іде
   ПЕРЕВІРКА: що з потрібного новий кабінет справді бачить (Сторінки,
   пікселі, апки), і людина бачить це списком до першого запису.
   Піксель, якого новий кабінет не бачить, підміняється його власним;
   власні аудиторії старого кабінета прибираються з таргетингу.

   Один виклик — один цільовий кабінет: сторінка сама йде по списку й
   показує, що вийшло в кожному.

   Розгортання:
     supabase functions deploy fb-launch
*/

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const GRAPH = 'https://graph.facebook.com/v21.0';
const FN_VERSION = '2026-11-30.5';
const DEADLINE_MS = 120_000;
const MAX_ADSETS = 20;
const MAX_ADS = 60;

type Json = Record<string, any>;

/* Картинка для оголошення-заготовки: темний квадрат 1080×1080 (PNG,
   ~5 КБ). Посилання-оголошенню Facebook потрібна картинка, а взяти її з
   лендингу він часто не може (сторінка закрита від його сканера), і
   картинку за чужою адресою (picture) теж відкидає. Тому заливаємо свою
   в цільовий кабінет (adimages) і ставимо її image_hash. */
const PH_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAABDgAAAQ4CAIAAABjcvvYAAATOklEQVR42u3XMQ0AAAgEsRfBgAL8S8QFYWhSBbddugYAAOCVSAAAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAo6ICAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVFQAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqEgAAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKOiAgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAAAYFRUAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAwKhIAAAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjogIAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUVAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAGBUAAAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAjAoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAIBRAQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAMCoAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAABGBQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAwKgAAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoSAAAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAowIAAGBUAAAAo6ICAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVAAAAowIAABgVFQAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAABgVAAAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAAIwKAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAACAUQEAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAADAqAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAARgUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAMCoAAAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAGBUAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACjAgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAAEYFAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqAAAABgVAADAqEgAAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAAAYFQAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKMCAABgVAAAAKOiAgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAYFQAAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAACMCgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAgFEBAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAEYFAAAwKgAAAHcWqTPB/kBrZH4AAAAASUVORK5CYII=';

function reply(body: Json, status = 200): Response {
  return new Response(JSON.stringify({ fn: FN_VERSION, ...body }),
    { status, headers: { ...CORS, 'content-type': 'application/json' } });
}

/* Причину Graph кладе в тіло. error_user_msg — те, що людина бачить в
   Ads Manager, і воно зазвичай зрозуміліше за message. */
async function graph(path: string, token: string, params: Json = {}, method = 'GET'): Promise<Json> {
  const u = new URL(GRAPH + path);
  const form = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (method === 'GET') u.searchParams.set(k, s); else form.set(k, s);
  }
  const res = await fetch(u.toString(), method === 'GET'
    ? { headers: { Authorization: 'Bearer ' + token } }
    : { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j?.error) {
    const e = j?.error || {};
    const more = [e.error_user_title, e.error_user_msg].filter(Boolean).join(': ');
    throw new Error(String(e.message || 'HTTP ' + res.status) + (more ? ' — ' + more : ''));
  }
  return j;
}

async function rest(base: string, hdr: Json, q: string): Promise<Json[]> {
  const res = await fetch(base + '/rest/v1/' + q, { headers: hdr });
  if (!res.ok) throw new Error(await res.text().catch(() => 'HTTP ' + res.status));
  return await res.json();
}

const bare = (v: unknown) => String(v ?? '').trim().replace(/^act_/, '');

const CAMP_FIELDS = 'id,name,account_id,objective,buying_type,special_ad_categories,'
  + 'special_ad_category_country,bid_strategy,daily_budget,lifetime_budget,'
  + 'smart_promotion_type,is_skadnetwork_attribution';
const ADSET_FIELDS = 'id,name,optimization_goal,billing_event,bid_amount,bid_strategy,'
  + 'daily_budget,lifetime_budget,targeting,promoted_object,attribution_spec,'
  + 'destination_type,end_time,is_dynamic_creative,dsa_beneficiary,dsa_payor';
const AD_FIELDS = 'id,name,adset_id,conversion_domain,tracking_specs,'
  + 'creative{id,name,object_story_id,effective_object_story_id,object_story_spec,'
  + 'asset_feed_spec,url_tags}';

/* Як перенесеться креатив цього оголошення. Окремою функцією: від неї
   залежить, що піде у Facebook, і її перевіряє тест без Facebook. */
function creativePlan(cr: Json, same: boolean): { how: 'same' | 'post' | 'spec' | 'none'; params: Json } {
  const id = String(cr?.id || '');
  if (same && id) return { how: 'same', params: {} };
  const story = String(cr?.effective_object_story_id || cr?.object_story_id || '');
  const tags = cr?.url_tags ? { url_tags: String(cr.url_tags) } : {};
  const name = cr?.name ? { name: String(cr.name).slice(0, 200) } : {};
  if (story) return { how: 'post', params: { ...name, object_story_id: story, ...tags } };
  if (cr?.object_story_spec || cr?.asset_feed_spec) {
    return { how: 'spec', params: { ...name, ...tags,
      ...(cr.object_story_spec ? { object_story_spec: cr.object_story_spec } : {}),
      ...(cr.asset_feed_spec ? { asset_feed_spec: cr.asset_feed_spec } : {}) } };
  }
  return { how: 'none', params: {} };
}

/* Поля нової кампанії. Бюджет і стратегія ставок переносяться лише
   коли бюджет справді на кампанії. Статус — завжди PAUSED. */
function campaignParams(c: Json, name: string): Json {
  const p: Json = {
    name, status: 'PAUSED',
    objective: c.objective,
    buying_type: c.buying_type || undefined,
    special_ad_categories: Array.isArray(c.special_ad_categories) ? c.special_ad_categories : [],
    special_ad_category_country: Array.isArray(c.special_ad_category_country)
      && c.special_ad_category_country.length ? c.special_ad_category_country : undefined,
    smart_promotion_type: c.smart_promotion_type && c.smart_promotion_type !== 'GUIDED_CREATION'
      ? c.smart_promotion_type : undefined,
    is_skadnetwork_attribution: c.is_skadnetwork_attribution === true ? true : undefined
  };
  if (Number(c.daily_budget) > 0) p.daily_budget = c.daily_budget;
  if (Number(c.lifetime_budget) > 0) p.lifetime_budget = c.lifetime_budget;
  if (p.daily_budget || p.lifetime_budget) p.bid_strategy = c.bid_strategy || undefined;
  return p;
}

/* Статус адсета й оголошення. Копія (Copy) — усе на паузі. Шаблон —
   «адсет не вимикай, тільки кампанію»: на паузі лише КАМПАНІЯ, адсети й
   оголошення увімкнені, тож увімкнув кампанію — і все пішло. Нічого не
   крутиться, поки кампанія на паузі. */
function adsetParams(a: Json, campaignId: string, now: number, status = 'PAUSED'): Json {
  const p: Json = {
    name: a.name, campaign_id: campaignId, status,
    optimization_goal: a.optimization_goal, billing_event: a.billing_event,
    targeting: a.targeting, promoted_object: a.promoted_object,
    attribution_spec: a.attribution_spec, destination_type: a.destination_type,
    is_dynamic_creative: a.is_dynamic_creative === true ? true : undefined,
    dsa_beneficiary: a.dsa_beneficiary, dsa_payor: a.dsa_payor
  };
  if (Number(a.bid_amount) > 0) p.bid_amount = a.bid_amount;
  if (Number(a.daily_budget) > 0) p.daily_budget = a.daily_budget;
  if (Number(a.lifetime_budget) > 0) p.lifetime_budget = a.lifetime_budget;
  if (p.daily_budget || p.lifetime_budget) p.bid_strategy = a.bid_strategy || undefined;
  // Старт — лише майбутній (з шаблону його не беремо: там він давно минув).
  const start = Date.parse(String(a.start_time || ''));
  if (Number.isFinite(start) && start > now) p.start_time = new Date(start).toISOString();
  // Кінець у минулому Facebook не прийме; майбутній переносимо як є.
  const end = Date.parse(String(a.end_time || ''));
  if (Number.isFinite(end) && end > now && (!p.start_time || end > start)) p.end_time = a.end_time;
  return p;
}

/* ── ПЕРЕВІРКА ПЕРЕД ЗАПУСКОМ ──
   Що з потрібного шаблону цільовий кабінет справді бачить. Кожен пункт:
   ok / warn (запустимо, але з підміною чи без чогось) / fail (саме це
   й зламає запуск). Якщо Facebook не віддав список (немає прав на
   читання) — пункт «unknown»: не блокуємо, але й не обіцяємо. */
type Check = { level: 'ok' | 'warn' | 'fail' | 'unknown'; text: string };
/* page: випадкова Сторінка цільового кабінета для оголошень, чия Сторінка
   йому недоступна; lost: Сторінки, яких він не бачить; noAds: оголошень
   не створюємо зовсім — «сам зайду й запущусь». */
type Fix = { pixel?: string; page?: string; pageName?: string; lost?: string[]; noAds?: boolean; pages?: { id: string; name: string }[]; pagesErr?: string;
             /* Апка: «я через бота пошарив собі на кабінети апку, як зробити,
                щоб при заливі ти бачив цю апку». apps — що кабінет може
                рекламувати; app — та, що піде в адсети замість апки шаблону. */
             pixels?: { id: string; name: string }[];
             apps?: { id: string; name: string; store: Json }[]; appsErr?: string; app?: string; appName?: string; appStore?: string; appFrom?: string; appStoreFrom?: string };

const pixels0 = (spec: Json): string[] => [...new Set((spec.adsets || []).map((a: Json) => String(a.promoted_object?.pixel_id || '')).filter(Boolean))] as string[];
const pageOf = (cr: Json): string => {
  const story = String(cr?.effective_object_story_id || cr?.object_story_id || '');
  if (story.includes('_')) return story.split('_')[0];
  return String(cr?.object_story_spec?.page_id || '');
};

/* Остання відмова listIds — щоб сказати людині, ЩО відповів Facebook,
   а не лише «не вдалось». */
let listErr = '';
async function listIds(path: string, token: string): Promise<Map<string, string> | null> {
  try {
    const j = await graph(path, token, { fields: 'id,name', limit: 200 });
    return new Map((j.data || []).map((x: Json) => [String(x.id), String(x.name || x.id)]));
  } catch (e) { listErr = String((e as Error).message || e).slice(0, 220); return null; }
}

/* ЗАПАСНИЙ СПИСОК СТОРІНОК. «чому не підтягуються фанки на деяких
   кабах?» /act_X/promote_pages відмовляє, коли токену бракує прав саме
   на рекламу від імені Сторінки (pages_manage_ads) або кабінет в іншому
   БМ. Тоді беремо Сторінки самого токена (/me/accounts), де в нього є
   право рекламувати: їх видно в списку з позначкою «token», і запуск
   іде від них. */
const PAGE_AD_TASKS = ['ADVERTISE', 'MANAGE', 'CREATE_CONTENT'];
async function tokenPages(token: string): Promise<Map<string, string> | null> {
  try {
    const j = await graph('/me/accounts', token, { fields: 'id,name,tasks', limit: 200 });
    const m = new Map<string, string>();
    (j.data || []).forEach((x: Json) => {
      const t: string[] = Array.isArray(x.tasks) ? x.tasks : [];
      if (!t.length || t.some(k => PAGE_AD_TASKS.includes(k))) m.set(String(x.id), String(x.name || x.id));
    });
    return m;
  } catch (_e) { return null; }
}

async function preflight(spec: Json, T: { token: string; currency: string; status: string },
                         tgt: string, same: boolean, wantPage = '', wantApp = '', wantPixel = '', wantAppStore = '', wantAppName = ''): Promise<{ checks: Check[]; fix: Fix }> {
  const checks: Check[] = [];
  const fix: Fix = {};
  const adsets: Json[] = spec.adsets || [], ads: Json[] = spec.ads || [];
  if (!adsets.length) checks.push({ level: 'fail', text: 'the template has no ad sets — nothing to launch' });
  if (spec.currency && T.currency && spec.currency !== T.currency)
    checks.push({ level: 'fail', text: 'currency ' + T.currency + ' ≠ ' + spec.currency
      + ' of the template: budgets are numbers in the cabinet’s currency' });
  else checks.push({ level: 'ok', text: 'currency ' + (T.currency || spec.currency || '—') });
  if (same) return { checks, fix };

  /* Сторінки. «завжди треба створювати оголошення, всерівно що там».
     Оголошенню потрібна Сторінка — без неї Facebook не створить навіть
     заготовку. Беремо Сторінку шаблону, якщо кабінет її бачить; інакше
     випадкову Сторінку цього кабінета. */
  const pages = [...new Set(ads.map(a => pageOf(a.creative || {})).filter(Boolean))];
  if (!same && ads.length) {
    listErr = '';
    let can = await listIds('/act_' + tgt + '/promote_pages', T.token);
    const why = listErr;
    if (!can || !can.size) {
      const tp = await tokenPages(T.token);
      if (tp && tp.size) {
        checks.push({ level: 'warn', text: 'Facebook gave no page list for this cabinet'
          + (why ? ' (' + why + ')' : '') + ' — using the pages of the token instead' });
        can = tp;
      }
    }
    if (!can) {
      fix.pagesErr = why || 'Facebook did not answer';
      checks.push({ level: 'unknown', text: 'could not read which pages this cabinet can use'
        + (why ? ': ' + why : '') + ' — ads will try the template’s page' });
    } else if (!can.size) {
      fix.noAds = true;
      checks.push({ level: 'warn', text: 'this cabinet has no page — Facebook cannot create an ad without one, so campaign and ad sets only' });
    } else {
      // Сторінки кабінета — у відповідь перевірки, щоб людина могла вибрати.
      fix.pages = [...can.entries()].map(([id, name]) => ({ id, name }));
      const own = pages.find(pg => can.has(pg));
      const ids = [...can.keys()];
      /* Вибрана людиною Сторінка — головніша за все: тоді й пости шаблону
         з інших Сторінок не перевикористовуємо (lost). */
      const picked = wantPage && can.has(wantPage) ? wantPage : '';
      fix.page = picked || own || ids[Math.floor(Math.random() * ids.length)];
      fix.pageName = can.get(fix.page) || fix.page;
      fix.lost = picked ? pages.filter(pg => pg !== picked) : pages.filter(pg => !can.has(pg));
      pages.filter(pg => can.has(pg)).forEach(pg => checks.push({ level: 'ok', text: 'page ' + can.get(pg) }));
      if (fix.lost.length) checks.push({ level: 'warn', text: 'page ' + fix.lost.join(', ') + ' is not in this cabinet — ads go to its page “'
        + fix.pageName + '”; where the post cannot be reused, the ad is a placeholder' });
    }
  }
  // Пікселі
  const pixels = [...new Set(adsets.map(a => String(a.promoted_object?.pixel_id || '')).filter(Boolean))];
  /* {pixel} в URL-параметрах апочного шаблону: «ще тут макроса треба акк і
     піксель». В адсеті апки пікселя нема, тож беремо список пікселів
     кабінета й підставляємо вибраний (або перший). */
  const pxMacro = /(^|[^{])\{pixel\}(?!\})/i.test(JSON.stringify(spec.ads || []));
  if (!pixels.length && pxMacro) {
    const own = await listIds('/act_' + tgt + '/adspixels', T.token);
    if (own) {
      fix.pixels = [...own.entries()].map(([id, name]) => ({ id, name }));
      fix.pixel = own.has(wantPixel) ? wantPixel : (fix.pixels[0]?.id || '');
      checks.push(fix.pixel ? { level: 'ok', text: '{pixel} in URL parameters → ' + (own.get(fix.pixel) || fix.pixel) }
        : { level: 'warn', text: 'URL parameters use {pixel}, but this cabinet has no pixel — it stays empty' });
    } else checks.push({ level: 'unknown', text: 'URL parameters use {pixel}: could not read this cabinet’s pixels' });
  }
  if (pixels.length) {
    const own = await listIds('/act_' + tgt + '/adspixels', T.token);
    if (own) fix.pixels = [...own.entries()].map(([id, name]) => ({ id, name }));
    /* Вибраний людиною піксель — головніший за все (як Сторінка й апка). */
    if (own && wantPixel && own.has(wantPixel)) {
      fix.pixel = wantPixel;
      checks.push({ level: 'ok', text: 'pixel ' + own.get(wantPixel) + ' (picked)' });
    } else for (const px of pixels) {
      if (!own) checks.push({ level: 'unknown', text: 'pixel ' + px + ': could not read this cabinet’s pixels' });
      else if (own.has(px)) checks.push({ level: 'ok', text: 'pixel ' + own.get(px) });
      else if (own.size) {
        const [id, name] = [...own.entries()][0];
        fix.pixel = id;
        checks.push({ level: 'warn', text: 'pixel ' + px + ' is not shared with this cabinet — its own pixel “' + name + '” will be used' });
      } else checks.push({ level: 'warn', text: 'this cabinet has no pixel — conversion ad sets may be refused by Facebook; pick one in the cabinet' });
    }
  }
  // Апки
  /* Апку шаблону більше не ВИМАГАЄМО: кабінету могли пошарити іншу (через
     бота постачальника). Вибрана в Preview (пошук у магазині) — головніша.
     Не вибрали — лишаємо апку шаблону. Першу-ліпшу з advertisable_applications
     НЕ підставляємо: там зазвичай службова апка, під якою зроблено токен. */
  const apps = [...new Set(adsets.map(a => String(a.promoted_object?.application_id || '')).filter(Boolean))];
  if (apps.length) {
    /* ДОСТУПНІ АПКИ КАБІНЕТА — як список у полі App name в Ads Manager:
       «я казав про фб апки, які дає доступні». Два джерела: /applications
       (апки, видані цьому кабінету — зокрема пошарені ботом постачальника)
       і /advertisable_applications (де токен — розробник). Апки без
       посилання на магазин (службова апка під токен) не показуємо. */
    let list: { id: string; name: string; store: Json }[] | null = null;
    const errs: string[] = [];
    for (const edge of ['applications', 'advertisable_applications']) {
      try {
        const j = await graph('/act_' + tgt + '/' + edge, T.token, { fields: 'id,name,object_store_urls', limit: 200 });
        list = list || [];
        for (const x of (j.data || []) as Json[]) {
          let st = x.object_store_urls || {};
          /* «пошарив нові прілки на кабінети, а в срм вони не підтягнулись»:
             щойно пошарена апка в /applications може прийти БЕЗ
             object_store_urls — раніше такі мовчки відкидались. Дочитуємо
             посилання з самої апки; службову апку токена (у
             advertisable_applications, без магазину) так само пропускаємо. */
          if (!(st.google_play || st.itunes || st.itunes_ipad) && edge === 'applications') {
            try { st = (await graph('/' + String(x.id), T.token, { fields: 'object_store_urls' })).object_store_urls || {}; } catch (_e) { /* далі */ }
          }
          if (!(st.google_play || st.itunes || st.itunes_ipad)) {
            if (edge === 'applications' && !list!.some(a => a.id === String(x.id)))
              list!.push({ id: String(x.id), name: String(x.name || x.id) + ' · no store link', store: {} });
            continue;
          }
          const k = list!.findIndex(a => a.id === String(x.id));
          if (k < 0) list!.push({ id: String(x.id), name: String(x.name || x.id), store: st });
          else if (!Object.keys(list![k].store || {}).length) list![k] = { id: String(x.id), name: String(x.name || x.id), store: st };
        }
      } catch (e) { errs.push(edge + ': ' + String((e as Error).message || e).slice(0, 160)); }
    }
    if (!list) listErr = errs.join('; ');
    const tplApp = apps[0];
    const tplStore = String((adsets.find(a => a.promoted_object?.application_id)?.promoted_object || {}).object_store_url || '');
    if (!list) { fix.appsErr = listErr || 'Facebook did not answer'; checks.push({ level: 'unknown', text: 'apps: could not read which apps this cabinet can advertise' + (listErr ? ' (' + listErr + ')' : '') }); }
    else {
      fix.apps = list;
    }
    /* Вибрана з пошуку в магазині — головніша за все: її в списку
       «advertisable» може й не бути (там апки розробника токена). */
    if (wantApp && wantAppStore) {
      fix.app = wantApp; fix.appName = wantAppName || wantApp; fix.appFrom = tplApp; fix.appStoreFrom = tplStore;
      fix.appStore = wantAppStore;
      checks.push({ level: 'ok', text: 'app ' + fix.appName + ' (picked from the store)' });
    } else if (list) {
      const has = (id: string) => list!.some(x => x.id === id);
      const pick = wantApp && has(wantApp) ? wantApp : has(tplApp) ? tplApp : '';
      if (!pick) checks.push({ level: 'warn', text: 'the template’s app is not in this cabinet’s list — search the app in Preview (Ad set → App), or the template’s app is used as is' });
      else {
        const a = list.find(x => x.id === pick)!;
        const ios = /apple\.com|itunes/i.test(tplStore);
        const st = a.store || {};
        fix.app = a.id; fix.appName = a.name; fix.appFrom = tplApp; fix.appStoreFrom = tplStore;
        fix.appStore = String((ios ? (st.itunes || st.itunes_ipad) : (st.google_play || st.itunes)) || '');
        checks.push(fix.appStore ? { level: 'ok', text: 'app ' + a.name + (pick === wantApp && pick !== tplApp ? ' (picked)' : '') }
          : { level: 'warn', text: 'app ' + a.name + ': Facebook gave no store link — if the launch is refused, pick it via “Search Google Play / App ID” with its package' });
      }
    }
  }
  // Власні аудиторії старого кабінета
  const aud = adsets.some(a => (a.targeting?.custom_audiences || []).length || (a.targeting?.excluded_custom_audiences || []).length);
  if (aud) checks.push({ level: 'warn', text: 'custom audiences belong to the old cabinet — they are left out of targeting' });
  return { checks, fix };
}

/* Підготувати знімок під цільовий кабінет: назва, бюджет, гео, підміна
   пікселя, без чужих аудиторій. Сам знімок не міняємо — копія. */
function shape(spec: Json, ov: Json, fix: Fix, same: boolean): { camp: Json; adsets: Json[]; ads: Json[]; notes: string[] } {
  const notes: string[] = [];
  let dyn = false;
  const camp: Json = { ...(spec.campaign || {}) };
  const budget = Number(ov?.daily_budget);
  const cents = Number.isFinite(budget) && budget > 0 ? String(Math.round(budget * 100)) : '';
  const cbo = Number(camp.daily_budget) > 0 || Number(camp.lifetime_budget) > 0;
  if (cents && cbo) { camp.daily_budget = cents; delete camp.lifetime_budget; }
  const countries = Array.isArray(ov?.countries)
    ? ov.countries.map((c: unknown) => String(c).toUpperCase().trim()).filter((c: string) => /^[A-Z]{2}$/.test(c)) : [];
  const adsets = (spec.adsets || []).map((a0: Json) => {
    const a: Json = { ...a0, targeting: a0.targeting ? JSON.parse(JSON.stringify(a0.targeting)) : a0.targeting,
                      promoted_object: a0.promoted_object ? { ...a0.promoted_object } : a0.promoted_object };
    if (cents && !cbo) { a.daily_budget = cents; delete a.lifetime_budget; }
    /* Старт адсетів — «Schedule, Start date»: після публікації Facebook не
       дає його змінити, тож ставимо одразу. Без перекриття — без старту. */
    delete a.start_time;
    if (ov?.start_time && Number.isFinite(Date.parse(String(ov.start_time)))) a.start_time = String(ov.start_time);
    if (countries.length && a.targeting) a.targeting.geo_locations = { countries };
    if (!same && a.targeting) { delete a.targeting.custom_audiences; delete a.targeting.excluded_custom_audiences; }
    if (fix.pixel && a.promoted_object?.pixel_id) a.promoted_object.pixel_id = fix.pixel;
    /* Подія оптимізації адсету — та, що вибрали при запуску (як у Ads
       Manager: апка/піксель і подія — в адсеті). */
    if (ov?.event && a.promoted_object?.custom_event_type && /^[A-Z_]{3,40}$/.test(String(ov.event)))
      a.promoted_object.custom_event_type = String(ov.event);
    if (fix.app && fix.app !== fix.appFrom && a.promoted_object?.application_id) {
      a.promoted_object.application_id = fix.app;
      if (fix.appStore) a.promoted_object.object_store_url = fix.appStore;
    }
    if (!same && a.is_dynamic_creative) { delete a.is_dynamic_creative; dyn = true; }
    return a;
  });
  if (dyn) notes.push('dynamic creative is off in the copy, so ordinary ads fit in the ad set — switch it back on when you set the creatives');
  /* ОГОЛОШЕННЯ — ЗАВЖДИ. Для кожного — черга креативів, від найкращого
     до заготовки: пост шаблону (якщо Сторінка є в кабінеті) → опис
     креатива на Сторінці кабінета → посилання-заготовка з картинкою
     Сторінки → те саме без картинки. Створення бере перший, який
     Facebook прийняв; не прийняв жоден — бере будь-який креатив, що вже є
     в кабінеті (див. цикл нижче). Динамічний креатив у копії вимкнено:
     у такому адсеті лише одне оголошення і лише з набором чужих відео. */
  const linkOf = (cr: Json, d: Json): string => {
    const o = cr.object_story_spec || {};
    const l = o.link_data?.link || o.video_data?.call_to_action?.value?.link || o.template_data?.link
      || cr.asset_feed_spec?.link_urls?.[0]?.website_url || '';
    if (l) return String(l);
    const dom = String(d.conversion_domain || '').trim();
    return dom ? 'https://' + dom.replace(/^https?:\/\//, '') : 'https://www.facebook.com';
  };
  let ads: Json[] = [];
  if (!fix.noAds) {
    ads = (spec.ads || []).map((d: Json) => {
      if (same) return d;
      const cr: Json = d.creative || {};
      const pg = pageOf(cr);
      const P = fix.page || pg;
      const lost = !!(fix.lost && fix.lost.includes(pg));
      /* URL-параметри: свої з редактора (d.url_tags) — головніші за ті, що
         були в креативі шаблону. */
      const ut = d.url_tags !== undefined && d.url_tags !== null ? String(d.url_tags).trim() : String(cr.url_tags || '');
      const tags = ut ? { url_tags: ut } : {};
      const nm = { name: String(cr.name || d.name || 'Creative').slice(0, 200) };
      const cands: Json[] = [];
      const story = String(cr.effective_object_story_id || cr.object_story_id || '');
      /* Post ID, вписаний людиною в редакторі шаблону (post_id), — перший
         у черзі: готовий допис не блокує режим розробки додатка. */
      const own = String(d.post_id || '').trim();
      if (own) cands.push({ ...nm, object_story_id: own, ...tags });
      /* СВІЙ КРЕАТИВ ІЗ ШАБЛОНУ (d.media): відео чи картинка, залиті один
         раз у редакторі, з текстом, заголовком, посиланням і кнопкою.
         Файл заливається в цей кабінет при запуску (див. buildMedia). */
      const md = d.media;
      if (md && (md.path || md.drive_id) && P) cands.unshift({ __media: { ...md, page: P }, ...nm, ...tags });
      /* МОВНЕ ОГОЛОШЕННЯ (Languages у Ads Manager): asset_feed_spec з
         optimization_type LANGUAGE — свій текст, заголовок, посилання й
         відео на кожну мову та правила «яка мова кому». Відтворюємо його
         цілком, а не одномовною копією. Найперше в черзі. */
      const af = cr.asset_feed_spec;
      if (af && String(af.optimization_type || '') === 'LANGUAGE' && P)
        cands.unshift({ __lang: { afs: af, media: md && (md.path || md.drive_id) ? md : null, page: P, byLang: d.lang_media || {} }, ...nm, ...tags });
      if (story && !lost && story !== own) cands.push({ ...nm, object_story_id: story, ...tags });
      const oss = cr.object_story_spec;
      if (oss && (oss.link_data || oss.video_data || oss.photo_data || oss.template_data) && !cr.asset_feed_spec) {
        const o: Json = JSON.parse(JSON.stringify(oss));
        if (P) o.page_id = P;
        delete o.instagram_actor_id; delete o.instagram_user_id;
        /* «кнопку я вибирав іншу в превю»: текст, заголовок, посилання й
           кнопка з редактора (d.media без файлу) лягають і на креатив
           шаблону, а не лише на свій залитий файл. value кнопки (посилання
           на стор, application) лишається — міняється тип. */
        if (md && !(md.path || md.drive_id)) {
          const put = (x: Json, msgK: string, ttlK: string) => {
            if (md.text) x[msgK] = md.text;
            if (md.title) x[ttlK] = md.title;
            if (md.cta) x.call_to_action = { ...(x.call_to_action || {}), type: String(md.cta),
              value: { ...((x.call_to_action || {}).value || {}), ...(md.link ? { link: String(md.link) } : {}) } };
          };
          if (o.video_data) put(o.video_data, 'message', 'title');
          if (o.link_data) { put(o.link_data, 'message', 'name'); if (md.link) o.link_data.link = String(md.link); }
        }
        /* Відео й картинка креатива належать кабінету-зразку: новий кабінет
           їх не бачить, і Facebook відмовляв — замість креатива виходила
           заготовка («Placeholder», чорна картинка, без кнопки). Тому
           спершу — та сама копія з відео, ПЕРЕНЕСЕНИМ у цей кабінет
           (__copyVid), і лише потім — як є. */
        if (o.video_data && o.video_data.video_id) cands.push({ ...nm, object_story_spec: o, ...tags, __copyVid: true });
        cands.push({ ...nm, object_story_spec: o, ...tags });
      }
      if (P) {
        const link = linkOf(cr, d);
        const ph = (img: boolean): Json => ({ __ph: img ? 'img' : 'plain',
          name: ('Placeholder · ' + String(d.name || '')).slice(0, 200), ...tags,
          object_story_spec: { page_id: P, link_data: { link, message: 'Placeholder — replace the creative',
            name: String(d.name || 'Placeholder').slice(0, 100) } } });
        cands.push(ph(true), ph(false));
      }
      return { ...d, tracking_specs: undefined, cands, page: P };
    });
  }
  /* Копії кожного оголошення: «створювати одразу декілька оголошень».
     Друга копія — «назва 2», третя — «назва 3»… */
  const k = Math.max(1, Math.min(10, Math.round(Number(ov?.ad_copies) || 1)));
  if (k > 1) ads = ads.flatMap((d: Json) => Array.from({ length: k }, (_x, j) => j ? { ...d, name: String(d.name || 'Ad') + ' ' + (j + 1) } : d));
  return { camp, adsets, ads, notes };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405);

  const base = Deno.env.get('SUPABASE_URL') || '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const svc = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!base || !svc) return reply({ error: 'function is not configured' }, 500);
  const auth = req.headers.get('Authorization') || '';
  if (!auth) return reply({ error: 'no authorization header' }, 401);

  let body: Json = {};
  try { body = await req.json(); } catch (_e) { /* порожнє тіло — відмова нижче */ }
  const src = bare(body.source_account), tgt = bare(body.target_account);
  const campaignId = String(body.campaign_id ?? '').trim();
  const newName = String(body.name ?? '').trim().slice(0, 250);
  const fromSpec = body.spec && typeof body.spec === 'object' ? body.spec as Json : null;
  if (!fromSpec && (!src || !/^\d+$/.test(campaignId)))
    return reply({ error: 'source_account and campaign_id are required' }, 400);
  if (fromSpec && !tgt) return reply({ error: 'target_account is required to launch a template' }, 400);

  const hdr = { apikey: anon, Authorization: auth, 'content-type': 'application/json' };
  const svcHdr = { apikey: svc, Authorization: 'Bearer ' + svc, 'content-type': 'application/json' };

  /* Кабінет читається заголовками того, хто покликав (чужий не прийде),
     токен — сервісним ключем і лише той, що належить команді вже
     підтвердженого кабінета. Той самий порядок, що у fb-limit. */
  const tokenOf = async (account: string) => {
    const accs = await rest(base, hdr, 'fb_accounts?account_id=eq.' + encodeURIComponent(account)
      + '&select=account_id,token_id,team_name,currency,status&limit=1');
    if (!accs.length) throw new Error('cabinet ' + account + ' is not among yours — press Sync now on Cabinets');
    if (!accs[0].token_id) throw new Error('cabinet ' + account + ' has no token attached');
    const toks = await rest(base, svcHdr, 'fb_tokens?id=eq.' + Number(accs[0].token_id)
      + '&team_name=eq.' + encodeURIComponent(String(accs[0].team_name || ''))
      + '&select=token,scopes&limit=1');
    const token = String(toks[0]?.token || '');
    if (!token) throw new Error('the token of cabinet ' + account + ' is gone');
    return { token, scopes: Array.isArray(toks[0]?.scopes) ? toks[0].scopes as string[] : [],
             currency: String(accs[0].currency || ''), status: String(accs[0].status || '') };
  };

  // ── зразок: живий (Copy / знімок) або збережений (шаблон) ──
  let spec: Json;
  let S: Awaited<ReturnType<typeof tokenOf>> | null = null;
  if (fromSpec) {
    spec = fromSpec;
  } else {
    try { S = await tokenOf(src); } catch (e) { return reply({ error: String((e as Error).message) }, 400); }
    try {
      const camp = await graph('/' + campaignId, S.token, { fields: CAMP_FIELDS });
      if (bare(camp.account_id) !== src)
        return reply({ error: 'this campaign belongs to cabinet ' + bare(camp.account_id) + ', not ' + src }, 400);
      const adsets = (await graph('/' + campaignId + '/adsets', S.token, { fields: ADSET_FIELDS, limit: 100 })).data || [];
      const ads = (await graph('/' + campaignId + '/ads', S.token, { fields: AD_FIELDS, limit: 200 })).data || [];
      /* ДОДАТКОВІ ПОЛЯ КРЕАТИВА — «чи можемо цю галочку (Send people to the
         app store when they click on your profile picture) виключати?».
         Яким полем API вона керується, документація не каже явно; тож
         зберігаємо в шаблоні всі «службові» поля креатива (creative_extra) —
         порівнявши оголошення з галочкою і без, побачимо поле. Невідоме
         Facebook поле викидаємо й питаємо ще раз. */
      const extraOf = async (crId: string): Promise<Json> => {
        let fl = ['degrees_of_freedom_spec', 'contextual_multi_ads', 'creative_sourcing_spec', 'interactive_components_spec',
          'platform_customizations', 'call_to_action_type', 'object_type', 'applink_treatment', 'use_page_actor_override',
          'branded_content', 'facebook_branded_content', 'instagram_branded_content', 'link_destination_display_url',
          'ad_disclaimer_spec', 'regional_regulation_disclaimer_spec', 'page_welcome_message', 'recommender_settings',
          'portrait_customizations', 'source_instagram_media_id', 'instagram_user_id', 'link_url', 'object_url', 'status'];
        for (let k = 0; k < 14 && fl.length; k++) {
          try { const j = await graph('/' + crId, S.token, { fields: fl.join(',') }); delete j.id; return j; }
          catch (e) {
            const bad = String((e as Error).message).match(/nonexisting field \(([\w.]+)\)/i);
            if (!bad) return { __err: String((e as Error).message).slice(0, 200) };
            fl = fl.filter(f => f !== bad[1]);
          }
        }
        return {};
      };
      for (const a of ads.slice(0, 40)) {
        const crId = String(a.creative?.id || '');
        if (crId) a.creative_extra = await extraOf(crId).catch(() => ({}));
      }
      spec = { v: 1, source_account: src, currency: S.currency, campaign: camp, adsets, ads };
    } catch (e) {
      return reply({ error: 'Facebook did not return the campaign: ' + String((e as Error).message) }, 400);
    }
  }
  const specSrc = bare(spec.source_account);
  const same = !!tgt && tgt === specSrc;
  const camp0: Json = spec.campaign || {}, adsets0: Json[] = spec.adsets || [], ads0: Json[] = spec.ads || [];

  const sample = {
    campaign: { id: String(camp0.id || ''), name: String(camp0.name || ''), objective: String(camp0.objective || ''),
                daily_budget: camp0.daily_budget || null, lifetime_budget: camp0.lifetime_budget || null },
    currency: String(spec.currency || ''),
    adsets: adsets0.map(a => ({ id: String(a.id), name: String(a.name || ''),
      daily_budget: a.daily_budget || null, optimization_goal: a.optimization_goal || null,
      promoted_object: a.promoted_object || null,
      countries: a.targeting?.geo_locations?.countries || null })),
    ads: ads0.map(a => ({ id: String(a.id), name: String(a.name || ''), adset: String(a.adset_id || ''),
                          how: creativePlan(a.creative || {}, same).how })),
    too_many: adsets0.length > MAX_ADSETS || ads0.length > MAX_ADS
      ? 'only the first ' + MAX_ADSETS + ' ad sets and ' + MAX_ADS + ' ads are copied' : undefined
  };

  if (!fromSpec && body.snapshot) return reply({ ok: true, mode: 'snapshot', sample, spec });
  if (!tgt) return reply({ ok: true, mode: 'read', sample });

  // ── запис ──
  let T: Awaited<ReturnType<typeof tokenOf>>;
  try { T = same && S ? S : await tokenOf(tgt); } catch (e) { return reply({ error: String((e as Error).message) }, 400); }
  if (T.scopes.length && !T.scopes.includes('ads_management'))
    return reply({ error: 'the token of cabinet ' + tgt + ' has no ads_management — it can only read' }, 400);

  /* ПОШУК АПКИ В МАГАЗИНІ — як поле «App name» в Ads Manager.
     «воно підтягує апку, яку я створював, щоб токен працював, а треба
     додатки, які доступні в Плей Маркеті». /advertisable_applications
     віддає апки, де токен — розробник; апки з магазину Facebook шукає
     окремо: matched_search_applications (назва, package або посилання). */
  /* ДОСТУПНІ АПКИ ЗА СПИСКОМ PACKAGE — запасний шлях, коли /applications
     порожній: для кожного package з вікна Apps питаємо Facebook лише серед
     апок, до яких у кабінета є доступ (only_apps_with_permission). Що
     знайшлось — те й доступне. */
  if (Array.isArray(body.app_avail)) {
    const pkgs = [...new Set((body.app_avail as unknown[]).map(x => String(x || '').trim()).filter(x => /^[\w]+(\.[\w]+)+$/.test(x)))].slice(0, 40);
    const out: Json[] = [];
    let i = 0;
    const run = async () => {
      while (i < pkgs.length) {
        const pkg = pkgs[i++];
        try {
          const j = await graph('/act_' + tgt + '/matched_search_applications', T.token,
            { app_store: 'GOOGLE_PLAY', query_term: pkg, only_apps_with_permission: true, allow_incomplete_app: true, limit: 5 });
          for (const x of (j.data || []) as Json[]) {
            const m = String(x.app_id || x.unique_id || '').match(/(\d{8,20})/);
            const url = String(x.url || '');
            if (!m || !url.includes(pkg)) continue;
            if (!out.some(a => a.id === m[1])) out.push({ id: m[1], name: String(x.name || pkg), store: url, pkg });
          }
        } catch (_e) { /* одна апка не відповіла — решта йде далі */ }
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, pkgs.length) }, run));
    return reply({ ok: true, mode: 'app_avail', apps: out, asked: pkgs.length });
  }

  if (body.app_search !== undefined) {
    let q = String(body.app_search || '').trim();
    const store = /apps\.apple\.com|itunes/i.test(q) ? 'ITUNES' : 'GOOGLE_PLAY';
    const pkg = q.match(/[?&]id=([\w.]+)/);
    if (pkg) q = pkg[1];
    if (q.length < 2) return reply({ ok: true, mode: 'app_search', apps: [] });
    /* Номер апки Facebook віддає в unique_id (не в app_id, як очікували):
       «Facebook found 10 without an app id (unique_id,name,icon_url,url,
       store,search_source_store → Tower Crash…)». Беремо, коли це число. */
    const fbId = (x: Json) => {
      const v = String(x.app_id || x.fb_app_id || (x.app && x.app.id) || x.unique_id || '');
      const m = v.match(/(\d{8,20})/);
      return m ? m[1] : '';
    };
    const mapOne = (x: Json) => ({
      id: fbId(x), raw: String(x.unique_id || ''), name: String(x.name || ''),
      url: String(x.url || x.store_url || ''), icon: String(x.icon_url || ''),
      store: String(x.search_source_store || x.store || store), pkg: String(x.unique_id || x.store_id || '') });
    /* FACEBOOK APP ID (лише цифри) — напряму: «пошук не знайшов, але бот
       постачальника дав id». Беремо назву й посилання на магазин. */
    if (/^\d{8,20}$/.test(q)) {
      try {
        const j = await graph('/' + q, T.token, { fields: 'id,name,object_store_urls,icon_url' });
        const st = j.object_store_urls || {};
        const url = String(st.google_play || st.itunes || st.itunes_ipad || '');
        return reply({ ok: true, mode: 'app_search', apps: [{ id: String(j.id), name: String(j.name || j.id), url, icon: String(j.icon_url || ''), store: url ? '' : 'no store link', pkg: '' }] });
      } catch (e) { return reply({ ok: false, mode: 'app_search', error: 'app ' + q + ': ' + String((e as Error).message) }, 400); }
    }
    const tries: string[] = [q];
    // package → ще й «людська» частина (com.totowwerr.ushhsa → ushhsa, totowwerr)
    if (/^[\w]+(\.[\w]+)+$/.test(q)) q.split('.').slice(1).reverse().forEach(p => { if (p.length > 2 && !tries.includes(p)) tries.push(p); });
    const raw: Json[] = [];
    let lastErr = '';
    for (const t of tries) {
      try {
        const j = await graph('/act_' + tgt + '/matched_search_applications', T.token,
          { app_store: store, query_term: t, allow_incomplete_app: true, limit: 15 });
        const got = (j.data || []) as Json[];
        raw.push(...got);
        const apps = got.map(mapOne).filter(a => a.id);
        if (apps.length) return reply({ ok: true, mode: 'app_search', apps, query: t });
      } catch (e) { lastErr = String((e as Error).message); }
    }
    /* Нічого з app id: кажемо, що саме відповів Facebook, — інакше
       «нічого не знайдено» і «знайшов, але без id» виглядають однаково. */
    const seen = raw.slice(0, 3).map(x => String(x.name || '') + ' = ' + String(x.unique_id || '?')).join(' | ');
    return reply({ ok: !lastErr || raw.length > 0, mode: 'app_search', apps: [],
      note: raw.length ? 'Facebook found ' + raw.length + ' but with no app number (' + seen + ')' : (lastErr ? 'Facebook: ' + lastErr : 'Facebook found nothing for: ' + tries.join(', ')),
      error: lastErr && !raw.length ? lastErr : undefined });
  }

  let shaped: { camp: Json; adsets: Json[]; ads: Json[]; notes?: string[] };
  let warns: string[] = [];
  if (fromSpec) {
    const pf = await preflight(spec, T, tgt, same, String(body.page_id || '').trim(), String(body.app_id || '').trim(), String(body.pixel_id || '').trim(),
      String(body.app_store_url || '').trim(), String(body.app_name || '').trim());
    if (body.check) return reply({ ok: true, mode: 'check', target_account: tgt, sample, checks: pf.checks,
      pages: pf.fix.pages || [], page: pf.fix.page || '', pages_err: pf.fix.pagesErr || '',
      apps: (pf.fix.apps || []).map(a => ({ id: a.id, name: a.name, store: String((a.store || {}).google_play || (a.store || {}).itunes || (a.store || {}).itunes_ipad || '') })), app: pf.fix.app || '', apps_err: pf.fix.appsErr || '',
      has_app: (spec.adsets || []).some((a: Json) => a.promoted_object?.application_id),
      event: String(((spec.adsets || []).find((a: Json) => a.promoted_object?.custom_event_type) || {}).promoted_object?.custom_event_type || ''),
      pixels: pf.fix.pixels || [], pixel: pf.fix.pixel || (pixels0(spec)[0] || '') });
    const bad = pf.checks.filter(c => c.level === 'fail');
    if (bad.length) return reply({ error: 'not launched: ' + bad.map(c => c.text).join('; '), checks: pf.checks }, 409);
    shaped = shape(spec, body.overrides || {}, pf.fix, same);
    /* Інша апка — і в креативах: посилання на магазин і id апки в
       call_to_action/link_data вказували на апку шаблону. */
    if (pf.fix.app && pf.fix.appFrom && pf.fix.app !== pf.fix.appFrom) {
      const swap = (v: Json): Json => {
        let t = JSON.stringify(v).split('"' + pf.fix.appFrom + '"').join('"' + pf.fix.app + '"');
        if (pf.fix.appStoreFrom && pf.fix.appStore) t = t.split(JSON.stringify(pf.fix.appStoreFrom).slice(1, -1)).join(JSON.stringify(pf.fix.appStore).slice(1, -1));
        return JSON.parse(t);
      };
      shaped.ads = shaped.ads.map(swap);
    }
    warns = pf.checks.filter(c => c.level === 'warn').map(c => c.text).concat(shaped.notes || []);
  } else {
    if (S && S.currency && T.currency && S.currency !== T.currency)
      return reply({ error: 'different currencies (' + S.currency + ' → ' + T.currency
        + '): a budget is a number in the cabinet’s currency, so the copy would get the wrong budget' }, 409);
    shaped = { camp: camp0, adsets: adsets0, ads: ads0 };
  }
  const { camp, adsets, ads } = shaped;
  if (!adsets.length) return reply({ error: 'the campaign has no ad sets — nothing to copy' }, 400);

  const deadline = Date.now() + DEADLINE_MS;
  const act = '/act_' + tgt;
  // Кампанія — завжди PAUSED (campaignParams). Усередині: шаблон — увімкнено.
  const inner = fromSpec ? 'ACTIVE' : 'PAUSED';
  const problems: string[] = [];
  let newCamp = '';
  try {
    newCamp = String((await graph(act + '/campaigns', T.token,
      campaignParams(camp, newName || String(camp.name || 'Copy')), 'POST')).id || '');
    if (!newCamp) throw new Error('Facebook returned no campaign id');
  } catch (e) {
    return reply({ error: 'Campaign not created: ' + String((e as Error).message), sample }, 400);
  }

  const setMap = new Map<string, string>();
  let setsMade = 0, adsMade = 0, timedOut = false;
  let multiBad = false;   // Multi-advertiser OPT_OUT відкинуто цим кабінетом — далі без нього
  /* ── СВІЙ КРЕАТИВ: файл зі сховища launch-media → у кабінет ──
     Картинка — байтами в adimages (image_hash). Відео — посиланням у
     advideos (Facebook качає сам), потім чекаємо, поки обробить, і
     беремо мініатюру. Один файл заливається в кабінет один раз за
     запуск, навіть якщо він на всіх оголошеннях. */
  const mediaCache = new Map<string, Promise<Json>>();
  const stHdr = { apikey: svc, Authorization: 'Bearer ' + svc };
  const stUrl = (path: string) => base + '/storage/v1/object/launch-media/' + path.split('/').map(encodeURIComponent).join('/');
  const toB64 = (buf: ArrayBuffer) => {
    const b = new Uint8Array(buf); let out = '';
    for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return btoa(out);
  };
  /* Файл із Google Drive команди (бібліотека): посилання Drive API з
     ключем, який сторінка передає в тілі (drive_key) — ключ не
     зберігається ніде. Відео Facebook качає сам за цим посиланням,
     картинку беремо байтами. Папка має бути відкрита за посиланням —
     так само, як для прев'ю в Creative Analyzer. */
  const driveKey = String(body.drive_key || '').trim();
  const driveUrl = (id: string) => 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media&key=' + encodeURIComponent(driveKey);
  /* «так довго кампанію створює»: заливка кешується ПРОМІСОМ — однаковий
     файл, попрошений кількома оголошеннями/мовами одночасно, іде в Facebook
     один раз, а попередня заливка (prefetch) стартує всі файли паралельно. */
  const uploadMedia = (md: Json): Promise<Json> => {
    const key = md.drive_id ? 'drive:' + md.drive_id : String(md.path);
    if (!mediaCache.has(key)) {
      const pr = uploadMedia0(md, key);
      pr.catch(() => mediaCache.delete(key));
      mediaCache.set(key, pr);
    }
    return mediaCache.get(key)!;
  };
  const uploadMedia0 = async (md: Json, key: string): Promise<Json> => {
    let got: Json;
    if (md.drive_id) {
      if (!driveKey) throw new Error('no Google Drive key came with the launch — set Drive in Settings → Integrations');
      if (md.kind === 'video') got = await uploadVideoUrl(driveUrl(String(md.drive_id)), String(md.name || 'video'), key);
      else {
        const r = await fetch(driveUrl(String(md.drive_id)));
        if (!r.ok) throw new Error('Google Drive did not give the file (' + r.status + ') — the folder must be shared with anyone who has the link');
        const up = await graph(act + '/adimages', T.token, { bytes: toB64(await r.arrayBuffer()), name: String(md.name || 'image') }, 'POST');
        const first = Object.values(up.images || {})[0] as Json | undefined;
        if (!first?.hash) throw new Error('Facebook returned no image hash');
        got = { image_hash: String(first.hash) };
      }
      return got;
    }
    if (md.kind === 'video') {
      const sr = await fetch(base + '/storage/v1/object/sign/launch-media/' + key.split('/').map(encodeURIComponent).join('/'),
        { method: 'POST', headers: { ...stHdr, 'content-type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 }) });
      const sj = await sr.json().catch(() => ({}));
      if (!sr.ok || !sj.signedURL) throw new Error('could not read the video from storage');
      // Чекаємо обробку всередині: без готового відео креатив Facebook не прийме.
      got = await uploadVideoUrl(base + '/storage/v1' + String(sj.signedURL), String(md.name || 'video'), key);
    } else {
      const r = await fetch(stUrl(key), { headers: stHdr });
      if (!r.ok) throw new Error('could not read the image from storage');
      const up = await graph(act + '/adimages', T.token, { bytes: toB64(await r.arrayBuffer()), name: String(md.name || 'image') }, 'POST');
      const first = Object.values(up.images || {})[0] as Json | undefined;
      if (!first?.hash) throw new Error('Facebook returned no image hash');
      got = { image_hash: String(first.hash) };
    }
    return got;
  };
  /* Відео кабінета-зразка → у цей кабінет. Потрібен живий токен зразка:
     беремо в Facebook адресу файлу (source) і віддаємо її advideos. */
  let srcTok: string | null | undefined;
  const videoCache = new Map<string, Promise<Json>>();
  let srcTokP: Promise<void> | null = null;
  const copySourceVideo = (vid: string): Promise<Json> => {
    if (!videoCache.has(vid)) {
      const pr = copySourceVideo0(vid);
      pr.catch(() => videoCache.delete(vid));
      videoCache.set(vid, pr);
    }
    return videoCache.get(vid)!;
  };
  const copySourceVideo0 = async (vid: string): Promise<Json> => {
    if (srcTok === undefined) {
      srcTokP = srcTokP || (async () => { try { srcTok = (await tokenOf(specSrc)).token; } catch (_e) { srcTok = null; } })();
      await srcTokP;
    }
    if (!srcTok) throw new Error('the template’s cabinet is gone, so its videos cannot be copied — upload a video in the template editor');
    const v = await graph('/' + vid, srcTok, { fields: 'source' });
    if (!v.source) throw new Error('Facebook did not give the video file of the template');
    return await uploadVideoUrl(String(v.source), 'video ' + vid, 'src:' + vid);
  };
  /* Відео, вже залите в ЦЕЙ кабінет попереднім запуском (друга кампанія,
     повторний залив), беремо готовим: шукаємо за міткою в назві [crm:…]
     замість нової заливки й очікування обробки. */
  const tagOf = (key: string) => { let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0; return '[crm:' + (h >>> 0).toString(36) + ']'; };
  let cabVids: Promise<Json[]> | null = null;
  const uploadVideoUrl = async (fileUrl: string, name: string, key?: string): Promise<Json> => {
    const tag = key ? tagOf(key) : '';
    if (tag) {
      cabVids = cabVids || graph(act + '/advideos', T.token, { fields: 'id,title,picture,status', limit: 200 })
        .then(j => (j.data || []) as Json[]).catch(() => [] as Json[]);
      const old = (await cabVids).find(v => String(v.title || '').includes(tag) && String(v.status?.video_status || 'ready') === 'ready');
      if (old) return { video_id: String(old.id), thumb: String(old.picture || '') };
    }
    const id = String((await graph(act + '/advideos', T.token, { file_url: fileUrl, name: (name + ' ' + tag).trim().slice(0, 250) }, 'POST')).id || '');
    if (!id) throw new Error('Facebook returned no video id');
    let thumb = '';
    for (let i = 0; i < 20 && Date.now() < deadline - 15_000; i++) {
      const v = await graph('/' + id, T.token, { fields: 'status,picture' }).catch(() => ({} as Json));
      thumb = String(v.picture || thumb);
      const st = String(v.status?.video_status || '');
      if (st === 'ready') break;
      if (st === 'error') throw new Error('Facebook could not process the video');
      await new Promise(r => setTimeout(r, 3000));
    }
    try {
      const th = await graph('/' + id + '/thumbnails', T.token, { fields: 'uri,is_preferred' });
      const list: Json[] = th.data || [];
      thumb = String((list.find(x => x.is_preferred) || list[0] || {}).uri || thumb);
    } catch (_e) { /* мініатюра з picture */ }
    return { video_id: id, thumb };
  };
  /* Мовний креатив: мітки мов — за назвами (id міток належать старому
     кабінету), відео — своє з редактора на всі мови або скопійовані з
     кабінета-зразка, Сторінка — цього кабінета. */
  const langCreative = async (c0: Json): Promise<Json> => {
    const L: Json = c0.__lang;
    const afs: Json = JSON.parse(JSON.stringify(L.afs));
    const lab = (x: Json) => x ? { name: String(x.name || '') } : x;
    const fixLabels = (arr: Json[] | undefined) => (arr || []).map(e => ({ ...e, adlabels: (e.adlabels || []).map(lab) }));
    ['bodies', 'titles', 'descriptions', 'link_urls', 'images'].forEach(k => { if (afs[k]) afs[k] = fixLabels(afs[k]); });
    (afs.asset_customization_rules || []).forEach((r: Json) => {
      Object.keys(r).forEach(k => { if (/_label$/.test(k)) r[k] = lab(r[k]); });
    });
    const own = L.media && L.media.kind === 'video' ? await uploadMedia(L.media) : null;
    if (L.media && L.media.link) (afs.link_urls || []).forEach((u: Json) => { u.website_url = L.media.link; });
    // Відео всіх мов — паралельно (обробка в Facebook іде одночасно).
    const vids: Json[] = await Promise.all((afs.videos || []).map(async (v: Json) => {
      // Окреме відео під мову (редактор) → спільне своє → оригінал зі зразка.
      const ln = String((v.adlabels || [])[0]?.name || '');
      const lm = L.byLang && L.byLang[ln] && (L.byLang[ln].path || L.byLang[ln].drive_id) ? L.byLang[ln] : null;
      const got = lm ? await uploadMedia(lm) : own || await copySourceVideo(String(v.video_id));
      return { video_id: got.video_id, thumbnail_url: got.thumb || undefined, adlabels: (v.adlabels || []).map(lab) };
    }));
    afs.videos = vids;
    ['shops_bundle', 'reasons_to_shop', 'additional_data'].forEach(k => delete afs[k]);
    const out: Json = { name: c0.name, object_story_spec: { page_id: L.page }, asset_feed_spec: afs };
    /* «Instagram Account Is Missing»: мовному оголошенню Facebook
       обов'язково потрібен Instagram — справжній або «від імені Сторінки». */
    const ig = await igFor(String(L.page));
    if (ig) out.object_story_spec.instagram_user_id = ig;
    if (c0.url_tags) out.url_tags = c0.url_tags;
    return out;
  };

  /* INSTAGRAM ДЛЯ СТОРІНКИ. По черзі: бізнес-акаунт Instagram Сторінки →
     Instagram-акаунти кабінета → «Instagram від імені Сторінки»
     (page-backed: те, що Ads Manager ставить, коли вибираєш «Use
     Facebook Page»), а якщо його нема — створюємо. Раз на Сторінку. */
  const igCache = new Map<string, string>();
  const igWhy: string[] = [];
  const igFor = async (page: string): Promise<string> => {
    if (!page) return '';
    if (igCache.has(page)) return igCache.get(page)!;
    let id = '';
    try { id = String((await graph('/' + page, T.token, { fields: 'instagram_business_account' })).instagram_business_account?.id || ''); }
    catch (_e) { /* далі */ }
    if (!id) {
      try { id = String(((await graph(act + '/instagram_accounts', T.token, { fields: 'id', limit: 5 })).data || [])[0]?.id || ''); }
      catch (_e) { /* далі */ }
    }
    if (!id) {
      try {
        const pt = String((await graph('/' + page, T.token, { fields: 'access_token' })).access_token || '');
        if (pt) {
          id = String(((await graph('/' + page + '/page_backed_instagram_accounts', pt, { fields: 'id' })).data || [])[0]?.id || '');
          if (!id) id = String((await graph('/' + page + '/page_backed_instagram_accounts', pt, {}, 'POST')).id || '');
        }
      } catch (e) { igWhy.push(String((e as Error).message).slice(0, 160)); }
    }
    igCache.set(page, id);
    return id;
  };
  const mediaCreative = async (c0: Json): Promise<Json> => {
    const md: Json = c0.__media;
    const got = await uploadMedia(md);
    const link = String(md.link || '').trim() || 'https://www.facebook.com';
    const cta = String(md.cta || '').trim();
    const ctaObj = cta ? { type: cta, value: { link } } : undefined;
    const oss: Json = { page_id: md.page };
    if (got.video_id) oss.video_data = { video_id: got.video_id, image_url: got.thumb || undefined,
      message: md.text || undefined, title: md.title || undefined, call_to_action: ctaObj || { type: 'LEARN_MORE', value: { link } } };
    else oss.link_data = { link, image_hash: got.image_hash, message: md.text || undefined, name: md.title || undefined, call_to_action: ctaObj };
    const out: Json = { name: c0.name, object_story_spec: oss };
    if (c0.url_tags) out.url_tags = c0.url_tags;
    return out;
  };

  /* Пул готових дописів і креативів кабінета — збираємо раз на запуск. */
  let reuse: { kind: 'post' | 'creative'; id: string }[] | null = null;
  let reuseGood: { kind: 'post' | 'creative'; id: string } | null = null;
  const reuseBad = new Set<string>();
  const reusePool = async (page: string) => {
    const out: { kind: 'post' | 'creative'; id: string }[] = [];
    // Лише id: у дописів немає поля name, і запит із ним Facebook відкинув би.
    const ids = async (path: string) => {
      try { return ((await graph(path, T.token, { fields: 'id', limit: 25 })).data || []).map((x: Json) => String(x.id)); }
      catch (_e) { return []; }
    };
    if (page) {
      for (const path of ['/' + page + '/ads_posts', '/' + page + '/published_posts', '/' + page + '/posts']) {
        for (const id of (await ids(path)).slice(0, 10)) if (!out.some(x => x.id === id)) out.push({ kind: 'post', id });
      }
    }
    for (const id of (await ids(act + '/adcreatives')).slice(0, 15)) out.push({ kind: 'creative', id });
    return out;
  };
  let phHash: string | null = null;
  /* «буду прописувати {acc} і ти будеш автоматично підставляти айді каба
     в parametr і {pixel}». */
  const pixelOfSet = new Map(adsets.map(a => [String(a.id), String(a.promoted_object?.pixel_id || '')]));
  const anyPixel = [...pixelOfSet.values()].find(Boolean) || '';
  const fillTags = (s: string, setKey: string) => s
    .replace(/\{acc\}/gi, tgt)
    .replace(/\{pixel\}/gi, pixelOfSet.get(setKey) || anyPixel || String(body?.pixel_id || '').trim());
  const igOff = new Set<string>();
  /* Попередня заливка: відео й картинки ВСІХ оголошень стартують разом,
     поки створюються адсети й перші креативи. Помилки тут не важливі —
     той самий виклик повториться (і покаже помилку) при створенні. */
  for (const ad of ads.slice(0, MAX_ADS)) {
    for (const c of (Array.isArray(ad.cands) ? ad.cands : []).slice(0, 2)) {
      try {
        if (c.__lang) {
          const L = c.__lang;
          if (L.media && L.media.kind === 'video') uploadMedia(L.media).catch(() => null);
          for (const v of (L.afs.videos || [])) {
            const ln = String((v.adlabels || [])[0]?.name || '');
            const lm = L.byLang && L.byLang[ln] && (L.byLang[ln].path || L.byLang[ln].drive_id) ? L.byLang[ln] : null;
            if (lm) uploadMedia(lm).catch(() => null);
            else if (!(L.media && L.media.kind === 'video') && v.video_id) copySourceVideo(String(v.video_id)).catch(() => null);
          }
        } else if (c.__media) uploadMedia(c.__media).catch(() => null);
        else if (c.__copyVid) copySourceVideo(String(c.object_story_spec.video_data.video_id)).catch(() => null);
      } catch (_e) { /* лише розігрів */ }
      if (c.__lang || c.__media || c.__copyVid) break;
    }
  }
  for (const a of adsets.slice(0, MAX_ADSETS)) {
    if (Date.now() > deadline) { timedOut = true; break; }
    try {
      const id = String((await graph(act + '/adsets', T.token, adsetParams(a, newCamp, Date.now(), inner), 'POST')).id || '');
      if (!id) throw new Error('no id returned');
      setMap.set(String(a.id), id);
      setsMade++;
    } catch (e) {
      problems.push('ad set “' + String(a.name || a.id) + '”: ' + String((e as Error).message));
    }
  }

  for (const ad of ads.slice(0, MAX_ADS)) {
    if (Date.now() > deadline) { timedOut = true; break; }
    const setId = setMap.get(String(ad.adset_id || ''));
    if (!setId) continue;                       // адсет не створився — про це вже сказано
    const label = 'ad “' + String(ad.name || ad.id) + '”';
    if (Array.isArray(ad.cands)) {
      // Черга креативів: перший, з яким Facebook створив оголошення.
      const tried: string[] = [];
      const mk = async (cr0: Json) => {
        let cr: Json = cr0;
        if (cr0.__lang) cr = await langCreative(cr0);
        else if (cr0.__media) cr = await mediaCreative(cr0);
        else if (cr0.__copyVid) {
          cr = JSON.parse(JSON.stringify(cr0)); delete cr.__copyVid;
          const vd = cr.object_story_spec.video_data;
          const got = await copySourceVideo(String(vd.video_id));
          vd.video_id = got.video_id;
          delete vd.image_hash;                    // хеш картинки — старого кабінета
          if (got.thumb) vd.image_url = got.thumb; // кадр уже з цього кабінета
        }
        else if (cr0.__ph) {
          cr = JSON.parse(JSON.stringify(cr0)); delete cr.__ph;
          if (cr0.__ph === 'img') {
            if (phHash === null) {
              try {
                const up = await graph(act + '/adimages', T.token, { bytes: PH_PNG_B64, name: 'placeholder.png' }, 'POST');
                const first = Object.values(up.images || {})[0] as Json | undefined;
                phHash = String(first?.hash || '');
              } catch (e) { phHash = ''; tried.push('image upload: ' + String((e as Error).message)); }
            }
            if (!phHash) throw new Error('no placeholder image');
            cr.object_story_spec.link_data.image_hash = phHash;
          }
        }
        /* ПРІЛКИ: «налаштував у превʼю креативи, а запустило інший — той, що
           в шаблоні». Facebook відкидав наш креатив («Object Store URL does
           not match promoted object»): посилання кнопки — з редактора (або
           старої апки шаблону), а адсет рекламує вже іншу апку. Тож для
           адсета з апкою посилання креатива = посилання на магазин цієї
           апки, а кнопка є завжди. */
        { const aSet = adsets.find(x => String(x.id) === String(ad.adset_id));
          const store = String(aSet?.promoted_object?.object_store_url || '');
          if (store && !cr.creative_id && !cr.object_story_id) {
            const o = cr.object_story_spec;
            const fixCta = (x: Json) => { x.call_to_action = { type: String(x.call_to_action?.type || 'INSTALL_MOBILE_APP'),
              value: { ...(x.call_to_action?.value || {}), link: store } }; };
            if (o?.video_data) fixCta(o.video_data);
            if (o?.link_data) { o.link_data.link = store; fixCta(o.link_data); }
            const af = cr.asset_feed_spec;
            if (af) {
              (af.link_urls || []).forEach((u: Json) => { u.website_url = store; });
              if (!(af.call_to_action_types || []).length) af.call_to_action_types = ['INSTALL_MOBILE_APP'];
            }
          } }
        /* {acc} і {pixel} у URL-параметрах — ID цього кабінета й піксель
           адсета (вже підмінений на піксель кабінета, якщо треба). */
        /* «для пва шаблонів треба»: у PWA макроси пишуть і просто в посилання
           (website URL, link_urls мовного креатива) — тому підставляємо
           {acc}/{pixel} по всьому креативу, а не лише в URL-параметрах.
           Подвійні {{…}} — макроси самого Facebook, їх не чіпаємо. */
        { const raw = JSON.stringify(cr);
          if (/(^|[^{])\{(acc|pixel)\}(?!\})/i.test(raw)) {
            const setKey = String(ad.adset_id || '');
            cr = JSON.parse(raw.replace(/(^|[^{])\{(acc|pixel)\}(?!\})/gi, (_m: string, pre: string, k: string) =>
              pre + fillTags('{' + k.toLowerCase() + '}', setKey)));
          } }
        /* MULTI-ADVERTISER ADS — ВИМКНЕНО. «галочки, що я казав, не знялись».
           В Ads Manager ця галочка за замовчуванням стоїть; через API її
           знімає contextual_multi_ads.enroll_status = OPT_OUT на креативі.
           Якщо Facebook поля не прийме — креатив усе одно створюємо без нього
           і кажемо про це в попередженнях, а не валимо залив. */
        if (!multiBad && !cr.creative_id && !cr.contextual_multi_ads && (body?.overrides || {}).multi_ads !== true) cr = { ...cr, contextual_multi_ads: { enroll_status: 'OPT_OUT' } };
        const makeCr = async (): Promise<string> => {
          if (cr.creative_id) return String(cr.creative_id);
          for (let w = 0; ; w++) {
            try { return String((await graph(act + '/adcreatives', T.token, cr, 'POST')).id || ''); }
            catch (e) {
              const m = String((e as Error).message);
              /* «0/9 ads»: Facebook відповідав на це поле не «невідоме поле»,
                 а «Permissions error» — і не створювався жоден креатив, навіть
                 заготовка. Тож при БУДЬ-ЯКІЙ помилці з цим полем пробуємо
                 без нього, а далі в цьому запуску вже не ставимо. */
              if (cr.contextual_multi_ads && w < 6) {
                delete cr.contextual_multi_ads;
                if (!multiBad) warns.push('Facebook did not take “Multi-advertiser ads: off” in this cabinet — untick it in Ads Manager (' + m.slice(0, 140) + ')');
                multiBad = true;
                continue;
              }
              // Відео ще обробляється — чекаємо й пробуємо ще.
              if (/not ready|being processed|still processing/i.test(m) && w < 6 && Date.now() < deadline - 12_000) {
                await new Promise(r => setTimeout(r, 6000)); continue;
              }
              // Старіша назва поля Instagram.
              const oss = cr.object_story_spec;
              if (oss && oss.instagram_user_id && /instagram_user_id/i.test(m) && w < 6) {
                oss.instagram_actor_id = oss.instagram_user_id; delete oss.instagram_user_id; continue;
              }
              /* Instagram так і не знайшовся — вимикаємо Instagram-плейсменти
                 адсета, щоб мови все-таки пішли (на Facebook). */
              if (cr.asset_feed_spec && /instagram/i.test(m) && !igOff.has(setId) && w < 6) {
                const a = adsets.find(x => String(x.id) === String(ad.adset_id));
                const tg: Json = JSON.parse(JSON.stringify((a && a.targeting) || {}));
                const pp: string[] = Array.isArray(tg.publisher_platforms) && tg.publisher_platforms.length
                  ? tg.publisher_platforms : ['facebook', 'instagram', 'messenger', 'audience_network'];
                tg.publisher_platforms = pp.filter(x => x !== 'instagram');
                delete tg.instagram_positions;
                if (!tg.publisher_platforms.length) throw e;
                await graph('/' + setId, T.token, { targeting: tg }, 'POST');
                igOff.add(setId);
                warns.push('ad set “' + String((a && a.name) || ad.adset_id) + '”: no Instagram account for the page'
                  + (igWhy.length ? ' (' + igWhy[igWhy.length - 1] + ')' : '') + ' — Instagram placements switched off so the languages could go');
                delete oss.instagram_user_id; delete oss.instagram_actor_id;
                continue;
              }
              throw e;
            }
          }
        };
        const creativeId = await makeCr();
        if (!creativeId) throw new Error('no creative id returned');
        const adP: Json = { name: ad.name, adset_id: setId, status: inner, creative: { creative_id: creativeId } };
        try {
          await graph(act + '/ads', T.token, { ...adP, conversion_domain: ad.conversion_domain }, 'POST');
        } catch (e) {
          // Домен конверсії має збігатись із посиланням креатива — заготовка
          // веде деінде, тож пробуємо ще раз без нього.
          if (!ad.conversion_domain) throw e;
          tried.push('with conversion domain: ' + String((e as Error).message));
          await graph(act + '/ads', T.token, adP, 'POST');
        }
      };
      let done = -1, last = '';
      const kind = (c: Json) => c.creative_id ? 'existing creative' : c.__copyVid ? 'template video copied here' : c.__lang ? 'languages creative' : c.__media ? 'your ' + (c.__media.kind || 'file') : c.__ph ? 'placeholder (' + c.__ph + ')'
        : c.object_story_id ? 'post' : 'creative description';
      for (let k = 0; k < ad.cands.length && done < 0; k++) {
        try { await mk(ad.cands[k]); done = k; }
        catch (e) { last = String((e as Error).message); tried.push(kind(ad.cands[k]) + ': ' + last); }
      }
      if (done < 0) {
        /* ГОТОВИЙ ДОПИС ЗАМІСТЬ НОВОГО. Додаток токена в режимі розробки
           не може створити новий рекламний допис — ні з картинкою, ні з
           відео: Facebook відмовляє на самому дописі. А вже наявний допис,
           зроблений не цим додатком (опублікований пост Сторінки,
           рекламний допис з Ads Manager), рекламувати можна. Тож
           перебираємо: дописи Сторінки кабінета → наявні креативи
           кабінета, і беремо перший, який Facebook прийняв. Знайдене
           працююче — одразу для наступних оголошень. */
        if (reuse === null) reuse = await reusePool(String(ad.page || ''));
        const order = reuseGood ? [reuseGood, ...reuse.filter(x => x !== reuseGood)] : reuse;
        let n = 0;
        for (const it of order) {
          if (done >= 0 || n >= 8 || Date.now() > deadline) break;
          if (reuseBad.has(it.id)) continue;
          n++;
          try {
            await mk(it.kind === 'post' ? { name: 'Reused post · ' + String(ad.name || '').slice(0, 150), object_story_id: it.id }
                                        : { creative_id: it.id });
            done = 99; reuseGood = it;
          } catch (e) {
            last = String((e as Error).message);
            tried.push((it.kind === 'post' ? 'existing post ' : 'existing creative ') + it.id + ': ' + last);
            if (!/ad set|adset|budget|campaign/i.test(last)) reuseBad.add(it.id);
          }
        }
      }
      // У лог функції — щоб причину відмови Facebook було видно й потім.
      if (tried.length) console.log('fb-launch ad', JSON.stringify({ act: tgt, ad: ad.name, made: done >= 0, tried }));
      if (done < 0) problems.push(label + ': Facebook refused every creative — ' + tried.join(' | ').slice(0, 900));
      else {
        adsMade++;
        if (done === 99) warns.push(label + ': made with an existing ' + (reuseGood && reuseGood.kind === 'post' ? 'post ' : 'creative ')
          + (reuseGood ? reuseGood.id : '') + ' — replace the creative');
        else if (ad.cands[done].__ph) warns.push(label + ': created as a placeholder — replace the creative');
        /* Мови не пройшли, а оголошення є — кажемо вголос: інакше в Ads
           Manager «мови не включені», і незрозуміло чому. */
        if (ad.cands.some((c: Json) => c.__lang) && !(ad.cands[done] && ad.cands[done].__lang)) {
          const why = tried.find(t => t.startsWith('languages creative:')) || '';
          warns.push(label + ': made WITHOUT languages — ' + (why.replace(/^languages creative:\s*/, '').slice(0, 220) || 'the languages creative was refused'));
        }
        /* Свій креатив (з превʼю) відхилено, а оголошення пішло з іншим —
           кажемо вголос, а не мовчки ставимо креатив шаблону. */
        if (ad.cands.some((c: Json) => c.__media) && !(ad.cands[done] && ad.cands[done].__media)) {
          const why = tried.find(t => /^your /.test(t)) || '';
          warns.push(label + ': YOUR creative was refused, the template’s one is used — ' + (why.replace(/^your \w+:\s*/, '').slice(0, 220) || 'refused'));
        }
      }
      continue;
    }
    try {
      const cp = creativePlan(ad.creative || {}, same);
      let creativeId = '';
      if (cp.how === 'same') creativeId = String(ad.creative.id);
      else if (cp.how === 'none') throw new Error('its creative has neither a post nor a description to copy');
      else {
        const prm: Json = { ...cp.params };
        if (!multiBad && !prm.contextual_multi_ads && (body?.overrides || {}).multi_ads !== true) prm.contextual_multi_ads = { enroll_status: 'OPT_OUT' };
        try { creativeId = String((await graph(act + '/adcreatives', T.token, prm, 'POST')).id || ''); }
        catch (e) {
          if (!prm.contextual_multi_ads) throw e;
          delete prm.contextual_multi_ads;
          if (!multiBad) warns.push('Facebook did not take “Multi-advertiser ads: off” in this cabinet — untick it in Ads Manager');
          multiBad = true;
          creativeId = String((await graph(act + '/adcreatives', T.token, prm, 'POST')).id || '');
        }
      }
      if (!creativeId) throw new Error('no creative id returned');
      await graph(act + '/ads', T.token, {
        name: ad.name, adset_id: setId, status: inner,
        creative: { creative_id: creativeId },
        tracking_specs: ad.tracking_specs, conversion_domain: ad.conversion_domain
      }, 'POST');
      adsMade++;
    } catch (e) {
      problems.push(label + ': ' + String((e as Error).message));
    }
  }
  if (timedOut) problems.push('ran out of time — the rest was not copied');
  if (sample.too_many) problems.push(sample.too_many);

  /* «тумблер, щоб кампанії мали можливість публікуватись увімкненими
     одразу». Створюємо, як і раніше, на паузі (поки все не зібрано, гроші
     не йдуть), а наприкінці вмикаємо — лише якщо є хоч одне оголошення. */
  let campStatus = 'PAUSED';
  if (fromSpec && (body?.overrides || {}).active === true && newCamp) {
    if (adsMade > 0) {
      try { await graph('/' + newCamp, T.token, { status: 'ACTIVE' }, 'POST'); campStatus = 'ACTIVE'; }
      catch (e) { problems.push('campaign left paused — Facebook did not switch it on: ' + String((e as Error).message).slice(0, 200)); }
    } else problems.push('campaign left paused — no ads were made');
  }

  return reply({
    ok: true, mode: fromSpec ? 'launch' : 'copy', target_account: tgt, campaign_id: newCamp,
    name: newName || String(camp.name || ''), status: campStatus,
    adsets: { made: setsMade, of: Math.min(adsets.length, MAX_ADSETS) },
    ads: { made: adsMade, of: Math.min(ads.length, MAX_ADS) },
    complete: setsMade === Math.min(adsets.length, MAX_ADSETS)
      && adsMade === Math.min(ads.length, MAX_ADS) && !timedOut,
    warnings: warns,
    problems: problems.slice(0, 20)
  });
});
