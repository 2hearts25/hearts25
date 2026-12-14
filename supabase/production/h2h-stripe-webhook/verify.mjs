// Node 24. Set SANDBOX_SOURCE to the checked-out sandbox receiver pathname relative to this file.
import assert from 'node:assert/strict'
import {createHmac,randomUUID} from 'node:crypto'
for(const live of [false,true]){
 const ref=live?'zebeclcvrdmisnxkwode':'gotxvmkchrptrdvukxzb'
 const account=live?'acct_1UkDFUIVUbcPWkGB':'acct_1UkBPyEW5Qqhgxg2'
 const secret='whsec_'+randomUUID()
 const env={SUPABASE_URL:'https://'+ref+'.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture',
 H2H_SANDBOX:'enabled',H2H_SANDBOX_PROJECT_REF:ref,
 STRIPE_TEST_SECRET_KEY2:'rk_test_fixture',STRIPE_LIVE_SECRET_KEY:'rk_live_fixture',
 [live?'STRIPE_LIVE_WEBHOOK_SECRET':'STRIPE_TEST_WEBHOOK_SECRET']:secret}
 let handler,fail=false,wrong=false,calls=0
 globalThis.Deno={env:{get:k=>env[k]},serve:h=>handler=h}
 globalThis.fetch=async(url,opts)=>{
  if(url.endsWith('/account'))return Response.json({id:wrong?'wrong':account})
  assert(url.startsWith(env.SUPABASE_URL+'/rest/v1/rpc/'))
  if(fail)return new Response(null,{status:500})
  return Response.json(++calls===1?'recorded':'duplicate')
 }
 await import(live?'./index.mjs':process.env.SANDBOX_SOURCE||'../../functions/h2h-stripe-webhook/index.ts')
 async function run(mode=live,delta=0,key=secret){
  const t=Math.floor(Date.now()/1000)+delta
  const body=JSON.stringify({id:'evt_fixture',created:100,object:'event',type:'charge.refunded',livemode:mode,data:{object:{id:'ch_fixture'}}})
  const sig='t='+t+',v1='+createHmac('sha256',key).update(t+'.'+body).digest('hex')
  return handler(new Request('https://fixture.invalid',{method:'POST',headers:key?{'stripe-signature':sig}:{},body}))
 }
 assert.equal((await run(live,0,'')).status,400)
 assert.equal((await run(live,0,'wrong')).status,400)
 assert.equal((await run(live,-310)).status,400)
 assert.equal((await run(!live)).status,400)
 wrong=true
 assert.equal((await run()).status,503)
 wrong=false;fail=true
 assert.equal((await run()).status,503)
 assert.equal(calls,0)
 fail=false
 assert.equal(await (await run()).json(),'recorded')
 assert.equal(await (await run()).json(),'duplicate')
 console.log(live?'production':'sandbox','8 assertions passed')
}
