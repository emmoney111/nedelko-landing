type Secrets=(name:string)=>string|undefined;
type Json=Record<string,unknown>;
type Fetch=typeof fetch;
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(req:Request)=>Promise<Response>):void}|undefined;
const bytes=new TextEncoder();
const open='https://nedelkolomkmv.ru/telegram-prices.html';
const bridgeUrl='https://zvqmiclnmgemynxwoygv.supabase.co/functions/v1/telegram-live-price-bridge';
const intro='Рабочий прайс сайта.\n\n';
const price=/^\d{1,6}(?:[.,]\d{1,2})?$/;
const uuid='[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const idRegex=new RegExp('^[ps]:'+uuid+'$');
const callback=new RegExp('^([AC]):('+uuid+')$');
const obj=(x:unknown):Json=>x&&typeof x==='object'&&!Array.isArray(x)?x as Json:{};
const id=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0?String(x):'';
const normalize=(s:string)=>s.toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s*\/\s*/g,' / ').replace(/\s+/g,' ').trim();
const isPrice=(s:unknown):s is string=>typeof s==='string'&&price.test(s)&&Number(s.replace(',','.'))>0;
const res=(status:number,result:string)=>Response.json({result},{status,headers:{'x-ndbot-schema':'price-live-subscription-v5'}});
type Draft=Record<string,{price:string,expected:string}>;

