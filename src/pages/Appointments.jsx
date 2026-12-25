import {compactViewport} from '../lib/viewport'
import './CalendarMobile.css'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import { Plus, ChevronLeft, ChevronRight, MapPin, GripVertical, Play, Trash2, RotateCcw, Ban, Search, X } from 'lucide-react'
import { listAppointments, listCustomers, listLeads, listProfiles, saveAppointment, deleteAppointment, resetAppointmentWorkflow } from '../lib/api'
import { Badge, Empty, Field, Drawer, Modal, Tabs } from '../components/UI'
import {VisitInbox} from './VisitRequests'
import PlaceAutocomplete from '../components/PlaceAutocomplete'
import { studioDateCursor, studioDay, studioTime, studioInstant, customerLabel, dateTime, leadLabel, localDateKey, mapsUrl, personLabel, timeOnly, wazeUrl } from '../lib/utils'
import { appointmentBlank, appointmentToForm, formToAppointment, monthCells, weekDays, dayColumns, SLOT_START, SLOT_END, slotTimes, slotIndex, eventHeight, rangeForView, serviceTypes, serviceDurations, isConsultationType } from '../lib/calendar'

const SLOT_HEIGHT=44
const statusTone=s=>s==='confirmed'?'success':s==='in_progress'?'warn':s==='cancelled'||s==='no-show'?'danger':'neutral'

function BookingPersonPicker({consultation,leadId,customerId,leads,customers,onSelectLead,onSelectCustomer}){
 const[q,setQ]=useState(''),[focused,setFocused]=useState(false)
 const selectedLead=leadId?leads.find(x=>x.id===leadId):null
 const selectedCustomer=customerId?customers.find(x=>x.id===customerId):null
 const selected=selectedLead?{kind:'Lead',label:leadLabel(selectedLead),sub:[selectedLead.phone,selectedLead.area].filter(Boolean).join(' · ')}:selectedCustomer?{kind:'Client',label:customerLabel(selectedCustomer),sub:[selectedCustomer.phone,selectedCustomer.area].filter(Boolean).join(' · ')}:null
 const needle=q.trim().toLowerCase()
 const leadMatches=consultation&&needle?leads.filter(l=>!['signed','lost'].includes(l.stage)||l.id===leadId).filter(l=>`${leadLabel(l)} ${l.whatsapp_name||''} ${l.name||''} ${l.phone||''} ${l.area||''}`.toLowerCase().includes(needle)).slice(0,6):[]
 const customerMatches=needle?customers.filter(c=>`${customerLabel(c)} ${c.whatsapp_name||''} ${c.name||''} ${c.phone||''} ${c.area||''}`.toLowerCase().includes(needle)).slice(0,6):[]
 const show=focused&&needle.length>0
 const choose=(kind,id)=>{kind==='lead'?onSelectLead(id):onSelectCustomer(id);setQ('');setFocused(false)}
 const clear=()=>{leadId?onSelectLead(''):onSelectCustomer('');setQ('');setFocused(false)}
 return <div className="booking-person-picker" data-no-drag="true">
   {selected&&<div className="person-selected"><div><span className="picker-type">{selected.kind}</span><strong>{selected.label}</strong><small>{selected.sub||'Selected for this booking'}</small></div><button type="button" className="icon-btn" onClick={clear} aria-label="Clear selection"><X size={16}/></button></div>}
   <div className="picker-search"><Search size={17}/><input value={q} onFocus={()=>setFocused(true)} onBlur={()=>window.setTimeout(()=>setFocused(false),140)} onChange={e=>{setQ(e.target.value);setFocused(true)}} placeholder={selected?'Search to change person...':consultation?'Search lead / client / phone...':'Search client / phone / area...'}/></div>
   {show&&<div className="picker-results">
     {consultation&&leadMatches.length>0&&<><div className="picker-group">Leads</div>{leadMatches.map(x=><button type="button" key={`lead-${x.id}`} onMouseDown={e=>e.preventDefault()} onClick={()=>choose('lead',x.id)}><span className="picker-result-type">Lead</span><div><strong>{leadLabel(x)}</strong><small>{[x.phone,x.area].filter(Boolean).join(' · ')||'Phone not captured'}</small></div></button>)}</>}
     {customerMatches.length>0&&<><div className="picker-group">Clients</div>{customerMatches.map(x=><button type="button" key={`customer-${x.id}`} onMouseDown={e=>e.preventDefault()} onClick={()=>choose('customer',x.id)}><span className="picker-result-type client">Client</span><div><strong>{customerLabel(x)}</strong><small>{[x.phone,x.area].filter(Boolean).join(' · ')||x.lifecycle_stage||'Signed client'}</small></div></button>)}</>}
     {!leadMatches.length&&!customerMatches.length&&<div className="picker-empty">No match. Try a name, WhatsApp name, phone or area.</div>}
   </div>}
   {!selected&&<small className="picker-help">Search by name, phone or area.</small>}
 </div>
}

