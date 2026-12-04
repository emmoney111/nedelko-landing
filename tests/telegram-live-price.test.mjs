import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { JSDOM } from 'jsdom';
import { makeBridge } from '../supabase/functions/telegram-live-price-bridge/index.ts';
import { makeRouter, maxDraftText, maxDraftCopyButtons } from '../supabase/functions/price-telegram-live-router/index.ts';
const base=new URL('../',import.meta.url);
const mainId='00000000-0000-4000-8000-000000000001', otherId='00000000-0000-4000-8000-000000000002', subId='00000000-0000-4000-8000-000000000003';
const copper='p:'+mainId,sub='s:'+subId,aluminum='p:'+otherId;
const provider='https://zvqmiclnmgemynxwoygv.supabase.co/functions/v1/telegram-live-price-bridge';
const webKey='mock-webhook-secret-with-sufficient-length';
const sample=[
 {key:copper,groupId:mainId,label:'Медь',group:'Медь',price:'785',unit:'₽/кг',sub:false},
 {key:sub,groupId:mainId,label:'Микс',group:'Медь',price:'750',unit:'₽/кг',sub:true},
 {key:aluminum,groupId:otherId,label:'Алюминий',group:'Алюминий',price:'90-200',unit:'₽/кг',sub:false},
];
test('permanent table loads current prices on each open and sends only the edited row',async()=>{
 const html=await readFile(new URL('public/telegram-prices.html',base),'utf8');
 for(const current of ['785','795']){
  let sent;
  const {window}=new JSDOM(html,{url:'https://nedelkolomkmv.ru/telegram-prices.html',runScripts:'dangerously',beforeParse(w){
    w.Telegram={WebApp:{platform:'ios',ready(){},expand(){},sendData(data){sent=JSON.parse(data)}}};w.TextEncoder=TextEncoder;
    w.fetch=async (url,options)=>{
      assert.equal(url,provider+'/catalog');assert.equal(options.cache,'no-store');
      return Response.json({rows:sample.map(row=>row.key===copper?{...row,price:current}:row)});
    };
  }});
  await new Promise(resolve=>setImmediate(resolve));
  const form=window.document.querySelector('form'), fields=form.querySelectorAll('input'), btn=form.querySelector('button');
  assert.equal(fields.length,3); assert.equal(fields[0].value,current);assert.equal(fields[2].value,'90-200');assert.equal(btn.disabled,true);
  fields[1].value='755';fields[1].dispatchEvent(new window.Event('input',{bubbles:true}));
  fields[0].value='';fields[0].dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.equal(btn.disabled,false);form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  assert.deepEqual(sent,{version:3,changes:[[sub,'755','750']]});
  window.close();
 }
});
test('live database design: public read, admin-only writes, scoped bridge, all-or-none Telegram and history',async()=>{
 const db=new PGlite();
 try{
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$; grant usage on schema auth to authenticated;");
  for(const name of ['20260814073430_create_prices_tables.sql','20261203232500_add_price_history.sql','20261204131700_telegram_live_price_batches.sql','20261204133300_telegram_max_batch_draft.sql','20261204134400_telegram_subscription.sql']){
    if(name==='20261204131700_telegram_live_price_batches.sql')await db.exec("grant all on public.prices,public.price_sub_items to anon,authenticated;");
    await db.exec(await readFile(new URL('supabase/migrations/'+name,base),'utf8'));
  }
  await db.exec("insert into public.telegram_price_subscription(owner_id,trial_until) values ('42',clock_timestamp()+interval '72 hours');");
  await db.query("insert into public.prices(id,name,price) values($1,'Медь','785'),($2,'Алюминий','90-200')",[mainId,otherId]);
  await db.query("insert into public.price_sub_items(id,price_id,name,price) values($1,$2,'Микс','750')",[subId,mainId]);
  await db.exec('set role anon');
  assert.equal((await db.query('select count(*)::int as n from public.prices')).rows[0].n,2);
  await assert.rejects(db.query("update public.prices set price='666'"),/permission denied/);
  await assert.rejects(db.query('select public.telegram_live_price_catalog()'),/permission denied/);
  await assert.rejects(db.query("select public.telegram_price_subscription_state('42',0)"),/permission denied/);
  await assert.rejects(db.query("select * from public.telegram_price_subscription"),/permission denied/);
  await db.exec('reset role; set role authenticated;');
  assert.equal((await db.query("update public.prices set price='666' returning id")).rows.length,0);
  await db.exec(`select set_config('request.jwt.claims','{"app_metadata":{"vacancies_admin":true}}',false)`);
  assert.equal((await db.query("update public.prices set price='786' where id=$1 returning id",[mainId])).rows.length,1);
  assert.equal((await db.query("update public.price_sub_items set price='751' where id=$1 returning id",[subId])).rows.length,1);
  await db.exec('reset role');
  const prodEnv={SUPABASE_URL:'https://mock-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake',PRICE_LIVE_BRIDGE_SECRET:'mock-bridge-signing-secret-with-sufficient-length'};
  const bridge=makeBridge(k=>prodEnv[k],async(url,opt)=>{
    const args=Object.values(JSON.parse(opt.body));const method=url.split('/').at(-1);const v=(await db.query('select public.'+method+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as v',args)).rows[0].v;
    return Response.json(v);
  });
  const denied=await bridge(new Request(provider,{method:'POST',body:'{}'}));assert.equal(denied.status,403);
  const c=await bridge(new Request(provider+'/catalog'));assert.equal(c.status,200);assert.equal((await c.json()).rows.find(x=>x.key===copper).price,'786');
  let events=[];
  const router=makeRouter(k=>({...prodEnv,PRICE_TEST_WEBHOOK_SECRET:webKey,PRICE_TEST_TELEGRAM_TOKEN:'123:fake_token',PRICE_TEST_ALLOWED_IDS:'42,44'})[k],async(url,opt)=>{
    if(url===provider)return bridge(new Request(url,opt));
    events.push({method:url.split('/').at(-1),body:JSON.parse(opt.body)});return Response.json({ok:true,result:true});
  });
  const send=(body,secret=webKey)=>router(new Request('https://mock-test.invalid/webhook',{method:'POST',headers:{'x-telegram-bot-api-secret-token':secret},body:JSON.stringify(body)}));
  const msg=(person,text,seq)=>({update_id:seq,message:{chat:{type:'private',id:person},from:{id:person},text}});
  const web=(person,changes,seq)=>({update_id:seq,message:{chat:{type:'private',id:person},from:{id:person},web_app_data:{data:JSON.stringify({version:3,changes})}}});
  const cb=(person,data)=>({callback_query:{id:'cb',from:{id:person},message:{message_id:123,chat:{type:'private',id:person}},data}});
  const last=method=>events.findLast(x=>x.method===method)?.body;
  const value=async(table,id)=>(await db.query('select price from '+table+' where id=$1',[id])).rows[0].price;
  assert.equal((await send(msg(42,'/table',1),'wrong')).status,403);
  await send(web(43,[[copper,'800','786']],2));assert.equal(events.length,0);
  for(const start of ['/start','Старт']){
    await send(msg(42,start,23));
    assert.deepEqual(last('sendMessage').reply_markup.keyboard[0][0],{text:'Старт'});
    assert.match(last('sendMessage').text,/До подтверждения цены не меняются/);
  }
  await send(msg(44,'Статус подписки',22));
  assert.match(last('sendMessage').text,/Пробная подписка/);
  assert.match(last('sendMessage').text,/4 999 ₽ в месяц/);
  assert.equal(last('sendMessage').reply_markup.inline_keyboard.length,1);
  await send(msg(42,'/subscription',25));
  const pay=last('sendMessage').reply_markup.inline_keyboard[1][0].callback_data;
  await send(cb(44,pay));
  assert.match(last('answerCallbackQuery').text,/только владелец/);
  await send(msg(42,'/table',3));const url=last('sendMessage').reply_markup.keyboard[1][0].web_app.url;
  assert.equal(url,'https://nedelkolomkmv.ru/telegram-prices.html');
  await send(msg(42,'/table',4));assert.equal(last('sendMessage').reply_markup.keyboard[1][0].web_app.url,url);
  await send(web(42,[[copper,'801','785']],5));assert.match(last('sendMessage').text,/изменилась/);
  await send(web(42,[[copper,'801','786'],[sub,'760','751']],6));assert.match(last('sendMessage').text,/Медь \/ Микс: 751 → 760/);
  const stale=last('sendMessage').reply_markup.inline_keyboard[0][0].callback_data;
  await send(web(42,[[sub,'765','751']],7));const one=last('sendMessage').reply_markup.inline_keyboard[0][0].callback_data;
  await send(cb(44,one));assert.match(last('answerCallbackQuery').text,/не найден/);
  assert.equal(await value('public.price_sub_items',subId),'751');
  await send(cb(42,one));assert.equal(await value('public.price_sub_items',subId),'765');
  await send(cb(42,stale));assert.match(last('answerCallbackQuery').text,/уже изменился/);
  assert.equal(await value('public.prices',mainId),'786');
  await send(web(42,[[copper,'799','786'],[sub,'766','765']],8));const all=last('sendMessage').reply_markup.inline_keyboard[0][0].callback_data;
  await send(cb(42,all));assert.equal(await value('public.prices',mainId),'799');
  assert.equal(await value('public.price_sub_items',subId),'766');
  assert.match(last('editMessageText').text,/Пробная подписка истекает/);
  const draft=last('sendMessage').text;
  assert.doesNotMatch(draft,/подписка/);
  assert.match(draft,/Медь: 786 → 799 ₽\/кг/);
  assert.equal(last('sendMessage').reply_markup.inline_keyboard[0][0].copy_text.text,draft);
  assert.doesNotMatch(draft,/%|Микс/);
  assert.match(draft,/https:\/\/nedelkolomkmv\.ru\/#prices$/);
  let beforeReplay=events.filter(e=>e.method==='sendMessage'&&e.body.text.startsWith('📊 ИП «Неделько»')).length;
  await send(cb(42,all));assert.match(last('answerCallbackQuery').text,/Уже подтверждено/);
  assert.equal(events.filter(e=>e.method==='sendMessage'&&e.body.text.startsWith('📊 ИП «Неделько»')).length,beforeReplay);
  assert.doesNotMatch(last('editMessageText').text,/подписка/);
  await send(cb(42,pay));
  assert.match(last('answerCallbackQuery').text,/на 30 дней/);
  assert.match(last('editMessageText').text,/Оплачена/);
  assert.match(last('editMessageText').text,/Осталось: 30 дн/);
  const expiry=await db.query("select paid_until,revision from public.telegram_price_subscription");
  await send(cb(42,pay));
  assert.match(last('answerCallbackQuery').text,/устарела/);
  assert.deepEqual(await db.query("select paid_until,revision from public.telegram_price_subscription"),expiry);
  await db.exec("update public.telegram_price_subscription set paid_until=clock_timestamp()-interval '1 second';");
  await send(msg(44,'Статус подписки',26));
  assert.match(last('sendMessage').text,/Срок подписки истёк/);
  await send(web(42,[[sub,'767','766']],27));
  await send(cb(42,last('sendMessage').reply_markup.inline_keyboard[0][0].callback_data));
  assert.doesNotMatch(last('editMessageText').text,/подписка/);
  const tracked=(await db.query("select price from public.price_history where price in ('799','766')")).rows.map(x=>x.price);
  assert.deepEqual(tracked.sort(),['766','799']);
 }finally{await db.close()}
});

test('MAX Telegram draft uses Russian decimal separators and adds no percentages',()=>{
  const text=maxDraftText([{label:'Чёрный лом',old_price:'14.5',new_price:'15',unit:'₽/кг',percent:3.45}]);
  assert.match(text,/Чёрный лом: 14,5 → 15 ₽\/кг/);assert.doesNotMatch(text,/%/);
  assert.equal(maxDraftText([]),null);
});

test('MAX bot output exactly matches the current website format, including Moscow date rollover', async()=>{
  const {moscowDate,makeMaxPost}=await import('../src/lib/max-price-draft.ts');
  const now=new Date('2026-12-04T22:30:00Z');
  const x={label:'Медь',old_price:765.50,new_price:1025.25,unit:'₽/кг',percent:null};
  assert.equal(maxDraftText([{...x,old_price:'765,50',new_price:'1025,25'}],now),makeMaxPost({today:moscowDate(now),items:[x]}));
  const all=['Медь','Чёрный лом','Алюминий — Электротех','Алюминий — Сортовой','Латунь']
    .map(label=>({label,old_price:'123456,78',new_price:'123457,79',unit:'₽/кг'}));
  const long=maxDraftText(all,now), button=maxDraftCopyButtons(long).inline_keyboard[0][0];
  assert.ok(long.length>256);
  const u=new URL(button.web_app.url);
  assert.equal(u.pathname,'/telegram-max-copy.html');
  assert.equal(new URLSearchParams(u.hash.slice(1)).get('draft'),long);
  const page=await readFile(new URL('public/telegram-max-copy.html',base),'utf8');
  let copied;
  const {window}=new JSDOM(page,{url:u.href,runScripts:'dangerously',beforeParse(w){
    Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{copied=text;}}});
  }});
  window.document.getElementById('copy').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(copied,long);
  window.close();
});
