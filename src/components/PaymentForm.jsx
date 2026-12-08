import React,{useEffect,useRef,useState} from 'react'
import {createPayment,listCustomerDeals} from '../lib/api'
import {customerLabel,money,shortDate} from '../lib/utils'
import {Field,Modal} from './UI'

export default function PaymentForm({customers,customerId='',onClose,onSaved}){
 const [form,setForm]=useState({customer_id:customerId,type:'sale',method:'DuitNow QR',status:'paid',deal_id:'',amount:'',reference:'',notes:''})
 const [deals,setDeals]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[lookupError,setLookupError]=useState(''),[retry,setRetry]=useState(0)
 const [busy,setBusy]=useState(false),lock=useRef(false),attempt=useRef(null)
 const update=(key,value)=>setForm(f=>({...f,[key]:value}))
 useEffect(()=>{
   let active=true
   setDeals([]);setLookupError('');setLoading(!!form.customer_id)
   if(form.customer_id)listCustomerDeals(form.customer_id).then(rows=>{if(active)setDeals(rows)}).catch(e=>{if(active)setLookupError(e.message)}).finally(()=>{if(active)setLoading(false)})
   return ()=>{active=false}
 },[form.customer_id,retry])
 const needsDeal=form.type==='balance'
 const showDeals=form.type!=='sale'
 function close(){if(!lock.current)onClose()}
 async function submit(e){
   e.preventDefault()
   if(lock.current)return
   lock.current=true;setBusy(true);setError('')
   try{
     const {deal_id,...payment}=form
     const payload={...payment,amount:Number(payment.amount)}
     const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([payload,deal_id])))
     const signature='studio-receipt-'+Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
     if(attempt.current?.signature!==signature)attempt.current={signature,id:sessionStorage.getItem(signature)||crypto.randomUUID()}
     sessionStorage.setItem(signature,attempt.current.id)
     await createPayment(payload,deal_id||null,attempt.current.id)
     sessionStorage.removeItem(signature)
   }catch(e){setError(e.message);lock.current=false;setBusy(false);return}
   onClose();onSaved()
 }
 return <Modal open onClose={close} title="Add payment"><form className="form-grid single" onSubmit={submit}>
   {!customerId&&<Field label="Customer"><select aria-label="Customer" required value={form.customer_id} onChange={e=>setForm({...form,customer_id:e.target.value,deal_id:''})}><option value="">Select customer</option>{customers.map(c=><option key={c.id} value={c.id}>{customerLabel(c)}</option>)}</select></Field>}
   <Field label="Type"><select aria-label="Type" value={form.type} onChange={e=>setForm({...form,type:e.target.value,deal_id:'',status:e.target.value==='refund'?'refunded':'paid'})}>{['sale','deposit','balance','refund'].map(v=><option key={v}>{v}</option>)}</select></Field>
   {showDeals&&<Field label="Deal" hint={needsDeal?'Select the deal this balance payment settles.':'Link the original deal if this payment belongs to a signed deal.'}><select aria-label="Deal" required={needsDeal} disabled={loading||!form.customer_id} value={form.deal_id} onChange={e=>update('deal_id',e.target.value)}><option value="">{needsDeal?'Select deal':'No linked deal'}</option>{deals.map(d=><option key={d.id} value={d.id}>{shortDate(d.signed_at)} · {d.id.slice(0,8)} · {money(d.final_price)} · due {money(d.balance_amount)}</option>)}</select></Field>}
   {showDeals&&lookupError&&<p role="alert">{lookupError} <button type="button" onClick={()=>setRetry(v=>v+1)}>Retry</button></p>}
   <Field label="Amount (RM)"><input required type="number" step="0.01" min="0.01" value={form.amount} onChange={e=>update('amount',e.target.value)}/></Field>
   <Field label="Method"><select value={form.method} onChange={e=>update('method',e.target.value)}>{['Cash','Bank Transfer','DuitNow QR','Card','Other'].map(v=><option key={v}>{v}</option>)}</select></Field>
   <Field label="Status"><select value={form.status} onChange={e=>update('status',e.target.value)}>{(form.type==='refund'?['refunded']:['paid','outstanding']).map(v=><option key={v}>{v}</option>)}</select></Field>
   <Field label="Reference"><input value={form.reference} onChange={e=>update('reference',e.target.value)}/></Field>
   <Field label="Notes"><textarea value={form.notes} onChange={e=>update('notes',e.target.value)}/></Field>
   <div className="desk-review"><div className="desk-summary"><span>{form.type==='refund'?'Refund amount':form.status==='outstanding'?'Amount due':'Amount received'}</span><strong>{money(Number(form.amount)||0)}</strong></div><small>{customerLabel(customers?.find(c=>c.id===form.customer_id)||{})} · {form.method}</small></div>
   {error&&<p role="alert" className="notice danger">{error}</p>}
   <div className="form-actions"><button type="button" className="btn btn-ghost" disabled={busy} onClick={close}>Cancel</button><button className="btn btn-primary" disabled={busy||(showDeals&&(loading||!!lookupError))}>{busy?'Saving…':'Save payment'}</button></div>
 </form></Modal>
}
