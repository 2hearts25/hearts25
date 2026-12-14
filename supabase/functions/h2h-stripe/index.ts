import {checkout,sandboxEnabled} from './core.mjs'
const env=(name:string)=>Deno.env.get(name)??''
const db=env('SUPABASE_URL'), service=env('SUPABASE_SERVICE_ROLE_KEY')
const live=db==='https://zebeclcvrdmisnxkwode.supabase.co'
const key=env(live?'STRIPE_LIVE_SECRET_KEY':'STRIPE_TEST_SECRET_KEY2')
const expectedAccount=live?'acct_1UkDFUIVUbcPWkGB':'acct_1UkBPyEW5Qqhgxg2'
const reply=(status:number,data:unknown)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const enabled=()=>live?!!service&&/^(sk|rk)_live_/.test(key):sandboxEnabled({key,db,service,enabled:env('H2H_SANDBOX'),projectRef:env('H2H_SANDBOX_PROJECT_REF')})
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
  if(typeof result.livemode==='boolean'&&result.livemode!==live) throw Error('mode')
  return result
}
function rpc(op:string,actor_id:string|null,arg:unknown,disclosure=false){
  const name=disclosure?'h2h_payment_disclosure':live?'h2h_live_billing':'h2h_sandbox'
  return read(db+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,
    'Content-Type':'application/json'},body:JSON.stringify({op,actor_id,arg})})
}
const fields:Record<string,string[]>={
 quote:['family','due','method'],accept:['quote','method','principal_cents','fee_cents','tax_cents','total_cents','policy_version','agree'],
 pay:['quote'],setup:['family'],record:['family','due','reference','source','cents'],
 list:['family'],statement:['family','year'],consent:['family','plan','registration','agree','terms'],revoke:['family','plan']
}
Deno.serve(async req=>{
  if(req.method!=='POST') return reply(405,'method')
  if(!enabled())return reply(503,'disabled')
  try{
    const action=new URL(req.url).pathname.split('/').pop()!
    if(action==='auto')return reply(403,'automatic_collection_disabled_pending_consent_and_settlement')
    if(!Object.hasOwn(fields,action))return reply(404,'route')
    const auth=req.headers.get('authorization')??''
    if(!auth.startsWith('Bearer '))return reply(401,'auth')
    const user=await fetch(db+'/auth/v1/user',{headers:{apikey:service,Authorization:auth}})
    if(!user.ok)return reply(401,'auth')
    const actor=(await user.json()).id
    if(!actor)return reply(401,'auth')
    const arg=await req.json()
    if(!arg||typeof arg!=='object'||Array.isArray(arg)||Object.keys(arg).some(k=>!fields[action].includes(k)))return reply(400,'fields')
    if(action==='accept'&&arg.agree!==true)return reply(400,'affirmative_acceptance_required')
    if(live&&!['quote','accept','list','statement','revoke'].includes(action))return reply(503,'live_collections_disabled')
    if((await stripe('account')).id!==expectedAccount)return reply(503,'account')
    if(action==='quote'||action==='accept')return reply(200,await rpc(action,actor,arg,true))
    if(action==='pay'&&!arg.quote)return reply(400,'accepted_quote_required')
    const a=action==='pay'?await rpc('reserve',actor,arg,true):await rpc(action,actor,arg)
    if(action!=='setup'&&action!=='pay')return reply(200,a)
    const session=await stripe('checkout/sessions',checkout(action,a,'https://hearts25.com/'),a.attempt)
    if(session.livemode!==live)throw Error('session mode')
    await rpc('bind',null,{attempt:a.attempt,session:session.id})
    return reply(201,{attempt:a.attempt,url:session.url})
  }catch{return reply(503,'reconciliation_required')}
})
