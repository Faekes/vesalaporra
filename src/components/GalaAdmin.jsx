import React,{useEffect,useRef,useState} from 'react'
import {supabase} from '../lib/supabaseClient'
import {scopes,program,duration,paint,soundtrack} from './GalaCore.mjs'
import './GalaAdmin.css'

function download(blob,name){
 if(!blob)return
 const link=document.createElement('a')
 link.href=URL.createObjectURL(blob);link.download=name;document.body.appendChild(link);link.click();link.remove()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
async function photo(url){
 const local='/.netlify/functions/gala-avatar?src='+encodeURIComponent(url)
 if(url.startsWith('https://disqus.com/'))return readImage(local)
 const direct=await readImage(url)
 if(direct)return direct
 return readImage(url.startsWith('https://hzddzukqipgigdixoltx.supabase.co/')?url:local)
}
function readImage(url){
 return new Promise(resolve=>{
  const img=new Image()
  const timer=setTimeout(()=>resolve(null),18000)
  img.crossOrigin='anonymous';img.referrerPolicy='no-referrer'
  img.onload=()=>{clearTimeout(timer);resolve(img)}
  img.onerror=()=>{clearTimeout(timer);resolve(null)}
  img.src=url
 })
}
const formats=['video/mp4;codecs=avc1.420028,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm']
const format=formats.find(t=>window.MediaRecorder?.isTypeSupported(t))
export default function GalaAdmin(){
 const [scope,setScope]=useState('apertura'),[model,setModel]=useState(null),[key,setKey]=useState('Cursa TOP 20')
 const [message,setMessage]=useState(''),[loading,setLoading]=useState(false),[time,setTime]=useState(0),[mode,setMode]=useState(''),[music,setMusic]=useState(true)
 const canvas=useRef(),images=useRef(new Map()),active=useRef(null),request=useRef(0)
 const list=model?.series[key]||[],len=duration(list)
 const base='VP-'+scope+'-'+key.replaceAll(' ','-')
 const selected=list.findIndex((_,i)=>duration(list.slice(0,i+1))>time)
 const current=selected<0?list.length-1:selected
 function stop(cancel=true){
  const job=active.current
  if(!job)return
  active.current=null;job.cancel=cancel;cancelAnimationFrame(job.frame)
  if(job.rec?.state==='recording')job.rec.stop()
  job.stream?.getTracks().forEach(track=>track.stop())
  job.audio?.close().catch(()=>{})
  setMode('')
 }
 useEffect(()=>{const pause=()=>{if(document.hidden&&active.current){stop();setMessage('Pestanya oculta. Reprèn la previsualització o torna a exportar el vídeo.')}};document.addEventListener('visibilitychange',pause);return ()=>{request.current++;stop();document.removeEventListener('visibilitychange',pause)}},[])
 useEffect(()=>{
  if(model&&!active.current)paint(canvas.current,model,key,time,images.current)
 },[model,key,time])
 async function refresh(next){
  const id=++request.current
  setLoading(true);setScope(next);setModel(null);setMessage('Carregant classificacions i notes…')
  try{
   const {data:d,error}=await supabase.rpc('vesalaporra_admin_gala_2627',{p_scope:next})
   if(id!==request.current)return
   if(error)throw error
   if(!d?.games?.length){setMessage('Encara no hi ha cap partit puntuat en aquesta competició.');return}
   if(d.games.some(g=>!g.top?.length||!g.entries))throw Error('Falta una classificació històrica. Revisa les puntuacions abans de generar la gala.')
   d.players.forEach(p=>{if(p.avatar_path&&p.avatar_bucket)p.pic=supabase.storage.from(p.avatar_bucket).getPublicUrl(p.avatar_path).data.publicUrl})
   const result=program(d,next)
   const roster=Object.values(result.series).flat().flatMap(c=>c.type==='race'?c.rows.map(([id])=>result.by.get(id)):c.rows)
   const urls=[...new Set(roster.map(u=>u?.pic).filter(url=>/^https:\/\//.test(url)))]
   const pics=new Map()
   setMessage('Preparant els avatars i els cromos…')
   let cursor=0
   await Promise.all(Array.from({length:10},async()=>{
    while(cursor<urls.length&&id===request.current){
     const url=urls[cursor++],img=await photo(url)
     if(img)pics.set(url,img)
     if(id===request.current)setMessage('Avatars i cromos · '+pics.size+' / '+urls.length)
    }
   }))
   if(id!==request.current)return
   images.current=pics;setTime(0);setKey('Cursa TOP 20');setModel(result)
   setMessage(d.games.length+' de '+d.pool+' partits puntuats · '+d.count+' participants · '+(d.closed?'Classificació tancada':'Classificació provisional')+(result.openNotes?' · Notes obertes fins al '+new Date(d.until).toLocaleString('ca-ES'):'')+(urls.length>pics.size?' · Sense foto disponible: '+[...new Set(roster.filter(u=>u?.pic&&!pics.has(u.pic)).map(u=>u.name))].join(', '):''))
  }catch(e){if(id===request.current)setMessage('No s’ha pogut preparar la gala. '+e.message)}
  finally{if(id===request.current)setLoading(false)}
 }
 useEffect(()=>{refresh('apertura')},[])
 async function start(record){
  const job={};active.current=job
  setMode(record?'Exportant':'Reproduint')
  try{
   const c=canvas.current,from=record||time>=len-.05?0:time
   paint(c,model,key,from,images.current)
   let destination,src
   if(music){
    const audio=job.audio=new AudioContext()
    await audio.resume()
    if(active.current!==job)return
    const samples=soundtrack(list)
    const buf=audio.createBuffer(1,samples.length,44100)
    buf.copyToChannel(samples,0)
    src=audio.createBufferSource();src.buffer=buf
    destination=record?audio.createMediaStreamDestination():audio.destination
    src.connect(destination)
   }
   if(record){
    const stream=job.stream=c.captureStream(30)
    destination?.stream?.getAudioTracks().forEach(track=>stream.addTrack(track))
    const chunks=[]
    const rec=job.rec=new MediaRecorder(stream,{mimeType:format,videoBitsPerSecond:6500000})
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    rec.onerror=()=>{if(active.current===job){stop();setMessage('Error de vídeo. Prova un altre navegador o desactiva la música.')}}
    rec.onstop=()=>{if(!job.cancel&&chunks.length)download(new Blob(chunks,{type:format}),base+(format.includes('mp4')?'.mp4':'.webm'))}
    rec.start(1000)
   }
   src?.start(0,from)
   const begin=performance.now()
   let stamp=0
   function frame(now){
    if(active.current!==job)return
    const at=Math.max(from,Math.min(len,from+(now-begin)/1000))
    paint(c,model,key,at,images.current)
    if(now-stamp>120||at===len){setTime(at);stamp=now}
    if(at>=len){stop(false);return}
    job.frame=requestAnimationFrame(frame)
   }
   job.frame=requestAnimationFrame(frame)
  }catch(e){stop();setMessage('No s’ha pogut iniciar la reproducció o exportació. '+e.message)}
 }
 return <div className="vp-gala">
 <div className="vp-gala-head"><strong>Gala 26/27</strong>
 <select aria-label="Competició" disabled={!!mode||loading} value={scope} onChange={e=>refresh(e.target.value)}>{Object.entries(scopes).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>
 <button type="button" disabled={!!mode||loading} onClick={()=>refresh(scope)}>Actualitzar dades</button></div>
 <p role="status">{message}</p>
 {model&&<>
 {scope==='clausura'&&<p>Al Clausura, els empats de la cursa intermèdia es reconstrueixen sense medalles. El podi segueix la classificació oficial.</p>}
 <div className="vp-gala-grid"><div>
 <canvas ref={canvas} width="1080" height="1350" aria-label="Previsualització de la gala"/>
 <input aria-label="Temps" type="range" min="0" max={len} step=".05" value={time} disabled={!!mode} onChange={e=>setTime(+e.target.value)}/>
 <p>{mode} {Math.floor(time)} / {Math.ceil(len)} s · {current+1} de {list.length}</p>
 </div><div>
 <div className="vp-gala-menu">{Object.keys(model.series).map(k=><button type="button" disabled={!!mode} aria-pressed={key===k} key={k} onClick={()=>{setKey(k);setTime(0)}}>{k}</button>)}</div>
 <select aria-label="Escena" value={current} disabled={!!mode} onChange={e=>setTime(duration(list.slice(0,+e.target.value))+Math.min(2,list[+e.target.value].secs/2))}>{list.map((c,i)=><option key={i} value={i}>{i+1} · {c.title}</option>)}</select>
 <label><input disabled={!!mode} type="checkbox" checked={music} onChange={e=>setMusic(e.target.checked)}/> Música original i efectes</label>
 {mode?<button type="button" onClick={()=>stop()}>{mode==='Exportant'?'Cancel·lar exportació':'Pausa'}</button>:<div className="vp-gala-menu">
 <button type="button" onClick={()=>start(false)}>Reproduir</button>
 <button type="button" onClick={()=>{const at=duration(list.slice(0,current))+Math.min(3,list[current].secs-.05);setTime(at);paint(canvas.current,model,key,at,images.current);canvas.current.toBlob(b=>download(b,base+'-'+(current+1)+'.png'))}}>Cartell PNG</button>
 <button type="button" disabled={!format} onClick={()=>start(true)}>{!format?'Vídeo no compatible':format.includes('mp4')?'Descarregar MP4':'Descarregar WebM'}</button></div>}
 <p>El vídeo es genera al dispositiu en temps real. Mantén la pestanya visible fins que acabi. La descàrrega no publica res.</p>
 <p>Els premis de la porra segueixen la classificació oficial. Al TOP 3 d’especialitats i medalles, els empats es resolen per la classificació de la competició. Les Notes inclouen tota la temporada, sense mínim de vots.</p>
 </div></div>
 <details><summary>Estadístiques i notes de temporada · {model.players.length} jugadors</summary>
 <div style={{overflowX:'auto'}}><table><thead><tr>{['Jugador','PJ','Titular','Suplent','Gols','Assist.','MVP','Vots','Nota'].map(x=><th key={x}>{x}</th>)}</tr></thead>
 <tbody>{model.players.map(p=><tr key={p.player_id}>{[p.name,p.pj,p.starts,p.substitute_appearances,p.goals,p.assists,p.mvp,p.rating_count,p.rating_average??'—'].map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table></div></details>
 </>}
 </div>
}
