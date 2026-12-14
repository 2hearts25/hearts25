import {signed,reconcile,sandboxEnabled} from '../h2h-stripe/core.mjs'
const env=(name:string)=>Deno.env.get(name)??''
const db=env('SUPABASE_URL'), key=env('STRIPE_TEST_SECRET_KEY2'), service=env('SUPABASE_SERVICE_ROLE_KEY')
const secret=env('STRIPE_TEST_WEBHOOK_SECRET')
const reply=(status:number,data:unknown)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const types=new Set(['checkout.session.completed','checkout.session.expired','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','payment_intent.processing','payment_intent.succeeded','payment_intent.payment_failed','payment_intent.canceled','setup_intent.succeeded','setup_intent.setup_failed','charge.refunded','charge.dispute.created'])
const stripe=async(path:string)=>{
  const r=await fetch('https://api.stripe.com/v1/'+path,{headers:{Authorization:'Bearer '+key,'Stripe-Version':'2026-09-30.preview'}})
  if(!r.ok)throw Error('stripe')
  const data=await r.json()
  if(data.livemode===true)throw Error('mode')
  return data
}
const validId=(v:unknown,prefix:string)=>typeof v==='string'&&v.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(v)
Deno.serve(async req=>{
  if(req.method!=='POST')return reply(405,'method')
  const sig=req.headers.get('stripe-signature')
  if(!sig)return reply(400,'signature')
  if(db!=='https://gotxvmkchrptrdvukxzb.supabase.co'||!sandboxEnabled({key,db,service,enabled:env('H2H_SANDBOX'),projectRef:env('H2H_SANDBOX_PROJECT_REF')})||!/^whsec_/.test(secret))return reply(503,'disabled')
  try{
    const raw=await req.text()
    if(new TextEncoder().encode(raw).length>1024*1024)return reply(413,'size')
    if(!await signed(raw,sig,secret))return reply(400,'signature')
    const event=JSON.parse(raw), obj=event?.data?.object
    if(event.livemode!==false||event.account||!validId(event.id,'evt_')||!types.has(event.type)||!obj||!validId(obj.id,''))return reply(400,'scope')
    if((await stripe('account')).id!=='acct_1UkBPyEW5Qqhgxg2')return reply(503,'account')
    let session,intent
    if(event.type.startsWith('checkout.session.')&&validId(obj.id,'cs_test_')){
      session=await stripe('checkout/sessions/'+obj.id)
      if(session.livemode!==false)return reply(400,'scope')
      if(validId(session.payment_intent,'pi_'))intent=await stripe('payment_intents/'+session.payment_intent)
      else if(validId(session.setup_intent,'seti_'))intent=await stripe('setup_intents/'+session.setup_intent)
    }else if(event.type.startsWith('payment_intent.')&&validId(obj.id,'pi_')){
      intent=await stripe('payment_intents/'+obj.id)
      if(intent.metadata?.channel!=='auto'){
        const matches=await stripe('checkout/sessions?payment_intent='+encodeURIComponent(obj.id))
        session=matches.data?.[0]
        if(!session)intent=undefined
      }
    }else if(event.type.startsWith('setup_intent.')&&validId(obj.id,'seti_')){
      // SetupIntent events are review-only until the matching Checkout Session resolves.
    }
    const result=reconcile(event,session,intent)
    if(result.attempt&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.attempt))return reply(400,'binding')
    const r=await fetch(db+'/rest/v1/rpc/h2h_sandbox',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({op:'event',actor_id:null,arg:result})})
    if(!r.ok)return reply(503,'reconciliation_required')
    return reply(200,await r.json())
  }catch{return reply(503,'reconciliation_required')}
})
