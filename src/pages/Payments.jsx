import React,{useEffect,useState} from 'react'
import { Search, Plus, CheckCircle2, Trash2 } from 'lucide-react'
import { paymentRegister,listCustomers,updatePayment,deletePayment } from '../lib/api'
import PaymentForm from '../components/PaymentForm'
import { Badge,Empty,Field,Modal,Stat,Tabs } from '../components/UI'
import { customerLabel,money,shortDate } from '../lib/utils'

export default function Payments({isAdmin}){
 const [register,setRegister]=useState(null),[customers,setCustomers]=useState([]),[q,setQ]=useState(''),[open,setOpen]=useState(false),[tab,setTab]=useState('all'),[page,setPage]=useState(1)
 const [selected,setSelected]=useState(null),[loadError,setLoadError]=useState(''),[revision,setRevision]=useState(0)
 const [marking,setMarking]=useState(null),[feedback,setFeedback]=useState(null)
 async function markPaid(row){
   setMarking(row.id);setFeedback(null)
   try{await updatePayment(row.id,{status:'paid',paid_at:new Date().toISOString()});setFeedback({text:'Payment marked paid.'});load()}
   catch(e){setFeedback({failed:true,text:'Could not confirm payment. Refresh the list and check its status before retrying.'});load()}
   finally{setMarking(null)}
 }
 const load=()=>setRevision(v=>v+1)
 useEffect(()=>{let active=true;listCustomers().then(c=>{if(active)setCustomers(c)}).catch(e=>{if(active)setLoadError(e.message)});return()=>{active=false}},[revision])
 useEffect(()=>{
   let active=true
   const timer=setTimeout(()=>{paymentRegister(q,tab,page).then(data=>{if(active){setRegister(data)}}).catch(e=>{if(active)setLoadError(e.message)})},q?180:0)
   return()=>{active=false;clearTimeout(timer)}
 },[q,tab,page,revision])
 if(!register||loadError)return <section className="page"><h1>Payments</h1><p role="status">{loadError||"Loading payments…"}</p>{loadError&&<button className="btn btn-ghost" onClick={()=>{setLoadError('');load()}}>Retry</button>}</section>
 const {rows:filtered,paid,due,refunds,transactions,matched,page:shownPage}=register
 return <div className="page"><div className="page-head"><div><span className="eyebrow">MONEY</span><h1>Payments</h1><p>Keep paid, outstanding, deposits and refunds easy to read.</p></div><button className="btn btn-primary" onClick={()=>setOpen(true)}><Plus size={18}/>Add payment</button></div>
 <div className="stats-grid compact"><Stat label="Total paid" value={money(paid)}/><Stat label="Outstanding" value={money(due)} tone={due?'warn':'default'}/><Stat label="Refunds" value={money(refunds)}/><Stat label="Transactions" value={transactions}/></div>
 <div className="payment-toolbar"><Tabs value={tab} onChange={v=>{setTab(v);setPage(1)}} items={[{value:'all',label:'All'},{value:'outstanding',label:'Outstanding'},{value:'paid',label:'Paid'},{value:'refund',label:'Refunds'}]}/><div className="search"><Search size={17}/><input value={q} onChange={e=>{setQ(e.target.value);setPage(1)}} placeholder="Search customer, method, reference..."/></div></div>
 {feedback&&<div role={feedback.failed?'alert':'status'} className={feedback.failed?'notice danger':'desk-review'}>{feedback.text}</div>}
 <section className="panel table-panel">{filtered.length?<div className="responsive-table"><table><thead><tr><th>Customer</th><th>Type</th><th>Method</th><th>Status</th><th>Date</th><th>Amount</th><th></th></tr></thead><tbody>{filtered.map(x=><tr key={x.id} style={{cursor:"pointer"}} onClick={()=>setSelected(x)}><td data-label="Customer"><strong>{customerLabel(x.customers)}</strong></td><td data-label="Type">{x.type}</td><td data-label="Method">{x.method}</td><td data-label="Status"><Badge tone={x.status==='paid'?'success':x.status==='outstanding'?'warn':'neutral'}>{x.status}</Badge></td><td data-label="Date">{shortDate(x.paid_at||x.created_at)}</td><td data-label="Amount"><strong>{money(x.amount)}</strong></td><td className="row-actions" onClick={e=>e.stopPropagation()}><button type="button" className="btn btn-ghost btn-sm" onClick={()=>setSelected(x)}>Details</button>{x.status==='outstanding'&&<button className="btn btn-ghost btn-sm" disabled={!!marking} onClick={()=>markPaid(x)}><CheckCircle2 size={15}/>{marking===x.id?'Saving…':'Mark paid'}</button>}{isAdmin&&<button className="icon-btn danger mini" title="Delete test payment" onClick={async()=>{if(confirm('Delete this test payment?')){await deletePayment(x.id);load()}}}><Trash2 size={14}/></button>}</td></tr>)}</tbody></table></div>:<Empty title="No payments in this view"/>}</section>
 {matched>30&&<nav aria-label="Payment pages" className="inline-actions"><button className="btn btn-ghost" disabled={shownPage<=1} onClick={()=>setPage(shownPage-1)}>Previous</button><span>{shownPage} / {Math.ceil(matched/30)}</span><button className="btn btn-ghost" disabled={shownPage*30>=matched} onClick={()=>setPage(shownPage+1)}>Next</button></nav>}
 <Modal open={Boolean(selected)} onClose={()=>setSelected(null)} title="Payment details">
  {selected && <dl className="form-grid">{[
   ['Customer',customerLabel(selected.customers)],['Amount',money(selected.amount)],
   ['Type',selected.type],['Method',selected.method],['Status',selected.status],
   ['Created',shortDate(selected.created_at)],['Paid on',selected.paid_at && shortDate(selected.paid_at)],
   ['Reference',selected.reference],['Notes',selected.notes]
  ].map(([label,value])=><div key={label}><dt>{label}</dt><dd style={{margin:0,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>{value || '—'}</strong></dd></div>)}</dl>}
 </Modal>
 {open&&<PaymentForm customers={customers} onClose={()=>setOpen(false)} onSaved={load}/>}
 </div>
}
