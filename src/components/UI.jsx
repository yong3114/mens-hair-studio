import {compactViewport} from '../lib/viewport'
import React,{useEffect,useRef} from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { classNames } from '../lib/utils'

const dialogStack=[]
let previousOverflow
const focusable='button,a[href],input,select,textarea,summary,[tabindex]'
const tabStops=surface=>Array.from(surface.querySelectorAll(focusable)).filter(el=>
  el.tabIndex>=0&&!el.matches(':disabled')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'
)
const focus=el=>el?.focus({preventScroll:true})

export function useDialogEffects(open,onClose,surfaceRef){
  const closeRef=useRef(onClose)
  closeRef.current=onClose
  useEffect(()=>{
    const surface=surfaceRef.current
    if(!open||!surface)return
    const opener=document.activeElement
    const {body,documentElement:html}=document
    if(!dialogStack.length){
      previousOverflow=[body.style.overflow,html.style.overflow]
      body.style.overflow=html.style.overflow='hidden'
    }
    // The keyboard can shrink the visible area without resizing the layout viewport.
    const viewport=window.visualViewport
    const backdrop=surface.parentElement
    const compact=window.matchMedia(compactViewport)
    function fitVisibleViewport(){
      const inset=viewport&&Math.abs(viewport.scale-1)<0.01&&compact.matches&&window.innerHeight-viewport.height>1
      backdrop.style.height=inset?viewport.height+'px':''
      backdrop.style.top=inset?viewport.offsetTop+'px':''
    }
    fitVisibleViewport()
    window.addEventListener('resize',fitVisibleViewport)
    viewport?.addEventListener('resize',fitVisibleViewport)
    viewport?.addEventListener('scroll',fitVisibleViewport)
    dialogStack.push(surface)
    const isTop=()=>dialogStack.at(-1)===surface
    const first=()=>tabStops(surface)[0]||surface
    focus(first())
    const onFocus=e=>{
      if(isTop()&&!surface.contains(e.target))focus(first())
    }
    const onKey=e=>{
      if(!isTop()||e.defaultPrevented)return
      if(e.key==='Escape'){
        e.preventDefault()
        closeRef.current?.()
      }else if(e.key==='Tab'){
        const stops=tabStops(surface)
        const boundary=e.shiftKey?stops[0]:stops.at(-1)
        if(!stops.length||document.activeElement===boundary||document.activeElement===surface){
          e.preventDefault()
          focus((e.shiftKey?stops.at(-1):stops[0])||surface)
        }
      }
    }
    document.addEventListener('keydown',onKey)
    document.addEventListener('focusin',onFocus)
    return()=>{
      window.removeEventListener('resize',fitVisibleViewport)
      viewport?.removeEventListener('resize',fitVisibleViewport)
      viewport?.removeEventListener('scroll',fitVisibleViewport)
      const restore=isTop()
      document.removeEventListener('keydown',onKey)
      document.removeEventListener('focusin',onFocus)
      dialogStack.splice(dialogStack.indexOf(surface),1)
      if(!dialogStack.length)[body.style.overflow,html.style.overflow]=previousOverflow
      if(restore&&opener?.isConnected)focus(opener)
    }
  },[open,surfaceRef])
}

