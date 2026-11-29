/* ═══════════ НАГАДУВАННЯ ЗАДАЧ У TELEGRAM ═══════════

   «зробив таск і треба щоб мені нагадало в якийсь день в якісь годині».

   У задачі є remind_at (коли) і reminded_at (коли вже нагадали). Крон
   щохвилини дивиться, чи є задачі, чий час настав, і лише тоді кличе
   цю функцію (where exists у TASK_REMIND.sql) — порожні хвилини
   нічого не коштують.

   Кому: автору задачі (tasks.created_by) у його чат з tg_links. Не
   зв'язав Telegram — позначаємо нагаданим однаково: інакше функція
   щохвилини спотикалась би об ту саму задачу.

   Під повідомленням кнопки: ✅ Done · ⏰ +1 h · ⏰ Tomorrow. Їх обробляє
   telegram-bot (гілка «t:»), бо саме туди Telegram шле натискання.

   Розгортання: supabase functions deploy task-remind (verify_jwt=false
   у config.toml — кличе крон із x-cron-key, а не людина). Секрет той
   самий, що в правил: RULES_CRON_SECRET. */

type Json = Record<string, any>;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-key'
};
const reply = (b: Json, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'content-type': 'application/json' } });

function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const PRIO: Record<string, string> = { High: '🔴', Medium: '🟡', Low: '⚪' };

/* Кнопки під нагадуванням. callback_data ≤ 64 байти: «t:done:<uuid>» —
   41. Дію перевіряє telegram-bot: натиснути може лише той чат, чия
   задача. */
export const taskKeys = (id: string) => ({
  inline_keyboard: [[
    { text: '✅ Done', callback_data: 't:done:' + id },
    { text: '⏰ +1 h', callback_data: 't:h1:' + id },
    { text: '⏰ Tomorrow', callback_data: 't:tm:' + id }
  ]]
});

export function taskText(t: Json): string {
  const body = String(t.text || '').trim();
  const short = body.length > 1500 ? body.slice(0, 1500) + '…' : body;
  return '⏰ Reminder ' + (PRIO[String(t.priority)] || '') + '\n\n' + short
    + (t.status === 'In progress' ? '\n\n· in progress' : '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const base = Deno.env.get('SUPABASE_URL') || '';
  const svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const tg = Deno.env.get('TG_BOT_TOKEN') || '';
  const want = Deno.env.get('RULES_CRON_SECRET') || '';
  if (!base || !svc) return reply({ error: 'function is not configured' }, 500);
  if (!want || !sameSecret(req.headers.get('x-cron-key') || '', want))
    return reply({ error: 'bad cron key' }, 401);
  if (!tg) return reply({ error: 'TG_BOT_TOKEN is not set' }, 500);

  const hdr: Json = { apikey: svc, Authorization: 'Bearer ' + svc, 'content-type': 'application/json' };
  const now = new Date().toISOString();

  const due: Json[] = await fetch(base + '/rest/v1/tasks?select=id,text,priority,status,created_by,remind_at'
    + '&remind_at=lte.' + encodeURIComponent(now) + '&reminded_at=is.null'
    + '&status=neq.Completed&order=remind_at.asc&limit=50', { headers: hdr })
    .then(r => r.ok ? r.json() : []).catch(() => []);
  if (!due.length) return reply({ due: 0 });

  const owners = [...new Set(due.map(t => String(t.created_by || '')).filter(Boolean))];
  const links: Json[] = owners.length ? await fetch(base + '/rest/v1/tg_links?select=user_id,chat_id&chat_id=not.is.null'
    + '&user_id=in.(' + owners.join(',') + ')', { headers: hdr }).then(r => r.ok ? r.json() : []).catch(() => []) : [];
  const chats = new Map(links.map(l => [String(l.user_id), String(l.chat_id)]));

  let sent = 0, unlinked = 0;
  const fails: string[] = [];
  for (const t of due) {
    const chat = chats.get(String(t.created_by || ''));
    let ok = false;
    if (chat) {
      try {
        const res = await fetch('https://api.telegram.org/bot' + tg + '/sendMessage', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: chat, text: taskText(t), disable_web_page_preview: true,
                                 reply_markup: taskKeys(String(t.id)) })
        });
        ok = res.ok;
        if (!ok) fails.push(String(t.id) + ': ' + String(await res.text().catch(() => res.status)).slice(0, 120));
      } catch (e) { fails.push(String(t.id) + ': ' + (e as Error).message); }
    } else unlinked++;
    /* Позначаємо нагаданим і коли не вийшло: повтор щохвилини засипав
       би чат, якщо помилка не тимчасова. Збій видно у відповіді. */
    if (ok) sent++;
    await fetch(base + '/rest/v1/tasks?id=eq.' + encodeURIComponent(String(t.id)), {
      method: 'PATCH', headers: { ...hdr, Prefer: 'return=minimal' },
      body: JSON.stringify({ reminded_at: now })
    }).catch(() => null);
  }
  return reply({ due: due.length, sent, unlinked, failed: fails.slice(0, 5) });
});
