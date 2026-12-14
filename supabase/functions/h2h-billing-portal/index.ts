// Shared enrollment-adjacent payment portal. No Stripe writes or live collection routes.
const env=(k:string)=>Deno.env.get(k)??''
const db=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY')
const live=db==='https://zebeclcvrdmisnxkwode.supabase.co'
const sandbox=db==='https://gotxvmkchrptrdvukxzb.supabase.co'
const stripeKey=env(live?'STRIPE_LIVE_SECRET_KEY':'STRIPE_TEST_SECRET_KEY2')
const expectedAccount=live?'acct_1UkDFUIVUbcPWkGB':'acct_1UkBPyEW5Qqhgxg2'
const origin=env('H2H_ALLOWED_ORIGIN')||'https://hearts25.com'
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const token=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const hex=(b:Uint8Array)=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('')
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
const digest=async(s:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))))
const rpc=async(op:string,actor_id:string|null,arg:unknown)=>{
 const r=await fetch(db+'/rest/v1/rpc/h2h_billing_bridge',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({op,actor_id,arg}),signal:AbortSignal.timeout(10000)})
 if(!r.ok){await r.body?.cancel();throw Error('bridge_denied')}
 return r.json()
}
const management=async(op:string,actor_id:string,session_id:string,arg:unknown)=>{
 const r=await fetch(db+'/rest/v1/rpc/h2h_management',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({op,actor_id,session_id,arg}),signal:AbortSignal.timeout(10000)})
 if(!r.ok){await r.body?.cancel();throw Error('management_denied')}
 return r.json()
}
const staff=async(req:Request)=>{
 const auth=req.headers.get('authorization')??''
 if(!auth.startsWith('Bearer '))return null
 const r=await fetch(db+'/auth/v1/user',{headers:{apikey:service,Authorization:auth},signal:AbortSignal.timeout(10000)})
 if(!r.ok){await r.body?.cancel();return null}
 const u=await r.json()
 if(!uuid(u.id))return null
 if(live&&env('H2H_STAFF_REQUIRE_MFA')==='true'){
  try{const c=JSON.parse(atob(auth.slice(7).split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(c.aal!=='aal2')return null}catch{return null}
 }
 let claims
 try{const b64=auth.slice(7).split('.')[1].replace(/-/g,'+').replace(/_/g,'/');claims=JSON.parse(atob(b64.padEnd(Math.ceil(b64.length/4)*4,'=')))}catch{return null}
 if(!uuid(claims.session_id)||claims.sub!==u.id)return null
 const approved=await management('check',u.id,claims.session_id,{})
 return approved.authorized===true?{id:u.id,session_id:claims.session_id}:null
}
const verifiedCustomer=async(customer:string)=>{
 if(!(live?/^(sk|rk)_live_/:/^(sk|rk)_test_/).test(stripeKey)||!/^cus_[A-Za-z0-9]+$/.test(customer))return false
 const headers={Authorization:'Bearer '+stripeKey}
 const a=await fetch('https://api.stripe.com/v1/account',{headers,signal:AbortSignal.timeout(6000)})
 if(!a.ok||(await a.json()).id!==expectedAccount)return false
 const r=await fetch('https://api.stripe.com/v1/customers/'+customer,{headers,signal:AbortSignal.timeout(6000)})
 if(!r.ok)return false
 const j=await r.json()
 return j.id===customer&&j.livemode===live&&j.deleted!==true
}
const fields:Record<string,string[]>={
 provision:['application','reference','customer','family','evidence_sha256','verified_payer','allow_document_portal'],
 invite:['grant'],revoke_grant:['grant'],redeem:['invite'],open:['token','dob'],
 management_overview:[],management_family:['family'],review_copay_source:['family','application','drive_file_id','drive_revision','evidence_sha256','weekly_copay_cents','effective_on','reviewed'],
 list:[],quote:['due','method'],accept:['quote','method','principal_cents','fee_cents','tax_cents','total_cents','policy_version','agree'],
 statement:['year'],logout:[]
}
Deno.serve(async req=>{
 const requestOrigin=req.headers.get('origin')
 const headers:Record<string,string>={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Origin'}
 if(requestOrigin===origin){headers['Access-Control-Allow-Origin']=origin;headers['Access-Control-Allow-Methods']='POST,OPTIONS';headers['Access-Control-Allow-Headers']='authorization,apikey,content-type,x-client-info,x-h2h-payment-session'}
 const reply=(status:number,data:unknown)=>Response.json(data,{status,headers})
 if(requestOrigin&&requestOrigin!==origin)return reply(403,{error:'origin'})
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
  if(['provision','invite','revoke_grant','management_overview','management_family','review_copay_source'].includes(action)){
   const staffSession=await staff(req)
   if(!staffSession)return reply(403,{error:'access_denied'})
   const actor=staffSession.id
   if(action==='management_overview')return reply(200,await management('overview',actor,staffSession.session_id,{}))
   if(action==='management_family'){
    if(!uuid(b.family))return reply(400,{error:'fields'})
    return reply(200,await management('family',actor,staffSession.session_id,b))
   }
   if(action==='review_copay_source'){
    if(!uuid(b.family)||!uuid(b.application)||typeof b.drive_file_id!=='string'||! /^[A-Za-z0-9_-]{10,200}$/.test(b.drive_file_id)||typeof b.drive_revision!=='string'||b.drive_revision.length<1||b.drive_revision.length>200||!token(b.evidence_sha256)||!Number.isSafeInteger(b.weekly_copay_cents)||b.weekly_copay_cents<0||b.weekly_copay_cents>99999999||typeof b.effective_on!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.effective_on)||b.reviewed!==true)return reply(400,{error:'fields'})
    return reply(200,await management(action,actor,staffSession.session_id,b))
   }
   if(action==='provision'){
    if(!uuid(b.application)||(b.family!=null&&!uuid(b.family))||typeof b.reference!=='string'||b.reference.length<1||b.reference.length>100||!token(b.evidence_sha256)||b.verified_payer!==true||typeof b.customer!=='string'||(b.allow_document_portal!==undefined&&typeof b.allow_document_portal!=='boolean'))return reply(400,{error:'fields'})
    if(!await verifiedCustomer(b.customer))return reply(400,{error:'customer_not_verified'})
    return reply(201,await rpc('provision',actor,b))
   }
   if(!uuid(b.grant))return reply(400,{error:'fields'})
   if(action==='revoke_grant')return reply(200,await rpc('revoke_grant',actor,b))
   const invite=random()
   const r=await rpc('invite',actor,{grant:b.grant,invite_hash:await digest(invite)})
   return reply(201,{...r,invite})
  }
  if(action==='redeem'||action==='open'){
   const session=random(),session_hash=await digest(session)
   let r
   if(action==='redeem'){
    if(!token(b.invite))return reply(401,{error:'access_denied'})
    r=await rpc('redeem',null,{invite_hash:await digest(b.invite),session_hash})
   }else{
    if(!live)return reply(503,{error:'document_portal_unavailable_in_sandbox'})
    if(typeof b.token!=='string'||b.token.length<20||b.token.length>100||typeof b.dob!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.dob))return reply(401,{error:'access_denied'})
    // Existing enrollment verifier owns its HMAC, encrypted payload and DOB lockout.
    // Never persist the source token or DOB; never trust a reference from the browser.
    const v=await fetch(db+'/functions/v1/submit-enrollment/access/open',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:b.token,dob:b.dob}),signal:AbortSignal.timeout(10000)})
    if(!v.ok){await v.body?.cancel();return reply(401,{error:'access_denied'})}
    const proof=await v.json()
    if(proof.ok!==true||typeof proof.reference!=='string'||!proof.reference)return reply(401,{error:'access_denied'})
    r=await rpc('verified_portal',null,{verified_reference:proof.reference,session_hash})
   }
   return reply(201,{...r,session})
  }
  const session=req.headers.get('x-h2h-payment-session')??''
  if(!token(session))return reply(401,{error:'access_denied'})
  if(action==='quote'&&(!uuid(b.due)||!['credit','debit','prepaid','ach','unknown'].includes(b.method)))return reply(400,{error:'fields'})
  if(action==='accept'&&(!uuid(b.quote)||b.agree!==true))return reply(400,{error:'affirmative_acceptance_required'})
  if(action==='statement'&&(!Number.isInteger(b.year)||b.year<2020||b.year>2100))return reply(400,{error:'fields'})
  const session_hash=await digest(session)
  return reply(200,action==='logout'?await rpc('logout',null,{session_hash}):await rpc('dispatch',null,{session_hash,action,body:b}))
 }catch{return reply(403,{error:'access_denied_or_unavailable'})}
})
