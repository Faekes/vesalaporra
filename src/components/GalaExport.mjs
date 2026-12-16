import {FFmpeg} from '@ffmpeg/ffmpeg'
import core from '@ffmpeg/core?url'
import wasm from '@ffmpeg/core/wasm?url'

async function inspect(ff,file){
 // This wasm build can return -1 even on success. Validate the actual probe output.
 await ff.ffprobe(['-v','error','-show_entries','stream=codec_name,pix_fmt,width,height:format=duration','-of','json',file,'-o',file+'.json'])
 let info
 try{info=JSON.parse(await ff.readFile(file+'.json','utf8'))}
 catch{throw Error('No s’ha pogut comprovar el fitxer MP4.')}
 if(!info?.streams?.length)throw Error('No s’han trobat pistes al vídeo.')
 const [v,a]=info.streams
 return {video:v?.codec_name==='h264'&&['yuv420p','yuvj420p'].includes(v.pix_fmt)&&v.width===1080&&v.height===1350,
  audio:a?.codec_name==='aac',seconds:Number(info.format?.duration)}
}

export async function exportForX(blob,seconds,signal,notify){
 signal.throwIfAborted()
 const ff=new FFmpeg()
 const abort=()=>ff.terminate()
 signal.addEventListener('abort',abort,{once:true})
 try{
  notify('Comprovant el format…')
  await ff.load({coreURL:new URL(core,location.href).href,wasmURL:new URL(wasm,location.href).href})
  const bytes=new Uint8Array(await blob.arrayBuffer())
  signal.throwIfAborted()
  await ff.writeFile('input.mp4',bytes)
  const input=await inspect(ff,'input.mp4')
  const video=input.video?['-c:v','copy']:['-c:v','libx264','-preset','ultrafast','-threads','1','-pix_fmt','yuv420p','-r','24','-crf','20','-maxrate','7M','-bufsize','12M']
  const audio=input.audio?['-c:a','copy']:['-c:a','aac','-b:a','160k','-ac','2','-ar','48000']
  const stage=input.video&&input.audio?'Preparant MP4':'Convertint a H.264 i AAC'
  let last=-1
  ff.on('progress',({time})=>{
   const pct=Math.min(99,Math.floor(time/10000/seconds))
   if(pct>last){last=pct;notify(stage+' · '+pct+' %')}
  })
  notify(stage+'…')
  const code=await ff.exec(['-i','input.mp4','-map','0:v:0','-map','0:a:0',...video,...audio,'-t',String(Math.min(seconds,139)),'-movflags','+faststart','out.mp4'])
  if(code)throw Error('Ha fallat la conversió del vídeo per a X.')
  await ff.deleteFile('input.mp4')
  const out=await inspect(ff,'out.mp4')
  if(!out.video||!out.audio||!(out.seconds>=seconds-1&&out.seconds<140))throw Error('El vídeo no ha superat la comprovació de format o durada.')
  const result=await ff.readFile('out.mp4')
  if(result.length>512000000)throw Error('El vídeo supera els 512 MB.')
  return new Blob([result],{type:'video/mp4'})
 }finally{
  signal.removeEventListener('abort',abort)
  ff.terminate()
 }
}
