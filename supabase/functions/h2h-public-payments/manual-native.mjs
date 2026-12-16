export const NATIVE_VERSION='2026-03-25.preview'
export const id=(x,p)=>typeof x==='string'&&x.startsWith(p)&&/^[A-Za-z0-9_]+$/.test(x)
export function cardFunding(pm,live,expected){
 if(!id(pm?.id,'pm_')||pm.id!==expected||pm.livemode!==live||pm.type!=='card'||pm.customer!=null||pm.card?.wallet!=null)throw Error('payment_method_binding')
 return ['credit','debit','prepaid'].includes(pm.card?.funding)?pm.card.funding:'unknown'
}
export function inspectNative(pi,q,live,{initial=false}={}){
 if(!id(pi?.id,'pi_')||(!initial&&pi.id!==q.intent_id)||pi.livemode!==live||pi.currency!=='usd'||pi.customer!=null||pi.setup_future_usage!=null||pi.confirmation_method!=='manual'||pi.payment_method!==q.payment_method_id||pi.metadata?.channel!=='h2h_manual_v2'||pi.metadata?.manual_reference!==q.reference||
 !Array.isArray(pi.payment_method_types)||pi.payment_method_types.length!==1||pi.payment_method_types[0]!=='card')throw Error('payment_method_binding')
 const s=pi.amount_details?.surcharge
 if(s?.enforce_validation!=='enabled'||!['available','unavailable'].includes(s.status)||(s.status==='available'&&(!Number.isSafeInteger(s.maximum_amount)||s.maximum_amount<0)))throw Error('native_validation_unavailable')
 if(initial&&(pi.status!=='requires_confirmation'||pi.amount!==q.principal_cents||(s.amount??0)!==0))throw Error('payment_method_binding')
 return {native_status:s.status,native_max_cents:s.status==='available'?s.maximum_amount:null}
}
export function validateBeforeConfirm(pi,q,live){
 const s=inspectNative(pi,q,live)
 if(s.native_status!==q.native_status||s.native_max_cents!==q.native_max_cents||q.fee_cents>0&&(q.method!=='credit'||s.native_status!=='available'||q.fee_cents>s.native_max_cents))throw Error('quote_expired_or_changed')
 if(pi.status!=='requires_confirmation'||![q.principal_cents,q.total_cents].includes(pi.amount))throw Error('payment_method_binding')
 const applied=pi.amount_details?.surcharge?.amount??0
 if(applied!==0&&applied!==q.fee_cents)throw Error('quote_expired_or_changed')
}
export function cardConfirmParams(q){
 if(q.fee_cents>0&&(q.method!=='credit'||q.native_status!=='available'||q.fee_cents>q.native_max_cents))throw Error('quote_expired_or_changed')
 return {amount_to_confirm:q.total_cents,'amount_details[surcharge][enforce_validation]':'enabled',...(q.fee_cents>0?{'amount_details[surcharge][amount]':q.fee_cents}:{}),use_stripe_sdk:true,return_url:'https://hearts25.com/pay/return/'}
}
export function achParams(q){
 const p={mode:'payment','allowed_payment_method_types[]':['us_bank_account'],customer_creation:'if_required',
 client_reference_id:q.reference,'metadata[channel]':'h2h_manual_v2','metadata[manual_reference]':q.reference,
 'payment_intent_data[metadata][channel]':'h2h_manual_v2','payment_intent_data[metadata][manual_reference]':q.reference,
 'payment_intent_data[metadata][family_payment_reference]':q.child_reference,'payment_intent_data[metadata][payer_name]':q.payer_name,
 'payment_intent_data[metadata][principal_cents]':q.principal_cents,'payment_intent_data[metadata][fee_cents]':q.fee_cents,
 'payment_intent_data[description]':'Child care payment — '+q.reference,
 'line_items[0][quantity]':1,'line_items[0][price_data][currency]':'usd','line_items[0][price_data][product_data][name]':'Child care payment','line_items[0][price_data][unit_amount]':q.principal_cents,
 'automatic_tax[enabled]':false,success_url:'https://hearts25.com/pay/return/',cancel_url:'https://hearts25.com/pay/',expires_at:q.checkout_expires_at}
 if(q.fee_cents>0)Object.assign(p,{'line_items[1][quantity]':1,'line_items[1][price_data][currency]':'usd','line_items[1][price_data][product_data][name]':'ACH service fee','line_items[1][price_data][unit_amount]':q.fee_cents})
 return p
}
export function safeManual(q){
 return {reference:q.reference,status:q.status,method:q.method,principal_cents:q.principal_cents,fee_cents:q.fee_cents,tax_cents:0,total_cents:q.total_cents,policy_version:q.policy_version,simulation:q.simulation,expires_at:q.expires_at,accepted_at:q.accepted_at,refund_gross_cents:q.refund_gross_cents}
}
