import test from 'node:test'
import assert from 'node:assert/strict'
import {reconcilePublic} from '../../supabase/functions/h2h-public-payments/reconcile.mjs'
const ref='11111111-1111-4111-8111-111111111111'
const evt=(type,object)=>({id:'evt_fixture',type,data:{object}})
test('manual canonical payment is unapplied; no family posting',async()=>{
 const m={channel:'h2h_manual_v1',manual_reference:ref}
 const session={id:'cs_test_fixture',livemode:false,mode:'payment',client_reference_id:ref,metadata:m,currency:'usd',amount_total:10000,automatic_tax:{enabled:false},payment_intent:'pi_fixture',status:'complete'}
 const intent={id:'pi_fixture',livemode:false,metadata:m,currency:'usd',amount:10000,amount_received:10000,status:'succeeded',latest_charge:'ch_fixture'}
 const charge={id:'ch_fixture',livemode:false,payment_intent:'pi_fixture',currency:'usd',amount:10000,amount_captured:10000,paid:true,captured:true,status:'succeeded',amount_refunded:0,refunded:false,disputed:false,payment_method_details:{type:'card',card:{funding:'credit'}}}
 const objects={'checkout/sessions/cs_test_fixture':session,'payment_intents/pi_fixture':intent,'charges/ch_fixture':charge}
 let result
 const options={live:false,read:async p=>objects[p],rpc:async(name,arg)=>name==='h2h_public_checkout_binding'?{session_id:session.id,method:'credit',total_cents:10000}:(result=arg.arg,{outcome:arg.arg.state})}
 assert.equal((await reconcilePublic(evt('checkout.session.completed',session),options)).outcome,'paid_unapplied')
 assert.equal(result.gross_cents,10000)
 charge.payment_method_details.card.funding='debit'
 assert.equal((await reconcilePublic(evt('checkout.session.completed',session),options)).outcome,'review')
 session.amount_total=10001
 await assert.rejects(()=>reconcilePublic(evt('checkout.session.completed',session),options))
})
test('registration requires canonical saved method and does not process payment',async()=>{
 const m={channel:'h2h_registration_v1',registration:ref}
 const session={id:'cs_live_fixture',livemode:true,mode:'setup',client_reference_id:ref,metadata:m,customer:'cus_fixture',setup_intent:'seti_fixture',payment_intent:null,amount_total:null,status:'complete'}
 const si={id:'seti_fixture',livemode:true,metadata:m,customer:'cus_fixture',status:'succeeded',payment_method:'pm_fixture'}
 const pm={id:'pm_fixture',livemode:true,customer:'cus_fixture',type:'us_bank_account',us_bank_account:{last4:'1234'}}
 const objects={'checkout/sessions/cs_live_fixture':session,'setup_intents/seti_fixture':si,'payment_methods/pm_fixture':pm}
 let result
 const options={live:true,read:async p=>objects[p],rpc:async(name,arg)=>name==='h2h_public_checkout_binding'?{session_id:session.id,customer_id:session.customer,method:'ach'}:(result=arg.arg,{status:arg.arg.state})}
 assert.equal((await reconcilePublic(evt('setup_intent.succeeded',si),options)).outcome,'registered')
 assert.equal(result.last4,'1234');assert.equal(result.payment_method_type,'us_bank_account')
 pm.customer='cus_other';await assert.rejects(()=>reconcilePublic(evt('setup_intent.succeeded',si),options))
})
test('unrelated webhook is not consumed',async()=>assert.equal(await reconcilePublic(evt('payment_intent.processing',{id:'pi_unrelated'}),{live:false,read:async()=>{throw Error('unexpected')},rpc:async()=>{throw Error('unexpected')}}),null))
