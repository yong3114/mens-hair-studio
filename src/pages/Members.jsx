import {BrandLogo} from '../components/BrandLogo'
import {Appearance} from '../components/Appearance'
import MemberPhotos from './MemberPhotos'
import {MemberProfile} from './MemberProfile'
import {MemberLogin} from './MemberLogin'
export {MemberAccess} from './MemberLogin'
import React,{useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from '../lib/supabase'
import {Image as PhotoIcon, CalendarDays, Wallet, Home, CreditCard, WalletCards, ChevronRight, UserRound} from 'lucide-react'
import './Members.css'
import {RequestVisit} from './VisitRequests'
import {Badge, Empty} from '../components/UI'
import {money,shortDate} from '../lib/utils'

async function call(name,args){
 const {data,error}=await supabase.rpc(name,args)
 if(error)throw error
 return data
}
const displayTime=value=>new Date(value).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'})
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kuala_Lumpur'}).format(new Date())
const storageKey='studio-member-access'
export default function Members({previewId,onExit,onRecords}){
 const [ticket,setTicket]=useState(()=>previewId?'':new URLSearchParams(window.location.hash.slice(1)).get('setup')||'')
 const [key,setKey]=useState(()=>previewId||ticket?'':sessionStorage.getItem(storageKey)||''),[data,setData]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const readPage=()=>['booking','photos','wallet'].includes(window.history.state?.memberTab)?window.history.state.memberTab:'home'
 const [careDate,setCareDate]=useState('')
 const [page,setPage]=useState(()=>previewId?'home':readPage())
 useEffect(()=>{
  if(previewId)return
  const back=()=>{setCareDate('');setPage(readPage());setMessage('');setError('')}
  window.addEventListener('popstate',back)
  return ()=>window.removeEventListener('popstate',back)
 },[previewId])
 const lock=useRef(false),request=useRef(null),readVersion=useRef(0)
 const [syncError,setSyncError]=useState('')
 const refresh=useCallback(async()=>{
  if(!key&&!previewId)return
  const version=++readVersion.current
  try{
   const next=previewId?await call('member_preview',{p_customer:previewId}):await call('member_home',{p_key:key})
   if(version===readVersion.current){setData(next);setSyncError('')}
  }catch(err){
   if(version!==readVersion.current)return
   if(!previewId&&err.message.includes('Invalid member')){
    sessionStorage.removeItem(storageKey);setKey('');setData(null);setError('Your session has ended. Please sign in again.');setSyncError('')
   }else setSyncError('Could not update your account. Check your connection and retry.')
  }
 },[key,previewId])
 useEffect(()=>{
  if(!key&&!previewId)return
  const poll=()=>{if(!document.hidden&&!lock.current)refresh()}
  document.addEventListener('visibilitychange',poll)
  refresh();window.addEventListener('focus',poll);const timer=setInterval(poll,30000)
  return()=>{++readVersion.current;window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',poll);clearInterval(timer)}
 },[key,previewId,refresh])
 function navigate(next,preferredDate=''){
  setCareDate(preferredDate)
  if(!previewId&&next!==page)window.history.pushState({...window.history.state,memberTab:next},'')
  setPage(next);setMessage('');setError('');window.scrollTo(0,0)}
 async function act(id){
  if(previewId||syncError||lock.current)return
  const item=data.offers.find(entry=>entry.id===id)
  if(!item||!window.confirm(`Redeem ${item.cost} points for ${item.title}?`))return
  ++readVersion.current
  lock.current=true;setBusy(true);setMessage('');setError('')
  try{
   if(request.current?.id!==id)request.current={id,token:crypto.randomUUID()}
   await call('member_redeem',{p_key:key,p_offer:id,p_request:request.current.token});request.current=null
   setMessage('Voucher added to your account.')
  }catch(e){setError(e.message)}finally{try{await refresh()}catch(e){setError(e.message)}lock.current=false;setBusy(false)}
 }
 if((previewId||key)&&!data)return <div className="portal-main">{previewId&&<button className="btn btn-ghost" onClick={onExit}>Back to client</button>}<p role="status">{syncError||"Loading member view…"}</p>{syncError&&<button className="btn btn-ghost" onClick={refresh}>Retry</button>}</div>
 if((!previewId&&!key)||!data)return <MemberLogin initialNotice={error} ticket={ticket} onExitSetup={()=>{sessionStorage.removeItem(storageKey);setTicket('')}} onComplete={(k,result)=>{window.history.replaceState({...window.history.state,memberTab:'home'},'');setPage('home');sessionStorage.setItem(storageKey,k);setError('');setData(result);setKey(k)}}/>
 const c=data.profile||{},upcoming=data.visits[0],systems=data.systems,pending=data.requests||[]
 const hasVisit=Boolean(upcoming||pending.length)
 return <div className="portal-shell member-layout"><header className="portal-preview-bar"><strong className="maybi-member-heading"><BrandLogo compact/>{previewId?'Customer view · Read only':'Member account'}</strong>{previewId?<div><button className="btn btn-ghost" onClick={onRecords}>Client records</button> <button className="btn btn-ghost" onClick={onExit}>Back to client</button></div>:<button className="btn btn-ghost" onClick={async()=>{try{await call('member_end_session',{p_key:key})}catch{setError('Unable to sign out. Check your connection and retry.');return}sessionStorage.removeItem(storageKey);setKey('');setData(null);setPage('home');setMessage('');setError('')}}>Sign out</button>}</header><main className="portal-main">{syncError&&<div role="alert" className="notice"><span>{syncError}</span> <button className="btn btn-ghost" onClick={refresh}>Retry</button></div>}
 {page==='home'&&<><section className="portal-hero"><span className="portal-kicker">MAYBI MEN’S HAIR SYSTEM</span><h1>Hi, {data.name}</h1></section>
       {upcoming?<section className="portal-next-card"><div className="portal-card-icon"><CalendarDays size={22}/></div><div className="grow"><span className="portal-label">NEXT APPOINTMENT</span><h2>{upcoming.service}</h2><p>{displayTime(upcoming.starts)} MYT</p></div><Badge tone={upcoming.status==='confirmed'?'success':'neutral'}>{upcoming.status.replace('_',' ')}</Badge></section>:pending.length?<button className="portal-next-card pending-visit" onClick={()=>navigate('booking')}><CalendarDays size={22}/><span><strong>Awaiting studio confirmation</strong><small>{pending[0].service} · {displayTime(pending[0].preferred)} MYT</small></span><ChevronRight size={18}/></button>:<section className="portal-empty-card"><CalendarDays size={22}/><div><strong>No upcoming appointment</strong><span>Your next booking will appear here.</span></div></section>}
       <section className="portal-section member-care"><h2>My care card</h2>
        {data.last_service||data.care ? <><p><strong>{data.care?.service||'Last service'}</strong>{data.last_service && ' · '+shortDate(data.last_service)}</p>
         {data.care?.note&&<div className="member-care-note"><strong>Aftercare from your stylist</strong><p>{data.care.note}</p></div>}
         {data.due&&<p><strong>{data.due<today()?'Service overdue':data.due===today()?'Service due today':'Next recommended service'}</strong> · {shortDate(data.due+'T12:00:00+08:00')}</p>}
        </>:<p>Your care details will appear after your first completed service.</p>}
        <button className="btn btn-ghost" onClick={()=>navigate('booking',!hasVisit&&data.due>=today()?data.due:'')}>{hasVisit?'View my visits':data.last_service?'Request maintenance':'Request a visit'} <ChevronRight size={16}/></button>
       </section>
       <div className="portal-summary-grid home-balances"><article><WalletCards size={19}/><span>Account credit</span><strong>{money(data.credit)}</strong></article><article><CreditCard size={19}/><span>Pending payments</span><strong>{money(data.outstanding)}</strong></article><article className="points-card"><button onClick={()=>navigate("wallet")} aria-label={`View wallet, ${data.points} points`}><Wallet size={19}/><span>Reward points</span><strong>{data.points}</strong><ChevronRight size={16}/></button></article></div>
       <section className="portal-section"><div className="portal-section-head"><div><span className="portal-label">MY HAIR SYSTEM</span><h2>Current system</h2></div></div>{systems.length?systems.map(currentSystem=><div className="portal-system" key={currentSystem.code}><div><Badge tone={'success'}>Installed</Badge><h3>{currentSystem.code}</h3></div><div className="portal-specs"><span>Base<strong>{currentSystem.base||'—'}</strong></span><span>Colour<strong>{currentSystem.colour||'—'}</strong></span><span>Size<strong>{currentSystem.size||'—'}</strong></span><span>Density<strong>{currentSystem.density||'—'}</strong></span></div><p>{currentSystem.days===0?"Installed today":currentSystem.days!=null?`${currentSystem.days} ${currentSystem.days===1?"day":"days"} of wear`:"Installation date pending"}</p></div>):<Empty title="No hair system yet" text="Your installed hair system details will appear here."/>}</section>
       <section className="portal-section"><div className="portal-section-head"><div><span className="portal-label">PROFILE</span><h2>Your details</h2></div><UserRound size={20}/></div><div className="portal-profile"><div><span>Phone</span><strong>{c.phone||'—'}</strong></div><div><span>Email</span><strong>{c.email||'—'}</strong></div><div><span>Area</span><strong>{c.area||'—'}</strong></div>{c.address&&<div className="wide"><span>Saved address</span><strong>{c.address}</strong></div>}</div><MemberProfile data={data} memberKey={previewId?'':key} refresh={refresh} disabled={!!syncError||busy}/></section>
     </>}
 {page==='wallet'&&<><h1 className="member-title">My account</h1>{!previewId&&<section className="portal-section appearance-section"><Appearance/></section>}<div className="portal-summary-grid">{[['Account credit',money(data.credit)],['Deal balance',money(data.deal_balance)],['Outstanding payments',money(data.outstanding)],['Reward points',data.points]].map(([label,value])=><article key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
</>}
 {message&&<p className="notice" role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 {page==='photos'&&<MemberPhotos key={previewId||key} memberKey={key} preview={previewId}/>}
 {page==='booking'&&<section className="portal-section"><h1 className="member-title">My visits</h1>{data.visits.length?data.visits.map((v,i)=><article className="member-visit-row" key={v.id||i}><div><strong>{v.service}</strong><time dateTime={v.starts}>{displayTime(v.starts)} MYT</time></div><Badge tone={v.status==='confirmed'?'success':'neutral'}>{v.status.replaceAll('_',' ')}</Badge></article>):!pending.length&&<p>No upcoming appointment.</p>}</section>}
 {page==='booking'&&<RequestVisit preferredDate={careDate} data={data} memberKey={previewId?'':key} disabled={!!previewId||!!syncError||busy} refresh={refresh}/>}
 {page==='wallet'&&<><section className="portal-section"><h2>Redeem rewards</h2><p>Earn 1 point for every RM1 paid after refunds.</p>{data.offers.length?data.offers.map(o=><p key={o.id}><button className="btn btn-ghost" disabled={busy||!!syncError||!!previewId||data.points<o.cost} onClick={()=>act(o.id)}>{o.title} · {o.cost} points</button>{data.points<o.cost&&<small className="member-needed">{o.cost-data.points} more points needed</small>}</p>):<p>No vouchers on offer yet.</p>}</section>
 <section className="portal-section"><h2>My vouchers</h2>{data.vouchers.length?data.vouchers.map(v=><p key={v.id}><strong>{v.title}</strong> · {v.used?'Used':'Available'}{!v.used&&<small style={{display:'block',overflowWrap:'anywhere'}}>{v.id}</small>}</p>):<p>No vouchers redeemed yet.</p>}</section></>}</main><nav className="portal-bottom-nav" aria-label="Member menu">{[['home','Home',Home],['booking','Visits',CalendarDays],['photos','Photos',PhotoIcon],['wallet','Account',Wallet]].map(([id,label,Icon])=><button key={id} aria-current={page===id?"page":undefined} className={page===id?'active':''} onClick={()=>navigate(id)}><Icon size={20}/><span>{label}</span></button>)}</nav></div>
}
export function MemberSettings({isAdmin}){
 const [data,setData]=useState({offers:[],slots:[]}),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 async function manage(action,payload){
  setBusy(true);setError('')
  try{setData(await call('member_manage',{p_action:action,p_data:payload}))}catch(e){setError(e.message)}finally{setBusy(false)}
 }
 useEffect(()=>{manage('list',{})},[])
 function submit(action){return e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));if(values.starts)values.starts+=':00+08:00';manage(action,values)}}
 return <section className="panel"><h2>Member rewards</h2>{error&&<p role="alert">{error}</p>}
 {isAdmin&&<form className="form-grid" onSubmit={submit('offer')}><label className="field">Voucher name<input name="title" required maxLength="100" placeholder="e.g. RM10 maintenance voucher"/></label><label className="field">Points required<input required name="cost" min="1" type="number"/></label><button disabled={busy} className="btn btn-primary">Publish voucher</button></form>}
 {data.offers.map(o=><p key={o.id}>{o.title} · {o.cost} points {isAdmin&&<button disabled={busy} onClick={()=>manage('close_offer',{id:o.id})}>Withdraw</button>}</p>)}
 <form className="form-grid" onSubmit={submit('use')}><label className="field">Customer voucher code<input name="id" required/></label><button disabled={busy} className="btn btn-ghost">Mark voucher used</button></form></section>
}
