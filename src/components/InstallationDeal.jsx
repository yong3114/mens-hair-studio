import React,{useEffect,useState} from 'react'
import {listCustomerDeals} from '../lib/api'
import {money,shortDate} from '../lib/utils'

const openStages=['signed','system_reserved','system_ordered','ready_for_installation','installation_booked']
export default function InstallationDeal({customerId,value,onChange,locked=false}){
 const [rows,setRows]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0)
 useEffect(()=>{
   let active=true
   setRows(null);setError('')
   listCustomerDeals(customerId).then(all=>{if(active)setRows(all.filter(d=>openStages.includes(d.status)||d.id===value))}).catch(e=>{if(active)setError(e.message)})
   return ()=>{active=false}
 },[customerId,retry,value])
 const selected=rows?.find(d=>d.id===value)
 return <div className="desk-review span-2">
   <label className="field"><span className="field-label">Installation deal</span>
    <select aria-label="Installation deal" disabled={locked&&!!selected} required={!rows||rows.length>0} value={value||''} onChange={e=>onChange(e.target.value)}>
      <option value="">{!rows?'Loading deals…':rows.length?'Choose the deal and hair system':'No open deal'}</option>
      {rows?.filter(d=>!locked||d.id===value).map(d=><option key={d.id} value={d.id}>{d.hair_systems?.code||'Unassigned system'} · {shortDate(d.signed_at)} · {d.id.slice(0,8)}</option>)}
    </select>
   </label>
   {selected&&<div className="desk-summary"><span>Deal balance</span><strong>{money(selected.balance_amount)}</strong></div>}
   {error&&<p role="alert">{error} <button type="button" onClick={()=>setRetry(v=>v+1)}>Retry</button></p>}
 </div>
}
