import React, {useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from '../lib/supabase'

const services=['Maintenance','Studio Consultation','New System Installation']
const localInput=date=>new Date(new Date(date).getTime()+8*3600000).toISOString().slice(0,16)
const malaysiaTime=value=>value ? value+':00+08:00' : null
const display=date=>new Date(date).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'})
const ride=n=>n ? 'JB CIQ pickup · '+n+(n===1?' passenger':' passengers') : 'Arriving independently'

export function whatsappLink(contact,name,r){
 const lines=['Maybi Men’s Hair System · Visit request #'+r.id,'Name: '+name,'Service: '+r.service,'Preferred: '+display(r.preferred)+' MYT']
 if(r.alternative)lines.push('Alternative: '+display(r.alternative)+' MYT')
 lines.push(ride(r.passengers))
 if(r.note)lines.push('Notes: '+r.note)
 lines.push('Please confirm my visit time.')
 return 'https://wa.me/'+contact+'?text='+encodeURIComponent(lines.join('\n'))
}
async function rpc(name,args){
 const {data,error}=await supabase.rpc(name,args)
 if(error)throw error
 return data
}
const hours=Array.from({length:24},(_,hour)=>String(hour).padStart(2,'0'))
function VisitTime({name,title,optional=false,initialDate=''}){
 const [date,setDate]=useState(initialDate)
 return <div className="field">
 <label>{title}<input aria-label={title} name={name+'Date'} type="date" min={localInput(Date.now()).slice(0,10)} required={!optional} value={date} onChange={e=>setDate(e.target.value)}/></label>
 {(!optional||date)&&<div className="visit-time-pair">
 <label>Hour<select aria-label={name+' hour'} required name={name+'Hour'} defaultValue=""><option value="">Hour</option>{hours.map(h=><option key={h}>{h}</option>)}</select></label>
 <label>Minute<select aria-label={name+' minute'} name={name+'Minute'}>{['00','15','30','45'].map(m=><option key={m}>{m}</option>)}</select></label>
 </div>}</div>
}
function requestedTime(values,name){
 if(!values[name+'Date'])return null
 return malaysiaTime(values[name+'Date']+'T'+values[name+'Hour']+':'+values[name+'Minute'])
}
export function RequestVisit({data,memberKey,disabled,refresh,preferredDate}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[pickup,setPickup]=useState(false)
 const [formVersion,setFormVersion]=useState(0)
 const lock=useRef(false),attempt=useRef(null)
 async function submit(e){
  e.preventDefault()
  if(lock.current||disabled)return
  const form=e.currentTarget,values=Object.fromEntries(new FormData(form))
  const r={preferred:requestedTime(values,'preferred'),alternative:requestedTime(values,'alternative'),service:values.service,passengers:pickup?Number(values.passengers):0,note:values.note.trim()}
  if(Date.parse(r.preferred)<=Date.now()||(r.alternative&&Date.parse(r.alternative)<=Date.now())){
   setError('Choose a future date and time in Malaysia.')
   return
  }
  if(r.preferred===r.alternative){
   setError('Choose a different alternative time, or leave the alternative date blank.')
   return
  }
  const signature=JSON.stringify(r)
  if(attempt.current?.signature!==signature)attempt.current={signature,token:crypto.randomUUID()}
  lock.current=true;setBusy(true);setError('')
  try{
   r.id=await rpc('member_request_visit',{p_key:memberKey,p_token:attempt.current.token,p_preferred:r.preferred,p_alternative:r.alternative,p_service:r.service,p_phone:null,p_passengers:r.passengers,p_note:r.note})
   form.reset();setFormVersion(v=>v+1);setPickup(false);attempt.current=null
   await refresh()
   window.location.assign(whatsappLink(data.contact,data.name,r))
  }catch(err){setError(err.message)}finally{lock.current=false;setBusy(false)}
 }
 return <>
 {data.requests?.length>0&&<section className="portal-section"><h2>Pending confirmation</h2>{data.requests.map(r=><article key={r.id}><strong>{r.service}</strong><p>{display(r.preferred)} MYT · {ride(r.passengers)}</p>{data.contact&&memberKey&&<a className="btn btn-ghost" href={whatsappLink(data.contact,data.name,r)}>Continue in WhatsApp</a>}</article>)}</section>}
 <section className="portal-section"><h2>Request a visit</h2><p>Choose your preferred time in Malaysia. Your visit is booked once the studio confirms it.</p>
 <form className="form-grid" onSubmit={submit}><fieldset className="member-visit-fields" disabled={disabled||busy||!data.contact} style={{display:'grid',gap:12,border:0,padding:0,minWidth:0}}>
 <strong>{data.name}</strong>
 <label className="field">Service<select name="service">{services.map(x=><option key={x}>{x}</option>)}</select></label>
 <VisitTime key={"preferred"+formVersion} name="preferred" title="Preferred date (MYT)" initialDate={formVersion===0?preferredDate:undefined}/>
 <VisitTime key={"alternative"+formVersion} name="alternative" title="Alternative date (optional, MYT)" optional/>
 <label className="field">Getting here<select value={pickup?'pickup':'self'} onChange={e=>setPickup(e.target.value==='pickup')}><option value="self">Arriving on my own</option><option value="pickup">Request JB CIQ pickup</option></select></label>
 {pickup&&<label className="field">Pickup passengers, including you and any companions<select name="passengers">{[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label>}
 <label className="field">Note (optional)<textarea name="note" maxLength="500" rows="2"/></label>
 <small>Your request is saved first. Tap Send in WhatsApp to share it with the studio.</small>
 <button className="btn btn-primary">{busy?'Saving…':'Submit & open WhatsApp'}</button></fieldset>
 {error&&<p role="alert">{error}</p>}</form></section></>
}
const previewRequestCount=2

export function VisitInbox({profiles,onConfirmed,expanded=false}){
 const [rows,setRows]=useState(null),[error,setError]=useState(''),[selected,setSelected]=useState(null),[notice,setNotice]=useState('')
 const [allRequests,setAllRequests]=useState(false)
 const readVersion=useRef(0)
 const load=useCallback(async()=>{
  const version=++readVersion.current
  try{
   const pending=await rpc('staff_visit_requests',{})
   if(version===readVersion.current){setRows(pending);setError('')}
  }catch(err){if(version===readVersion.current)setError(err.message)}
 },[])
 useEffect(()=>{
  const poll=()=>{if(!document.hidden)load()}
  load()
  const timer=setInterval(poll,30000)
  window.addEventListener('focus',poll)
  document.addEventListener('visibilitychange',poll)
  return ()=>{
   readVersion.current++
   clearInterval(timer)
   window.removeEventListener('focus',poll)
   document.removeEventListener('visibilitychange',poll)
  }
 },[load])
 const extraCount=Math.max(0,(rows?.length||0)-previewRequestCount)
 const reviewingExtra=selected!=null&&rows?.slice(previewRequestCount).some(row=>row.id===selected)
 const listExpanded=allRequests||Boolean(reviewingExtra)
 function toggleAllRequests(){
  if(reviewingExtra)setSelected(null)
  setAllRequests(!listExpanded)
 }
 const list=<>
  {rows===null && !error && <p role="status">Loading requests…</p>}
  {rows?.length===0 && <p>No visits waiting for confirmation.</p>}
  {rows?.map((r,index)=><article className={expanded&&index>=previewRequestCount&&!listExpanded?'visit-inbox-row extra-request':'visit-inbox-row'} key={r.id}>
   <div className="visit-inbox-summary"><div><strong>{r.name} · {r.service}</strong><p><time dateTime={r.preferred}>{display(r.preferred)} MYT</time><span>{ride(r.passengers)}</span></p></div>
    <button className="btn btn-ghost" aria-expanded={selected===r.id} onClick={()=>setSelected(selected===r.id?null:r.id)}>{selected===r.id?'Close':'Review'}</button></div>
   {selected===r.id && <VisitConfirmation request={r} profiles={profiles} onBooked={async(date,staff)=>{
    setNotice('Visit confirmed and added to Calendar.');setSelected(null);await load();await onConfirmed(date,staff)
   }}/>}
  </article>)}
  {expanded&&extraCount>0&&<button type="button" className="request-list-toggle text-btn" aria-expanded={listExpanded} onClick={toggleAllRequests}>
   {listExpanded?'Show fewer requests':'Show '+extraCount+' more '+(extraCount===1?'request':'requests')}
  </button>}
  {error&&<p role="alert">{error} <button className="btn btn-ghost" onClick={load}>Retry</button></p>}
 </>
 const title='Pending visit requests'+(rows===null?'':' ('+rows.length+')')
 return <section className="panel visit-inbox">{expanded?<><h2>{title}</h2>{list}</>:<details><summary>{title}</summary>{list}</details>}
  {notice&&<p role="status">{notice}</p>}</section>
}

function VisitConfirmation({request:r,profiles,onBooked}){
 const [starts,setStarts]=useState(localInput(r.preferred)),[minutes,setMinutes]=useState(120)
 const [check,setCheck]=useState(null),[revision,retry]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const lock=useRef(false)
 const start=malaysiaTime(starts)
 const end=start && Number.isFinite(Date.parse(start))?new Date(Date.parse(start)+minutes*60000).toISOString():null
 const past=!!end&&Date.parse(start)<=Date.now()
 const slot=start+'|'+end
 useEffect(()=>{
  if(!end||past)return
  let active=true
  supabase.from('appointments').select('id').in('status',['tentative','confirmed','in_progress'])
   .lt('blocked_start',end).gt('blocked_end',start).limit(1)
   .then(({data,error})=>{if(active)setCheck({slot,state:error?'error':data.length?'overlap':'free'})})
  return ()=>{active=false}
 },[start,end,slot,revision,past])
 const state=past?'past':check?.slot===slot?check.state:'checking'
 const statusText={past:'Choose a future start time.',overlap:'Studio already booked. Choose another time.',free:'Studio available',error:'Calendar check unavailable',checking:'Checking Calendar…'}
 async function confirm(e){
  e.preventDefault()
  if(lock.current||state!=='free'||Date.parse(start)<=Date.now())return
  const staff=new FormData(e.currentTarget).get('staff')
  lock.current=true;setBusy(true);setError('')
  try{
   await rpc('confirm_visit_request',{p_id:r.id,p_start:start,p_minutes:minutes,p_staff:staff})
  }catch(err){setError(err.message);setCheck(null);retry(x=>x+1);return}
  finally{lock.current=false;setBusy(false)}
  await onBooked(new Date(start),staff)
 }
 return <form className="form-grid visit-confirmation" onSubmit={confirm}>
  {r.phone&&<p>{r.phone}</p>}{r.note&&<p className="member-care-note">{r.note}</p>}
  {r.alternative&&<button className="btn btn-ghost" type="button" onClick={()=>setStarts(localInput(r.alternative))}>Use alternative · {display(r.alternative)} MYT</button>}
  <label className="field">Agreed time (MYT)<input required type="datetime-local" value={starts} onChange={e=>setStarts(e.target.value)}/></label>
  <label className="field">Duration<select value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>{[60,90,120].map(n=><option value={n} key={n}>{n} minutes</option>)}</select></label>
  <label className="field">Staff<select required name="staff" defaultValue=""><option value="">Choose staff</option>{profiles.filter(p=>p.active!==false).map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
  {end&&<div className={"span-2 slot-status slot-"+state} role="status"><strong>{statusText[state]}</strong><span>Ends {display(end)} MYT</span>
   {['error','overlap'].includes(state)&&<button className="text-btn" type="button" onClick={()=>{setCheck(null);retry(x=>x+1)}}>Check again</button>}</div>}
  {error&&<p className="span-2" role="alert">{error}</p>}
  <button className="btn btn-primary" disabled={busy||!end||state!=='free'}>{busy?'Confirming…':'Confirm & add to Calendar'}</button>
 </form>
}
