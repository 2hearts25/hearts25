import {signed,checkout,reconcile,sandboxEnabled} from './core.mjs'
const env=(name:string)=>Deno.env.get(name)??''
const key=env('STRIPE_TEST_SECRET_KEY2'), db=env('SUPABASE_URL'), service=env('SUPABASE_SERVICE_ROLE_KEY')
const reply=(status:number,data:unknown)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
async function read(url:string,init:RequestInit){
  const r=await fetch(url,init)
  if(!r.ok) throw Error('upstream')
  return r.json()
}
async function stripe(path:string,params?:Record<string,unknown>,id?:string){
  const body=new URLSearchParams()
  for(const [k,v] of Object.entries(params??{})) for(const x of [v].flat()) body.append(k,String(x))
  const result=await read('https://api.stripe.com/v1/'+path,{
    method:params?'POST':'GET',body:params?body:undefined,
    headers:{Authorization:'Bearer '+key,'Stripe-Version':'2026-09-30.preview',...(id?{'Idempotency-Key':id}:{})}})
  if(result.livemode===true) throw Error('mode')
  return result
}
function rpc(op:string,actor_id:string|null,arg:unknown){
  return read(db+'/rest/v1/rpc/h2h_sandbox',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,
    'Content-Type':'application/json'},body:JSON.stringify({op,actor_id,arg})})
}
async function webhook(req:Request){
  const raw=await req.text()
  if(!await signed(raw,req.headers.get('stripe-signature'),env('STRIPE_TEST_WEBHOOK_SECRET'))) return reply(400,'signature')
  const event=JSON.parse(raw), obj=event.data.object
  if(event.livemode!==false || event.account || !/^[a-zA-Z0-9_]+$/.test(obj.id)) return reply(400,'scope')
  let session,intent
  if(event.type.startsWith('checkout.session.')){
    session=await stripe('checkout/sessions/'+obj.id)
    const pi=session.payment_intent,si=session.setup_intent
    if(pi||si) intent=await stripe(pi?'payment_intents/'+pi:'setup_intents/'+si)
  } else if(event.type.startsWith('payment_intent.')){
    intent=await stripe('payment_intents/'+obj.id)
    if(intent.metadata?.channel!=='auto'){
      const matches=await stripe('checkout/sessions?payment_intent='+obj.id)
      session=matches.data[0]
      if(!session) intent=undefined
    }
  }
  return reply(200,await rpc('event',null,reconcile(event,session,intent)))
}
Deno.serve(async req=>{
  if(req.method!=='POST') return reply(405,'method')
  if(!sandboxEnabled({key,db,service,enabled:env('H2H_SANDBOX'),projectRef:env('H2H_SANDBOX_PROJECT_REF')})) return reply(503,'disabled')
  try{
    const action=new URL(req.url).pathname.split('/').pop()!
    if((await stripe('account')).id!=='acct_1UkBPyEW5Qqhgxg2') return reply(503,'account')
    if(action==='webhook') return await webhook(req)
    const auth=req.headers.get('authorization')??''
    let actor=null
    if(action==='auto'){
      if(env('H2H_AUTO_TEST')!=='enabled'||!env('H2H_WORKER_SECRET')||auth!=='Bearer '+env('H2H_WORKER_SECRET')) return reply(403,'disabled')
    }else{
      if(!['setup','pay','record','list','consent','revoke','statement'].includes(action)) return reply(404,'route')
      const user=await fetch(db+'/auth/v1/user',{headers:{apikey:service,Authorization:auth}})
      if(!user.ok) return reply(401,'auth')
      actor=(await user.json()).id
      if(!actor) return reply(401,'auth')
    }
    const arg=await req.json()
    if(!arg || Object.keys(arg).some(k=>!['family','due','plan','registration','agree','terms','mandate','reference','source','cents','year'].includes(k))) return reply(400,'fields')
    const a=await rpc(action,actor,arg)
    if(action==='auto'){
      const pi=await stripe('payment_intents',{customer:a.customer,amount:a.cents,currency:'usd',
        payment_method:a.method,confirm:true,off_session:true,'metadata[attempt]':a.attempt,'metadata[channel]':'auto'},a.attempt)
      return reply(202,{attempt:a.attempt,status:pi.status})
    }
    if(action!=='setup'&&action!=='pay') return reply(200,a)
    const session=await stripe('checkout/sessions',checkout(action,a,'https://hearts25.com/'),a.attempt)
    await rpc('bind',null,{attempt:a.attempt,session:session.id})
    return reply(201,{attempt:a.attempt,url:session.url})
  }catch{return reply(503,'reconciliation_required')}
})
