const gold='#ffda72',cyan='#62f3dc',ink='#08152e',white='#f6f7ff',muted='#a9bddd'
export const scopes={apertura:'Apertura',clausura:'Clausura',general:'General'}
const medalNames={winner:'Guanyador de jornada',nostradamus:'Nostradamus','flick-reader':'Llegeix Flick',yoyalodije:'Yoyalodije',candidat:'Candidat',kamikaze:'Kamikaze','xop-xop-salinas':'Xop Xop Salinas'}
const num=x=>x==null?'—':Number(x).toLocaleString('ca-ES',{minimumFractionDigits:Number.isInteger(x)?0:1})
const sum=(a,f)=>a.reduce((s,x)=>s+Number(f(x)||0),0)
const fixture=g=>g.home?'Barça  '+g.b+' – '+g.o+'  '+g.name:g.name+'  '+g.o+' – '+g.b+'  Barça'
const pages=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,i*n+n))
export function program(d,scope){
 const games=d.games, last=games.at(-1),by=new Map(d.users.map(u=>[u.id,u])),rank=d.users.filter(x=>x.rank)
 const players=d.players.map(p=>({...p,name:p.short_name||p.display_name,pj:p.starts+p.substitute_appearances}))
 const series={}
 const add=(key,title,rows=[],sub='',type='award',secs=5)=>{(series[key]??=[]).push({title,rows,sub,type,secs})}
 const podium=rank.slice(0,3).map(u=>({...u,value:num(u.pts)+' pts',place:u.rank}))
 games.forEach((g,i)=>add('Cursa TOP 20',fixture(g),g.top||[],i,'race',i>=games.length-3?5:3.75))
 const headline=d.closed?'Podi final':'Podi provisional'
 for(const k of ['Cursa TOP 20','Podi'])add(k,headline,podium,fixture(last),'award',7)
 function award(k,title,f,unit,source=rank,places=3,sub=''){
   const sorted=source.map(u=>({...u,v:f(u)})).filter(u=>u.v>0).sort((a,b)=>b.v-a.v)
   const winners=sorted.map((u,i)=>({...u,place:sorted.findIndex(w=>w.v===u.v)+1,value:num(u.v)+' '+unit})).filter(u=>u.place<=places)
   const groups=pages(winners,3)
   groups.forEach((rows,i)=>add(k,title,rows,[sub,groups.length>1?(i+1)+' / '+groups.length:''].filter(Boolean).join('   ·   ')))
 }
 function top3(section,title,f,unit,label){
   const sorted=rank.filter(u=>f(u)>0).sort((a,b)=>f(b)-f(a)||a.rank-b.rank)
   const tied=sorted.slice(0,3).some((u,i)=>f(u)===f(sorted[i+1]||{}))
   const rows=sorted.slice(0,3).map((u,i)=>({...u,place:i+1,value:num(f(u))+' '+unit}))
   if(rows.length)add(section,title,rows,label+(tied?'   ·   Desempat per classificació':''),'podium',7)
 }
 const awards='TOP 3 · Especialitats'
 for(const [key,label,unit] of [['xi','Lotto Flick · Alineadors','pts'],['res','Els millors pronosticadors','pts'],['lot','El protagonista','pts'],['hits','Marcadors exactes','encerts'],['perfect','Onzes perfectes','onzes'],['quiz','Reis del Quiz','corones']])
   top3(awards,label,u=>u[key],unit,({xi:'Punts acumulats amb els onzes',res:'Punts acumulats amb els resultats',lot:'Punts acumulats amb el protagonista',hits:'Resultats exactes',perfect:'Onze titular encertat',quiz:'Quizos guanyats'})[key])
 top3(awards,'Col·leccionistes',u=>sum(Object.keys(medalNames),k=>u.medals?.[k]),'xapes','Medalles de la competició')
 for(const [id,title] of Object.entries(medalNames))top3('TOP 3 · Medalles',title,u=>u.medals?.[id],'×','Xapes guanyades')
 for(const [key,title,unit] of [['best','La jornada d’or','pts'],['jump','El míssil','llocs'],['gain','La remuntada','llocs'],['almost','A un gol','cops'],['zeros','Ni un titular','cops'],['optimism','L’optimista','gols'],['defeats','El pessimista','derrotes']])
 award('Premis curiosos',title,u=>u[key],unit,rank,1,({gain:'Des de mitja competició',jump:'En una jornada',optimism:'Gols pronosticats al Barça',zeros:'Zero encerts amb onze complet',almost:'Amb el signe encertat',defeats:'Derrotes pronosticades al Barça'})[key])
 award('Premis curiosos','La patacada',u=>-u.gain,'llocs',rank,1,'Posicions perdudes des de mitja competició')
 award('Fidels','Assistència perfecta',u=>u.played===games.length?u.played:0,'porres',rank,1,'Tots els partits puntuats')
 const totals=k=>num(sum(games,g=>g[k]))
 const leaders=new Set(games.flatMap(g=>g.top?.length?[g.top[0][0]]:[]))
 const most=[...games].sort((a,b)=>b.entries-a.entries)[0]
 const facts='En números'
 add(facts,'La comunitat',[['Participants diferents',num(d.count)],['Porres puntuades',totals('entries')],['Onzes complets',totals('xi')],['Partits puntuats',num(games.length)],['Més porres · '+most.name,num(most.entries)]],'','stats',6)
 add(facts,'La punteria',[['Resultats exactes',totals('exacts')],['Onzes perfectes',totals('perfect')],['Encerts del protagonista',totals('hits')],['Líders diferents',num(leaders.size)],['Han passat pel TOP 20',num(new Set(games.flatMap(g=>(g.top||[]).map(r=>r[0]))).size)]],'','stats',6)
 const notes='Les Notes · temporada'
 for(const [field,title,unit] of [['rating_average','Les millors notes','/ 10'],['goals','Golejadors','gols'],['assists','Assistents','assist.'],['mvp','MVP de partit','MVP'],['starts','Titularitats','partits']])
 award(notes,title,p=>p[field],unit,players,3,'Temporada 2026/27')
 pages(players,9).forEach((rows,i)=>add(notes,'Les Notes',rows,'Temporada 2026/27    •    '+(i+1)+' / '+Math.ceil(players.length/9),'players',9))
 const trailer='Arriba el Clausura'
 if(scope==='apertura'){
 const next=d.next
 add(trailer,d.closed?'Apertura tancat':'Recta final',[],d.closed?'Ja tenim campió':'Encara queda partit','title',3)
 add(trailer,'Tornem a zero',[],'Nova classificació. Un altre títol.','title',4)
 add(trailer,'La General continua',[['Apertura','Punts i medalles'],['Clausura','Punts i medalles'],['General','Suma dels dos']],'La jornada compta només el darrer partit','stats',6)
 add(trailer,'Arriba el Clausura',[],next?(next[1]?'Barça – '+next[0]:next[0]+' – Barça')+'   ·   '+new Date(next[2]).toLocaleString('ca-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}):'Després del Barça – Real Sociedad','title',5)
 }
 return {series,by,scope,players,games,closed:d.closed,openNotes:Date.parse(d.until)>Date.now()}
}
export const duration=list=>list.reduce((s,a)=>s+a.secs,0)
const ease=t=>t*t*(3-2*t)
export function paint(canvas,model,key,time,images=new Map()){
 const list=model.series[key],ctx=canvas.getContext('2d')
 let index=0,t=time
 while(index<list.length-1&&t>=list[index].secs){t-=list[index++].secs}
 const card=list[index],{type,title,rows,sub}=card,race=type==='race',trailer=key==='Arriba el Clausura'
 const accent=trailer?'#ccff48':gold
 ctx.save();ctx.scale(canvas.width/1080,canvas.height/1350)
 function rect(x,y,w,h,fill,r=0){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
 function txt(s,x,y,size,color=white,width=980,align='left',weight=800){
 ctx.font=weight+' '+size+'px Arial, DejaVu Sans, sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(String(s),x,y,width)}
 function face(u,x,y,r,c){
 ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();ctx.fillStyle=c;ctx.fillRect(x-r,y-r,2*r,2*r)
 const img=images.get(u.pic)
 if(img){const side=Math.min(img.naturalWidth||img.width,img.naturalHeight||img.height);ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,x-r,y-r,2*r,2*r)}
 else {
 const bg=ctx.createLinearGradient(x-r,y-r,x+r,y+r);bg.addColorStop(0,'#233d99');bg.addColorStop(1,'#8d123f')
 rect(x-r,y-r,r*2,r*2,bg)
 txt(u.name.trim().split(/\s+/).slice(0,2).map(w=>[...w][0]).join('').toUpperCase(),x,y+1,r*.72,'#fff2a0',r*1.6,'center')
 }
 ctx.beginPath();ctx.arc(x,y,r-1,0,Math.PI*2);ctx.strokeStyle='#f4d04bb8';ctx.lineWidth=2;ctx.stroke()
 ctx.restore()}
 const bg=ctx.createLinearGradient(0,0,900,1350);bg.addColorStop(0,trailer?'#112e2c':'#152b60');bg.addColorStop(.58,'#060e22');bg.addColorStop(1,trailer?'#113530':'#420d32')
 rect(0,0,1080,1350,bg)
 ctx.save();ctx.transform(1,0,-.38,1,0,0)
 for(let i=0;i<5;i++)rect(693+i*140,0,96,1350,i%2?'#ff346010':'#366bff13')
 for(let i=0;i<12;i++)rect(540+i*86,((i*437+time*125)%1600)-250,3,155,'#ffffff0d')
 ctx.restore()
 rect(0,0,540,12,'#246cff');rect(540,0,540,12,'#d91b56')
 txt('V E S A L A P O R R A',48,59,25,white,410)
 txt(scopes[model.scope].toUpperCase()+'   /   26–27',1032,59,25,accent,480,'right')
 if(race){
 const g=model.games[sub],old=model.games[sub-1]?.top||[],mix=ease(Math.min(1,t/1.35))
 txt(title,48,128,50,white,727);txt('J '+String(g.j).padStart(2,'0')+' / '+model.games.length,1032,128,32,accent,230,'right')
 rect(48,177,984,5,'#304363');rect(48,177,984*(sub+Math.min(1,t/card.secs))/model.games.length,5,accent)
 const ids=[...new Set([...old,...rows].map(a=>a[0]))]
 ctx.save();ctx.beginPath();ctx.rect(0,195,1080,1042);ctx.clip()
 for(const id of ids.reverse()){
 const a=old.findIndex(x=>x[0]===id),b=rows.findIndex(x=>x[0]===id),u=model.by.get(id)
 const start=a<0?(sub?20:b):a,end=b<0?20:b,y=222+52*(start*(1-mix)+end*mix)
 const pts=Math.round((old[a]?.[1]||(!sub?rows[b]?.[1]:0))*(1-mix)+(rows[b]?.[1]||0)*mix),c=b===0?accent:b===1?'#c5deff':b===2?'#ffb17a':white
 ctx.globalAlpha=(b<0?1-mix:a<0&&sub?mix:1)
 rect(40,y-23,1000,46,b===0?'#4c4027':'#142644',10)
 const x=473+405*pts/Math.max(1,(old[0]?.[1]||rows[0]?.[1]||0)*(1-mix)+(rows[0]?.[1]||0)*mix)
 rect(464,y-9,Math.max(x-464,1),18,b===0?accent:b%2?'#2674de':'#df3465',9)
 face(u,x,y,23,b===0?accent:'#91c8ff')
 txt((b<0?a:b)+1,80,y+1,28,c,53,'center');txt(u.name,124,y,26,c,239)
 const change=b<0?-1:a-b
 txt(b<0?'↓':!sub?'':a<0?'NOU':change>0?'▲'+change:change<0?'▼'+(-change):'·',441,y,20,change<0&&a>=0?'#ff8ca3':cyan,70,'right')
 txt(pts,1016,y,29,c,108,'right')
 }
 ctx.restore()
 const out=old.filter(([id])=>!rows.some(r=>r[0]===id)).map(([id])=>model.by.get(id).name)
 txt(out.length?'Surten  ·  '+out.join('   /   '):g.entries+' porres   ·   '+g.exacts+' resultats exactes',48,1260,24,muted,980)
 }else{
 const anim=ease(Math.min(1,t/.65))
 txt(key.toUpperCase(),50,183,30,accent,940)
 if(type==='title'){
 for(let i=0;i<8;i++)for(let j=0;j<3;j++)if((i+j)%2===0)rect(54+i*39,395+j*39,39,39,accent)
 txt(title,50,678+40*(1-anim),110,white,974);txt(sub,54,808,42,accent,954)
 }else{
 txt(title,46,282,76,white,980)
 txt(sub,50,367,31,muted,975)
 if(type==='podium'){
 for(let i=0;i<55;i++)rect((217*i+time*11)%1080,(127*i+time*(48+i%19))%1350,5,12,[accent+'66','#f7337455','#328dff77'][i%3])
 rows.forEach((u,i)=>{
  const c=[accent,'#d7e6ff','#ffae7a'][i],x=[540,206,874][i],anim=ease(Math.max(0,Math.min(1,(t-(2-i)*.54)/.7)))
  const y=[610,756,832][i]+(1-anim)*180,r=i===0?151:123
  ctx.save();ctx.globalAlpha=anim
  const grad=ctx.createLinearGradient(0,y,0,1240);grad.addColorStop(0,i===0?'#523d21':'#213963');grad.addColorStop(1,'#0e1b34')
  rect(x-155,y+28,310,Math.max(1,1190-y),grad,26)
  ctx.beginPath();ctx.arc(x,y,r+7,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()
  face(u,x,y,r,c)
  rect(x-39,y+r-32,78,61,c,16);txt(i+1,x,y+r,41,ink,65,'center')
  txt(u.name,x,y+r+86,37,white,286,'center')
  txt(u.value,x,y+r+159,43,c,284,'center')
  rect(x-128,1197,256,5,c,2)
  ctx.restore()
 })
 }else if(type==='award'){
 for(let i=0;i<76;i++)rect((217*i+time*12)%1080,(127*i+time*(47+i%20))%1350,5,12,[accent+'66','#f7337455','#328dff77'][i%3])
 rows.forEach((u,i)=>{
 const y=520+i*243+(3-rows.length)*92, c=[accent,'#c8dbff','#ffad7d'][u.place-1]||white
 const x=48+100*(1-ease(Math.max(0,Math.min(1,(t-i*.12)/.65))))
 rect(x,y-95,980,190,'#132441',24);rect(x,y-77,7,154,c,4)
 txt(String(u.place).padStart(2,'0'),x+40,y,45,c,73)
 face(u,x+192,y,68,c)
 txt(u.name,x+294,y-29,46,white,652)
 txt(u.value+(u.rating_count!=null&&title==='Les millors notes'?'   ·   '+u.rating_count+' vots':''),x+294,y+38,35,c,650)
 })
 }else if(type==='stats'){
 rows.forEach(([label,v],i)=>{const y=525+i*145;rect(48,y-57,984,114,'#162a4a',17);txt(label,79,y,35,white,530);txt(v,999,y,43,accent,380,'right')})
 }else{
 const xs=[435,510,585,655,724,807,913,1003]
 txt('JUGADOR',54,461,22,muted)
 ;['PJ','T','S','G','A','MVP','Vots','Nota'].forEach((s,i)=>txt(s,xs[i],461,21,muted,74,'right'))
 rows.forEach((p,i)=>{const y=527+74*i;rect(44,y-33,992,66,'#162943',11);face(p,85,y,26,cyan);txt(p.name,127,y,25,white,235)
 ;[p.pj,p.starts,p.substitute_appearances,p.goals,p.assists,p.mvp,p.rating_count,p.rating_average].forEach((s,j)=>txt(num(s),xs[j],y,26,j===7?accent:white,73,'right'))})
 txt('PJ  Partits    T  Titular    S  Suplent    G  Gols    A  Assistències',50,1205,23,muted)
 }
 }
 }
 const status=model.scope==='clausura'&&race?'DESEMPATS RECONSTRUÏTS':!model.closed?'PROVISIONAL':key.startsWith('Les Notes')&&model.openNotes?'VOTACIÓ OBERTA':'RESULTATS FINALS'
 txt(status,48,1310,21,accent,450);txt('VESALAPORRA.CAT',1032,1310,22,white,390,'right')
 ctx.restore()
 return index
}

// Original instrumental loop, with a cue at each scene change.
export function soundtrack(list,rate=44100){
 const total=duration(list),buf=new Float32Array(Math.ceil(total*rate)),beat=60/144
 function hit(at,len,freq,amp,kind){
 const n=Math.min(Math.floor(rate*len),buf.length-Math.floor(at*rate)),start=Math.floor(at*rate)
 let seed=127
 for(let i=0;i<n;i++){
 const t=i/rate,x=6.283185*freq*t
 const wave=kind===1?Math.sin(x+11*(1-Math.exp(-45*t))):kind===2?((seed=seed*16807%2147483647)/1073741824-1):Math.sin(x)+.34*Math.sin(2*x)+.16*Math.sin(3*x)
 buf[start+i]+=amp*wave*Math.min(1,t*280)*Math.exp(-5*t/len)*Math.min(1,(total-at-t)*2)
 }}
 for(let j=0;j*beat/2<total;j++){
 const t=j*beat/2,k=j%8,root=[50,46,53,48,50,46,43,45][Math.floor(j/8)%8]
 const f=m=>440*2**((m-69)/12),third=[50,43].includes(root)?3:4
 if(k%2===0)hit(t,.33,49,.33,1)
 if(k===2||k===6)hit(t,.18,0,.13,2)
 if(k%2)hit(t,.09,0,.07,2)
 if(k===0||k===3||k===5)hit(t,.61,f(root-12),.19)
 hit(t,.41,f(root+[0,7,12,third+12,7,12,19,7][k]+(Math.floor(j/32)%2?12:0)),.11)
 }
 let t=0
 for(const c of list){hit(t,.68,880,.084);hit(t+.11,.7,1320,.06);t+=c.secs}
 return buf
}
