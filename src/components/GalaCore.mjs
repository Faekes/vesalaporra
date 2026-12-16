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
 if(podium.length)for(const k of ['Cursa TOP 20','Podi'])add(k,d.closed?({apertura:'Campió de l’Apertura',clausura:'Campió del Clausura',general:'Campió de temporada'})[scope]:'Líder provisional',podium.slice(0,1),'','champion',10)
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
 if(type==='champion'){
 const hero=rows[0],pi=Math.PI,ta=pi*2
 const pulse=ease(Math.min(1,t/1.1))
 const rand=n=>{const x=Math.sin(91.345*n+1.23)*47231;return x-Math.floor(x)}
 const shine=ctx.createRadialGradient(540,611,35,540,611,660)
 shine.addColorStop(0,'#e3972877');shine.addColorStop(.52,'#80234d55');shine.addColorStop(1,'#29162000')
 rect(0,90,1080,1170,shine)
 function line(a,b,x,y,width,color){
 ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(x,y);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
 }
 ctx.save();ctx.globalCompositeOperation='lighter'
 for(let i=0;i<17;i++){
 const age=t-.64-i*.54, x=i%2?804+rand(i+8)*189:66+rand(i+8)*206,y=154+rand(i+3)*548
 if(age<-.64||age>1.92)continue
 if(age<0){const ly=y+930*age*age*2.35;line(x,ly,x,ly+110,3,'#ffb943');rect(x-3,ly-3,6,9,white);continue}
 const color=['#ffcb51','#4185ff','#ff3567','#ffe99e','#4ebcff'][i%5]
 const reach=140+rand(i*71)*160
 for(let j=0;j<68;j++){
 const a=ta*j/68+rand(i*31+j)*.11,v=reach*(.42+.69*rand(i*68+j))
 const dx=Math.cos(a)*v,dy=Math.sin(a)*v,k=1-Math.exp(-2.2*age),prev=1-Math.exp(-2.2*Math.max(0,age-.095))
 ctx.globalAlpha=Math.max(0,1-age/1.92)*(.55+.45*Math.cos(21*age+j)**2)
 const px=x+k*dx,py=y+k*dy+83*age*age
 line(x+prev*dx,y+prev*dy+83*(age-.095)**2,px,py,2.4,color)
 rect(px-1.6,py-1.6,3.2,3.2,'#fff6b8')
 }
 }
 ctx.restore()
 ctx.save();ctx.translate(540,747+(1-pulse)*240);ctx.scale(.72+.28*pulse,.72+.28*pulse)
 function metal(w){
 const g=ctx.createLinearGradient(-w,0,w,0)
 ;['#8f4006','#ffd873','#fff7cc','#e89d27','#a75307','#ffe388','#fffcde','#d9911c','#8b4106'].forEach((col,i)=>g.addColorStop(i/8,col))
 return g}
 function fill(color){ctx.fillStyle=color;ctx.fill()}
 function ellipse(y,w,h,color){ctx.beginPath();ctx.ellipse(0,y,w,h,0,0,ta);fill(color)}
 for(const dir of [-1,1]){
 ctx.save();ctx.scale(dir,1)
 for(const [width,col] of [[37,'#763808'],[30,metal(333)],[5,'#fff3b7']]){
 ctx.beginPath();ctx.moveTo(184,-148);ctx.bezierCurveTo(407,-264,369,29,116,46);ctx.lineWidth=width;ctx.strokeStyle=col;ctx.stroke()
 }
 for(let j=0;j<2;j++){
 const x=269+29*j,swing=13*Math.sin(t*3+j)
 ctx.beginPath();ctx.moveTo(x,-168);ctx.bezierCurveTo(x-3,-82,x+97+swing,6,x+69+swing,162-j*26)
 ctx.lineTo(x+89+swing,142-j*26);ctx.lineTo(x+105+swing,166-j*26);ctx.bezierCurveTo(x+123+swing,30,x+35,-61,x+31,-168);ctx.closePath()
 fill(j?'#ce164a':'#226af2')
 }
 ctx.restore()
 }
 rect(-140,163,280,62,'#090d1c',9);rect(-141,166,282,7,metal(141),3);rect(-156,218,312,9,metal(156),4)
 rect(-84,181,168,29,metal(84),4);txt('V E S A L A P O R R A',0,196,13,ink,145,'center')
 ctx.beginPath();ctx.moveTo(-225,-161);ctx.bezierCurveTo(-207,79,-34,24,-33,93);ctx.quadraticCurveTo(-35,146,-114,154);ctx.lineTo(114,154);ctx.quadraticCurveTo(35,146,33,93);ctx.bezierCurveTo(34,24,207,79,225,-161);ctx.closePath();fill(metal(225))
 ellipse(-160,226,28,'#ffedaa');ellipse(-161,213,18,'#8e410b')
 rect(-118,150,236,16,metal(118),7);rect(-56,88,112,17,metal(56),8)
 txt('1',0,-43,92,'#743603',136,'center');txt('1',-2,-46,92,'#fff0ad',136,'center')
 ctx.restore()
 ctx.save();ctx.globalAlpha=pulse
 rect(207,106,666,76,'#07152eeb',38)
 txt(title.toUpperCase(),540,146,44,gold,610,'center')
 const r=160+6*Math.sin(t*2.8)
 ctx.beginPath();ctx.arc(540,383,r+10,0,ta);fill('#ffdc71')
 face(hero,540,383,r,accent)
 rect(79,1005,922,224,'#09162de8',38)
 txt(hero.name,540,1083,83,white,851,'center')
 txt(hero.value,540,1177,47,gold,805,'center')
 ctx.restore()
 for(let j=0;j<90;j++){
 const y=((rand(j+500)*1560+166*t)%1560)-100,x=rand(j+300)*1080+Math.sin(j+t*3)*58
 if((x>259&&x<821)||y<101||y>1245)continue
 ctx.save();ctx.translate(x,y);ctx.rotate(j+2*t);rect(-4,-9,8*Math.cos(t*4+j),18,[gold,'#247fff','#f42355'][j%3]);ctx.restore()
 }
 }else if(race){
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
 txt((card.section||key).toUpperCase(),50,183,30,accent,940)
 rect(48,1260,984,4,'#29304d')
 rect(48,1260,984*time/duration(list),4,accent)
 if(type==='intro'){
 for(let j=0;j<90;j++){const v=(j*237+time*125)%1440;rect((j*373)%1080,v,5,13,j%2?'#ffcd5988':'#dd275788')}
 for(const [x,y] of [[315,497],[540,426],[765,497]]){
 const z=x===540?1.24:1
 ctx.save();ctx.translate(x,y+30*(1-anim));ctx.scale(z,z)
 ctx.beginPath();ctx.moveTo(-92,-52);ctx.lineTo(-42,-17);ctx.lineTo(0,-95);ctx.lineTo(42,-17);ctx.lineTo(92,-52);ctx.lineTo(75,35);ctx.lineTo(-75,35);ctx.closePath()
 ctx.fillStyle=x===540?gold:'#a9c5eb';ctx.fill();rect(-75,47,150,13,ctx.fillStyle,6);ctx.restore()
 }
 txt(title,540,714+40*(1-anim),104,white,976,'center')
 txt('ELS PODIS DE L’APERTURA',540,842,43,gold,970,'center')
 txt(sub,540,1010,32,white,950,'center')
 }else if(type==='quizlist'){
 txt(title,46,282,76,white,980);txt(sub,50,367,31,muted,975)
 rows.forEach((p,i)=>{let y=475+i*96,x=44+75*(1-ease(Math.max(0,Math.min(1,(t-i*.05)/.45))))
 rect(x,y-42,992,84,'#142944',13)
 txt(p.game,x+20,y,26,muted,327);face(p,x+397,y,34,cyan);txt(p.name,x+450,y,27,white,370);txt(p.points+' pts',x+971,y,28,gold,130,'right')})
 }else if(type==='title'){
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
  if(u.avg)txt('Mitjana '+u.avg.replace('.',','),x,1162,27,muted,270,'center')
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
 const status=card.provisional|| (model.scope==='clausura'&&race?'DESEMPATS RECONSTRUÏTS':!model.closed?'PROVISIONAL':key.startsWith('Les Notes')&&model.openNotes?'VOTACIÓ OBERTA':'RESULTATS FINALS')
 txt(status,48,1310,21,accent,450);txt('VESALAPORRA.CAT',1032,1310,22,white,390,'right')
 ctx.restore()
 return index
}

// Procedural stadium cues and firework bursts, independent of the selected song.
export function soundtrack(list,rate=44100){
 const total=duration(list),buf=new Float32Array(Math.ceil(total*rate))
 let seed=79
 const noise=()=>((seed=seed*16807%2147483647)/1073741824-1)
 function burst(at,length,loud,kind){
  const start=Math.floor(rate*at)
  let low=0,mid=0
  for(let i=0;i<length*rate&&i+start<buf.length;i++){
   const t=i/rate,v=t/length,x=noise()
   low+=.032*(x-low);mid+=.26*(x-mid)
   const wave=kind===0?(2*low+.27*mid)*Math.sin(Math.PI*v)**3:kind===1?Math.sin(6.283*t*(690+630*t))*Math.sin(Math.PI*v)**2*.12:kind===2?(low*3.1+Math.sin(320*t+7*(1-Math.exp(-60*t)))*.52)*Math.exp(-5*v)+mid*.25*Math.exp(-2*v):mid*(noise()>.992?.8:.1)*(1-v)
   buf[start+i]+=loud*wave*Math.min(1,i/180)*Math.min(1,(buf.length-start-i)/7500)
  }
 }
 let start=0
 for(const card of list){
  if(card.type==='champion'){
   for(let i=0;i<17;i++){const t=start+i*.54;burst(t,.64,.27,1);burst(t+.64,1.3,.28,2);burst(t+.79,1.3,.5,3)}
  }else burst(start,.78,.28,0)
  start+=card.secs
 }
 return buf
}

