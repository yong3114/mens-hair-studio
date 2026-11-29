import {createClient} from 'npm:@supabase/supabase-js@2.89.0'

const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Cache-Control':'no-store'}
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({error:'POST required'},405)
 try{
  const {key,preview}=await req.json()
  if(!preview&&(typeof key!=='string'||!key||key.length>512))return reply({error:'Sign in required'},401)
  const url=Deno.env.get('SUPABASE_URL')!
  const options=preview?{global:{headers:{Authorization:req.headers.get('authorization')||''}}}:{}
  const viewer=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,options)
  const {data:rows,error}=await viewer.rpc('member_photo_records',{p_key:key||'',p_preview:preview||null})
  if(error)return reply({error:'Photo access unavailable'},403)
  if(!rows.length)return reply([])
  const bucket=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!).storage.from('customer-media')
  const links=new Map<string,string>()
  for(let start=0;start<rows.length;start+=100){
   const paths=rows.slice(start,start+100).map((r:{path:string})=>r.path)
   const result=await bucket.createSignedUrls(paths,600)
   if(result.error)throw result.error
   for(const item of result.data)if(item.path&&item.signedUrl)links.set(item.path,item.signedUrl)
  }
  return reply(rows.map(({path,...record}:{path:string})=>({...record,url:links.get(path)||null})))
 }catch{return reply({error:'Unable to load photos'},500)}
})
