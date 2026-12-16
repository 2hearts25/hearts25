// Caller verifies raw signature and Stripe account before invoking. No Stripe mutations.
const valid=(x,p)=>typeof x==='string'&&x.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(x)
const validCharge=x=>valid(x,'ch_')||valid(x,'py_')
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)
const native='2026-03-25.preview'
const route=o=>o?.metadata?.channel==='h2h_manual_v2'?o.metadata.manual_reference:null
const bound=(o,ref,live)=>o?.livemode===live&&route(o)===ref
export async function reconcileManualV2(event,{read,rpc,live}){
 const hint=event.data.object,refund=event.type==='charge.refunded',dispute=event.type==='charge.dispute.created'
 let ref=route(hint),charge,intent,session
 if(refund||dispute){
  const ch=refund?hint.id:hint.charge
  if(!validCharge(ch))return null
  charge=await read('charges/'+ch,native)
  if(charge.id!==ch||charge.livemode!==live||!valid(charge.payment_intent,'pi_'))throw Error('manual charge binding')
  intent=await read('payment_intents/'+charge.payment_intent,native)
  ref=route(intent)
 }
 if(!ref)return null
 if(!uuid(ref))throw Error('manual reference')
 const b=await rpc('h2h_public_checkout_binding',{flow:'manual',ref})
 if(!b||b.flow_version!==2)throw Error('manual binding pending')
 if(b.method==='ach'){
  if(!valid(b.session_id,live?'cs_live_':'cs_test_'))throw Error('ACH session pending')
  session=await read('checkout/sessions/'+b.session_id)
  if(!bound(session,ref,live)||session.id!==b.session_id||session.client_reference_id!==ref||session.mode!=='payment'||session.currency!=='usd'||session.amount_total!==b.total_cents||session.automatic_tax?.enabled!==false||session.payment_method_types?.length!==1||session.payment_method_types[0]!=='us_bank_account')throw Error('ACH session mismatch')
  if(event.type.startsWith('checkout.session.')&&hint.id!==session.id)throw Error('ACH event mismatch')
  const items=await read('checkout/sessions/'+session.id+'/line_items?limit=10')
  if(items.has_more!==false||!Array.isArray(items.data)||items.data.length!==(b.fee_cents>0?2:1))throw Error('ACH itemization')
  const expected=[b.principal_cents,...(b.fee_cents>0?[b.fee_cents]:[])].sort((x,y)=>x-y)
  const actual=items.data.map(x=>{if(x.currency!=='usd'||x.quantity!==1||x.amount_total!==x.amount_subtotal||(x.amount_tax??0)!==0||(x.amount_discount??0)!==0)throw Error('ACH line mismatch');return x.amount_total}).sort((x,y)=>x-y)
  if(actual.some((x,i)=>x!==expected[i]))throw Error('ACH amount mismatch')
  if(!valid(session.payment_intent,'pi_')){
   if(intent)throw Error('ACH intent mismatch')
   if(session.status==='expired')return rpc('h2h_manual_payment_v2',{op:'event',arg:{reference:ref,event_id:event.id,session_id:session.id,intent_id:null,livemode:live,state:'expired'}})
   if(session.status==='open')return {outcome:'manual_open'}
   throw Error('ACH intent pending')
  }
  if(!intent)intent=await read('payment_intents/'+session.payment_intent,native)
  if(intent.id!==session.payment_intent)throw Error('ACH intent mismatch')
 }else{
  if(!valid(b.intent_id,'pi_')||!valid(b.payment_method_id,'pm_'))throw Error('card binding pending')
  if(!intent)intent=await read('payment_intents/'+b.intent_id,native)
  if(intent.id!==b.intent_id||intent.customer!=null||intent.setup_future_usage!=null||intent.confirmation_method!=='manual'||intent.payment_method_types?.length!==1||intent.payment_method_types[0]!=='card')throw Error('card intent mismatch')
  if(intent.payment_method!==b.payment_method_id&&!(intent.payment_method==null&&['requires_payment_method','canceled'].includes(intent.status)))throw Error('card method mismatch')
 }
 if(!bound(intent,ref,live)||intent.currency!=='usd'||(event.type.startsWith('payment_intent.')&&hint.id!==intent.id))throw Error('manual intent mismatch')
 const base={reference:ref,event_id:event.id,livemode:live,session_id:session?.id??null,intent_id:intent.id,payment_method_id:b.method==='ach'?null:b.payment_method_id}
 const post=x=>rpc('h2h_manual_payment_v2',{op:'event',arg:{...base,...x}})
 // Intent status before actual charge is never represented as paid.
 if(intent.status!=='succeeded'){
  if(refund||dispute)throw Error('charge outcome pending')
  if(session?.status==='expired')return post({state:'expired'})
  if(intent.status==='processing')return post({state:'processing'})
  if(['requires_payment_method','canceled'].includes(intent.status))return post({state:'failed'})
  return {outcome:'manual_pending'}
 }
 if(!validCharge(intent.latest_charge)||intent.amount!==b.total_cents||intent.amount_received!==b.total_cents)throw Error('manual gross mismatch')
 if(!charge)charge=await read('charges/'+intent.latest_charge,native)
 if(charge.id!==intent.latest_charge||charge.livemode!==live||charge.payment_intent!==intent.id||charge.currency!=='usd'||charge.amount!==b.total_cents||charge.amount_captured!==b.total_cents||charge.paid!==true||charge.captured!==true||charge.status!=='succeeded')throw Error('manual charge mismatch')
 if(charge.payment_method!==intent.payment_method)throw Error('charge method mismatch')
 const pd=charge.payment_method_details
 const funding=pd?.type==='us_bank_account'?'ach':pd?.type==='card'&&['credit','debit','prepaid'].includes(pd.card?.funding)?pd.card.funding:'unknown'
 if(funding!==b.method||(b.method==='unknown'&&pd?.type!=='card'))return post({state:'review'})
 if(b.method!=='ach'){
  const s=intent.amount_details?.surcharge
  if(s?.enforce_validation!=='enabled'||(s?.amount??0)!==b.fee_cents||(b.fee_cents>0&&(s?.status!=='available'||!Number.isSafeInteger(s.maximum_amount)||s.maximum_amount<b.fee_cents)))return post({state:'review'})
 }else if((intent.amount_details?.surcharge?.amount??0)!==0)return post({state:'review'})
 let btFields={}
 if(valid(charge.balance_transaction,'txn_')){
  const bt=await read('balance_transactions/'+charge.balance_transaction,native)
  if(bt.id!==charge.balance_transaction||bt.source!==charge.id||bt.currency!=='usd'||bt.amount!==b.total_cents||!Number.isSafeInteger(bt.fee)||!Number.isSafeInteger(bt.net)||bt.fee<0||bt.fee+bt.net!==bt.amount)throw Error('manual balance transaction mismatch')
  btFields={balance_transaction_id:bt.id,processor_cost_cents:bt.fee,net_cents:bt.net}
 }
 const verified={verified_success:true,currency:'usd',gross_cents:intent.amount_received,fee_cents:b.fee_cents,funding,charge_id:charge.id,...btFields}
 if(!Number.isSafeInteger(charge.amount_refunded)||charge.amount_refunded<0||charge.amount_refunded>b.total_cents)throw Error('refund amount mismatch')
 if(charge.amount_refunded>0)return post({...verified,state:'refund',refund_gross_cents:charge.amount_refunded})
 if(refund)throw Error('refund pending')
 if(dispute||charge.disputed===true)return post({state:'review'})
 return post({...verified,state:'paid_unapplied'})
}
