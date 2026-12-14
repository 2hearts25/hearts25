import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {signed,checkout,recovery,reconcile,sandboxEnabled,sandboxFeeFixture} from '../../supabase/functions/h2h-stripe/core.mjs'
test('signature, tampering, expiry and secret rotation',async()=>{
 const h='t=1000,v1='+createHmac('sha256','fixture').update('1000.{}').digest('hex')
 assert(await signed('{}',h,'fixture',1000))
 assert(!await signed('{ }',h,'fixture',1000))
 assert(!await signed('{}',h,'fixture',1301))
 assert(!await signed('{}',h,'other',1000))
 assert(await signed('{}',h+',v1=invalid','fixture',1000))
})
test('no fees and no automatic tax',()=>{
 const pay=checkout('pay',{cents:500,customer:'cus_test',attempt:'a'},'https://hearts25.com/')
 assert.equal(pay['line_items[0][price_data][unit_amount]'],500)
 assert.equal(pay['automatic_tax[enabled]'],false)
 assert.deepEqual(pay['allowed_payment_method_types[]'],['card','us_bank_account'])
 assert.equal(checkout('setup',{},'').mode,'setup')
})
test('fee exclusions and caps in shadow only',()=>{
 const b={kind:'private',cents:20000,cost:3000,networkEligible:true,documented:true,alreadyAssessed:false,reason:'ach_nsf'}
 const p={credit:true,ach:true,returned:true,capCompatible:true}
 for(const [type,v] of Object.entries({credit:500,ach:100,returned:2500,decline:0,debit:0,prepaid:0})){
  assert.deepEqual(recovery({...b,type},p),{proposed:v,charged:0})
  for(const x of [{kind:'pfcc'},{hardship:true},{cents:0}]) assert.equal(recovery({...b,type,...x},p).proposed,0)
 }
 assert.equal(recovery({...b,type:'returned',alreadyAssessed:true},p).proposed,0)
})
test('ACH processing, settlement and mismatches',()=>{
 const e={id:'evt',type:'checkout.session.completed',data:{object:{id:'cs'}}}
 const s={customer:'cus',metadata:{attempt:'a'},payment_intent:'pi',mode:'payment'}
 const i={id:'pi',customer:'cus',metadata:s.metadata,livemode:false,currency:'usd',amount:100,status:'processing'}
 assert.equal(reconcile(e,s,i).state,'processing')
 i.status='succeeded'
 assert.equal(reconcile(e,s,i).state,undefined)
 i.amount_received=100
 assert.equal(reconcile(e,s,i).state,'succeeded')
 for(const x of [{customer:'other'},{currency:'eur'},{livemode:true},{id:'pi_other'}]) assert.equal(reconcile(e,s,{...i,...x}).state,undefined)
})
test('Edge handler rejects missing or live keys and requires accepted quote for sandbox checkout',async()=>{
 let handler
 const config={SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture',H2H_SANDBOX:'enabled',H2H_SANDBOX_PROJECT_REF:'abcdefghijklmnopqrst'}
 const original=globalThis.fetch
 globalThis.Deno={env:{get:k=>config[k]},serve:f=>{handler=f}}
 const call=async(key,action='pay',body={quote:'q'})=>{
  config.STRIPE_TEST_SECRET_KEY2=key
  await import('../../supabase/functions/h2h-stripe/index.ts?'+Math.random())
  return handler(new Request('https://fixture.invalid/'+action,{method:'POST',headers:{authorization:'Bearer fake'},body:JSON.stringify(body)}))
 }
 try{
  assert.equal((await call('')).status,503)
  assert.equal((await call('sk_live_fixture')).status,503)
  const seen=[]
  globalThis.fetch=async(url,opts)=>{
   seen.push(url)
   if(url.endsWith('/account')) return Response.json({id:'acct_1UkBPyEW5Qqhgxg2'})
   if(url.endsWith('/user')) return Response.json({id:'guardian'})
   if(url.endsWith('/h2h_payment_disclosure')){
    const b=JSON.parse(opts.body);assert.equal(b.op,'reserve');assert.equal(b.actor_id,'guardian');assert.deepEqual(b.arg,{quote:'q'})
    return Response.json({attempt:'a',customer:'cus',cents:3500,payment_method_type:'card'})
   }
   if(url.endsWith('/h2h_sandbox')){assert.equal(JSON.parse(opts.body).op,'bind');return Response.json('bound')}
   assert.equal(opts.body.get('line_items[0][price_data][unit_amount]'),'3500')
   assert.equal(opts.body.get('allowed_payment_method_types[]'),'card')
   return Response.json({livemode:false,id:'cs_test',url:'https://checkout.stripe.com/'})
  }
  assert.equal((await call('rk_test_fixture','pay',{family:'f',due:'d',cents:1})).status,400)
  seen.length=0
  assert.equal((await call('rk_test_fixture')).status,201)
  assert.equal(seen.length,5)
  config.SUPABASE_URL='https://zebeclcvrdmisnxkwode.supabase.co'
  config.STRIPE_LIVE_SECRET_KEY='sk_live_fixture'
  seen.length=0
  assert.equal((await call('rk_test_fixture')).status,503)
  assert.equal(seen.length,1)
 }finally{globalThis.fetch=original;delete globalThis.Deno}
})

test('sandbox guard rejects production, mismatched refs and live credentials',()=>{
 const c={key:'rk_test_fixture',service:'fixture',enabled:'enabled',projectRef:'abcdefghijklmnopqrst',db:'https://abcdefghijklmnopqrst.supabase.co'}
 assert.equal(sandboxEnabled(c),true)
 for(const change of [{key:'sk_live_fixture'},{projectRef:''},{enabled:''},{service:''},{db:'https://zebeclcvrdmisnxkwode.supabase.co'},{projectRef:'zebeclcvrdmisnxkwode',db:'https://zebeclcvrdmisnxkwode.supabase.co'},{db:'https://abcdefghijklmnopqrst.supabase.co.attacker.invalid'}]) assert.equal(sandboxEnabled({...c,...change}),false)
})

test('sandbox gross fee fixtures, exclusions, rate caps and NSF idempotency inputs',()=>{
 const policy={credit:true,ach:true,returned:true,capCompatible:true};
 const b={kind:'private',cost:3000,networkEligible:true,documented:true,alreadyAssessed:false};
 for(const [type,cents,fee,extra] of [['credit',1000,29,{}],['credit',2500,72,{}],['credit',8621,250,{}],['credit',10000,290,{}],['credit',17241,499,{}],['credit',17242,500,{}],['credit',25000,500,{}],['ach',5000,40,{}],['ach',12500,100,{}],['debit',50000,0,{}],['prepaid',50000,0,{}],['unknown',50000,0,{}],['credit',50000,0,{kind:'pfcc'}],['credit',50000,0,{hardship:true}],['credit',50000,49,{cost:49}],['returned',5000,2500,{reason:'ach_nsf'}],['returned',5000,2500,{reason:'check_nsf'}],['returned',5000,0,{reason:'card_decline'}],['returned',5000,0,{reason:'ach_nsf',alreadyAssessed:true}]]) for(const channel of ['manual','automatic']) {
  const data={...b,type,cents,channel,...extra}; assert.deepEqual(sandboxFeeFixture(data,policy),{principal:cents,fee,total:cents+fee,simulation:true});assert.equal(recovery(data,policy).charged,0);
 }
 assert.equal(sandboxFeeFixture({...b,type:'credit',cents:10000},{...policy,capCompatible:false}).fee,0);
});
