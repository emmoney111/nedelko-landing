import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
const html=await readFile(new URL('../public/telegram-price-test.html',import.meta.url),'utf8');

test('25 labeled mobile fields; only valid, filled prices are sent to the Telegram bot', () => {
  let payload;
  const {window}=new JSDOM(html,{runScripts:'dangerously',beforeParse(w){
    w.Telegram={WebApp:{platform:'ios',ready(){},expand(){},sendData(data){payload=JSON.parse(data)}}};
  }});
  const form=window.document.querySelector('form');
  const inputs=[...form.querySelectorAll('input')];
  const btn=form.querySelector('button');
  assert.equal(inputs.length,25);
  assert.equal(btn.disabled,true);
  const input=(i,v)=>{ inputs[i].value=v;inputs[i].dispatchEvent(new window.Event('input',{bubbles:true})); };
  input(0,'800');input(9,'197,50');input(11,'invalid');
  assert.equal(btn.disabled,true);
  input(11,'');
  assert.equal(btn.disabled,false);
  form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  assert.deepEqual(payload,{version:1,changes:[['01','800'],['10','197,50']]});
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
