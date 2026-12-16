import {reconcileManualV2} from '../h2h-public-payments/manual-reconcile-v2.mjs'
import {reconcilePublic} from '../h2h-public-payments/reconcile.mjs'
import {signed,reconcile,sandboxEnabled} from '../h2h-stripe/core.mjs'
const env=(name:string)=>Deno.env.get(name)??''
const db=env('SUPABASE_URL'), key=env('STRIPE_TEST_SECRET_KEY2'), service=env('SUPABASE_SERVICE_ROLE_KEY')
const secret=env('STRIPE_TEST_WEBHOOK_SECRET')
const reply=(status:number,data:unknown)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const types=new Set(['checkout.session.completed','checkout.session.expired','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','payment_intent.processing','payment_intent.succeeded','payment_intent.payment_failed','payment_intent.canceled','setup_intent.succeeded','setup_intent.setup_failed','charge.refunded','charge.dispute.created'])
const stripe=async(path:string,version='2026-09-30.preview')=>{
  const r=await fetch('https://api.stripe.com/v1/'+path,{headers:{Authorization:'Bearer '+key,'Stripe-Version':version}})
  if(!r.ok)throw Error('stripe')
  const data=await r.json()
  if(data.livemode===true)throw Error('mode')
  return data
}
const validId=(v:unknown,prefix:string)=>typeof v==='string'&&v.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(v)
const validChargeId=(v:unknown)=>validId(v,'ch_')||validId(v,'py_')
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
    const publicOptions={live:false,read:stripe,rpc:async(name:string,arg:unknown)=>{
      const r=await fetch(db+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(arg)})
      if(!r.ok)throw Error('public reconciliation retry')
      return r.json()
    }}
    const publicResult=await reconcileManualV2(event,publicOptions)??await reconcilePublic(event,publicOptions)
    if(publicResult)return reply(200,publicResult)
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
    // Quoted payments must use the fee allocation RPC, never the legacy gross posting path.
    // Verify the canonical Charge and optional BalanceTransaction before crediting principal.
    if(result.mode==='pay'&&result.state==='succeeded'&&result.attempt&&intent&&session){
      if(!validChargeId(intent.latest_charge))return reply(503,'charge_pending')
      const charge=await stripe('charges/'+intent.latest_charge)
      if(charge.livemode!==false||charge.id!==intent.latest_charge||charge.payment_intent!==intent.id||
        charge.customer!==intent.customer||charge.currency!=='usd'||charge.amount!==intent.amount||
        charge.amount_captured!==intent.amount_received||charge.paid!==true||charge.captured!==true||
        charge.status!=='succeeded'||charge.amount_refunded!==0||charge.refunded===true||charge.disputed===true||
        session.amount_total!==intent.amount_received)return reply(503,'canonical_charge_mismatch')
      const details=charge.payment_method_details
      const funding=details?.type==='us_bank_account'?'ach':
        details?.type==='card'&&['credit','debit','prepaid'].includes(details.card?.funding)?details.card.funding:'unknown'
      let cost=null,net=null,txn=null
      if(validId(charge.balance_transaction,'txn_')){
        const bt=await stripe('balance_transactions/'+charge.balance_transaction)
        if(bt.id!==charge.balance_transaction||bt.source!==charge.id||bt.currency!=='usd'||
          bt.amount!==intent.amount_received||!Number.isSafeInteger(bt.fee)||!Number.isSafeInteger(bt.net)||
          bt.fee<0||bt.fee+bt.net!==bt.amount)return reply(503,'balance_transaction_mismatch')
        cost=bt.fee;net=bt.net;txn=bt.id
      }
      const settlement={...result,charge:charge.id,gross_cents:intent.amount_received,funding,
        currency:intent.currency,livemode:false,verified_success:true,processor_cost_cents:cost,net_cents:net,balance_transaction:txn}
      const sr=await fetch(db+'/rest/v1/rpc/h2h_settle_quote',{method:'POST',
        headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
        body:JSON.stringify({arg:settlement})})
      if(!sr.ok)return reply(503,'settlement_retry')
      const outcome=await sr.json()
      if(['handled','duplicate','duplicate_payment','review'].includes(outcome))return reply(200,outcome)
      if(outcome!=='not_linked')return reply(503,'settlement_retry')
    }
    const r=await fetch(db+'/rest/v1/rpc/h2h_sandbox',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({op:'event',actor_id:null,arg:result})})
    if(!r.ok)return reply(503,'reconciliation_required')
    return reply(200,await r.json())
  }catch{return reply(503,'reconciliation_required')}
})
