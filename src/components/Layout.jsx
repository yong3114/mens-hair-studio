import {compactViewport} from '../lib/viewport'
import {BrandLogo} from './BrandLogo'
import './Navigation.css'
import {useDialogEffects} from './UI'
import React,{useCallback,useEffect,useId,useRef,useState} from 'react'
import { Home, Users, UserRound, CalendarDays, Scissors, Boxes, WalletCards, Image, History, Settings, LogOut, Menu, X, HandCoins, Bell, CheckCheck } from 'lucide-react'
import { listNotifications, markAllNotificationsRead, markNotificationRead, clearNotifications } from '../lib/api'
import { dateTime } from '../lib/utils'

const nav=[
  ['dashboard','Dashboard',Home],['leads','Leads',Users],['sales','Consultations & Deals',HandCoins],['customers','Clients',UserRound],['appointments','Calendar',CalendarDays],['services','Service',Scissors],['inventory','Inventory',Boxes],['payments','Payments',WalletCards],['media','Before / After',Image],['activity','Activity',History],['settings','Settings',Settings]
]
const mobileMain=['dashboard','leads','appointments','customers']

function NotificationBell({rows,refresh,profile,onOpenCalendar}){
 const [open,setOpen]=useState(false),[error,setError]=useState('')
 const wrapper=useRef(null),toggle=useRef(null),panelId=useId()
 const unread=rows.filter(n=>!n.read_at).length
 useEffect(()=>{
   if(!open)return
   const outside=e=>{if(!wrapper.current?.contains(e.target))setOpen(false)}
   const escape=e=>{
     if(e.key==='Escape'){setOpen(false);toggle.current?.focus()}
   }
   const breakpoint=matchMedia(compactViewport)
   const close=()=>setOpen(false)
   document.addEventListener('pointerdown',outside)
   document.addEventListener('focusin',outside)
   document.addEventListener('keydown',escape)
   breakpoint.addEventListener('change',close)
   return ()=>{
     document.removeEventListener('pointerdown',outside)
     document.removeEventListener('focusin',outside)
     document.removeEventListener('keydown',escape)
     breakpoint.removeEventListener('change',close)
   }
 },[open])
 async function update(action){
   try{setError('');await action();await refresh()}
   catch{setError('Could not update notifications. Please try again.')}
 }
 async function openItem(n){
   if(!n.read_at)await update(()=>markNotificationRead(n.id))
   setOpen(false)
   if(n.appointment_id)onOpenCalendar?.()
 }
 return <div className="notification-wrap" ref={wrapper}>
   <button ref={toggle} className="icon-btn notification-btn" aria-label="Notifications" aria-expanded={open} aria-controls={open?panelId:undefined}
     onClick={()=>{setError('');setOpen(!open)}}><Bell size={19}/>{unread>0&&<span className="notification-count">{unread>9?'9+':unread}</span>}</button>
   {open&&<section id={panelId} aria-label="Notifications" className="notification-popover">
     <div className="notification-head"><div><span className="eyebrow">NOTIFICATIONS</span><strong>{unread} unread</strong></div>
       {unread>0&&<button className="text-btn" onClick={()=>update(()=>markAllNotificationsRead(profile.id))}><CheckCheck size={14}/>Read all</button>}
       <button className="icon-btn" aria-label="Close notifications" onClick={()=>{setOpen(false);toggle.current?.focus()}}><X size={18}/></button>
     </div>
     <div className="notification-list">{rows.length?rows.slice(0,12).map(n=><button key={n.id} className={!n.read_at?'unread':''} onClick={()=>openItem(n)}>
       <span className="notification-dot"/><div><strong>{n.title}</strong><p>{n.body}</p><small>{dateTime(n.created_at)}</small></div>
     </button>):<div className="notification-empty">No notifications yet.</div>}</div>
     {error&&<p role="alert">{error}</p>}
     {!!rows.length&&<div className="notification-foot"><button className="text-btn danger-text" onClick={()=>{
       if(confirm('Clear all notifications for this account?'))update(()=>clearNotifications(profile.id))
     }}>Clear notifications</button></div>}
   </section>}
 </div>
}

