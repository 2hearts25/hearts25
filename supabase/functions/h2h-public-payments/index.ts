import {NATIVE_VERSION,cardFunding,inspectNative,validateBeforeConfirm,cardConfirmParams,achParams,safeManual} from './manual-native.mjs'
// H2H public manual payment and new-enrollment setup API. Never stores full payment details.
const env=(k:string)=>Deno.env.get(k)??''
const db=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY')
const live=db==='https://zebeclcvrdmisnxkwode.supabase.co'
const sandbox=db==='https://gotxvmkchrptrdvukxzb.supabase.co'
const key=env(live?'STRIPE_LIVE_SECRET_KEY':'STRIPE_TEST_SECRET_KEY2')
const account=live?'acct_1UkDFUIVUbcPWkGB':'acct_1UkBPyEW5Qqhgxg2'
const origin=env('H2H_ALLOWED_ORIGIN')||'https://hearts25.com'
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const token=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const hex=(b:Uint8Array)=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('')
const digest=async(s:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))))
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
const fields:Record<string,string[]>={
 capabilities:[],manual_quote:['payer_name','child_reference','method','principal_cents'],manual_bind:['reference','payment_method_id'],
 manual_accept:['reference','method','principal_cents','fee_cents','tax_cents','total_cents','policy_version','agree'],
 manual_checkout:['reference'],manual_confirm:['reference'],manual_resume:['reference'],manual_status:['reference'],
 registration_start:['registration','method','consent_version','agree'],registration_status:['registration']
}
const allowedErrors=new Set(['payment_method_binding','native_validation_unavailable','reconfirmation_denied','manual_checkout_disabled','registration_disabled','rate_limited','fee_checkout_not_enabled','quote_expired_or_changed','reservation_expired','accepted_quote_required','exact_affirmative_acceptance_required','registration_consent_required','registration_not_available','registration_expired','invalid_fields','amount_limit'])
async function rpc(name:string,op:string,arg:unknown){
 const r=await fetch(db+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({op,arg}),signal:AbortSignal.timeout(10000)})
 if(!r.ok){const j=await r.json().catch(()=>({}));throw Error(allowedErrors.has(j.message)?j.message:'access_denied_or_unavailable')}
 return r.json()
}
const manual=(op:string,arg:unknown)=>rpc('h2h_manual_payment_v2',op,arg)
const registration=(op:string,arg:unknown)=>rpc('h2h_enrollment_registration',op,arg)
async function stripe(path:string,params?:Record<string,unknown>,idempotency?:string,version='2026-09-30.preview'){
 const body=new URLSearchParams()
 for(const [k,v] of Object.entries(params??{}))for(const x of [v].flat())body.append(k,String(x))
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',body:params?body:undefined,
 headers:{Authorization:'Bearer '+key,'Stripe-Version':version,...(idempotency?{'Idempotency-Key':idempotency}:{})},signal:AbortSignal.timeout(15000)})
 if(!r.ok){await r.body?.cancel();throw Error('stripe_unavailable')}
 const j=await r.json()
 if(typeof j.livemode==='boolean'&&j.livemode!==live)throw Error('stripe_unavailable')
 return j
}
async function verifyAccount(){
 if(!(live?/^(sk|rk)_live_/:/^(sk|rk)_test_/).test(key)||(!live&&(!sandbox||env('H2H_SANDBOX')!=='enabled'||env('H2H_SANDBOX_PROJECT_REF')!=='gotxvmkchrptrdvukxzb')))throw Error('stripe_unavailable')
 if((await stripe('account')).id!==account)throw Error('stripe_unavailable')
}
function checkoutValid(s:any,mode:string,ref:string,customer?:string){
 if(s.livemode!==live||s.mode!==mode||s.client_reference_id!==ref||typeof s.id!=='string'||!s.id.startsWith(live?'cs_live_':'cs_test_')||typeof s.url!=='string'||!s.url.startsWith('https://checkout.stripe.com/')||(customer&&s.customer!==customer))throw Error('stripe_unavailable')
}
function safeRegistration(r:any){
 return {registration:r.registration,status:r.status,method:r.method,payment_method_type:r.payment_method_type,brand:r.brand,last4:r.last4,registered_at:r.registered_at,amount_due_cents:0,automatic_billing:false}
}
Deno.serve(async req=>{
 const o=req.headers.get('origin'),headers:Record<string,string>={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Origin'}
 if(o===origin){headers['Access-Control-Allow-Origin']=origin;headers['Access-Control-Allow-Methods']='POST,OPTIONS';headers['Access-Control-Allow-Headers']='apikey,authorization,content-type,x-client-info,x-h2h-payment-token'}
 const reply=(status:number,data:unknown)=>Response.json(data,{status,headers})
 if(o&&o!==origin)return reply(403,{error:'origin'})
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return reply(405,{error:'method'})
 if(!service||(!live&&!sandbox))return reply(503,{error:'unavailable'})
 if(Number(req.headers.get('content-length')??0)>8192)return reply(413,{error:'size'})
 const action=new URL(req.url).pathname.split('/').pop()??''
 if(!Object.hasOwn(fields,action))return reply(404,{error:'route'})
 let b:any
 try{const raw=await req.text();if(new TextEncoder().encode(raw).length>8192)return reply(413,{error:'size'});b=JSON.parse(raw)}catch{return reply(400,{error:'fields'})}
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!fields[action].includes(k)))return reply(400,{error:'fields'})
 try{
  if(action==='capabilities')return reply(200,{manual:await manual('capabilities',{}),registration:await registration('capabilities',{})})
  if(action==='manual_quote'){
   if(typeof b.payer_name!=='string'||typeof b.child_reference!=='string'||!['card','ach'].includes(b.method)||!Number.isSafeInteger(b.principal_cents))return reply(400,{error:'fields'})
   const t=random(),q=await manual('start',{...b,token_hash:await digest(t)})
   return reply(201,{...safeManual(q),payment_token:t})
  }
  const t=req.headers.get('x-h2h-payment-token')??''
  if(!token(t))return reply(401,{error:'access_denied'})
  const token_hash=await digest(t)
  if(action.startsWith('manual_')){
   if(!uuid(b.reference))return reply(400,{error:'fields'})
   const access={reference:b.reference,token_hash}
   if(action==='manual_status')return reply(200,safeManual(await manual('status',access)))
   if(action==='manual_accept'){
    if(b.agree!==true||!['credit','debit','prepaid','unknown','ach'].includes(b.method)||!['principal_cents','fee_cents','total_cents'].every(k=>Number.isSafeInteger(b[k]))||(b.tax_cents!==undefined&&b.tax_cents!==0))return reply(400,{error:'exact_affirmative_acceptance_required'})
    return reply(200,safeManual(await manual('accept',{...b,token_hash})))
   }
   if(action==='manual_bind'){
    let q=await manual('lookup',access)
    if(q.status==='quoted'){
     if(q.payment_method_id!== (b.payment_method_id??null))throw Error('payment_method_binding')
     return reply(200,safeManual(q))
    }
    if(q.status!=='preparing')throw Error('quote_expired_or_changed')
    if(q.method==='ach'){
     if(b.payment_method_id!==undefined)throw Error('payment_method_binding')
     return reply(200,safeManual(await manual('quote',access)))
    }
    if(typeof b.payment_method_id!=='string'||!/^pm_[A-Za-z0-9]+$/.test(b.payment_method_id))throw Error('payment_method_binding')
    await verifyAccount()
    const pm=await stripe('payment_methods/'+b.payment_method_id,undefined,undefined,NATIVE_VERSION)
    const funding=cardFunding(pm,live,b.payment_method_id)
    q=await manual('claim_method',{...access,payment_method_id:pm.id})
    const pi=await stripe('payment_intents',{amount:q.principal_cents,currency:'usd',payment_method:pm.id,'payment_method_types[]':['card'],confirmation_method:'manual',confirm:false,
     'amount_details[surcharge][enforce_validation]':'enabled','metadata[channel]':'h2h_manual_v2','metadata[manual_reference]':q.reference,
     'metadata[family_payment_reference]':q.child_reference,'metadata[payer_name]':q.payer_name,description:'Child care payment — '+q.reference
    },'h2h-card-prepare-v2-'+q.reference,NATIVE_VERSION)
    const native=inspectNative(pi,q,live,{initial:true})
    q=await manual('quote',{...access,payment_method_id:pm.id,intent_id:pi.id,funding,...native})
    return reply(200,safeManual(q))
   }
   const prior=await manual('lookup',access)
   if((action==='manual_checkout')!==(prior.method==='ach'))throw Error('payment_method_binding')
   if(['paid_unapplied','processing','failed','expired','review'].includes(prior.status))return reply(200,safeManual(prior))
   let q=await manual('reserve',access)
   if(action==='manual_checkout'){
    if(q.method!=='ach')throw Error('payment_method_binding')
    if(q.session_id&&q.checkout_url){if(q.checkout_expires_at<=Math.floor(Date.now()/1000))throw Error('reservation_expired');return reply(200,{reference:q.reference,checkout_url:q.checkout_url,status:q.status})}
    if(q.status!=='reserved')throw Error('accepted_quote_required')
    await verifyAccount()
    const s=await stripe('checkout/sessions',achParams(q),'h2h-manual-ach-v2-'+q.reference)
    checkoutValid(s,'payment',q.reference)
    if(s.amount_total!==q.total_cents||s.currency!=='usd'||s.automatic_tax?.enabled!==false||s.payment_method_types?.length!==1||s.payment_method_types[0]!=='us_bank_account')throw Error('stripe_unavailable')
    q=await manual('bind',{...access,session_id:s.id,checkout_url:s.url})
    return reply(201,{reference:q.reference,checkout_url:q.checkout_url,status:q.status})
   }
   if(q.method==='ach'||!q.intent_id||!q.payment_method_id)throw Error('payment_method_binding')
   if(['paid_unapplied','processing'].includes(q.status))return reply(200,safeManual(q))
   await verifyAccount()
   let pi=await stripe('payment_intents/'+q.intent_id,undefined,undefined,NATIVE_VERSION)
   inspectNative(pi,q,live)
   if(pi.status==='requires_confirmation'){
    if(q.status==='requires_action'){
     if(action!=='manual_resume')return reply(409,{error:'reconfirmation_denied'})
     validateBeforeConfirm(pi,q,live)
     q=await manual('reconfirm',{...access,sequence:q.confirm_sequence})
    }
    const pm=await stripe('payment_methods/'+q.payment_method_id,undefined,undefined,NATIVE_VERSION)
    if(cardFunding(pm,live,q.payment_method_id)!==q.method)throw Error('quote_expired_or_changed')
    validateBeforeConfirm(pi,q,live)
    pi=await stripe('payment_intents/'+q.intent_id+'/confirm',cardConfirmParams(q),'h2h-card-confirm-v2-'+q.reference+'-'+q.confirm_sequence,NATIVE_VERSION)
   }
   inspectNative(pi,q,live)
   if(['succeeded','processing','requires_action'].includes(pi.status)&&(pi.amount!==q.total_cents||(pi.amount_details?.surcharge?.amount??0)!==q.fee_cents))throw Error('payment_method_binding')
   if(pi.status==='requires_action'){
    if(typeof pi.client_secret!=='string'||!pi.client_secret.startsWith(q.intent_id+'_secret_'))throw Error('payment_method_binding')
    q=await manual('action_required',{...access,sequence:q.confirm_sequence,intent_id:q.intent_id,payment_method_id:q.payment_method_id})
    return reply(200,{...safeManual(q),status:'requires_action',client_secret:pi.client_secret})
   }
   if(pi.status==='succeeded'||pi.status==='processing')return reply(200,{...safeManual(q),status:'processing'})
   if(['requires_payment_method','canceled'].includes(pi.status))return reply(200,{...safeManual(q),status:'failed'})
   return reply(409,{error:'reconfirmation_denied'})
  }
  if(!uuid(b.registration))return reply(400,{error:'fields'})
  const access={registration:b.registration,token_hash}
  if(action==='registration_status')return reply(200,safeRegistration(await registration('status',access)))
  if(b.agree!==true||b.consent_version!=='registration-v1'||!['card','ach'].includes(b.method))return reply(400,{error:'registration_consent_required'})
  let r=await registration('reserve',{...access,agree:true,consent_version:b.consent_version,method:b.method})
  if(r.session_id&&r.checkout_url)return reply(200,{...safeRegistration(r),checkout_url:r.checkout_url})
  await verifyAccount()
  if(!r.customer_id){
   const c=await stripe('customers',{description:'Heart to Heart enrollment '+r.application_reference,'metadata[channel]':'h2h_registration_v1','metadata[registration]':r.registration,'metadata[enrollment_reference]':r.application_reference},'h2h-new-applicant-customer-v1-'+r.registration)
   if(c.livemode!==live||typeof c.id!=='string'||!/^cus_[A-Za-z0-9]+$/.test(c.id))throw Error('stripe_unavailable')
   r=await registration('bind_customer',{...access,customer_id:c.id})
  }
  const s=await stripe('checkout/sessions',{mode:'setup',currency:'usd',customer:r.customer_id,
   'allowed_payment_method_types[]':r.method==='ach'?['us_bank_account']:['card'],
   client_reference_id:r.registration,'metadata[channel]':'h2h_registration_v1','metadata[registration]':r.registration,
   'setup_intent_data[metadata][channel]':'h2h_registration_v1','setup_intent_data[metadata][registration]':r.registration,
   'setup_intent_data[description]':'Optional new-enrollment payment method registration (no payment)',
   success_url:'https://hearts25.com/pay/registration-return/',cancel_url:'https://hearts25.com/pay/registration-return/',expires_at:r.expires_at
  },'h2h-new-applicant-setup-v1-'+r.registration)
  checkoutValid(s,'setup',r.registration,r.customer_id)
  if((s.amount_total??0)!==0||s.payment_intent)throw Error('stripe_unavailable')
  r=await registration('bind_session',{...access,session_id:s.id,checkout_url:s.url})
  return reply(201,{...safeRegistration(r),checkout_url:r.checkout_url})
 }catch(e){const code=e instanceof Error?e.message:'unavailable';return reply(['manual_checkout_disabled','registration_disabled','stripe_unavailable','unavailable','fee_checkout_not_enabled'].includes(code)?503:code==='rate_limited'?429:allowedErrors.has(code)?409:403,{error:allowedErrors.has(code)||code==='stripe_unavailable'?code:'access_denied_or_unavailable'})}
})
