import React,{useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
import {Modal} from '../components/UI'
import {shortDate} from '../lib/utils'

export default function MemberPhotos({memberKey,preview}){
 const [photos,setPhotos]=useState(null),[error,setError]=useState(false),[attempt,setAttempt]=useState(0),[selected,setSelected]=useState(null)
 useEffect(()=>{
  let active=true,latest=0
  async function load(){
   if(document.hidden)return
   const version=++latest
   try{
    const result=await supabase.functions.invoke('member-photos',{body:preview?{preview}:{key:memberKey}})
    if(result.error||!Array.isArray(result.data))throw Error()
    if(active&&version===latest){setPhotos(result.data);setError(false)}
   }catch{if(active&&version===latest){setPhotos(null);setError(true);setSelected(null)}}
  }
  load()
  const timer=setInterval(load,5*60000)
  document.addEventListener('visibilitychange',load)
  return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',load)}
 },[memberKey,preview,attempt])
 const groups=new Map()
 for(const photo of photos||[]){
  const group=photo.service_id||photo.id
  if(!groups.has(group))groups.set(group,[])
  groups.get(group).push(photo)
 }
 const current=photos?.find(p=>p.id===selected)
 return <><h1 className="member-title">My photos</h1>
 {error?<p role="alert">Unable to load your photos. <button className="btn btn-ghost" onClick={()=>setAttempt(n=>n+1)}>Retry</button></p>:photos===null?<p role="status">Loading photos…</p>:!photos.length?<section className="portal-section">Your before and after photos will appear here after the studio adds them.</section>:Array.from(groups,([group,items])=><section className="portal-section" key={group}>
 <h2>{items[0].visit||'Studio photos'}</h2><small>{shortDate(items[0].taken_at)}</small>
 <div className="member-photo-grid">{['before','after'].filter(kind=>items.some(p=>p.kind===kind)).map(kind=><div key={kind}><h3>{kind==='before'?'Before':'After'}</h3>{items.filter(p=>p.kind===kind).map(p=><Photo key={p.id} photo={p} open={()=>setSelected(p.id)}/>)}</div>)}</div>
 </section>)}
 <Modal open={!!current} title={current?.kind==='before'?'Before':'After'} onClose={()=>setSelected(null)}>{current&&<img className="member-photo-full" src={current.url} alt={current.kind+' service'}/>}</Modal></>
}
function Photo({photo,open}){
 const [failed,setFailed]=useState('')
 return photo.url&&failed!==photo.url?<button className="member-photo-thumb" onClick={open} aria-label={'Enlarge '+photo.kind+' photo'}><img loading="lazy" src={photo.url} alt={photo.kind+' service'} onError={()=>setFailed(photo.url)}/></button>:<small>Photo unavailable</small>
}
