import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { makeHandler } from '../supabase/functions/price-telegram-test/index.ts';

const migration = await readFile(new URL('../supabase/migrations/20261204123800_telegram_price_sandbox.sql', import.meta.url), 'utf8');
test('real sandbox SQL behind mock Telegram: authentication, explicit confirmation, stale and replay behavior', async () => {
  const db = new PGlite();
  try {
    await db.exec("create role anon; create role authenticated; create role service_role; create table public.prices (price text); insert into public.prices values ('785')");
    await db.exec(migration);
    await db.exec(await readFile(new URL('../supabase/migrations/20261204130100_telegram_price_table_sandbox.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20261204131000_telegram_test_price_prefill.sql', import.meta.url), 'utf8'));
    assert.equal((await db.query('select count(*)::int as n from price_bot_test_private.prices')).rows[0].n, 25);
    const webhook = 'https://sandbox.invalid/functions/v1/price-telegram-test';
    const webKey = 'abcdefghijklmn0123456789-abcdefghijklm';
    const setup = 'setup-0123456789-abcdefghijklmnopqrst';
    let existingUrl = '';
    const env = {
      PRICE_TEST_TELEGRAM_TOKEN: '123:mock_token', PRICE_TEST_WEBHOOK_URL: webhook,
      PRICE_TEST_WEBHOOK_SECRET: webKey, PRICE_TEST_SETUP_SECRET: setup, PRICE_TEST_TELEGRAM_USERNAME: '@my_test_bot',
      PRICE_TEST_ALLOWED_IDS: '42,44', SUPABASE_URL: 'https://sandbox.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test',
    };
    let events = [];
    let fakeFetch = async (url, opts) => {
      const body = JSON.parse(opts.body);
      if (url.startsWith('https://api.telegram.org/')) {
        const method = url.split('/').at(-1); events.push([method, body]);
        const result = method === 'getMe' ? { username: 'my_test_bot' } : method === 'getWebhookInfo' ? { url: existingUrl } : true;
        return Response.json({ ok: true, result });
      }
      const method = url.split('/').at(-1);
      const values = Object.values(body);
      const out = await db.query('select public.' + method + '(' + values.map((_, i) => '$' + (i + 1)).join(',') + ') AS value', values);
      return Response.json(out.rows[0].value);
    };
    const handler = makeHandler(k => env[k], fakeFetch);
    const r = (body, key = webKey) => handler(new Request(webhook, { method:'POST', headers:{ 'x-telegram-bot-api-secret-token':key }, body:JSON.stringify(body) }));
    const setupRequest = (key = setup) => handler(new Request(webhook + '/setup', { method:'POST', headers:{ 'x-price-test-setup-secret':key } }));
    const msg = (who, text, n, type = 'private') => ({ update_id:n, message:{ text, from:{id:who}, chat:{type,id:who} } });
    const cb = (who, data) => ({ callback_query:{ id:'cb1', from:{id:who}, data, message:{ message_id:801, chat:{type:'private', id:who} } } });
    const demoPrice = async () => (await db.query("select price from price_bot_test_private.prices where table_key='01'")).rows[0].price;
    const latest = method => events.findLast(x => x[0] === method)?.[1];
    assert.equal((await setupRequest('wrong')).status,403);
    existingUrl = 'https://existing.invalid/';
    assert.equal((await setupRequest()).status,409);
    assert.equal(latest('setWebhook'),undefined);
    existingUrl = '';
    assert.equal((await setupRequest()).status,200);
    assert.equal(latest('setWebhook').url,webhook);
    events = [];
    assert.equal((await r(msg(42,'Медь 790',1),'wrong')).status,403);
    await r(msg(43,'Медь 790',2));
    await r(msg(42,'Медь 790',3,'group'));
    assert.equal(events.length,0);
    await r(msg(43,'/id',4));
    assert.match(latest('sendMessage').text,/Telegram ID: 43/);
    await r(msg(42,'Медь 790',5));
    const yes = latest('sendMessage').reply_markup.inline_keyboard[0][0].callback_data;
    await r(msg(42,'Медь 791',6));
    const stale = latest('sendMessage').reply_markup.inline_keyboard[0][0].callback_data;
    assert.equal(await demoPrice(),'785');
    await r(cb(44,yes)); // in allowlist, but not the proposal's author
    assert.match(latest('answerCallbackQuery').text,/не найден/);
    await r(cb(42,yes));
    assert.equal(await demoPrice(),'790');
    await r(cb(42,yes));
    assert.match(latest('answerCallbackQuery').text,/Уже подтверждено/);
    await r(cb(42,stale));
    assert.match(latest('answerCallbackQuery').text,/уже изменилась/);
    await r(msg(42,'Медь 792',7));
    const no = latest('sendMessage').reply_markup.inline_keyboard[0][1].callback_data;
    await r(cb(42,no));
    assert.match(latest('answerCallbackQuery').text,/Отменено/);
    assert.equal(await demoPrice(),'790');
    await r(msg(42,'/table',8));
    const buttonUrl=new URL(latest('sendMessage').reply_markup.keyboard[0][0].web_app.url);
    assert.equal(buttonUrl.pathname,'/telegram-price-test.html');
    const session=new URLSearchParams(buttonUrl.hash.slice(1)).get('session');
    const catalog=(key,origin='https://nedelkolomkmv.ru')=>handler(new Request(webhook+'/catalog',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({session:key})}));
    assert.equal((await catalog(session+'x')).status,403);
    assert.equal((await catalog(session,'https://bogus.invalid')).status,403);
    let list=await catalog(session);
    assert.equal(list.status,200);
    const current=(await list.json()).prices;
    assert.equal(Object.keys(current).length,25);
    assert.equal(current['01'],'790');
    await r(msg(42,'/template',9));
    assert.match(latest('sendMessage').text,/Медь \/ Автопровод:/);
    assert.match(latest('sendMessage').text,/Лом - 6% засор:/);
    const tableMsg = (data,n) => ({...msg(42,'',n), message:{...msg(42,'',n).message,web_app_data:{data:JSON.stringify({version:1,changes:data})}}});
    const price27 = async (id) => (await db.query('select price from price_bot_test_private.prices where table_key=$1',[id])).rows[0].price;
    const old08=await price27('08');
    await r(tableMsg([['01','800'],['08','145']],10));
    assert.match(latest('sendMessage').text,/Медь: 790 → 800/);
    const priorButton=latest('sendMessage').reply_markup.inline_keyboard[0][0].callback_data;
    await r(msg(42,'Медь: 799\nАлюминий: 150\nЛатунь:',11));
    const laterButton=latest('sendMessage').reply_markup.inline_keyboard[0][0].callback_data;
    assert.equal(await demoPrice(),'790');
    assert.equal(await price27('08'),old08);
    await r(cb(42,laterButton));
    assert.equal(await demoPrice(),'799');
    assert.equal(await price27('08'),'150');
    await r(cb(42,priorButton));
    assert.match(latest('answerCallbackQuery').text,/уже изменилась/);
    assert.equal(await demoPrice(),'799');
    assert.equal(await price27('08'),'150');
    await r(cb(42,laterButton));
    assert.match(latest('answerCallbackQuery').text,/Уже подтверждено/);
    await r(tableMsg([['01','800'],['01','830']],12));
    assert.match(latest('sendMessage').text,/Не удалось прочитать/);
    assert.equal(await demoPrice(),'799');
    const staleV2=tableMsg([['01','810','790'],['08','160','150']],13);
    staleV2.message.web_app_data.data=JSON.stringify({version:2,changes:[['01','810','790'],['08','160','150']]});
    await r(staleV2);
    assert.match(latest('sendMessage').text,/изменилась после открытия/);
    const validV2=tableMsg([],14);
    validV2.message.web_app_data.data=JSON.stringify({version:2,changes:[['08','160','150']]});
    await r(validV2);
    const onlyOne=latest('sendMessage').reply_markup.inline_keyboard[0][0].callback_data;
    await r(cb(42,onlyOne));
    assert.equal(await price27('08'),'160');
    assert.equal(await demoPrice(),'799');
    assert.equal((await db.query('select price from public.prices')).rows[0].price,'785');
    await db.exec('set role anon');
    await assert.rejects(db.query('select public.finish_bot_test_price($1,$2,$3,true)', ['telegram','42',yes.slice(2)]), /permission denied/);
  } finally { await db.close(); }
});