function tokenOK(given:string|null,expected:string|undefined){
  if(!given||!expected||expected.length<24||given.length!==expected.length)return false;
  let diff=0;for(let i=0;i<given.length;i++)diff|=given.charCodeAt(i)^expected.charCodeAt(i);
  return diff===0;
}
async function hmac(secret:string,text:string){
  const k=await crypto.subtle.importKey('raw',bytes.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC',k,bytes.encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function parseWeb(s:string):Draft|null{
  if(bytes.encode(s).length>4096)return null;
  try{
    const x=JSON.parse(s);
    if(x.version!==3||!Array.isArray(x.changes)||x.changes.length<1||x.changes.length>50)return null;
    const out:Draft={};
    for(const p of x.changes){
      if(!Array.isArray(p)||p.length!==3||typeof p[0]!=='string'||!idRegex.test(p[0])||Object.hasOwn(out,p[0])
        ||!isPrice(p[1])||typeof p[2]!=='string'||p[2].length>200)return null;
      out[p[0]]={price:p[1],expected:p[2]};
    }
    return out;
  }catch{return null;}
}
const label=(r:Json)=>r.sub===true?r.group+' / '+r.label:String(r.label);
function parseText(cmd:string, rows:Json[]):Draft|null{
  if(!cmd||cmd.length>4096)return null;
  const labels=new Map<string,Json[]>();
  for(const row of rows){const key=normalize(label(row));labels.set(key,[...(labels.get(key)??[]),row]);}
  const out:Draft={};
  for(const line of cmd.split(/\r?\n/)){
    const s=line.trim();if(!s)continue;
    const m=/^([^:]+):\s*(.*)$/.exec(s)??/^(.+?)\s+(\d{1,6}(?:[.,]\d{1,2})?)$/.exec(s);
    if(!m)return null;
    const rr=labels.get(normalize(m[1]));
    if(!rr||rr.length!==1)return null;
    if(!m[2])continue;
    const row=rr[0];
    if(!isPrice(m[2])||typeof row.key!=='string'||!idRegex.test(row.key)||typeof row.price!=='string'||Object.hasOwn(out,row.key))return null;
    out[row.key]={price:m[2],expected:row.price};
  }
  return Object.keys(out).length?out:null;
}
// Match the site's MAX draft format (src/lib/max-price-draft.ts).
export function maxDraftText(value: unknown, now = new Date()): string | null {
  if (!Array.isArray(value)) return null;
  const labels = ['Медь', 'Чёрный лом', 'Алюминий — Электротех', 'Алюминий — Сортовой', 'Латунь'];
  const amount = /^\d{1,12}(?:[.,]\d{1,6})?$/;
  const currency = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 });
  const day = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'long' }).format(now);
  const number = (raw: unknown) => currency.format(Number(String(raw).replace(',', '.')));
  const lines = value.map(obj).filter(x=>typeof x.label==='string'&&labels.includes(x.label)&&x.unit==='₽/кг'&&
    typeof x.old_price==='string'&&amount.test(x.old_price)&&typeof x.new_price==='string'&&amount.test(x.new_price))
    .map(x=>'• '+x.label+': '+number(x.old_price)+' → '+number(x.new_price)+' ₽/кг');
  return lines.length ? ['📊 ИП «Неделько» • Изменения цен за '+day,'',...lines,'','Смотреть актуальный прайс: https://nedelkolomkmv.ru/#prices'].join('\n') : null;
}
export function maxDraftCopyButtons(draft: string): Json {
  const button = draft.length <= 256
    ? {text:'Скопировать для MAX',copy_text:{text:draft}}
    : {text:'Скопировать для MAX',web_app:{url:'https://nedelkolomkmv.ru/telegram-max-copy.html#draft='+encodeURIComponent(draft)}};
  return {inline_keyboard:[[button]]};
}
function remaining(seconds: unknown): string {
  const total = Math.ceil(Math.max(0,Number(seconds)||0)/60);
  const days = Math.floor(total/1440), hours = Math.floor(total%1440/60), mins = total%60;
  return [days?days+' дн.':'',hours?hours+' ч.':'',mins?mins+' мин.':''].filter(Boolean).join(' ') || 'меньше минуты';
}
function subscriptionText(s: Json): string {
  const status = s.state==='trial'?'Пробная подписка':s.state==='paid'?'Оплачена':'Срок подписки истёк';
  const date = new Date(String(s.deadline));
  if(!Number.isFinite(date.getTime()))return 'Статус подписки временно недоступен. Попробуй ещё раз.';
  const deadline = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(date);
  return 'Статус подписки: '+status+'\n'+(s.state==='expired'?'Истекла: ':'Осталось: '+remaining(s.remaining)+'\nДействует до: ')+deadline+' (МСК)\n\nСтоимость: 4 999 ₽ в месяц.';
}
function subscriptionButtons(s:Json):Json {
  return {inline_keyboard:[[{text:'Обновить статус',callback_data:'SUB:STATUS'}],
    ...(s.can_manage===true&&typeof s.revision==='number'&&s.state!=='paid'
      ?[[{text:'Отметить оплаченной на 30 дней',callback_data:'SUB:PAY:'+s.revision}]]:[])]};
}
export function makeRouter(env:Secrets,fetcher:Fetch=fetch){
  const keyboard={keyboard:[[{text:'Старт'}],[{text:'Таблица цен',web_app:{url:open}}],[{text:'Шаблон прайса'},{text:'Статус подписки'}]],resize_keyboard:true};
  async function tg(method:string,body:Json){
    const token=env('PRICE_TEST_TELEGRAM_TOKEN'); // Keep the existing token in its current project.
    if(!token||!/^\d+:[A-Za-z0-9_-]+$/.test(token))throw Error('token');
    const r=await fetcher('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(6000),
    });
    const data=obj(await r.json());if(!r.ok||data.ok!==true)throw Error('telegram');return data.result;
  }
  async function bridge(payload:Json):Promise<Json>{
    const secret=env('PRICE_LIVE_BRIDGE_SECRET');if(!secret||secret.length<32)throw Error('bridge secret');
    const body=JSON.stringify(payload), time=String(Math.floor(Date.now()/1000));
    const r=await fetcher(bridgeUrl,{method:'POST',
      headers:{'Content-Type':'application/json','x-nd-time':time,'x-nd-signature':await hmac(secret,time+'.'+body)},
      body,signal:AbortSignal.timeout(9000),
    });
    if(!r.ok)throw Error('bridge');
    return obj(await r.json());
  }
  const send=(actor:string,text:string,markup?:Json)=>tg('sendMessage',{chat_id:actor,text:intro+text,...(markup?{reply_markup:markup}:{})});
  return async(req:Request)=>{
    if(req.method!=='POST')return res(405,'method');
    if(!tokenOK(req.headers.get('x-telegram-bot-api-secret-token'),env('PRICE_TEST_WEBHOOK_SECRET')))return res(403,'denied');
    if(Number(req.headers.get('content-length'))>65536)return res(413,'oversize');
    try{
      const data=await req.text();if(data.length>65536)return res(413,'oversize');
      let update:Json;try{update=obj(JSON.parse(data));}catch{return res(400,'bad_json');}
      const q=obj(update.callback_query),isCallback=typeof q.id==='string';
      const msg=obj(isCallback?q.message:update.message),chat=obj(msg.chat);
      const actor=id(obj(isCallback?q.from:msg.from).id);
      if(!actor||chat.type!=='private'||id(chat.id)!==actor)return res(200,'ok');
      const cmd=typeof msg.text==='string'?msg.text.trim():'';
      if(!isCallback&&/^\/id$/i.test(cmd)){await tg('sendMessage',{chat_id:actor,text:'Твой Telegram ID: '+actor});return res(200,'ok');}
      const allow=new Set((env('PRICE_TEST_ALLOWED_IDS')??'').split(',').map(s=>s.trim()).filter(s=>/^\d+$/.test(s)));
      if(!allow.has(actor)){
        if(isCallback)await tg('answerCallbackQuery',{callback_query_id:q.id,text:'Нет доступа.'});
        else if(cmd==='/start')await tg('sendMessage',{chat_id:actor,text:'Доступ закрыт. Чтобы узнать свой ID, отправь /id.'});
        return res(200,'ok');
      }
      if(!isCallback&&(/^\/(?:subscription|status)$/i.test(cmd)||cmd==='Статус подписки')){
        const status=await bridge({op:'subscription',actor});
        await send(actor,subscriptionText(status),subscriptionButtons(status));
        return res(200,'ok');
      }
      if(isCallback&&typeof q.data==='string'&&/^SUB:(?:STATUS|PAY:\d{1,10})$/.test(q.data)){
        const paying=q.data.startsWith('SUB:PAY:');
        const status=await bridge({op:'subscription',actor,...(paying?{revision:Number(q.data.slice(8))}:{})});
        const text = status.result==='denied'?'Отмечать оплату может только владелец.'
          : status.result==='paid'?'Подписка отмечена оплаченной на 30 дней.'
          : status.result==='stale'?'Эта кнопка устарела. Статус обновлён.':'';
        await tg('answerCallbackQuery',{callback_query_id:q.id,...(text?{text}:{})});
        const mid=id(msg.message_id);
        if(status.result!=='denied'&&mid)await tg('editMessageText',{chat_id:actor,message_id:Number(mid),
          text:intro+subscriptionText(status),reply_markup:subscriptionButtons(status)}).catch(()=>undefined);
        return res(200,'ok');
      }
      if(isCallback){
        const m=typeof q.data==='string'?callback.exec(q.data):null;
        if(!m){await tg('answerCallbackQuery',{callback_query_id:q.id,text:'Старая кнопка. Открой рабочую таблицу через /table.'});return res(200,'ok');}
        const result=await bridge({op:'finish',actor,id:m[2],confirm:m[1]==='A'});
        const messages:Record<string,string>={
          applied:result.replay===true?'Уже подтверждено.':'Цены сайта обновлены. Позиций: '+result.count+'.',
          cancelled:'Отменено. Цены не менялись.',stale:'Прайс уже изменился. Открой таблицу заново.',
          expired:'Подтверждение устарело. Открой таблицу заново.',not_found:'Запрос не найден.',
        };
        const notice=messages[String(result.status)]??'Не удалось обработать запрос.';
        await tg('answerCallbackQuery',{callback_query_id:q.id,text:notice});
        let reminder='';
        if(result.status==='applied'&&result.replay!==true){
          const status=await bridge({op:'subscription',actor}).catch(()=>null);
          if(status?.state==='trial')reminder='\n\n⏳ Пробная подписка истекает. Осталось: '+remaining(status.remaining)+'. После пробного периода: 4 999 ₽ в месяц.';
        }
        const mid=id(msg.message_id);if(mid)await tg('editMessageText',{chat_id:actor,message_id:Number(mid),text:intro+notice+reminder}).catch(()=>undefined);
        if(result.status==='applied'&&result.replay!==true){
          const draft=maxDraftText(result.max_changes);
          if(draft)await tg('sendMessage',{chat_id:actor,text:draft,link_preview_options:{is_disabled:true},
            reply_markup:maxDraftCopyButtons(draft)});
        }
        return res(200,'ok');
      }
      if(/^\/start(?:\s+\S+)?$/i.test(cmd)||/^старт$/iu.test(cmd)){
        await send(actor,'Как изменить цену:\n\n1. Нажми «Таблица цен». В ней уже стоят текущие цены.\n2. Исправь нужные строки и нажми «Проверить изменения».\n3. Проверь новые цены и нажми «Обновить цены на сайте».\n\nДо подтверждения цены не меняются.',keyboard);
        return res(200,'ok');
      }
      if(/^\/table$/i.test(cmd)){
        await send(actor,'Открой «Таблица цен» под полем сообщения. Кнопка постоянная, цены загружаются с сайта при открытии.',keyboard);
        return res(200,'ok');
      }
      const web=obj(msg.web_app_data).data;
      if(typeof web!=='string'&&!cmd)return res(200,'ok');
      let changes:Draft|null;
      if(typeof web==='string')changes=parseWeb(web);
      else {
        const c=await bridge({op:'catalog'});
        const rows=Array.isArray(c.rows)?c.rows.map(obj):[];
        if(/^\/template$/i.test(cmd)||cmd==='Шаблон прайса'){
          const sheet=rows.map(x=>label(x)+':').join('\n');
          if(sheet.length>3350)await send(actor,'Список слишком длинный для сообщения. Используй «Таблица цен».',keyboard);
          else await send(actor,'Заполни только нужные строки:\n\n'+sheet,keyboard);
          return res(200,'ok');
        }
        changes=parseText(cmd,rows);
      }
      const requestKey=id(update.update_id);
      if(!changes||!requestKey){await send(actor,'Не удалось прочитать список. Проверь названия или открой таблицу через /table.');return res(200,'ok');}
      const result=await bridge({op:'prepare',actor,requestKey,changes});
      if(result.status==='stale')await send(actor,'Одна из цен изменилась после открытия таблицы. Открой её снова. Ничего не сохранено.');
      else if(result.status==='unchanged')await send(actor,'Эти цены уже стоят на сайте.');
      else if(result.status==='pending'&&Array.isArray(result.changes)){
        const before=result.changes.map(x=>{const c=obj(x);return (c.sub===true?c.group+' / '+c.name:c.name)+': '+c.old_price+' → '+c.new_price+' '+c.unit;}).join('\n');
        if(before.length>3400){await send(actor,'Слишком много строк для одного подтверждения. Раздели изменения на два списка.');return res(200,'ok');}
        await send(actor,'Проверь, что изменится на сайте:\n'+before,{
          inline_keyboard:[[{text:'Обновить цены на сайте',callback_data:'A:'+result.id},{text:'Отменить',callback_data:'C:'+result.id}]],
        });
      }else if(result.status==='invalid')await send(actor,'Не удалось проверить цены. Открой таблицу заново.');
      return res(200,'ok');
    }catch{return res(503,'unavailable');}
  };
}
if(typeof Deno!=='undefined'){const runtime=Deno;runtime.serve(makeRouter(k=>runtime.env.get(k)));}
