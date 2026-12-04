type Secrets=(name:string)=>string|undefined;
type Json=Record<string,unknown>;
type Fetch=typeof fetch;
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(req:Request)=>Promise<Response>):void}|undefined;
const origin='https://nedelkolomkmv.ru';
const base={'x-ndbot-bridge':'subscription-v1','Cache-Control':'no-store','Vary':'Origin'};
const cors={...base,'Access-Control-Allow-Origin':origin};
const obj=(x:unknown):Json=>x&&typeof x==='object'&&!Array.isArray(x)?x as Json:{};
const asBytes=new TextEncoder();

export async function hmac(secret:string,text:string){
  const k=await crypto.subtle.importKey('raw',asBytes.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC',k,asBytes.encode(text)))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function same(x:string,y:string){
  if(x.length!==y.length)return false;
  let diff=0;for(let i=0;i<x.length;i++)diff|=x.charCodeAt(i)^y.charCodeAt(i);
  return diff===0;
}

export function makeBridge(env:Secrets, fetcher:Fetch=fetch){
  const out=(status:number,body:unknown,publicRoute=false)=>Response.json(body,{status,headers:publicRoute?cors:base});
  async function rpc(name:string,args:Json){
    const root=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY');
    if(!root||!key)throw Error('missing configuration');
    const r=await fetcher(root+'/rest/v1/rpc/'+name,{method:'POST',
      headers:{'Content-Type':'application/json',apikey:key,Authorization:'Bearer '+key},body:JSON.stringify(args),
      signal:AbortSignal.timeout(6000),
    });
    if(!r.ok)throw Error('database');
    return await r.json();
  }
  return async(req:Request)=>{
    const publicRoute=new URL(req.url).pathname.endsWith('/catalog');
    try{
      if(publicRoute){
        if(req.method!=='GET')return out(405,{result:'method'},true);
        return out(200,{rows:await rpc('telegram_live_price_catalog',{})},true);
      }
      if(req.method!=='POST')return out(405,{result:'method'});
      const time=req.headers.get('x-nd-time')??'', sig=req.headers.get('x-nd-signature')??'';
      const secret=env('PRICE_LIVE_BRIDGE_SECRET');
      if(!secret||secret.length<32||!/^\d{10}$/.test(time)||
        !/^[0-9a-f]{64}$/.test(sig)||Math.abs(Math.floor(Date.now()/1000)-Number(time))>90)return out(403,{result:'denied'});
      if(Number(req.headers.get('content-length'))>20000)return out(413,{result:'oversize'});
      const body=await req.text();if(body.length>20000)return out(413,{result:'oversize'});
      if(!same(sig,await hmac(secret,time+'.'+body)))return out(403,{result:'denied'});
      const input=obj(JSON.parse(body));
      if(input.op==='catalog')return out(200,{rows:await rpc('telegram_live_price_catalog',{})});
      if(input.op==='subscription'&&typeof input.actor==='string'&&/^[1-9][0-9]{0,15}$/.test(input.actor)
        &&(input.revision===undefined||(typeof input.revision==='number'&&Number.isInteger(input.revision)&&input.revision>=0&&input.revision<2147483647)))
        return out(200,await rpc('telegram_price_subscription_state',{p_actor:input.actor,p_revision:input.revision??null}));
      if(input.op==='prepare'&&typeof input.actor==='string'&&typeof input.requestKey==='string')
        return out(200,await rpc('prepare_telegram_live_batch',{p_actor:input.actor,p_request_key:input.requestKey,p_changes:obj(input.changes)}));
      if(input.op==='finish'&&typeof input.actor==='string'&&typeof input.id==='string'&&/^[0-9a-f-]{36}$/.test(input.id)&&typeof input.confirm==='boolean')
        return out(200,await rpc('finish_telegram_live_batch',{p_actor:input.actor,p_batch_id:input.id,p_confirm:input.confirm}));
      return out(400,{result:'invalid'});
    }catch{return out(503,{result:'unavailable'},publicRoute);}
  };
}
if(typeof Deno!=='undefined'){const runtime=Deno;runtime.serve(makeBridge(k=>runtime.env.get(k)));}
