import {duration,paint,soundtrack} from './GalaCore.mjs'

const music=['/gala2627/vals.mp3','/gala2627/corones.mp3']
export const titles=['Cursa TOP 20','Podis, Les Notes i Quiz']
export const filenames=['01_Cursa_TOP20','02_Podis_Notes_Quiz']

// Keep the podium and firework cues aligned when another match arrives.
export function films(model,data){
 const race=model.series['Cursa TOP 20'].map(c=>({...c}))
 const games=race.filter(c=>c.type==='race')
 const tail=Math.min(3,games.length-1)
 games.forEach((g,i)=>{g.secs=i<games.length-tail?(93.75-tail*5)/(games.length-tail):5})
 const cards=[{title:'La gala',sub:'Especialitats   /   Medalles   /   Les Notes   /   Quiz',section:'Vesalaporra   •   02',secs:4,type:'intro',rows:[]}]
 for(const section of ['TOP 3 · Especialitats','TOP 3 · Medalles','Les Notes · temporada']){
  const part=(model.series[section]||[]).filter(c=>c.title!=='Reis del Quiz')
  const tables=part.filter(c=>c.type==='players').length
  for(const c of part){
   let secs=section.includes('Especialitats')?30/part.length:section.includes('Medalles')?35/part.length:c.type==='players'?21/tables:27/(part.length-tables)
   cards.push({...c,section,secs,provisional:section.startsWith('Les Notes')&&model.openNotes?'VOTACIÓ OBERTA':''})
  }
 }
 const history=data.quizHistory||[],top=data.quizTop||[]
 if(!history.length||!top.length||!model.players.length||!games.length||race.at(-1)?.type!=='champion')throw Error('Falten dades de la classificació, del Quiz o de Les Notes.')
 const pending=data.quizOpen?'QUIZ OBERT':''
 for(let i=0;i<history.length;i+=8)cards.push({title:'Els guanyadors',section:'Quiz14   /   Historial',sub:'Edicions '+(i+1)+' a '+Math.min(i+8,history.length)+'   ·   Punts del guanyador',secs:14/Math.ceil(history.length/8),type:'quizlist',rows:history.slice(i,i+8),provisional:pending})
 cards.push({title:'Reis del Quiz',section:'Quiz14   /   General',sub:'Corones guanyades   ·   Desempat per mitjana',type:'podium',secs:8,provisional:pending,rows:top.map((u,i)=>({...u,place:i+1,value:u.quiz+(u.quiz===1?' corona':' corones')}))})
 return [race,cards]
}

export function storePair(user,pair){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('vp-gala-2627',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('apertura')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result
   const tx=db.transaction('apertura',pair?'readwrite':'readonly')
   const store=tx.objectStore('apertura')
   const op=pair?store.put(pair,user):store.get(user)
   tx.oncomplete=()=>{db.close();resolve(op.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}

export async function makeFilms({audio,signal,model,data,images,progress}){
 const mimeType=['video/mp4;codecs=avc1.420028,mp4a.40.2','video/mp4'].find(f=>window.MediaRecorder?.isTypeSupported(f))
 if(!mimeType)throw Error('Per generar MP4, obre la gala amb Chrome o Edge actualitzat a l’ordinador.')
 const {exportForX}=await import('./GalaExport.mjs')
 signal.throwIfAborted()
 const lists=films(model,data)
 const canvas=document.createElement('canvas')
 canvas.width=1080;canvas.height=1350
 const files=[]
 for(let i=0;i<2;i++){
  signal.throwIfAborted()
  progress(i,0)
  const response=await fetch(music[i],{signal})
  if(!response.ok)throw Error('No s’ha pogut carregar la música del vídeo '+(i+1))
  const track=await audio.decodeAudioData(await response.arrayBuffer())
  const list=lists[i],len=duration(list)
  if(track.duration<len-.5)throw Error('La pista musical és incompleta.')
  const draw=t=>paint(canvas,{...model,series:{[titles[i]]:list}},titles[i],t,images)
  signal.throwIfAborted()
  draw(0)
  const stream=canvas.captureStream(24),dest=audio.createMediaStreamDestination()
  const sources=[]
  const prepare=(buffer,gain)=>{
   const src=audio.createBufferSource(),volume=audio.createGain()
   src.buffer=buffer;volume.gain.value=gain;src.connect(volume);volume.connect(dest);sources.push(src)
  }
  prepare(track,.92)
  if(i===0){
   const fx=soundtrack(list),buf=audio.createBuffer(1,fx.length,44100)
   buf.copyToChannel(fx,0);prepare(buf,.6)
  }
  stream.addTrack(dest.stream.getAudioTracks()[0])
  let blob
  try{
   blob=await new Promise((resolve,reject)=>{
    const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:6500000,audioBitsPerSecond:192000})
    let frame,last=-1,done=false
    const chunks=[]
    function fail(err){
     cancelAnimationFrame(frame)
     if(rec.state==='recording')rec.stop()
     reject(err)
    }
    const abort=()=>fail(new DOMException('Cancel·lat','AbortError'))
    signal.addEventListener('abort',abort,{once:true})
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    rec.onerror=e=>fail(e.error||Error('Error de gravació'))
    rec.onstop=()=>{
     signal.removeEventListener('abort',abort)
     cancelAnimationFrame(frame)
     if(done&&chunks.length)resolve(new Blob(chunks,{type:'video/mp4'}))
     else reject(Error('La gravació s’ha interromput.'))
    }
    rec.start(1000)
    const begin=audio.currentTime
    sources.forEach(src=>src.start(begin))
    function tick(){
     try{
      const t=Math.min(len,audio.currentTime-begin)
      draw(t)
      if(t-last>.3){progress(i,t/len);last=t}
      if(t>=len){done=true;rec.stop()}
      else frame=requestAnimationFrame(tick)
     }catch(e){fail(e)}
    }
    tick()
   })
  }finally{
   stream.getTracks().forEach(t=>t.stop())
   sources.forEach(src=>{src.stop();src.disconnect()})
   dest.disconnect()
  }
  files.push(await exportForX(blob,len,signal,status=>progress(i,status)))
 }
 return files
}
