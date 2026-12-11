import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler, parse} from '../supabase/functions/max-price-bot/bot.mjs';
function rig(live='false') {
 const cfg={token:'dummy',secret:'a'.repeat(40),dbUrl:'https://fake.invalid',dbKey:'dummy',owners:'19',live};
 let ts=1797000000000;
 const row={id:'48fc88ba-b29c-438a-aa8c-e3a12f32851f',name:'Медь',price:'805',unit:'₽/кг',updated_at:'2026-12-11T00:00:00+00:00'};
 const calls=[];
 const fn=createHandler(cfg,{now:()=>ts,fetch:async(url,opt)=>{
  const u=new URL(url), body=opt.body?JSON.parse(opt.body):undefined;
  calls.push({u,method:opt.method,body});
  if(u.host==='fake.invalid'){
   if(opt.method!=='PATCH') return Response.json([row]);
   if(u.searchParams.get('updated_at')!=='eq.'+row.updated_at) return Response.json([]);
   row.price=body.price; row.updated_at='2026-12-11T00:05:00+00:00';return Response.json([row]);
  }
  return Response.json({success:true});
 }});
 const run=(o,secret=cfg.secret)=>fn(new Request('https://fake.invalid',{method:'POST',headers:{'x-max-bot-api-secret':secret},body:JSON.stringify(o)}));
 const text=(s,uid=19,type='dialog',secret=cfg.secret)=>run({update_type:'message_created',message:{sender:{user_id:uid},recipient:{chat_type:type},body:{text:s}}},secret);
 const cb=(payload,uid=19)=>run({update_type:'message_callback',message:{recipient:{chat_type:'dialog'}},callback:{payload,callback_id:'btn',user:{user_id:uid}}});
 const payload=()=>calls.at(-1).body.attachments[0].payload.buttons[0][0].payload;
 const writes=()=>calls.filter(x=>x.method==='PATCH').length;
 return {text,cb,payload,writes,row,calls,advance:()=>ts+=301000};
}
test('parse',()=>{assert.deepEqual(parse('Медь 800'),{name:'медь',price:'800'});assert.deepEqual(parse('Латунь 380,50 ₽/кг'),{name:'латунь',price:'380.5'});assert.equal(parse('Медь -8'),null);assert.equal(parse('Медь 0'),null);});
test('reject bad webhook, foreign account, and group',async()=>{const r=rig('true');assert.equal((await r.text('Медь 800',19,'dialog','bad')).status,403);await r.text('Медь 800',20);await r.text('Медь 800',19,'chat');assert.equal(r.calls.length,0);});
test('only confirm updates and duplicate does not update again',async()=>{const r=rig('true');await r.text('Медь 800');assert.equal(r.writes(),0);const p=r.payload();assert.match(r.calls.at(-1).body.text,/805 → 800/);await r.cb(p);assert.equal(r.row.price,'800');await r.cb(p);assert.match(r.calls.at(-1).body.message.text,/Ничего не изменено/);});
test('no changes in test mode',async()=>{const r=rig();await r.text('Медь 800');await r.cb(r.payload());assert.equal(r.writes(),0);});
test('tampered, expired and foreign buttons cannot update',async()=>{const r=rig('true');await r.text('Медь 800');const p=r.payload();await r.cb(p.replace('|800|','|900|'));await r.cb(p,23);r.advance();await r.cb(p);assert.equal(r.writes(),0);});
test('does not map an unknown product to copper',async()=>{const r=rig('true');await r.text('Медь луженая 900');assert.equal(r.writes(),0);assert.match(r.calls.at(-1).body.text,/Не нашёл/);});
