import React,{useEffect,useMemo,useRef,useState} from 'react'
import { Search, Plus, CheckCircle2, Trash2 } from 'lucide-react'
import { listPayments,listCustomers,createPayment,updatePayment,deletePayment } from '../lib/api'
import { Badge,Empty,Field,Modal,Stat,Tabs } from '../components/UI'
import { customerLabel,money,shortDate } from '../lib/utils'

export default function Payments({isAdmin}){
 const[rows,setRows]=useState([]),[customers,setCustomers]=useState([]),[q,setQ]=useState(''),[open,setOpen]=useState(false),[tab,setTab]=useState('all'),[form,setForm]=useState({customer_id:'',type:'sale',method:'DuitNow QR',status:'paid',amount:'',reference:'',notes:''})
 const [selected,setSelected]=useState(null)
 const [ready,setReady]=useState(false),[loadError,setLoadError]=useState('')
 const load=async()=>{try{const [payments,clients]=await Promise.all([listPayments(),listCustomers()]);setRows(payments);setCustomers(clients);setReady(true);setLoadError('')}catch(e){setLoadError(e.message)}};useEffect(()=>{load()},[])
 const filtered=useMemo(()=>rows.filter(x=>(tab==='all'||(tab==='refund'?x.type==='refund':x.status===tab))&&`${customerLabel(x.customers)} ${x.type} ${x.method} ${x.status} ${x.reference||''}`.toLowerCase().includes(q.toLowerCase())),[rows,q,tab])
 const paid=rows.filter(x=>x.status==='paid'&&x.type!=='refund').reduce((a,x)=>a+Number(x.amount||0),0);const due=rows.filter(x=>x.status==='outstanding').reduce((a,x)=>a+Number(x.amount||0),0);const refunds=rows.filter(x=>x.type==='refund').reduce((a,x)=>a+Number(x.amount||0),0)
 const savingRef=useRef(false)
 const [saving,setSaving]=useState(false),[saveError,setSaveError]=useState('')
 const closePayment=()=>{if(!savingRef.current)setOpen(false)}
 async function save(e){
  e.preventDefault()
  if(savingRef.current)return
  savingRef.current=true;setSaving(true);setSaveError('')
  try{
   await createPayment({...form,amount:Number(form.amount),paid_at:form.status==='paid'?new Date().toISOString():null})
   setOpen(false)
   setForm({customer_id:'',type:'sale',method:'DuitNow QR',status:'paid',amount:'',reference:'',notes:''})
   await load()
  }catch(err){setSaveError(err.message||'Could not save the payment.')}
  finally{savingRef.current=false;setSaving(false)}
 }
 if(!ready||loadError)return <section className="page"><h1>Payments</h1><p role="status">{loadError||"Loading payments…"}</p>{loadError&&<button className="btn btn-ghost" onClick={load}>Retry</button>}</section>
 return <div className="page"><div className="page-head"><div><span className="eyebrow">MONEY</span><h1>Payments</h1><p>Keep paid, outstanding, deposits and refunds easy to read.</p></div><button className="btn btn-primary" onClick={()=>{setSaveError('');setOpen(true)}}><Plus size={18}/>Add payment</button></div>
 <div className="stats-grid compact"><Stat label="Total paid" value={money(paid)}/><Stat label="Outstanding" value={money(due)} tone={due?'warn':'default'}/><Stat label="Refunds" value={money(refunds)}/><Stat label="Transactions" value={rows.length}/></div>
 <div className="payment-toolbar"><Tabs value={tab} onChange={setTab} items={[{value:'all',label:'All'},{value:'outstanding',label:'Outstanding'},{value:'paid',label:'Paid'},{value:'refund',label:'Refunds'}]}/><div className="search"><Search size={17}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search customer, method, reference..."/></div></div>
 <section className="panel table-panel">{filtered.length?<div className="responsive-table"><table><thead><tr><th>Customer</th><th>Type</th><th>Method</th><th>Status</th><th>Date</th><th>Amount</th><th></th></tr></thead><tbody>{filtered.map(x=><tr key={x.id} style={{cursor:"pointer"}} onClick={()=>setSelected(x)}><td data-label="Customer"><strong>{customerLabel(x.customers)}</strong></td><td data-label="Type">{x.type}</td><td data-label="Method">{x.method}</td><td data-label="Status"><Badge tone={x.status==='paid'?'success':x.status==='outstanding'?'warn':'neutral'}>{x.status}</Badge></td><td data-label="Date">{shortDate(x.paid_at||x.created_at)}</td><td data-label="Amount"><strong>{money(x.amount)}</strong></td><td className="row-actions" onClick={e=>e.stopPropagation()}><button type="button" className="btn btn-ghost btn-sm" onClick={()=>setSelected(x)}>Details</button>{x.status==='outstanding'&&<button className="btn btn-ghost btn-sm" onClick={async()=>{await updatePayment(x.id,{status:'paid',paid_at:new Date().toISOString()});load()}}><CheckCircle2 size={15}/>Mark paid</button>}{isAdmin&&<button className="icon-btn danger mini" title="Delete test payment" onClick={async()=>{if(confirm('Delete this test payment?')){await deletePayment(x.id);load()}}}><Trash2 size={14}/></button>}</td></tr>)}</tbody></table></div>:<Empty title="No payments in this view"/>}</section>
 <Modal open={Boolean(selected)} onClose={()=>setSelected(null)} title="Payment details">
  {selected && <dl className="form-grid">{[
   ['Customer',customerLabel(selected.customers)],['Amount',money(selected.amount)],
   ['Type',selected.type],['Method',selected.method],['Status',selected.status],
   ['Created',shortDate(selected.created_at)],['Paid on',selected.paid_at && shortDate(selected.paid_at)],
   ['Reference',selected.reference],['Notes',selected.notes]
  ].map(([label,value])=><div key={label}><dt>{label}</dt><dd style={{margin:0,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>{value || '—'}</strong></dd></div>)}</dl>}
 </Modal>
 <Modal open={open} onClose={closePayment} title="Add payment"><form className="form-grid single" onSubmit={save}>{saveError&&<p role="alert" className="notice danger">{saveError}</p>}<Field label="Customer"><select required value={form.customer_id} onChange={e=>setForm({...form,customer_id:e.target.value})}><option value="">Select</option>{customers.map(c=><option key={c.id} value={c.id}>{customerLabel(c)}</option>)}</select></Field><Field label="Amount (RM)"><input required type="number" min="0" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></Field><Field label="Type"><select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>{['sale','deposit','balance','refund'].map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Method"><select value={form.method} onChange={e=>setForm({...form,method:e.target.value})}>{['Cash','Bank Transfer','DuitNow QR','Card','Other'].map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Status"><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value="paid">Paid</option><option value="outstanding">Outstanding</option><option value="refunded">Refunded</option></select></Field><Field label="Reference"><input value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})}/></Field><Field label="Notes"><textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field><div className="form-actions"><button type="button" className="btn btn-ghost" onClick={closePayment} disabled={saving}>Cancel</button><button className="btn btn-primary" disabled={saving}>{saving?'Saving…':'Save payment'}</button></div></form></Modal>
 </div>
}