function BookingDuration({value,onChange,start,date}){
 const presets=[30,45,60,90,120,180]
 const end=new Date(studioInstant(date,start).getTime()+Number(value)*60000)
 const showEnd=Number(value)>0&&Number.isFinite(end.getTime())
 const [custom,setCustom]=useState(()=>!presets.includes(Number(value)))
 return <div className="field">
  <label className="field-label" htmlFor="booking-duration">Duration</label>
  <select id="booking-duration" value={custom?'custom':value} onChange={e=>{
   const other=e.target.value==='custom'
   setCustom(other)
   if(!other)onChange(Number(e.target.value))
  }}>{presets.map(minutes=><option key={minutes} value={minutes}>{minutes} minutes</option>)}<option value="custom">Custom duration</option></select>
  {custom&&<input aria-label="Custom duration in minutes" type="number" inputMode="numeric" min="15" step="15" required value={value} onChange={e=>onChange(e.target.value)}/>}
  {showEnd&&<small>Ends at {timeOnly(end)}{studioDay(end)!==date?' · '+studioDay(end):''} MYT</small>}
 </div>
}

import InstallationDeal from '../components/InstallationDeal'

export default function Appointments({isAdmin,prefill,onStartService,onStartConsultation}){
 const[view,setView]=useState(()=>window.matchMedia(compactViewport).matches?'day':'month'),[cursor,setCursor]=useState(()=>studioDateCursor()),[rows,setRows]=useState([]),[customers,setCustomers]=useState([]),[leads,setLeads]=useState([]),[profiles,setProfiles]=useState([])
 const[open,setOpen]=useState(false),[form,setForm]=useState(appointmentBlank()),[editing,setEditing]=useState(null),[selectedMap,setSelectedMap]=useState(null),[error,setError]=useState(''),[assignee,setAssignee]=useState('all'),[notice,setNotice]=useState(''),[statusBusy,setStatusBusy]=useState(false)
 const [phone,setPhone]=useState(()=>window.matchMedia(compactViewport).matches)
 useEffect(()=>{
  const media=window.matchMedia(compactViewport)
  const resize=()=>setPhone(media.matches)
  media.addEventListener('change',resize)
  return ()=>media.removeEventListener('change',resize)
 },[])
 const request=useRef(0)
 const saveLock=useRef(false),errorBox=useRef(null)
 const [saving,setSaving]=useState(false)
 useEffect(()=>{if(error)errorBox.current?.focus()},[error])
 const queryView=['agenda','map'].includes(view)?'month':view
 const bookingRead=useRef(0)
 const refreshBookings=async()=>{
  const version=++bookingRead.current
  const [start,end]=rangeForView(queryView,cursor)
  const records=await listAppointments(start.toISOString(),end.toISOString())
  if(version===bookingRead.current)setRows(records)
 }
 const load=async()=>{
  const version=++request.current
  const [,clients,contacts,team]=await Promise.all([refreshBookings(),listCustomers(),listLeads(),listProfiles()])
  if(version!==request.current)return
  setCustomers(clients);setLeads(contacts);setProfiles(team)
 }
 useEffect(()=>{
  let active=true
  load().catch(e=>{if(active)setNotice(e.message)})
  const poll=()=>{
   if(!document.hidden)refreshBookings().catch(()=>{})
  }
  const timer=setInterval(poll,30000)
  window.addEventListener('focus',poll)
  document.addEventListener('visibilitychange',poll)
  return ()=>{
   active=false
   request.current++;bookingRead.current++
   clearInterval(timer)
   window.removeEventListener('focus',poll)
   document.removeEventListener('visibilitychange',poll)
  }
 },[cursor.getFullYear(),cursor.getMonth(),cursor.getDate(),queryView])
 useEffect(()=>{if(prefill?.kind==='new')openNew();else if(prefill?.record)openForPrefill(prefill)},[prefill?.kind,prefill?.record?.id,prefill?.service_type])
 const visibleRows=useMemo(()=>assignee==='all'?rows:rows.filter(x=>String(x.assigned_user_id||'')===assignee),[rows,assignee])
 const byDay=useMemo(()=>{const m={};visibleRows.forEach(x=>{const k=studioDay(x.scheduled_at);(m[k] ||= []).push(x)});Object.values(m).forEach(v=>v.sort((a,b)=>new Date(a.scheduled_at)-new Date(b.scheduled_at)));return m},[visibleRows])
 const rangeDays = queryView==='day' ? [cursor] : queryView==='week' ? weekDays(cursor) : monthCells(cursor)
 const firstDay=localDateKey(rangeDays[0]), lastDay=localDateKey(rangeDays[rangeDays.length-1])
 const reminders=leads.filter(lead=>!['lost','signed'].includes(lead.stage) && lead.follow_up_date>=firstDay && lead.follow_up_date<=lastDay).sort((a,b)=>a.follow_up_date.localeCompare(b.follow_up_date)||leadLabel(a).localeCompare(leadLabel(b)))
 const openNew=(date=studioDateCursor(),time='10:00')=>{const f=appointmentBlank(date);f.date=localDateKey(date);f.time=time;f.assigned_user_id=assignee==='all'?'':assignee;setForm(f);setEditing(null);setError('');setOpen(true)}
 function openForPrefill(p){const f=appointmentBlank();f.installation_deal_id=p.dealId||'';f.service_type=p.service_type||(p.kind==='lead'?'Studio Consultation':p.record?.lifecycle_stage==='signed'?'New System Installation':'Maintenance');f.duration_min=serviceDurations[f.service_type]||60;if(p.kind==='lead'){f.lead_id=p.record.id;f.customer_id='';if(f.service_type==='Free Home Consultation'){f.location_type='home';f.travel_buffer_before=30;f.travel_buffer_after=30}}else{f.customer_id=p.record.id;f.lead_id='';Object.assign(f,{address:p.record.address||'',place_name:p.record.place_name||'',google_place_id:p.record.google_place_id||'',lat:p.record.lat||null,lng:p.record.lng||null,google_maps_url:p.record.google_maps_url||''})}setForm(f);setEditing(null);setError('');setOpen(true)}
 const selectCustomer=id=>{const c=customers.find(x=>x.id===id);setForm({...form,installation_deal_id:'',customer_id:id,lead_id:'',address:c?.address||'',place_name:c?.place_name||'',google_place_id:c?.google_place_id||'',lat:c?.lat||null,lng:c?.lng||null,google_maps_url:c?.google_maps_url||''})}
 const selectConsultPerson=value=>{const[kind,id]=value.split(':');if(kind==='lead'){setForm({...form,lead_id:id,customer_id:'',address:'',place_name:'',google_place_id:'',lat:null,lng:null,google_maps_url:''})}else{const c=customers.find(x=>x.id===id);setForm({...form,installation_deal_id:'',customer_id:id,lead_id:'',address:c?.address||'',place_name:c?.place_name||'',google_place_id:c?.google_place_id||'',lat:c?.lat||null,lng:c?.lng||null,google_maps_url:c?.google_maps_url||''})}}
 const submit=async e=>{
  e.preventDefault()
  if(saveLock.current)return
  setError('')
  saveLock.current=true
  setSaving(true)
  try{
   if(!form.customer_id&&!form.lead_id)throw new Error(isConsultationType(form.service_type)?'Select a lead or client for this consultation.':'Select a client for this service.')
   const payload=formToAppointment(form)
   await saveAppointment(payload,editing)
   setOpen(false)
   setEditing(null)
   setNotice(editing?'Booking updated':'Booking created')
   if(assignee!=='all'&&assignee!==form.assigned_user_id)setAssignee(form.assigned_user_id||'all')
   if(form.date!==localDateKey(cursor))setCursor(studioDateCursor(payload.scheduled_at))
   else await load().catch(()=>setNotice('Booking saved. Refresh the calendar to see it.'))
  }catch(err){
   setError(err.code==='23P01'?'This time overlaps another booking. Choose another time.':err.message||'Could not save booking.')
  }finally{
   saveLock.current=false
   setSaving(false)
  }
 }
 const edit=x=>{setEditing(x.id);setForm(appointmentToForm(x));setError('');setOpen(true)}
 const move=async(a,date,time=null)=>{try{const newLocal=studioInstant(localDateKey(date),time||studioTime(a.scheduled_at));await saveAppointment({scheduled_at:newLocal.toISOString()},a.id);setNotice(`Moved to ${dateTime(newLocal)}`);setTimeout(()=>setNotice(''),2200);await load()}catch(e){alert(e.code==='23P01'?'The studio is already booked during this time. Choose another time.':e.message)}}
 const changeService=service=>{
  const home=service==='Free Home Consultation'
  const location=home?'home':isConsultationType(service)||form.service_type==='Free Home Consultation'?'studio':form.location_type
  setForm({...form,installation_deal_id:'',service_type:service,duration_min:serviceDurations[service]||60,
   lead_id:isConsultationType(service)?form.lead_id:'',location_type:location,
   travel_buffer_before:home?30:location==='studio'?0:form.travel_buffer_before,
   travel_buffer_after:home?30:location==='studio'?0:form.travel_buffer_after})
 }
 const changeLocation=location=>{
  if(isConsultationType(form.service_type)){
   setForm({...form,location_type:location,service_type:location==='home'?'Free Home Consultation':'Studio Consultation',
    travel_buffer_before:location==='home'?30:0,travel_buffer_after:location==='home'?30:0})
  }else setForm({...form,location_type:location,travel_buffer_before:0,travel_buffer_after:0})
 }
 const nav=dir=>{const d=new Date(cursor);if(view==='month'||view==='agenda'||view==='map'){d.setDate(1);d.setMonth(d.getMonth()+dir)}else if(view==='week')d.setDate(d.getDate()+7*dir);else d.setDate(d.getDate()+dir);setCursor(d)}
 const label=view==='month'||view==='agenda'||view==='map'?cursor.toLocaleDateString('en-MY',{month:'long',year:'numeric'}):view==='week'?`${weekDays(cursor)[0].toLocaleDateString('en-MY',{day:'numeric',month:'short'})} – ${weekDays(cursor)[6].toLocaleDateString('en-MY',{day:'numeric',month:'short',year:'numeric'})}`:cursor.toLocaleDateString('en-MY',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
 const home=visibleRows.filter(x=>x.location_type==='home'&&!['cancelled','no-show'].includes(x.status)&&new Date(x.scheduled_at)>new Date(Date.now()-86400000)).sort((a,b)=>new Date(a.scheduled_at)-new Date(b.scheduled_at))
 const currentRow=editing?rows.find(x=>x.id===editing):null
 const action=()=>{const a={...currentRow,...form,id:editing,scheduled_at:formToAppointment(form).scheduled_at,customers:currentRow?.customers,leads:currentRow?.leads};setOpen(false);isConsultationType(form.service_type)?onStartConsultation?.(a):onStartService?.(a)}
 const resetActive=async target=>{if(!editing)return;const label=target==='confirmed'?'return this job to Booked':'cancel this in-progress job';if(!confirm(`Are you sure you want to ${label}?`))return;setStatusBusy(true);setError('');try{await resetAppointmentWorkflow(editing,target);setOpen(false);setEditing(null);setNotice(target==='confirmed'?'Returned to booked':'Booking cancelled');setTimeout(()=>setNotice(''),2200);await load()}catch(e){setError(e.message||'Could not change status.')}finally{setStatusBusy(false)}}

 const removeBooking=async()=>{if(!editing)return;if(['in_progress','completed'].includes(form.status)){setError('Started or completed bookings cannot be deleted here. Delete the test client/history instead.');return}if(!confirm('Delete this booking? This is intended for test or incorrect bookings.'))return;try{await deleteAppointment(editing);setOpen(false);setEditing(null);setNotice('Booking deleted');setTimeout(()=>setNotice(''),2200);await load()}catch(e){setError(e.message)}}
 return <div className="page calendar-page">
  <div className="page-head"><div><h1>Calendar</h1></div><button className="btn btn-primary" onClick={()=>openNew(cursor,'10:00')}><Plus size={18}/>New booking</button></div>
  <VisitInbox profiles={profiles} onConfirmed={async(date,staff)=>{
   const day=studioDateCursor(date)
   setView('day')
   if(assignee!=='all')setAssignee(staff)
   setCursor(day)
   setNotice('Member visit confirmed')
   if(view==='day'&&localDateKey(day)===localDateKey(cursor))await refreshBookings().catch(()=>setNotice('Member visit confirmed. Refresh the calendar to see it.'))
  }}/>
  {notice&&<div className="toast-inline">{notice}</div>}
  <div className="calendar-commandbar"><Tabs value={view} onChange={setView} items={[{value:'month',label:'Month'},{value:'week',label:'Week'},{value:'day',label:'Day'},{value:'agenda',label:'Agenda'},{value:'map',label:'Map'}]}/><div className="calendar-nav"><button className="icon-btn" aria-label="Previous period" onClick={()=>nav(-1)}><ChevronLeft size={19}/></button><button className="btn btn-ghost btn-sm" onClick={()=>setCursor(studioDateCursor())}>Today</button><strong>{label}</strong><button className="icon-btn" aria-label="Next period" onClick={()=>nav(1)}><ChevronRight size={19}/></button></div><div className="calendar-filters"><input aria-label="Jump to date" className="date-jump" type="date" value={localDateKey(cursor)} onChange={e=>e.target.value&&setCursor(new Date(`${e.target.value}T12:00:00`))}/><select aria-label="Team filter" value={assignee} onChange={e=>setAssignee(e.target.value)}><option value="all">All team</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}</select></div></div>
  {view!=='map' && reminders.length>0 && <details className="panel calendar-followups" key={firstDay+'-'+lastDay}>
   <summary>Lead follow-ups <span>{reminders.length}</span></summary>
   <ul>{reminders.map(lead=><li key={lead.id}><time dateTime={lead.follow_up_date}>
    {new Date(lead.follow_up_date+'T12:00:00+08:00').toLocaleDateString('en-MY',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric'})}
   </time><span>{leadLabel(lead)}</span></li>)}</ul>
  </details>}
  {view==='month'&&<MonthView cursor={cursor} rowsByDay={byDay} onNew={openNew} onEdit={edit} onMove={move} phone={phone}/>}
  {phone&&view==='day'&&<div className="phone-week">
   {weekDays(cursor).map(date=><button key={localDateKey(date)} aria-label={date.toDateString()} aria-pressed={localDateKey(date)===localDateKey(cursor)} onClick={()=>setCursor(date)}>
    <small>{date.toLocaleDateString('en-MY',{weekday:'short'})}</small><strong>{date.getDate()}</strong>
   </button>)}
  </div>}
  {['week','day'].includes(view)&&(phone
    ? <Agenda rowsByDay={Object.fromEntries(rangeDays.map(localDateKey).filter(key=>byDay[key]?.length).map(key=>[key,byDay[key]]))} onEdit={edit}/>
    : <TimeGrid days={rangeDays} rowsByDay={byDay} onNew={openNew} onEdit={edit} onMove={move}/>)}
  {view==='agenda'&&<Agenda rowsByDay={Object.fromEntries(Object.entries(byDay).filter(([key])=>key.startsWith(localDateKey(cursor).slice(0,7))))} onEdit={edit}/>}
  {view==='map'&&<MapView home={home} selected={selectedMap} setSelected={setSelectedMap}/>}
  <Drawer open={open} onClose={()=>{if(!saveLock.current)setOpen(false)}} title={editing?'Booking details':'New booking'} eyebrow=""><form className="form-grid booking-form" onSubmit={submit}>
   {error&&<div ref={errorBox} tabIndex={-1} role="alert" className="notice danger span-2">{error}</div>}
   <Field label="Booking type"><select value={form.service_type} onChange={e=>changeService(e.target.value)}>{serviceTypes.map(x=><option key={x}>{x}</option>)}</select></Field>
   {isConsultationType(form.service_type)?<Field label="Lead / existing client"><BookingPersonPicker consultation leadId={form.lead_id} customerId={form.customer_id} leads={leads} customers={customers} onSelectLead={id=>id?selectConsultPerson(`lead:${id}`):setForm({...form,lead_id:''})} onSelectCustomer={id=>id?selectConsultPerson(`customer:${id}`):setForm({...form,customer_id:''})}/></Field>:<Field label="Signed client"><BookingPersonPicker consultation={false} leadId="" customerId={form.customer_id} leads={leads} customers={customers} onSelectLead={()=>{}} onSelectCustomer={id=>id?selectCustomer(id):setForm({...form,customer_id:'',address:'',place_name:'',google_place_id:'',lat:null,lng:null,google_maps_url:''})}/></Field>}
   {form.service_type==='New System Installation'&&form.customer_id&&<InstallationDeal key={form.customer_id} customerId={form.customer_id} value={form.installation_deal_id} onChange={id=>setForm({...form,installation_deal_id:id})}/>}
   <div className="booking-schedule-pair"><Field label="Date"><input required type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></Field><Field label="Start time (MYT)"><input required type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></Field></div>
   <BookingDuration date={form.date} start={form.time} key={form.service_type} value={form.duration_min} onChange={duration_min=>setForm({...form,duration_min})}/><Field label="Assigned to"><select value={form.assigned_user_id} onChange={e=>setForm({...form,assigned_user_id:e.target.value})}><option value="">Unassigned</option>{profiles.map(p=><option value={p.id} key={p.id}>{p.full_name}</option>)}</select></Field>
   <div className={editing?'booking-status-edit':'booking-schedule-pair'}><Field label="Status">{form.status==='in_progress'?<div className="status-workflow-card"><div><Badge tone="warn">in progress</Badge><span>The {isConsultationType(form.service_type)?'consultation':'service'} has started. You can continue it, return it to Booked if started by mistake, or cancel it.</span></div><div className="status-workflow-actions"><button type="button" className="btn btn-ghost btn-sm" disabled={statusBusy} onClick={()=>resetActive('confirmed')}><RotateCcw size={14}/>Return to booked</button><button type="button" className="btn btn-danger-ghost btn-sm" disabled={statusBusy} onClick={()=>resetActive('cancelled')}><Ban size={14}/>Cancel</button></div></div>:form.status==='completed'?<div className="status-readonly"><Badge tone="success">completed</Badge><span>Completed work is locked because it may already have sales, stock or payment records.</span></div>:<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{['tentative','confirmed','cancelled','no-show'].map(x=><option key={x}>{x.replace('_',' ')}</option>)}</select>}</Field><Field label="Location"><select value={form.location_type} onChange={e=>changeLocation(e.target.value)}><option value="studio">Studio</option><option value="home">Home visit</option></select></Field></div>
   {form.location_type==='home'&&<><Field label="Travel buffer"><div className="dual-input"><input title="Before" type="number" min="0" step="15" value={form.travel_buffer_before} onChange={e=>setForm({...form,travel_buffer_before:e.target.value})}/><input title="After" type="number" min="0" step="15" value={form.travel_buffer_after} onChange={e=>setForm({...form,travel_buffer_after:e.target.value})}/></div></Field><div className="span-2"><PlaceAutocomplete value={{place_name:form.place_name,formatted_address:form.address,google_place_id:form.google_place_id,lat:form.lat,lng:form.lng,google_maps_url:form.google_maps_url}} onChange={p=>setForm({...form,address:p.formatted_address,place_name:p.place_name,google_place_id:p.google_place_id,lat:p.lat,lng:p.lng,google_maps_url:p.google_maps_url})}/></div><Field label="Address"><textarea value={form.address||''} onChange={e=>setForm({...form,address:e.target.value})}/></Field></>}
   <Field label="Notes"><textarea value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
   <div className="form-actions booking-actions">{isAdmin&&editing&&!['in_progress','completed'].includes(form.status)&&<button type="button" className="btn btn-danger-ghost" onClick={removeBooking}><Trash2 size={16}/>Delete</button>}{editing&&['tentative','confirmed','in_progress'].includes(form.status)&&<button type="button" className="btn btn-service" onClick={action}><Play size={16}/>{form.status==='in_progress'?'Continue ': 'Start '}{isConsultationType(form.service_type)?'consultation':'service'}</button>}<span className="grow"/><button type="button" disabled={saving} className="btn btn-ghost" onClick={()=>setOpen(false)}>Cancel</button><button disabled={saving} className="btn btn-primary">{saving?'Saving…':'Save booking'}</button></div>
  </form></Drawer>
 </div>
}

function MonthView({cursor,rowsByDay,onNew,onEdit,onMove,phone}){const [day,setDay]=useState(null);const cells=monthCells(cursor);return <><section className="panel calendar-panel month-calendar"><div className="week-head">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=><span key={x}>{x}</span>)}</div><div className="month-grid">{cells.map((d,i)=>{const key=localDateKey(d),items=rowsByDay[key]||[],outside=d.getMonth()!==cursor.getMonth(),today=key===studioDay();return <div className={`day-cell ${outside?'outside':''} ${today?'today':''}`} key={i} onDoubleClick={phone?undefined:()=>onNew(d,'10:00')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/appointment-id');const a=Object.values(rowsByDay).flat().find(x=>x.id===id);if(a)onMove(a,d)}}><button className="day-add" aria-label={d.toDateString()+', '+(phone&&!items.length?'New booking':items.length+(items.length===1?' booking':' bookings'))} onClick={()=>phone&&items.length?setDay(key):onNew(d,'10:00')}><span className="day-num">{d.getDate()}</span>{phone?(items.length>0&&<span className="month-count">{items.length}</span>):<Plus size={14}/>}</button>{!phone&&<div className="day-events">{items.slice(0,4).map(a=><button draggable onDragStart={e=>{e.stopPropagation();e.dataTransfer.setData('text/appointment-id',a.id)}} className={`month-event status-${a.status} ${isConsultationType(a.service_type)?'consultation-event':''}`} key={a.id} onClick={e=>{e.stopPropagation();onEdit(a)}}><GripVertical size={11}/><span>{timeOnly(a.scheduled_at)}</span><strong>{personLabel(a)}</strong></button>)}{items.length>4&&<button type="button" className="btn btn-ghost btn-sm" onClick={()=>setDay(key)}>+{items.length-4} more</button>}</div>}</div>})}</div></section><Modal open={Boolean(day)} title={day ? `Bookings · ${day}` : "Bookings"} onClose={()=>setDay(null)}>{phone&&day&&<button className="btn btn-primary" onClick={()=>{onNew(new Date(day+'T12:00:00'),'10:00');setDay(null)}}><Plus size={16}/>New booking</button>}{day && <Agenda rowsByDay={{[day]:rowsByDay[day]||[]}} onEdit={booking=>{setDay(null);onEdit(booking)}}/>}</Modal></>}
function TimeGrid({days,rowsByDay,onNew,onEdit,onMove}){const visible=days.flatMap(d=>rowsByDay[localDateKey(d)]||[])
 const start=visible.reduce((hour,a)=>Math.min(hour,Math.floor(slotIndex(a.scheduled_at,0)/2)),SLOT_START)
 const end=Math.min(24,visible.reduce((hour,a)=>Math.max(hour,Math.ceil((slotIndex(a.scheduled_at,0)+eventHeight(a.duration_min))/2)),SLOT_END))
 const slots=slotTimes(start,end)
 return <section className="panel timegrid-panel"><div className={`timegrid ${days.length===1?'day-mode':'week-mode'}`}><div className="timegrid-head"><div/>{days.map(d=><div key={localDateKey(d)} className={localDateKey(d)===studioDay()?'today':''}><span>{d.toLocaleDateString('en-MY',{weekday:'short'})}</span><strong>{d.getDate()}</strong></div>)}</div><div className="timegrid-scroll"><div className="timegrid-body" style={{'--day-count':days.length}}><div className="time-axis">{slots.map((t,i)=><div key={t} style={{height:SLOT_HEIGHT}}>{i%2===0?t:''}</div>)}</div>{days.map(d=>{const key=localDateKey(d),items=dayColumns(rowsByDay[key]||[]);return <div className="time-day" key={key} style={{height:slots.length*SLOT_HEIGHT}}>{slots.map((t,i)=><button key={t} className="time-slot" style={{top:i*SLOT_HEIGHT,height:SLOT_HEIGHT}} onClick={()=>onNew(d,t)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/appointment-id');const a=Object.values(rowsByDay).flat().find(x=>x.id===id);if(a)onMove(a,d,t)}}/>)}{items.map(({item:a,column,columns})=>{const top=slotIndex(a.scheduled_at,start)*SLOT_HEIGHT,height=Math.max(10,Math.min(eventHeight(a.duration_min)*SLOT_HEIGHT,slots.length*SLOT_HEIGHT-top)-2);return <button draggable key={a.id} className={`time-event status-${a.status} ${isConsultationType(a.service_type)?'consultation-event':''}`} title={timeOnly(a.scheduled_at)+' · '+personLabel(a)+' · '+a.service_type} style={{top,height,left:`calc(${100*column/columns}% + 2px)`,width:`calc(${100/columns}% - 4px)`,right:'auto'}} onDragStart={e=>e.dataTransfer.setData('text/appointment-id',a.id)} onClick={()=>onEdit(a)}><span>{timeOnly(a.scheduled_at)}</span><strong>{personLabel(a)}</strong><small>{a.service_type}</small></button>})}</div>})}</div></div></div></section>}
function Agenda({rowsByDay,onEdit}){const entries=Object.entries(rowsByDay).sort(([a],[b])=>a.localeCompare(b));return <section className="panel">{entries.length?<div className="agenda-list">{entries.map(([day,arr])=><div className="agenda-day" key={day}><div className="agenda-date"><strong>{new Date(day+'T12:00:00').toLocaleDateString('en-MY',{weekday:'short',day:'2-digit'})}</strong><span>{new Date(day+'T12:00:00').toLocaleDateString('en-MY',{month:'short'})}</span></div><div className="agenda-items">{arr.map(a=><button key={a.id} onClick={()=>onEdit(a)}><span className="agenda-time">{timeOnly(a.scheduled_at)}</span><div className="grow"><strong>{personLabel(a)}</strong><span>{a.service_type}{a.duration_min?' · '+a.duration_min+' min':''} · {a.profiles?.full_name||'Unassigned'} · {a.location_type==='home'?'Home':'Studio'}</span></div><Badge tone={statusTone(a.status)}>{a.status.replace('_',' ')}</Badge></button>)}</div></div>)}</div>:<Empty title="No appointments in this period"/>}</section>}
function MapView({home,selected,setSelected}){const a=home.find(item=>item.id===selected?.id)||home[0];return <div className="map-layout"><section className="panel home-visit-list"><div className="section-head"><div><span className="eyebrow">HOME VISITS</span><h2>Upcoming locations</h2></div></div>{home.length?home.map(x=><button className={a?.id===x.id?'active':''} key={x.id} onClick={()=>setSelected(x)}><MapPin size={18}/><div className="grow"><strong>{personLabel(x)}</strong><span>{dateTime(x.scheduled_at)} · {x.place_name||x.address||'No address'}</span></div><ChevronRight size={17}/></button>):<Empty title="No home visits"/>}</section><section className="panel map-card">{a?(()=>{const q=a.lat&&a.lng?`${a.lat},${a.lng}`:a.address;return <><div className="map-frame"><iframe title="map" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${encodeURIComponent(q||'Johor Bahru')}&z=15&output=embed`}/></div><div className="map-info"><div><strong>{personLabel(a)}</strong><span>{a.place_name||a.address}</span></div><div className="inline-actions"><a className="btn btn-ghost btn-sm" target="_blank" rel="noreferrer" href={mapsUrl(a)}>Google Maps</a><a className="btn btn-primary btn-sm" target="_blank" rel="noreferrer" href={wazeUrl(a)}>Waze</a></div></div></>})():<Empty title="Choose a home visit"/>}</section></div>}