function useSwipeDismiss(open,onClose){
  const surfaceRef=useRef(null)
  const scrollRef=useRef(null)
  const dragRef=useRef({active:false,startY:0,lastY:0,startT:0})
  const reset=()=>{
    const el=surfaceRef.current
    if(!el)return
    el.style.transition='transform .22s cubic-bezier(.2,.8,.2,1), opacity .18s ease'
    el.style.transform=''
    el.style.opacity=''
    window.setTimeout(()=>{if(el)el.style.transition=''},240)
  }
  useEffect(()=>{if(open)reset()},[open])
  const onTouchStart=e=>{
    if(!window.matchMedia(compactViewport).matches||e.touches.length!==1)return
    if(!e.target.closest('.sheet-handle,.drawer-head,.modal-head')||e.target.closest('button,a,[data-no-drag]'))return
    const y=e.touches[0].clientY
    dragRef.current={active:true,startY:y,lastY:y,startT:Date.now()}
    if(surfaceRef.current)surfaceRef.current.style.transition='none'
  }
  const onTouchMove=e=>{
    const d=dragRef.current
    if(!d.active||e.touches.length!==1)return
    const y=e.touches[0].clientY
    d.lastY=y
    const dy=Math.max(0,y-d.startY)
    if(!surfaceRef.current)return
    surfaceRef.current.style.transform=`translateY(${Math.min(dy,340)}px)`
    surfaceRef.current.style.opacity=String(Math.max(.72,1-dy/700))
  }
  const onTouchEnd=()=>{
    const d=dragRef.current
    if(!d.active)return
    d.active=false
    const dy=Math.max(0,d.lastY-d.startY)
    const dt=Math.max(1,Date.now()-d.startT)
    const velocity=dy/dt
    reset()
    if(dy>115||(dy>58&&velocity>.52))onClose?.()
  }
  return {surfaceRef,scrollRef,handlers:{onTouchStart,onTouchMove,onTouchEnd,onTouchCancel:()=>{dragRef.current.active=false;reset()}}}
}

export function Badge({children,tone='neutral'}){return <span className={`badge badge-${tone}`}>{children}</span>}
export function Empty({title='Nothing here yet',text='Add your first record to get started.'}){return <div className="empty"><div className="empty-dot"/><h3>{title}</h3><p>{text}</p></div>}

export function Modal({open,onClose,title,children,wide=false}){
  const swipe=useSwipeDismiss(open,onClose)
  useDialogEffects(open,onClose,swipe.surfaceRef)
  if(!open)return null
  const node=<div className="modal-backdrop ui-enter" onMouseDown={e=>e.target===e.currentTarget&&onClose?.()}>
    <section ref={swipe.surfaceRef} {...swipe.handlers} className={classNames('modal','surface-pop',wide&&'modal-wide')} role="dialog" tabIndex={-1} aria-modal="true" aria-label={title}>
      <div className="sheet-handle" aria-hidden="true"><span/></div>
      <div className="modal-head"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={20}/></button></div>
      <div ref={swipe.scrollRef} className="modal-body">{children}</div>
    </section>
  </div>
  return createPortal(node,document.body)
}

export function Drawer({open,onClose,title,children,eyebrow='BOOKING'}){
  const swipe=useSwipeDismiss(open,onClose)
  useDialogEffects(open,onClose,swipe.surfaceRef)
  if(!open)return null
  const node=<div className="drawer-backdrop ui-enter" onMouseDown={e=>e.target===e.currentTarget&&onClose?.()}>
    <aside ref={swipe.surfaceRef} {...swipe.handlers} className="drawer surface-pop" role="dialog" tabIndex={-1} aria-modal="true" aria-label={title}>
      <div className="sheet-handle" aria-hidden="true"><span/></div>
      <div className="drawer-head"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={20}/></button></div>
      <div ref={swipe.scrollRef} className="drawer-body">{children}</div>
    </aside>
  </div>
  return createPortal(node,document.body)
}

export function Field({label,children,hint}){return <label className="field"><span className="field-label">{label}</span>{children}{hint&&<span className="hint">{hint}</span>}</label>}
export function Stat({label,value,sub,tone='default'}){return <div className={`stat-card stat-${tone}`}><span>{label}</span><strong>{value}</strong>{sub&&<small>{sub}</small>}</div>}
export function Tabs({value,onChange,items}){
  function handleKey(event,index){
    const last=items.length-1
    const next={
      ArrowLeft:(index+last)%items.length,
      ArrowRight:(index+1)%items.length,
      Home:0,
      End:last
    }[event.key]
    if(next===undefined)return
    event.preventDefault()
    event.currentTarget.parentElement.children[next].focus()
    onChange(items[next].value)
  }
  return <div className="tabs" role="tablist">{items.map((item,index)=><button
    type="button" role="tab" key={item.value} aria-selected={value===item.value}
    tabIndex={value===item.value?0:-1} className={value===item.value?'active':''}
    onKeyDown={event=>handleKey(event,index)} onClick={()=>onChange(item.value)}>{item.label}</button>)}</div>
}
