import {reconcileManualV2} from './manual-reconcile-v2.mjs'
import {reconcilePublic} from './reconcile.mjs'
export async function signed(raw, header, secret, now=Math.floor(Date.now()/1000)) {
  if (!secret || !header) return false
  const parts=header.split(','), t=parts.find(x=>x.startsWith('t='))?.slice(2)
  if (!/^\d+$/.test(t)||Math.abs(now-Number(t))>300) return false
  const enc=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  for(const part of parts) {
    if(!/^v1=[a-f0-9]{64}$/.test(part)) continue
    const sig=Uint8Array.from(part.slice(3).match(/../g),x=>parseInt(x,16))
    if(await crypto.subtle.verify('HMAC',key,sig,enc.encode(t+'.'+raw))) return true
  }
  return false
}
const types=new Set(["checkout.session.completed","checkout.session.expired","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","payment_intent.processing","payment_intent.succeeded","payment_intent.payment_failed","payment_intent.canceled","setup_intent.succeeded","setup_intent.setup_failed","charge.refunded","charge.dispute.created"])
const db='https://zebeclcvrdmisnxkwode.supabase.co'
const env=k=>Deno.env.get(k)||''
const reply=(status,msg)=>Response.json(msg,{status,headers:{'Cache-Control':'no-store'}})
async function account(){
 const key=env('STRIPE_LIVE_SECRET_KEY')
 if(!/^(rk|sk)_live_/.test(key)||env('SUPABASE_URL')!==db)return false
 const r=await fetch('https://api.stripe.com/v1/account',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(5000)})
 return r.ok&&(await r.json()).id==='acct_1UkDFUIVUbcPWkGB'
}
Deno.serve(async req=>{
 try{
  if(req.method!=='POST')return reply(405,'method')
  const secret=env('STRIPE_LIVE_WEBHOOK_SECRET'), service=env('SUPABASE_SERVICE_ROLE_KEY')
  const sig=req.headers.get('stripe-signature')
  if(!sig)return reply(400,'signature')
  if(!secret.startsWith('whsec_')||!service)return reply(503,'disabled')
  if(Number(req.headers.get('content-length'))>1048576)return reply(413,'size')
  const raw=await req.text()
  if(new TextEncoder().encode(raw).length>1048576)return reply(413,'size')
  if(!await signed(raw,sig,secret))return reply(400,'signature')
  const e=JSON.parse(raw),o=e?.data?.object
  if(e.object!=='event'||e.livemode!==true||e.account||e.context||o?.livemode===false||
    !types.has(e.type)||!/^evt_[a-zA-Z0-9]{1,200}$/.test(e.id??'')||
    !/^[a-zA-Z0-9_]{1,255}$/.test(o?.id??'')||!Number.isSafeInteger(e.created)||e.created<=0)return reply(400,'scope')
  if(!await account())return reply(503,'account')
  const r=await fetch(db+'/rest/v1/rpc/h2h_live_receive',{method:'POST',
   headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
   body:JSON.stringify({eid:e.id,kind_in:e.type,oid_in:o.id,created_in:e.created}),signal:AbortSignal.timeout(6000)})
  if(r.ok){
    const outcome=await r.json()
    if(['recorded','duplicate'].includes(outcome)){
      const publicOptions={live:true,read:async(path,version='2026-09-30.preview')=>{
        const sr=await fetch('https://api.stripe.com/v1/'+path,{headers:{Authorization:'Bearer '+env('STRIPE_LIVE_SECRET_KEY'),'Stripe-Version':version},signal:AbortSignal.timeout(10000)})
        if(!sr.ok)throw Error('public stripe retry')
        return sr.json()
      },rpc:async(name,arg)=>{
        const rr=await fetch(db+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(arg),signal:AbortSignal.timeout(10000)})
        if(!rr.ok)throw Error('public reconciliation retry')
        return rr.json()
      }}
      const publicResult=await reconcileManualV2(e,publicOptions)??await reconcilePublic(e,publicOptions)
      return reply(200,publicResult??outcome)
    }
  }
  return reply(503,'retry')
 }catch{return reply(503,'retry')}
})
