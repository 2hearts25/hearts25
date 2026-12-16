// Public Checkout webhook routing. Caller MUST verify the raw Stripe signature and account first.
// No payment initiation or client-supplied identity. Canonical Stripe objects only.
const valid=(x,p)=>typeof x==='string'&&x.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(x)
const validCharge=x=>valid(x,'ch_')||valid(x,'py_')
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)
const tag=o=>o?.metadata?.channel==='h2h_manual_v1'?{flow:'manual',ref:o.metadata.manual_reference}:o?.metadata?.channel==='h2h_registration_v1'?{flow:'registration',ref:o.metadata.registration}:null
const same=(o,flow,ref,live)=>o?.livemode===live&&tag(o)?.flow===flow&&tag(o)?.ref===ref
export async function reconcilePublic(event,{read,rpc,live}){
 let hint=event.data.object, route=tag(hint), intent, charge, session
 // Refunds and disputes often omit the originating PaymentIntent metadata.
 if(!route&&['charge.refunded','charge.dispute.created'].includes(event.type)){
  const ch=event.type==='charge.refunded'?hint.id:hint.charge
  if(!validCharge(ch))return null
  charge=await read('charges/'+ch)
  if(charge.livemode!==live||!valid(charge.payment_intent,'pi_'))return null
  intent=await read('payment_intents/'+charge.payment_intent)
  route=tag(intent)
 }
 if(!route)return null
 const {flow,ref}=route
 if(!uuid(ref))throw Error('public reference')
 const binding=await rpc('h2h_public_checkout_binding',{flow,ref})
 if(!binding?.session_id||!valid(binding.session_id,live?'cs_live_':'cs_test_'))throw Error('public binding pending')
 session=await read('checkout/sessions/'+binding.session_id)
 if(!same(session,flow,ref,live)||session.id!==binding.session_id||session.client_reference_id!==ref)throw Error('public session mismatch')
 if(event.type.startsWith('checkout.session.')&&hint.id!==session.id)throw Error('public event mismatch')
 if(flow==='registration'){
  if(session.mode!=='setup'||session.customer!==binding.customer_id||session.payment_intent||(session.amount_total??0)!==0)throw Error('setup binding')
  const base={registration:ref,session_id:session.id,customer_id:session.customer,livemode:live}
  if(session.status==='expired')return await rpc('h2h_enrollment_registration',{op:'observe',arg:{...base,state:'expired'}})
  if(!valid(session.setup_intent,'seti_')){
   if(session.status==='open')return {outcome:'registration_open'}
   throw Error('setup pending')
  }
  const si=await read('setup_intents/'+session.setup_intent)
  if(!same(si,flow,ref,live)||si.customer!==session.customer||si.id!==session.setup_intent||
    (event.type.startsWith('setup_intent.')&&hint.id!==si.id))throw Error('setup intent mismatch')
  if(si.status==='succeeded'){
   if(!valid(si.payment_method,'pm_'))throw Error('setup payment method pending')
   const pm=await read('payment_methods/'+si.payment_method)
   const type=binding.method==='card'?'card':'us_bank_account'
   if(pm.id!==si.payment_method||pm.livemode!==live||pm.customer!==si.customer||pm.type!==type||!/^[0-9]{4}$/.test(pm[type]?.last4??''))throw Error('setup method mismatch')
   const r=await rpc('h2h_enrollment_registration',{op:'observe',arg:{...base,state:'registered',verified_success:true,setup_intent_id:si.id,payment_method_id:pm.id,payment_method_type:type,brand:type==='card'?pm.card.brand:null,last4:pm[type].last4}})
   return {outcome:r.status}
  }
  const state=['processing','requires_action','requires_confirmation'].includes(si.status)?'verification_pending':
   ['requires_payment_method','canceled'].includes(si.status)?'failed':'review'
  const r=await rpc('h2h_enrollment_registration',{op:'observe',arg:{...base,state}})
  return {outcome:r.status}
 }
 if(session.mode!=='payment'||session.currency!=='usd'||session.amount_total!==binding.total_cents||session.automatic_tax?.enabled!==false)throw Error('manual session amount')
 const base={reference:ref,event_id:event.id,session_id:session.id,livemode:live,intent_id:session.payment_intent??null}
 const post=arg=>rpc('h2h_manual_payment',{op:'event',arg:{...base,...arg}})
 if(['charge.refunded','charge.dispute.created'].includes(event.type)){
  if(!valid(session.payment_intent,'pi_'))throw Error('manual refund binding')
  if(!intent)intent=await read('payment_intents/'+session.payment_intent)
  if(!same(intent,flow,ref,live)||intent.id!==session.payment_intent)throw Error('manual refund intent')
  return await post({state:'review'})
 }
 if(!valid(session.payment_intent,'pi_')){
  if(session.status==='expired')return await post({state:'expired'})
  if(session.status==='open')return {outcome:'manual_open'}
  throw Error('manual intent pending')
 }
 if(!intent)intent=await read('payment_intents/'+session.payment_intent)
 if(!same(intent,flow,ref,live)||intent.id!==session.payment_intent||intent.currency!=='usd'||intent.amount!==binding.total_cents||
  (event.type.startsWith('payment_intent.')&&hint.id!==intent.id))throw Error('manual intent mismatch')
 if(intent.status==='succeeded'){
  if(!validCharge(intent.latest_charge))throw Error('charge pending')
  charge=await read('charges/'+intent.latest_charge)
  if(charge.livemode!==live||charge.id!==intent.latest_charge||charge.payment_intent!==intent.id||charge.currency!=='usd'||
   charge.amount!==binding.total_cents||charge.amount_captured!==binding.total_cents||intent.amount_received!==binding.total_cents||
   charge.paid!==true||charge.captured!==true||charge.status!=='succeeded')throw Error('manual charge mismatch')
  const pd=charge.payment_method_details
  const funding=pd?.type==='us_bank_account'?'ach':pd?.type==='card'?pd.card?.funding:'unknown'
  if(charge.amount_refunded!==0||charge.refunded===true||charge.disputed===true||
   (binding.method==='ach'&&funding!=='ach')||(binding.method==='credit'&&funding!=='credit')||(binding.method==='debit'&&!['debit','prepaid'].includes(funding)))return await post({state:'review'})
  return await post({state:'paid_unapplied',verified_success:true,currency:'usd',gross_cents:intent.amount_received,charge_id:charge.id})
 }
 if(session.status==='expired')return await post({state:'expired'})
 if(intent.status==='processing')return await post({state:'processing'})
 if(['canceled','requires_payment_method'].includes(intent.status))return await post({state:'failed'})
 return {outcome:'manual_pending'}
}
