// Public provider avatars only. Canvas exports require same-origin or CORS-readable bytes.
const permitted = [
 /^https:\/\/disqus\.com\/api\/users\/avatars\/[\w.-]+\.jpg$/,
 /^https:\/\/pbs\.twimg\.com\/profile_images\/\d+\/[\w.-]+\.(jpg|jpeg|png|webp)$/i,
 /^https:\/\/abs\.twimg\.com\/sticky\/default_profile_images\/default_profile_normal\.png$/,
 /^https:\/\/lh3\.googleusercontent\.com\/a-?\/[\w=-]+$/
]
const disqusCdn=/^https:\/\/c\.disquscdn\.com\/uploads\/users\/\d+\/\d+\/avatar\d+\.(jpg|jpeg|png|webp)(\?\d+)?$/
export default async function avatar(request){
 const url=new URL(request.url).searchParams.get('src')||''
 const fail=()=>new Response(null,{status:404})
 if(request.method!=='GET'||url.length>600||!permitted.some(re=>re.test(url)))return fail()
 try{
  const opts={redirect:'manual',signal:AbortSignal.timeout(9000)}
  let r=await fetch(url,opts)
  if(r.status>=300&&r.status<400&&url.startsWith('https://disqus.com/')){
   const next=r.headers.get('location')||''
   if(!disqusCdn.test(next))return fail()
   r=await fetch(next,opts)
  }
  const type=r.headers.get('content-type')?.split(';')[0]
  if(!r.ok||!/^image\/(jpeg|png|webp|gif|avif)$/.test(type)||!r.body)return fail()
  const reader=r.body.getReader(),chunks=[]
  let size=0
  while(true){
   const {done,value}=await reader.read()
   if(done)break
   size+=value.length
   if(size>2097152){await reader.cancel();return fail()}
   chunks.push(value)
  }
  return new Response(new Blob(chunks,{type}),{headers:{'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"}})
 }catch{return fail()}
}
