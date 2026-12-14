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
 capabilities:[],manual_quote:['payer_name','child_reference','designation','payment_category','method','principal_cents'],
 manual_accept:['reference','method','principal_cents','fee_cents','tax_cents','total_cents','policy_version','agree'],
 manual_checkout:['reference'],manual_status:['reference'],
 registration_start:['registration','method','consent_version','agree'],registration_status:['registration']
}
const allowedErrors=new Set(['manual_checkout_disabled','registration_disabled','rate_limited','fee_checkout_not_enabled','quote_expired_or_changed','reservation_expired','accepted_quote_required','exact_affirmative_acceptance_required','registration_consent_required','registration_not_available','registration_expired','invalid_fields','amount_limit'])
async function rpc(name:string,op:string,arg:unknown){
 const r=await fetch(db+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({op,arg}),signal:AbortSignal.timeout(10000)})
 if(!r.ok){const j=await r.json().catch(()=>({}));throw Error(allowedErrors.has(j.message)?j.message:'access_denied_or_unavailable')}
 return r.json()
}
const manual=(op:string,arg:unknown)=>rpc('h2h_manual_payment',op,arg)
const registration=(op:string,arg:unknown)=>rpc('h2h_enrollment_registration',op,arg)
async function stripe(path:string,params?:Record<string,unknown>,idempotency?:string){
 const body=new URLSearchParams()
 for(const [k,v] of Object.entries(params??{}))for(const x of [v].flat())body.append(k,String(x))
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',body:params?body:undefined,
 headers:{Authorization:'Bearer '+key,'Stripe-Version':'2026-09-30.preview',...(idempotency?{'Idempotency-Key':idempotency}:{})},signal:AbortSignal.timeout(15000)})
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
   if(typeof b.payer_name!=='string'||typeof b.child_reference!=='string'||!['full','partial','advance'].includes(b.designation)||!['private','pfcc','unsure'].includes(b.payment_category)||!['credit','debit','ach'].includes(b.method)||!Number.isSafeInteger(b.principal_cents))return reply(400,{error:'fields'})
   const t=random(),q=await manual('quote',{...b,token_hash:await digest(t)})
   return reply(201,{...q,payment_token:t})
  }
  const t=req.headers.get('x-h2h-payment-token')??''
  if(!token(t))return reply(401,{error:'access_denied'})
  const token_hash=await digest(t)
  if(action.startsWith('manual_')){
   if(!uuid(b.reference))return reply(400,{error:'fields'})
   const access={reference:b.reference,token_hash}
   if(action==='manual_status')return reply(200,await manual('status',access))
   if(action==='manual_accept'){
    if(b.agree!==true||!['credit','debit','ach'].includes(b.method)||!['principal_cents','fee_cents','tax_cents','total_cents'].every(k=>Number.isSafeInteger(b[k])))return reply(400,{error:'exact_affirmative_acceptance_required'})
    return reply(200,await manual('accept',{...b,token_hash}))
   }
   const q=await manual('reserve',access)
   // Fee-bearing checkout stays blocked at the database until verified eligibility is implemented.
   if(q.fee_cents!==0)throw Error('fee_checkout_not_enabled')
   if(q.session_id&&q.checkout_url)return reply(200,{reference:q.reference,checkout_url:q.checkout_url,status:'checkout_open'})
   await verifyAccount()
   const params:Record<string,unknown>={mode:'payment','allowed_payment_method_types[]':q.method==='ach'?['us_bank_account']:['card'],customer_creation:'if_required',
    client_reference_id:q.reference,'metadata[channel]':'h2h_manual_v1','metadata[manual_reference]':q.reference,
    'payment_intent_data[metadata][channel]':'h2h_manual_v1','payment_intent_data[metadata][manual_reference]':q.reference,
    'payment_intent_data[metadata][family_payment_reference]':q.child_reference,'payment_intent_data[metadata][payer_name]':q.payer_name,
    'payment_intent_data[metadata][designation]':q.designation,
    'payment_intent_data[description]':'Child care payment — '+q.reference,
    'line_items[0][quantity]':1,'line_items[0][price_data][currency]':'usd','line_items[0][price_data][product_data][name]':'Child care payment',
    'line_items[0][price_data][unit_amount]':q.principal_cents,'automatic_tax[enabled]':false,
    success_url:'https://hearts25.com/pay/return/',cancel_url:'https://hearts25.com/pay/',expires_at:q.expires_at}
   if(q.method==='credit')params['payment_method_options[card][restrictions][funding_types_blocked][]']=['debit','prepaid']
   if(q.method==='debit')params['payment_method_options[card][restrictions][funding_types_blocked][]']=['credit']
   // No setup_future_usage, saved payment method options, subscription or stored customer supplied.
   const s=await stripe('checkout/sessions',params,'h2h-manual-v1-'+q.reference)
   checkoutValid(s,'payment',q.reference)
   if(s.amount_total!==q.total_cents||s.currency!=='usd'||s.automatic_tax?.enabled!==false)throw Error('stripe_unavailable')
   return reply(201,await manual('bind',{...access,session_id:s.id,checkout_url:s.url}))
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