export default function Layout({page,setPage,profile,onLogout,children}){
 const [more,setMore]=useState(false),[rows,setRows]=useState([])
 const moreSheet=useRef(null),readVersion=useRef(0)
 useDialogEffects(more,()=>setMore(false),moreSheet)
 const refresh=useCallback(async()=>{
   if(!profile?.id)return
   const version=++readVersion.current
   const records=await listNotifications(profile.id)
   if(version===readVersion.current)setRows(records)
 },[profile?.id])
 useEffect(()=>{
   setRows([])
   const poll=()=>refresh().catch(()=>{})
   poll()
   const timer=setInterval(poll,30000)
   return ()=>{++readVersion.current;clearInterval(timer)}
 },[refresh])
 useEffect(()=>{
   if(!more)return
   const breakpoint=matchMedia(compactViewport)
   const resize=e=>{if(!e.matches)setMore(false)}
   breakpoint.addEventListener('change',resize)
   return ()=>breakpoint.removeEventListener('change',resize)
 },[more])
 const pick=id=>{setMore(false);setPage(id)}
 return <div className="app-shell">
   <aside className="sidebar">
     <div className="brand"><BrandLogo compact decorative/><div><strong>MAYBI</strong><span>Men’s Hair System</span></div></div>
     <nav>{nav.map(([id,label,Icon])=><button key={id} aria-current={page===id?'page':undefined} className={page===id?'active':''} onClick={()=>pick(id)}><Icon size={19}/><span>{label}</span></button>)}</nav>
     <div className="sidebar-foot"><div className="user-chip"><div className="avatar">{profile?.full_name?.[0]||'A'}</div><div><strong>{profile?.full_name||'Studio staff'}</strong><span>{profile?.role==='admin'?'Administrator':profile?.role==='staff'?'Staff':'Role unavailable'}</span></div></div><NotificationBell rows={rows} refresh={refresh} profile={profile} onOpenCalendar={()=>pick('appointments')}/><button className="icon-btn" title="Sign out" onClick={onLogout}><LogOut size={18}/></button></div>
   </aside>
   <main className="main"><header className="mobile-top"><div className="brand mini"><BrandLogo compact decorative/><div><strong>MAYBI</strong><span>{nav.find(x=>x[0]===page)?.[1]||'Men’s Hair System'}</span></div></div><div className="mobile-head-actions"><NotificationBell rows={rows} refresh={refresh} profile={profile} onOpenCalendar={()=>pick('appointments')}/><div className="avatar">{profile?.full_name?.[0]||'A'}</div></div></header><div className="page-stage" key={page}>{children}</div></main>
   <nav className="bottom-nav">{mobileMain.map(id=>{const [,label,Icon]=nav.find(x=>x[0]===id);return <button key={id} aria-current={page===id?'page':undefined} className={page===id?'active':''} onClick={()=>pick(id)}><Icon size={21}/><span>{label}</span></button>})}<button className={!mobileMain.includes(page)?'active':''} aria-label="More pages" aria-expanded={more} onClick={()=>setMore(true)}><Menu size={21}/><span>More</span></button></nav>
   {more&&<div className="mobile-more-backdrop" onClick={e=>e.target===e.currentTarget&&setMore(false)}><div className="mobile-more" ref={moreSheet} role="dialog" aria-modal="true" aria-label="Operations" tabIndex={-1}><div className="mobile-more-head"><div><span className="eyebrow">MORE</span><h2>Operations</h2></div><button className="icon-btn" aria-label="Close navigation" onClick={()=>setMore(false)}><X size={20}/></button></div><div className="mobile-more-grid">{nav.filter(x=>!mobileMain.includes(x[0])).map(([id,label,Icon])=><button key={id} aria-current={page===id?'page':undefined} className={page===id?'active':''} onClick={()=>pick(id)}><Icon size={21}/><span>{label}</span></button>)}</div><button className="btn btn-ghost mobile-signout" onClick={onLogout}><LogOut size={18}/>Sign out</button></div></div>}
 </div>
}
