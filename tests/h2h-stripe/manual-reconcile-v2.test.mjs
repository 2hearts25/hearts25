import test from 'node:test'
import assert from 'node:assert/strict'
import {reconcileManualV2} from '../../supabase/functions/h2h-public-payments/manual-reconcile-v2.mjs'
const ref='12345678-1234-4123-8123-123456789abc',meta={channel:'h2h_manual_v2',manual_reference:ref}
const binding={flow_version:2,method:'credit',principal_cents:10000,fee_cents:240,total_cents:10240,intent_id:'pi_fixture',payment_method_id:'pm_fixture'}
const pi={id:'pi_fixture',metadata:meta,livemode:false,currency:'usd',customer:null,setup_future_usage:null,confirmation_method:'manual',payment_method_types:['card'],payment_method:'pm_fixture',status:'succeeded',amount:10240,amount_received:10240,latest_charge:'ch_fixture',amount_details:{surcharge:{enforce_validation:'enabled',status:'available',maximum_amount:240,amount:240}}}
const ch={id:'ch_fixture',payment_intent:pi.id,livemode:false,currency:'usd',amount:10240,amount_captured:10240,paid:true,captured:true,status:'succeeded',payment_method:'pm_fixture',payment_method_details:{type:'card',card:{funding:'credit'}},amount_refunded:0,disputed:false}
const event=(type,obj)=>({id:'evt_fixture',type,data:{object:obj}})
function fixture(b=binding,p=pi,c=ch,more={}){
 let calls=[];const opts={live:false,read:async(path)=>({'payment_intents/pi_fixture':p,'charges/ch_fixture':c,...more}[path]),rpc:async(name,arg)=>{calls.push([name,arg]);return name==='h2h_public_checkout_binding'?b:arg.arg}}
 return {opts,calls}
}
test('card settlement checks canonical charge and native fee',async()=>{const {opts}=fixture();const r=await reconcileManualV2(event('payment_intent.succeeded',pi),opts);assert.equal(r.state,'paid_unapplied');assert.equal(r.fee_cents,240);assert.equal(r.gross_cents,10240)})
test('funding and native fee mismatch review; method substitution fails',async()=>{let f=fixture(binding,pi,{...ch,payment_method_details:{type:'card',card:{funding:'debit'}}});assert.equal((await reconcileManualV2(event('payment_intent.succeeded',pi),f.opts)).state,'review');f=fixture(binding,{...pi,amount_details:{surcharge:{enforce_validation:'enabled',status:'available',maximum_amount:240,amount:239}}});assert.equal((await reconcileManualV2(event('payment_intent.succeeded',pi),f.opts)).state,'review');await assert.rejects(()=>reconcileManualV2(event('payment_intent.succeeded',pi),fixture(binding,{...pi,payment_method:'pm_other'}).opts))})
test('refund first verifies original gross and cumulative refund; dispute review',async()=>{let f=fixture(binding,pi,{...ch,amount_refunded:6144});let r=await reconcileManualV2(event('charge.refunded',ch),f.opts);assert.equal(r.state,'refund');assert.equal(r.refund_gross_cents,6144);f=fixture(binding,pi,{...ch,disputed:true});assert.equal((await reconcileManualV2(event('charge.dispute.created',{charge:ch.id}),f.opts)).state,'review')})
test('ACH exact line items and pending settlement',async()=>{const b={...binding,method:'ach',fee_cents:80,total_cents:10080,session_id:'cs_test_fixture',intent_id:null,payment_method_id:null};const s={id:b.session_id,livemode:false,metadata:meta,client_reference_id:ref,mode:'payment',currency:'usd',amount_total:10080,automatic_tax:{enabled:false},payment_method_types:['us_bank_account'],payment_intent:pi.id,status:'complete'};const p={...pi,amount:10080,amount_received:0,status:'processing',amount_details:{},payment_method:'pm_ach'};const more={'checkout/sessions/cs_test_fixture':s,'checkout/sessions/cs_test_fixture/line_items?limit=10':{has_more:false,data:[{currency:'usd',quantity:1,amount_total:10000,amount_subtotal:10000},{currency:'usd',quantity:1,amount_total:80,amount_subtotal:80}]}};assert.equal((await reconcileManualV2(event('checkout.session.completed',s),fixture(b,p,ch,more).opts)).state,'processing');const paid={...p,amount_received:10080,status:'succeeded'},charge={...ch,amount:10080,amount_captured:10080,payment_method:'pm_ach',payment_method_details:{type:'us_bank_account'}};assert.equal((await reconcileManualV2(event('checkout.session.async_payment_succeeded',s),fixture(b,paid,charge,more).opts)).state,'paid_unapplied');await assert.rejects(()=>reconcileManualV2(event('checkout.session.completed',s),fixture(b,p,ch,{...more,'checkout/sessions/cs_test_fixture/line_items?limit=10':{has_more:false,data:[{currency:'usd',quantity:1,amount_total:10080,amount_subtotal:10080}]}}).opts))})
test('other flows ignored; cross-mode rejected',async()=>{assert.equal(await reconcileManualV2(event('setup_intent.succeeded',{id:'seti_fixture'}),fixture().opts),null);await assert.rejects(()=>reconcileManualV2(event('payment_intent.succeeded',pi),fixture(binding,{...pi,livemode:true}).opts))})
test('captures canonical BalanceTransaction processor cost and rejects inconsistent net',async()=>{
 const chBt={...ch,balance_transaction:'txn_fixture'};
 const bt={id:'txn_fixture',source:'ch_fixture',currency:'usd',amount:10240,fee:327,net:9913};
 const f=fixture(binding,pi,chBt,{'balance_transactions/txn_fixture':bt});
 const r=await reconcileManualV2(event('payment_intent.succeeded',pi),f.opts);
 assert.equal(r.state,'paid_unapplied');
 assert.equal(r.balance_transaction_id,'txn_fixture');
 assert.equal(r.processor_cost_cents,327);
 assert.equal(r.net_cents,9913);
 await assert.rejects(()=>reconcileManualV2(event('payment_intent.succeeded',pi),fixture(binding,pi,chBt,{'balance_transactions/txn_fixture':{...bt,net:9900}}).opts));
})
test('ACH py_ charge prefix settles, refunds and disputes using native API version',async()=>{
 const b={...binding,method:'ach',fee_cents:80,total_cents:10080,session_id:'cs_test_achpy',intent_id:null,payment_method_id:null};
 const s={id:'cs_test_achpy',livemode:false,metadata:meta,client_reference_id:ref,mode:'payment',currency:'usd',amount_total:10080,automatic_tax:{enabled:false},payment_method_types:['us_bank_account'],payment_intent:'pi_achpy',status:'complete'};
 const p={...pi,id:'pi_achpy',payment_method_types:['us_bank_account'],confirmation_method:'automatic',amount:10080,amount_received:10080,status:'succeeded',latest_charge:'py_achpy',amount_details:{},payment_method:'pm_ach'};
 const py={...ch,id:'py_achpy',payment_intent:'pi_achpy',amount:10080,amount_captured:10080,payment_method:'pm_ach',payment_method_details:{type:'us_bank_account'},balance_transaction:'txn_achpy'};
 const bt={id:'txn_achpy',source:'py_achpy',currency:'usd',amount:10080,fee:80,net:10000};
 const versions=[];
 const map={'checkout/sessions/cs_test_achpy':s,'checkout/sessions/cs_test_achpy/line_items?limit=10':{has_more:false,data:[{currency:'usd',quantity:1,amount_total:10000,amount_subtotal:10000},{currency:'usd',quantity:1,amount_total:80,amount_subtotal:80}]},'payment_intents/pi_achpy':p,'charges/py_achpy':py,'balance_transactions/txn_achpy':bt};
 const opts={live:false,read:async(path,ver)=>{versions.push([path,ver]);return map[path]},rpc:async(name,arg)=>name==='h2h_public_checkout_binding'?b:arg.arg};
 const settled=await reconcileManualV2(event('payment_intent.succeeded',p),opts);
 assert.equal(settled.state,'paid_unapplied');
 assert.equal(settled.charge_id,'py_achpy');
 assert.equal(settled.processor_cost_cents,80);
 assert.ok(versions.some(([path,ver])=>path==='payment_intents/pi_achpy'&&ver==='2026-03-25.preview'));
 assert.ok(versions.some(([path,ver])=>path==='charges/py_achpy'&&ver==='2026-03-25.preview'));
 assert.ok(versions.some(([path,ver])=>path==='balance_transactions/txn_achpy'&&ver==='2026-03-25.preview'));
 map['charges/py_achpy']={...py,amount_refunded:5040};
 const refunded=await reconcileManualV2(event('charge.refunded',map['charges/py_achpy']),opts);
 assert.equal(refunded.state,'refund');
 assert.equal(refunded.refund_gross_cents,5040);
 map['charges/py_achpy']={...py,disputed:true};
 const disputed=await reconcileManualV2(event('charge.dispute.created',{charge:'py_achpy'}),opts);
 assert.equal(disputed.state,'review');
})
