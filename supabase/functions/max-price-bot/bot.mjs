const enc = new TextEncoder();
const eq = (a,b) => {
  if(typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d=0; for(let i=0;i<a.length;i++) d|=a.charCodeAt(i)^b.charCodeAt(i);
  return d===0;
};
const id = (v) => Number.isSafeInteger(v) && v>0 ? String(v) :
  typeof v==='string' && /^[1-9][0-9]{0,18}$/.test(v) ? v : '';
const norm = (v) => v.toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function parse(text) {
  const m = text.trim().match(/^(.{1,100}?)\s+([0-9]{1,6}(?:[.,][0-9]{1,2})?)\s*(?:(?:₽|руб\.?)\s*(?:\/\s*кг)?)?$/iu);
  if(!m || Number(m[2].replace(',','.'))<=0) return null;
  let price = String(Number(m[2].replace(',','.')));
  return {name:norm(m[1]),price};
}
const callbackKeys = (signed) => [{type:'inline_keyboard',payload:{buttons:[
  [{type:'callback',text:'Подтвердить',payload:signed}],
  [{type:'callback',text:'Отмена',payload:'price-cancel'}],
]}}];

export function createHandler(cfg,{fetch:net=fetch,now=()=>Date.now()}={}) {
  const ready = cfg.token && cfg.secret && /^[a-zA-Z0-9_-]{32,256}$/.test(cfg.secret) && cfg.dbUrl && cfg.dbKey;
  const owners=new Set((cfg.owners||'').split(/[\s,]+/).map(id).filter(Boolean));
  const active=cfg.live==='true' && owners.size>0;
  let key;
  async function sign(data) {
    key ??= crypto.subtle.importKey('raw',enc.encode('max-price-v1:'+cfg.secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',await key,enc.encode(data))),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function request(url,options) {
    const res=await net(url,{...options,signal:AbortSignal.timeout(4500)});
    if(!res.ok) throw new Error('upstream failure');
    return await res.json();
  }
  async function max(method,query,body) {
    const result=await request('https://platform-api2.max.ru/'+method+'?'+new URLSearchParams(query),{
      method:'POST',headers:{Authorization:cfg.token,'content-type':'application/json'},body:JSON.stringify(body)});
    if(result?.success===false) throw new Error('MAX rejected request');
    return result;
  }
  function db(table,query,options={}) {
    return request(cfg.dbUrl.replace(/\/$/,'')+'/rest/v1/'+table+'?'+new URLSearchParams(query),{
      ...options,headers:{apikey:cfg.dbKey,...(cfg.dbKey.startsWith('sb_secret_') ? {} : {Authorization:'Bearer '+cfg.dbKey}),
      'content-type':'application/json',...options.headers}});
  }
  return async function handle(req) {
    if(req.method!=='POST') return new Response('Method not allowed',{status:405});
    if(!ready) return new Response('Not configured',{status:503});
    if(!eq(req.headers.get('x-max-bot-api-secret'),cfg.secret)) return new Response('Forbidden',{status:403});
    let event;
    try {
      const raw=await req.text(); if(raw.length>64000) return new Response('Too large',{status:413});
      event=JSON.parse(raw);
    } catch { return new Response('Bad request',{status:400}); }
    const ok=()=>new Response('OK');
    if(!event || typeof event!=='object' || event.message?.recipient?.chat_type!=='dialog') return ok();
    const isCallback=event.update_type==='message_callback';
    if(!isCallback && event.update_type!=='message_created') return ok();
    const sender=isCallback ? event.callback?.user : event.message?.sender;
    const uid=id(sender?.user_id);
    if(!uid || sender?.is_bot) return ok();
    const message=(text,attachments)=>max('messages',{user_id:uid},{text,...(attachments?{attachments}:{})});
    const answer=(notification,msg)=>max('answers',{callback_id:event.callback.callback_id},{notification,...(msg?{message:{text:msg,attachments:[]}}:{})});
    try {
      if(isCallback) {
        if(typeof event.callback?.callback_id!=='string' || !owners.has(uid)) return ok();
        const raw=event.callback.payload;
        if(raw==='price-cancel') {await answer('Ничего не меняли.');return ok();}
        if(typeof raw!=='string'||raw.length>900) return ok();
        const parts=raw.split('|');
        if(parts.length!==7)return ok();
        const [owner,row,version,value,expires,mode,sig]=parts;
        if(owner!==uid||!uuid.test(row)||!/^\d{1,6}(?:\.\d{1,2})?$/.test(value)||
           !/^\d{13}$/.test(expires)||+expires<now()||+expires>now()+300000||
           !eq(sig,await sign(parts.slice(0,6).join('|')))) {await answer('Кнопка устарела. Отправьте цену заново.');return ok();}
        if(!active || mode!=='live') {await answer('Тестовый режим. Цена не изменена.','Тестовый режим. Цена на сайте не изменена.');return ok();}
        const changed=await db('prices',{id:'eq.'+row,updated_at:'eq.'+version,select:'name,price'},{
          method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({price:value})});
        if(!Array.isArray(changed)) throw new Error('unexpected update response');
        if(changed.length===1) await answer('Цена обновлена.',changed[0].name+': '+changed[0].price+' ₽/кг. Цена на сайте обновлена.');
        else await answer('Цена уже изменилась или подтверждение использовано.','Ничего не изменено. Отправьте команду заново.');
        return ok();
      }
      const text=event.message.body?.text;
      if(typeof text!=='string'||text.length>300)return ok();
      if(/^\/(start|id)(?:\s|$)/i.test(text)){await message('Ваш ID MAX: '+uid+(owners.has(uid)?'\nПример: Медь 800': '\nДоступ к изменению цен пока не выдан.'));return ok();}
      if(!owners.has(uid))return ok();
      const p=parse(text);
      if(!p||!p.name){await message('Напишите название и цену, например: Медь 800');return ok();}
      const all=await db('prices',{select:'id,name,price,unit,updated_at',limit:'200'});
      if(!Array.isArray(all))throw new Error('unexpected catalog response');
      const matches=all.filter(x=>x.unit==='₽/кг' && typeof x.name==='string' && norm(x.name)===p.name);
      if(matches.length!==1){await message(matches.length?'Найдено несколько позиций. Используйте редактор цен.':'Не нашёл такую основную позицию. Напишите название как на сайте.');return ok();}
      const row=matches[0];
      if(!uuid.test(row.id)||typeof row.updated_at!=='string'||!Number.isFinite(Date.parse(row.updated_at)))throw new Error('bad catalog row');
      if(String(row.price).replace(',','.')===p.price){await message(row.name+': такая цена уже стоит.');return ok();}
      const data=[uid,row.id,row.updated_at,p.price,now()+300000,active?'live':'test'].join('|');
      await message((active?'':'ТЕСТ. Сайт не изменится.\n')+row.name+': '+row.price+' → '+p.price+' ₽/кг',callbackKeys(data+'|'+await sign(data)));
      return ok();
    } catch { return new Response('Temporary upstream failure',{status:502}); }
  };
}
