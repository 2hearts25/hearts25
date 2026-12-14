export async function signed(raw, header, secret, now=Math.floor(Date.now()/1000)) {
  if (!secret || !header) return false
  const parts=header.split(','), t=parts.find(x=>x.startsWith('t='))?.slice(2)
  if (!/^\d+$/.test(t)||Math.abs(now-Number(t))>300) return false
  const enc=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  for(const part of parts) {
    if(!/^v1=[a-f0-9]{64}$/.test(part)) continue
    const sig=Uint8Array.from(part.slice(3).match(/../g),x=>parseInt(x,16))
    if(await crypto.subtle.verify('HMAC',key,sig,enc.encode(t+'.'+raw))) return true
  }
  return false
}
export function checkout(mode,a,base) {
  const data={customer:a.customer,mode:mode==='setup'?'setup':'payment',
    'allowed_payment_method_types[]':a.payment_method_type?[a.payment_method_type]:['card','us_bank_account'],
    'metadata[attempt]':a.attempt,success_url:base,cancel_url:base}
  if(mode==='setup') return {...data,currency:'usd','setup_intent_data[metadata][attempt]':a.attempt}
  return {...data,'line_items[0][quantity]':1,'line_items[0][price_data][currency]':'usd',
    'line_items[0][price_data][product_data][name]':'Child care payment',
    'line_items[0][price_data][unit_amount]':a.cents,'payment_intent_data[metadata][attempt]':a.attempt,
    'automatic_tax[enabled]':false}
}
export function recovery(b,policy={}) {
  let proposed=0;
  if (b.kind==='private' && Number.isSafeInteger(b.cents) && b.cents>0 && !b.hardship && Number.isSafeInteger(b.cost) && b.cost>0) {
    if(b.type==='credit' && b.networkEligible===true && policy.credit===true && policy.capCompatible===true)
      proposed=Math.min(b.cost,Math.floor(b.cents*29/1000),250);
    if(b.type==='ach' && policy.ach===true)
      proposed=Math.min(b.cost,Math.floor(b.cents*8/1000),100);
    if(b.type==='returned' && policy.returned===true && b.documented===true && b.alreadyAssessed===false && ['ach_nsf','check_nsf'].includes(b.reason))
      proposed=Math.min(b.cost,2500);
  }
  return {proposed,charged:0};
}
// Test-only gross amount projection; never posts a payment or enables production fees.
export function sandboxFeeFixture(b,policy={}) {
  if(!Number.isSafeInteger(b.cents)||b.cents<0) throw Error('invalid fixture amount');
  const fee=recovery(b,policy).proposed;
  return {principal:b.cents,fee,total:b.cents+fee,simulation:true};
}
export function reconcile(event,session,intent) {
  const e={event:event.id,kind:event.type,external:event.data.object.id}
  if(!session && !intent) return e
  const setup=session?.mode==='setup', mode=session?(setup?'setup':'pay'):'auto'
  const attempt=session?.metadata?.attempt??intent?.metadata?.attempt
  if(!attempt || session?.livemode || intent?.livemode) return e
  if(session?.status==='expired' && !intent)
    return {...e,attempt,mode,session:session.id,customer:session.customer,cents:session.amount_total??0,state:'expired'}
  if(!intent || intent.livemode!==false || intent.metadata?.attempt!==attempt ||
    (session && (session.customer!==intent.customer || session[setup?'setup_intent':'payment_intent']!==intent.id)) ||
    (!setup && (intent.currency!=='usd'||(intent.status==='succeeded' && intent.amount_received!==intent.amount)))) return e
  const state=intent.status==='succeeded'?'succeeded':
    session?.status==='open'?'open':intent.status==='processing'?'processing':
    ['canceled','requires_payment_method'].includes(intent.status)?'failed':'review'
  return {...e,attempt,mode,state,customer:intent.customer,session:session?.id,intent:intent.id,
    method:intent.payment_method,cents:setup?0:intent.amount}
}

// Hosted sandbox-only guard. Never accept the existing production database, even if a flag is set.
export function sandboxEnabled({key,db,service,enabled,projectRef}) {
  if (enabled!=='enabled'||!service||! /^(sk|rk)_test_/.test(key)||! /^[a-z0-9]{20}$/.test(projectRef)) return false
  if (projectRef==='zebeclcvrdmisnxkwode') return false
  return db==='https://'+projectRef+'.supabase.co'
}
