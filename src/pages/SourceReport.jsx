import React,{useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
import {money,studioDay} from '../lib/utils'

export default function SourceReport(){
 const [month,setMonth]=useState(()=>studioDay().slice(0,7)),[open,setOpen]=useState(false)
 const [result,setResult]=useState(null),[revision,setRevision]=useState(0)
 useEffect(()=>{
  if(!open||!month)return
  let active=true
  setResult(null)
  supabase.rpc('monthly_source_report',{p_month:month+'-01'}).then(({data,error})=>{
   if(active)setResult({month,rows:data,error:error?.message})
  })
  return ()=>{active=false}
 },[open,month,revision])
 const current=result?.month===month?result:null
 return <details className="panel source-report" onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>Monthly results by lead source</summary>
  {open&&<><label className="field">Month (MYT)<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
   <p>Counts enquiries, completed consultations and signed deals in this month. Net receipts include refunds. Unlinked records appear under Unattributed.</p>
   {!month?<p>Choose a month.</p>:!current?<p role="status">Loading report…</p>:current.error?<p role="alert">{current.error} <button className="btn btn-ghost" onClick={()=>setRevision(n=>n+1)}>Retry</button></p>:!current.rows?.length?<p>No activity this month.</p>:
    <div className="responsive-table"><table><thead><tr>{['Source','Enquiries','Consults completed','Deals signed','Net receipts'].map(x=><th key={x}>{x}</th>)}</tr></thead>
    <tbody>{current.rows.map(r=><tr key={r.source}><td data-label="Source"><strong>{r.source}</strong></td><td data-label="Enquiries">{r.enquiries}</td><td data-label="Consults completed">{r.attended}</td><td data-label="Deals signed">{r.signed}</td><td data-label="Net receipts">{money(r.net_paid)}</td></tr>)}</tbody></table></div>}
  </>}
 </details>
}
