import React,{useEffect,useRef,useState} from 'react'
import {supabase} from '../lib/supabaseClient'
import {scopes,program,duration,paint,soundtrack} from './GalaCore.mjs'
import './GalaAdmin.css'
import {films,makeFilms,storePair,titles,filenames} from './GalaFilms.mjs'
import jimAvatar from './gala-jim.webp'

function download(blob,name){
 if(!blob)return
 const link=document.createElement('a')
 link.href=URL.createObjectURL(blob);link.download=name;document.body.appendChild(link);link.click();link.remove()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
async function photo(url){
 // Use the supplied portrait only for Jim’s expired Twitter image.
 if(url==='https://pbs.twimg.com/profile_images/2076591796298158080/b738gY1e_normal.jpg')return readImage(jimAvatar)
 const local='/.netlify/functions/gala-avatar?src='+encodeURIComponent(url)
 if(url.startsWith('https://disqus.com/'))return readImage(local)
 const direct=await readImage(url)
 if(direct)return direct
 const retry=await readImage(url.startsWith('https://hzddzukqipgigdixoltx.supabase.co/')?url:local)
 if(retry)return retry
 try{
  const cached=await fetch(url,{cache:'force-cache',credentials:'omit',referrerPolicy:'no-referrer'})
  if(!cached.ok)return null
  const src=URL.createObjectURL(await cached.blob())
  try{return await readImage(src)}finally{URL.revokeObjectURL(src)}
 }catch{return null}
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
function OriginalPreview({onTime,limit}){
 const mount=useRef(null),[error,setError]=useState(false)
 useEffect(()=>{
  let alive=true,player,frame,clock,timeout
  const fail=()=>{if(alive)setError(true)}
  const host=mount.current,slot=document.createElement('div')
  host.appendChild(slot)
  function tick(){
   if(!alive||!player?.getCurrentTime)return
   const at=player.getCurrentTime()
   onTime(Math.max(0,Math.min(limit,at)))
   if(at>=limit){player.pauseVideo();return}
   frame=requestAnimationFrame(tick)
  }
  function load(){
   if(!alive||!window.YT?.Player)return
   clearInterval(clock)
   player=new window.YT.Player(slot,{width:'100%',height:225,videoId:'W2o_HupXq1g',playerVars:{playsinline:1,origin:window.location.origin},events:{
    onReady:()=>clearTimeout(timeout),onError:fail,
    onStateChange:e=>{if(!alive)return;cancelAnimationFrame(frame);if(e.data===1)tick()}
   }})
  }
  if(!window.YT?.Player&&!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){
   const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api'
   script.async=true;document.head.appendChild(script)
  }
  timeout=setTimeout(fail,18000);clock=setInterval(load,200);load()
  return ()=>{alive=false;clearInterval(clock);clearTimeout(timeout);cancelAnimationFrame(frame);player?.destroy?.();host.replaceChildren()}
 },[limit,onTime])
 return <div><p>Prem ▶ al reproductor de YouTube per veure la cursa amb Golden Brown de The Stranglers a velocitat normal. La pista de YouTube només sona durant la previsualització.</p>
 <div ref={mount}/>{error&&<p>No s’ha pogut obrir el reproductor. <a style={{color:'#ffda72'}} href="https://www.youtube.com/watch?v=W2o_HupXq1g" target="_blank" rel="noreferrer">Escoltar la gravació oficial</a></p>}</div>
}
function FilmCovers({model,images,data}){
 const left=useRef(),right=useRef()
 useEffect(()=>{
  if(!data?.quizHistory?.length||!data.quizTop?.length||!model.players.length)return
  const [race,awards]=films(model,data)
  const preview={...model,series:{race,awards}}
  paint(left.current,preview,'race',duration(race)-19,images)
  paint(right.current,preview,'awards',7,images)
 },[model,data,images])
 if(!data?.quizHistory?.length||!data.quizTop?.length||!model.players.length)return null
 return <><p>Previsualització de les dades actuals</p><div className="vp-gala-grid">
  <div><strong>01 · Cursa TOP 20</strong><canvas ref={left} width="540" height="675" aria-label="Última jornada del TOP 20"/></div>
  <div><strong>02 · Podis, Les Notes i Quiz</strong><canvas ref={right} width="540" height="675" aria-label="Podi dels alineadors"/></div>
 </div></>
}
function SavedFilm({file,index}){
 const ref=useRef()
 useEffect(()=>{
  const url=URL.createObjectURL(file)
  ref.current.src=url
  return ()=>URL.revokeObjectURL(url)
 },[file])
 return <div><strong>0{index+1} · {titles[index]}</strong>
 <video ref={ref} controls playsInline preload="metadata"/>
 <button type="button" onClick={()=>download(file,filenames[index]+'.mp4')}>Descarregar MP4 · 0{index+1}</button></div>
}
export default function GalaAdmin(){
 const [pair,setPair]=useState(null),[progress,setProgress]=useState(''),[owner,setOwner]=useState('')
 const batch=useRef(null),snapshot=useRef(null),custom=useRef(new Map())
 useEffect(()=>{
  let alive=true
  supabase.auth.getSession().then(async({data})=>{
   const user=data.session?.user?.id
   if(alive&&user){
    setOwner(user)
    const previous=await storePair(user)
    if(alive&&previous)setPair(p=>p||previous)
   }
  }).catch(()=>{})
  const hide=()=>{if(document.hidden)batch.current?.abort()}
  document.addEventListener('visibilitychange',hide)
  return ()=>{alive=false;batch.current?.abort();document.removeEventListener('visibilitychange',hide)}
 },[])
 async function generate(){
  if(batch.current||active.current)return
  const controller=new AbortController()
  batch.current=controller
  let audio,lock
  try{
   setOnline(false);setProgress('Actualitzant les dades de l’Apertura…')
   audio=new AudioContext()
   await audio.resume()
   lock=await navigator.wakeLock?.request('screen').catch(()=>null)
   const ready=await refresh('apertura')
   if(!ready)return
   controller.signal.throwIfAborted()
   const {data,model,images}=ready
   const files=await makeFilms({audio,signal:controller.signal,model,data,images,progress:(i,p)=>setProgress('Vídeo '+(i+1)+' de 2 · '+titles[i]+' · '+(typeof p==='string'?p:Math.floor(100*p)+' %'))})
   controller.signal.throwIfAborted()
   const saved={files,xReady:true,stamp:Date.now(),games:data.games.length,closed:data.closed,notes:model.openNotes,quiz:data.quizOpen}
   setPair(saved)
   try{
    if(!owner)throw Error()
    await storePair(owner,saved)
   }catch{setMessage('Vídeos preparats. Descarrega’ls abans de sortir perquè el navegador no els ha pogut desar.')}
  }catch(e){setMessage(controller.signal.aborted?'Generació cancel·lada. Mantén aquesta pestanya visible durant els dos vídeos.':'No s’han generat els dos vídeos. '+e.message)}
  finally{batch.current=null;setProgress('');lock?.release().catch(()=>{});audio?.close().catch(()=>{})}
 }
 const [scope,setScope]=useState('apertura'),[model,setModel]=useState(null),[key,setKey]=useState('Cursa TOP 20')
 const [message,setMessage]=useState(''),[loading,setLoading]=useState(false),[time,setTime]=useState(0),[mode,setMode]=useState(''),[music,setMusic]=useState(true)
 const [online,setOnline]=useState(false)
 const [track,setTrack]=useState(null),[speed,setSpeed]=useState(1),[offset,setOffset]=useState(0),[missing,setMissing]=useState([])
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
  if(model&&canvas.current&&!active.current)paint(canvas.current,model,key,time,images.current)
 },[model,key,time,!!progress])
 async function refresh(next){
  const id=++request.current
  setOnline(false);setLoading(true);setScope(next);setModel(null);setMessage('Carregant classificacions i notes…')
  try{
   const {data:d,error}=await supabase.rpc('vesalaporra_admin_gala_2627',{p_scope:next})
   if(id!==request.current)return
   if(error)throw error
   if(!d?.games?.length){setMessage('Encara no hi ha cap partit puntuat en aquesta competició.');return}
   if(d.games.some(g=>!g.top?.length||!g.entries))throw Error('Falta una classificació històrica. Revisa les puntuacions abans de generar la gala.')
   d.players.forEach(p=>{if(p.avatar_path&&p.avatar_bucket)p.pic=supabase.storage.from(p.avatar_bucket).getPublicUrl(p.avatar_path).data.publicUrl})
   const result=program(d,next)
   const roster=Object.values(result.series).flat().flatMap(c=>c.type==='race'?c.rows.map(([id])=>result.by.get(id)):c.rows).concat(d.quizHistory||[],d.quizTop||[])
   const urls=[...new Set(roster.map(u=>u?.pic).filter(url=>/^https:\/\//.test(url)))]
   const pics=new Map()
   setMessage('Preparant els avatars i els cromos…')
   let cursor=0
   await Promise.all(Array.from({length:10},async()=>{
    while(cursor<urls.length&&id===request.current){
     if(batch.current?.signal.aborted)return
     const url=urls[cursor++],img=custom.current.get(url)||await photo(url)
     if(img)pics.set(url,img)
     if(id===request.current)setMessage('Avatars i cromos · '+pics.size+' / '+urls.length)
    }
   }))
   if(id!==request.current)return
   if(batch.current?.signal.aborted){setMessage('Generació cancel·lada.');return}
   snapshot.current=d;setMissing([...new Map(roster.filter(u=>u?.pic&&!pics.has(u.pic)).map(u=>[u.pic,u])).values()]);images.current=pics;setTime(0);setKey('Cursa TOP 20');setModel(result)
   setMessage(d.games.length+' de '+d.pool+' partits puntuats · '+d.count+' participants · '+(d.closed?'Classificació tancada':'Classificació provisional')+(result.openNotes?' · Notes obertes fins al '+new Date(d.until).toLocaleString('ca-ES'):''))
   return {data:d,model:result,images:pics}
  }catch(e){if(id===request.current)setMessage('No s’ha pogut preparar la gala. '+e.message)}
  finally{if(id===request.current)setLoading(false)}
 }
 useEffect(()=>{refresh('apertura')},[])
 async function start(record){
  setOnline(false);const job={};active.current=job
  setMode(record?'Exportant':'Reproduint')
  try{
   const c=canvas.current,from=record||time>=len-.05?0:time
   paint(c,model,key,from,images.current)
   let destination,src,song,level
   if(music||track){
    const audio=job.audio=new AudioContext()
    await audio.resume()
    if(active.current!==job)return
    destination=record?audio.createMediaStreamDestination():audio.destination
    if(track){
     const decoded=await audio.decodeAudioData(await track.arrayBuffer())
     if(active.current!==job)return
     if(offset>=decoded.duration)throw Error('El punt d’inici supera la durada de la cançó.')
     song=audio.createBufferSource();song.buffer=decoded;song.playbackRate.value=speed
     song.loop=true;song.loopStart=offset;song.loopEnd=decoded.duration
     level=audio.createGain();song.connect(level);level.connect(destination)
    }
    if(music){
     const samples=soundtrack(list)
     const buf=audio.createBuffer(1,samples.length,44100)
     buf.copyToChannel(samples,0)
     src=audio.createBufferSource();src.buffer=buf
     src.connect(destination)
    }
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
   if(song){
    const now=job.audio.currentTime
    level.gain.setValueAtTime(.8,now)
    level.gain.setValueAtTime(.8,now+Math.max(0,len-from-1.6))
    level.gain.linearRampToValueAtTime(0,now+len-from)
    song.start(now,offset+(from*speed)%(song.buffer.duration-offset))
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
 <select aria-label="Competició" disabled={!!mode||loading||!!progress} value={scope} onChange={e=>refresh(e.target.value)}>{Object.entries(scopes).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>
 {scope!=='apertura'&&<button type="button" disabled={!!mode||loading||!!progress} onClick={()=>refresh(scope)}>Actualitzar dades</button>}</div>
 {scope==='apertura'&&<section className="vp-films">
 <div className="vp-gala-head">
 <strong>Els dos vídeos de l’Apertura</strong>
 {progress?<button type="button" onClick={()=>batch.current?.abort()}>Cancel·lar</button>:<button className="vp-generate" type="button" disabled={!!mode||loading} onClick={generate}>Actualitzar i generar els 2 vídeos</button>}
 </div>
 <p>01 · Cursa TOP 20 amb el vals i la copa. 02 · Podis, Les Notes i Quiz amb La ruta de les corones. Deixa aquesta pestanya oberta i visible fins al final. La gravació dura 4 min 10 s i la conversió per a X pot trigar uns minuts més. Si canvies de pestanya es cancel·larà la generació. No es publica res.</p>
 {progress&&<strong role="status">{progress}</strong>}
 {!pair&&model&&!progress&&<FilmCovers model={model} images={images.current} data={snapshot.current}/> }
 {pair&&<><p>Última generació en aquest navegador · {new Date(pair.stamp).toLocaleString('ca-ES')} · {pair.games} partits · {pair.closed?'Classificació tancada':'Provisional'}{pair.notes?' · Votació oberta en generar els vídeos':''}{pair.quiz?' · Quiz obert en generar els vídeos':''}</p>
 <p>{pair.xReady?'MP4 per a X · H.264 + AAC verificats':'Versió anterior. Torna a generar els vídeos per comprovar el format per a X.'}</p>
 <div className="vp-gala-grid">{pair.files.map((file,i)=><SavedFilm key={i} file={file} index={i}/>)}</div></>}
 </section>}
 <p role="status">{message}</p>
 {model&&!progress&&<><h3>Edició manual per seccions</h3>
 {scope==='clausura'&&<p>Al Clausura, els empats de la cursa intermèdia es reconstrueixen sense medalles. El podi segueix la classificació oficial.</p>}
 <div className="vp-gala-grid"><div>
 <canvas ref={canvas} width="1080" height="1350" aria-label="Previsualització de la gala"/>
 <input aria-label="Temps" type="range" min="0" max={len} step=".05" value={time} disabled={!!mode} onChange={e=>setTime(+e.target.value)}/>
 <p>{mode} {Math.floor(time)} / {Math.ceil(len)} s · {current+1} de {list.length}</p>
 </div><div>
 <div className="vp-gala-menu">{Object.keys(model.series).map(k=><button type="button" disabled={!!mode} aria-pressed={key===k} key={k} onClick={()=>{setOnline(false);setKey(k);setTime(0)}}>{k}</button>)}</div>
 {key==='Cursa TOP 20'&&!mode&&<div style={{margin:'16px 0'}}><button type="button" aria-pressed={online} onClick={()=>{setTime(0);setOnline(!online)}}>{online?'Tancar YouTube':'Prova amb Golden Brown · The Stranglers'}</button>
 {online&&<OriginalPreview limit={len} onTime={setTime}/>}</div>}
 <select aria-label="Escena" value={current} disabled={!!mode} onChange={e=>setTime(duration(list.slice(0,+e.target.value))+Math.min(2,list[+e.target.value].secs/2))}>{list.map((c,i)=><option key={i} value={i}>{i+1} · {c.title}</option>)}</select>
 <label><input disabled={!!mode} type="checkbox" checked={music} onChange={e=>setMusic(e.target.checked)}/> Efectes de transició i focs artificials</label>
 <details open><summary>Cançó del vídeo</summary>
 <label>Àudio del dispositiu<input type="file" accept="audio/*" disabled={!!mode} onChange={e=>{setTrack(e.target.files?.[0]||null);setOffset(0);setSpeed(1)}}/></label>
 {track?<><label>Velocitat · {speed.toFixed(2)}×<input type="range" min=".75" max="1.5" step=".01" disabled={!!mode} value={speed} onChange={e=>setSpeed(+e.target.value)}/></label>
 <label>Inici en segons <input type="number" min="0" step=".1" value={offset} disabled={!!mode} onChange={e=>setOffset(Math.max(0,+e.target.value||0))}/></label>
 <p>Si la pista s’acaba, es repetirà des del punt escollit. L’àudio es queda al dispositiu.</p></>:<p>El vídeo s’exporta sense música fins que triïs un fitxer d’àudio. <a style={{color:'#ffda72'}} href="https://music.apple.com/es/album/golden-brown/696838485?i=696838901" target="_blank" rel="noreferrer">Golden Brown · The Stranglers a Apple</a></p>}
 </details>
 {missing.map(u=><label key={u.pic}>Recuperar foto de {u.name} per a aquesta sessió
 <input type="file" accept="image/png,image/jpeg,image/webp" disabled={!!mode} onChange={async e=>{
 const file=e.target.files?.[0];if(!file)return
 const url=URL.createObjectURL(file)
 try{const img=await readImage(url);if(!img||active.current)return
 custom.current.set(u.pic,img);images.current.set(u.pic,img);setMissing(old=>old.filter(x=>x.pic!==u.pic))
 if(canvas.current)paint(canvas.current,model,key,time,images.current)
 }finally{URL.revokeObjectURL(url)}
 }}/></label>)}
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

