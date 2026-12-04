type Secrets = (key: string) => string | undefined;
type Json = Record<string, unknown>;
type Fetch = typeof fetch;

declare const Deno: { env: { get(key: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void } | undefined;

const sandboxId = '5cf631dc-46d8-4705-84d5-a017a08020a1';
const prefix = '🧪 Тестовый прайс. Сайт не меняется.\n\n';
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const callbackPattern = new RegExp('^([yn]):(' + uuid + ')$', 'i');

const asObj = (v: unknown): Json => v && typeof v === 'object' && !Array.isArray(v) ? v as Json : {};
const numericId = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? String(v) : '';
const response = (status = 200, result = 'ok') => Response.json({ result }, { status });

function secretMatches(given: string | null, expected: string | undefined) {
  if (!given || !expected || expected.length < 24 || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export function makeHandler(env: Secrets, fetcher: Fetch = fetch) {
  async function telegram(method: string, input: Json = {}) {
    const token = env('PRICE_TEST_TELEGRAM_TOKEN');
    if (!token || !/^\d+:[A-Za-z0-9_-]+$/.test(token)) throw new Error('Telegram not configured');
    const req = await fetcher('https://api.telegram.org/bot' + token + '/' + method, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      signal: AbortSignal.timeout(6000),
    });
    const data = asObj(await req.json());
    if (!req.ok || data.ok !== true) throw new Error('Telegram request failed');
    return data.result;
  }
  async function rpc(method: 'prepare_bot_test_price' | 'finish_bot_test_price', input: Json): Promise<Json> {
    const projectUrl = env('SUPABASE_URL');
    const key = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!projectUrl || !key) throw new Error('Sandbox not configured');
    const req = await fetcher(projectUrl + '/rest/v1/rpc/' + method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
      body: JSON.stringify(input), signal: AbortSignal.timeout(6000),
    });
    if (!req.ok) throw new Error('Sandbox request failed');
    return asObj(await req.json());
  }
  function send(actor: string, text: string, markup?: Json) {
    return telegram('sendMessage', { chat_id: actor, text: prefix + text, ...(markup ? { reply_markup: markup } : {}) });
  }
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return response(405, 'method');
    try {
      if (new URL(request.url).pathname.endsWith('/setup') || request.headers.has('x-price-test-setup-secret')) {
        if (!secretMatches(request.headers.get('x-price-test-setup-secret'), env('PRICE_TEST_SETUP_SECRET'))) return response(403, 'denied');
        const webhook = env('PRICE_TEST_WEBHOOK_URL');
        const secret = env('PRICE_TEST_WEBHOOK_SECRET');
        const handle = env('PRICE_TEST_TELEGRAM_USERNAME')?.replace(/^@/, '').toLowerCase();
        if (!webhook?.startsWith('https://') || !secret || !/^[\w-]{32,128}$/.test(secret) || !handle) return response(409, 'missing_setup');
        const bot = asObj(await telegram('getMe'));
        if (typeof bot.username !== 'string' || bot.username.toLowerCase() !== handle) return response(409, 'wrong_bot');
        const info = asObj(await telegram('getWebhookInfo'));
        if (info.url && info.url !== webhook) return response(409, 'webhook_already_in_use');
        await telegram('setWebhook', { url: webhook, secret_token: secret, allowed_updates: ['message', 'callback_query'] });
        return response();
      }
      if (!secretMatches(request.headers.get('x-telegram-bot-api-secret-token'), env('PRICE_TEST_WEBHOOK_SECRET'))) return response(403, 'denied');
      if (Number(request.headers.get('content-length')) > 64 * 1024) return response(413, 'oversize');
      const raw = await request.text();
      if (raw.length > 64 * 1024) return response(413, 'oversize');
      let update: Json;
      try { update = asObj(JSON.parse(raw)); } catch { return response(400, 'bad_json'); }
      const callback = asObj(update.callback_query);
      const isCallback = typeof callback.id === 'string';
      const msg = asObj(isCallback ? callback.message : update.message);
      const actor = numericId(asObj(isCallback ? callback.from : msg.from).id);
      const chat = asObj(msg.chat);
      if (!actor || chat.type !== 'private' || numericId(chat.id) !== actor) return response();
      const cmd = typeof msg.text === 'string' ? msg.text.trim() : '';
      // Anyone in their own verified private chat can obtain only their own numeric ID.
      if (!isCallback && /^\/id$/i.test(cmd)) {
        await send(actor, 'Твой Telegram ID: ' + actor);
        return response();
      }
      const allowed = new Set((env('PRICE_TEST_ALLOWED_IDS') ?? '').split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x)));
      if (!allowed.has(actor)) {
        if (isCallback) await telegram('answerCallbackQuery', { callback_query_id: callback.id, text: 'Нет доступа.' });
        else if (cmd === '/start') await send(actor, 'Доступ закрыт. Чтобы узнать свой ID, отправь /id.');
        return response();
      }
      const common = { p_messenger: 'telegram', p_actor: actor };
      if (isCallback) {
        const match = typeof callback.data === 'string' ? callback.data.match(callbackPattern) : null;
        if (!match) { await telegram('answerCallbackQuery', { callback_query_id: callback.id }); return response(); }
        const result = await rpc('finish_bot_test_price', { ...common, p_proposal_id: match[2], p_confirm: match[1] === 'y' });
        const messages: Record<string, string> = {
          applied: result.replay ? 'Уже подтверждено.' : 'Тестовая цена сохранена: Медь ' + result.new_price + ' ₽/кг.',
          cancelled: 'Отменено. Цена не менялась.',
          stale: 'Цена уже изменилась. Отправь новую команду.',
          expired: 'Подтверждение устарело. Отправь новую команду.',
          not_found: 'Запрос не найден.',
        };
        const notice = messages[String(result.status)] ?? 'Не удалось обработать запрос.';
        await telegram('answerCallbackQuery', { callback_query_id: callback.id, text: notice });
        const messageId = numericId(msg.message_id);
        if (messageId) await telegram('editMessageText', { chat_id: actor, message_id: Number(messageId), text: prefix + notice }).catch(() => undefined);
        return response();
      }
      const found = /^медь\s+(\d{1,6}(?:[.,]\d{1,2})?)$/iu.exec(cmd);
      if (!found || Number(found[1].replace(',', '.')) <= 0) {
        if (cmd) await send(actor, 'Отправь «Медь 790». Бот покажет старую и новую тестовую цену и попросит подтвердить.');
        return response();
      }
      const key = numericId(update.update_id);
      if (!key) return response();
      const result = await rpc('prepare_bot_test_price', { ...common, p_request_key: key, p_price_id: sandboxId, p_price: String(Number(found[1].replace(',', '.'))) });
      if (result.status === 'unchanged') {
        await send(actor, 'В тестовом прайсе уже стоит эта цена.');
      } else if (result.status === 'pending') {
        await send(actor, 'Медь: ' + result.old_price + ' → ' + result.new_price + ' ₽/кг', {
          inline_keyboard: [[{ text: 'Подтвердить', callback_data: 'y:' + result.id }, { text: 'Отменить', callback_data: 'n:' + result.id }]],
        });
      }
      return response();
    } catch {
      return response(503, 'temporarily_unavailable');
    }
  };
}

if (typeof Deno !== 'undefined') {
  const runtime = Deno;
  runtime.serve(makeHandler(key => runtime.env.get(key)));
}
