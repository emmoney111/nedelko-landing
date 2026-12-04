import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
const html=await readFile(new URL('../public/telegram-price-test.html',import.meta.url),'utf8');

test('the 25 current prices are prefilled; only changed rows, with baselines, are sent', async () => {
  let payload;
  const {window}=new JSDOM(html,{url:'https://nedelkolomkmv.ru/telegram-price-test.html#session=fake',runScripts:'dangerously',beforeParse(w){
    w.fetch=async()=>new Response(JSON.stringify({prices:Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1).padStart(2,'0'),i===0?'790':i===7?'90-200':'100']))}),{status:200});
    w.Telegram={WebApp:{platform:'ios',ready(){},expand(){},sendData(data){payload=JSON.parse(data)}}};
  }});
  const form=window.document.querySelector('form');
  const inputs=[...form.querySelectorAll('input')];
  const btn=form.querySelector('button');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(inputs.length,25);
  assert.equal(inputs[0].value,'790');
  assert.equal(inputs[7].value,'90-200');
  assert.equal(btn.disabled,true);
  const input=(i,v)=>{ inputs[i].value=v;inputs[i].dispatchEvent(new window.Event('input',{bubbles:true})); };
  input(0,'800');input(9,'197,50');input(11,'invalid');
  assert.equal(btn.disabled,true);
  input(11,'');
  assert.equal(btn.disabled,false);
  form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  assert.deepEqual(payload,{version:2,changes:[['01','800','790'],['10','197,50','100']]});
  window.close();
});
test('outside Telegram form is preview only', () => {
  const {window}=new JSDOM(html,{runScripts:'dangerously'});
  const form=window.document.querySelector('form'), field=form.querySelector('input');
  field.value='123';field.dispatchEvent(new window.Event('input',{bubbles:true}));
  assert.equal(form.querySelector('button').disabled,true);
  assert.equal(window.document.getElementById('outside').hidden,false);
  window.close();
});
