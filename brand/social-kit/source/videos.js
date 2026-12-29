// NetReward social kit: the sample videos. Change the words here, then run "node make.mjs videos".
// A scene runs from "a" to "b" seconds. Inside it, fx(kind, start, html) brings something in after "start" seconds.
// Kinds: up, pop, left, draw (lattice lines), drop. count(from, to, start) is a number that runs up.
const fx=(k,t,html,st='')=>`<div data-fx="${k}" data-t="${t}" style="${st}">${html}</div>`;
const fxAt=(k,t,x,y,w,html,st='')=>`<div class="at" data-fx="${k}" data-t="${t}" style="left:${x}px;top:${y}px;${w?`width:${w}px;`:''}${st}">${html}</div>`;
const count=(a,b,t)=>`<span data-count="${a},${b},${t}">${a}</span>`;
const scene=(a,b,g,html)=>`<section class="g-${g}" data-a="${a}" data-b="${b}" style="position:absolute;inset:0;overflow:hidden;background:var(--bg);color:var(--fg)">${html}</section>`;
const end=(a,b,W,H,big)=>{const x=W/2,s=big?360:300;return scene(a,b,'lime',lattice(W/2-H*.42,-H*.02,H*.84,.3)+at(0,big?290:70,W,`<div style="display:inline-block">${brand(big?60:46)}</div>`,'text-align:center')+cubeAt('drop',.05,x-s/2,big?460:160,s)+fxAt('up',.45,0,big?1040:590,W,h(big?98:104,'Earn for the internet<br>you already use'),'text-align:center')+fxAt('pop',.9,0,big?1360:840,W,btn('Join the waitlist',`font-size:${big?48:40}px`),'text-align:center')+fxAt('up',1.2,0,big?1500:950,W,`<b style="font:700 ${big?42:34}px Outfit">netreward.online</b>`,'text-align:center'))};
const cubeAt=(k,t,x,y,s)=>fxAt(k,t,x,y,s,cube(0,0,s),`height:${s*1.46}px`);
const moment=(a,b,g,time,title,row,from,add)=>scene(a,b,g,lattice(120,720,1150,.3)+fxAt('up',.05,80,290,0,`<div style="font:700 64px Outfit;opacity:.9">${time}</div>`)+fxAt('up',.15,80,390,920,h(146,title))+fxAt('left',.55,80,860,736,receipt([row]),'zoom:1.25;left:64px;top:688px')+cubeAt('drop',.95,690,1010,280)+fxAt('up',.4,80,1170,560,`<div style="font:500 36px Inter">Earned today</div><div style="font:800 130px/1 Outfit">${count(from,from+add,1.05)}<span style="font-size:60px"> NRT</span></div>`)+at(80,1440,700,`<div style="font:500 30px Inter">Example of one day</div>`));
const xstep=(a,b,g,n,title,text,vis)=>scene(a,b,g,lattice(980,-120,1050,.3)+brand(44,'position:absolute;left:110px;top:90px')+at(110,300,860,fx('up',.1,h(124,title))+fx('up',.3,p(42,text),'margin-top:44px;width:760px'))+vis+`<div class="at" style="left:110px;bottom:96px">${step(n,4)}</div>`);
const VIDEOS={
'reel-day':{t:'Reel: one day online',w:1080,h:1920,len:14,cover:7,sound:1,hits:[2.95+0,5.75,8.55],html:()=>
 scene(0,1.9,'ink',lattice(60,560,1100,.3)+fxAt('up',0,80,480,920,h(176,'You were online all day.'))+fxAt('up',.7,80,1080,800,p(56,'What did you get for it?')))
 +moment(1.9,4.7,'mist','07:40','Browsed at home',['wifi','Home internet','+2 NRT'],0,2)
 +moment(4.7,7.5,'lime','13:05','Played for 45 minutes',['game','Game','+3 NRT'],2,3)
 +moment(7.5,10.3,'deep','21:10','Watched a film',['film','Streaming','+4 NRT'],5,4)
 +end(10.3,14,1080,1920,1)},
'short-rule':{t:'Short: use counts, downloads do not',w:1080,h:1920,len:9.5,cover:4.8,sound:1,hits:[4.35],html:()=>
 scene(0,2.7,'mist',fxAt('up',0,80,330,920,h(160,'You download a game.'))+fxAt('left',.5,64,690,736,receipt([['down','Installed the game','0 NRT',1]]),'zoom:1.25')+fxAt('up',1.1,80,1090,800,p(60,'You earn nothing.','color:var(--ink);font-weight:600')))
 +scene(2.7,6.1,'lime',lattice(120,700,1150,.35)+fxAt('up',0,80,330,920,h(160,'You play it.'))+fxAt('left',.5,64,500,736,receipt([['game','Played for 45 minutes','+3 NRT']]),'zoom:1.25')+cubeAt('drop',1.4,600,960,380)+fxAt('up',1.2,80,1010,520,p(60,'Now it counts.','color:var(--ink);font-weight:600'))+at(80,1440,500,'<div style="font:500 30px Inter">Example amount</div>'))
 +end(6.1,9.5,1080,1920,1)},
'video-how-it-works':{t:'Video: how it works',w:1920,h:1080,len:19,cover:13.6,sound:1,hits:[7.2,12.7,13.0,13.3],html:()=>
 scene(0,2.4,'ink',lattice(980,-120,1050,.3)+brand(44,'position:absolute;left:110px;top:90px')+fxAt('up',.05,110,350,1100,h(168,'How do you earn NRT?'))+cubeAt('drop',.5,1300,320,330))
 +xstep(2.4,5.8,'mist',0,'A service sets a budget','It wants to reward the people who really use it.',fxAt('left',.5,1080,360,700,`<div class="rc" style="padding:46px;border-radius:44px"><div style="padding:0;font-size:36px"><i style="width:96px;height:96px;font-size:50px">${icon('server')}</i><span>Campaign budget</span></div><div style="border:0;padding:26px 0 0;font:800 96px/1 Outfit"><span>${count(0,100000,.7)}<small style="font-size:44px"> NRT</small></span></div><div class="sum" style="padding-bottom:0;border:0"><span>Example campaign</span></div></div>`))
 +xstep(5.8,9.2,'lime',1,'You join the campaign','You see the rate before you join, and you can leave at any time.',fxAt('left',.45,1080,370,700,`<div class="rc" style="padding:46px;border-radius:44px"><div style="padding:0;font-size:38px"><i style="width:110px;height:110px;font-size:56px;border-radius:30px">${icon('film')}</i><span><b style="color:var(--ink);display:block">Example Films</b>4 NRT per film</span></div><div style="border:0;padding:34px 0 0" data-fx="pop" data-t="1.4"><div class="btn" style="--btn:#0a6b04;--btnfg:#fff;width:100%;justify-content:center">${icon('check')}Joined</div></div></div>`))
 +xstep(9.2,11.9,'ink',2,'You use it as usual','Watch, play or browse. No extra tasks.',fxAt('pop',.4,1080,330,0,chip('film','Streaming','font-size:52px'))+fxAt('pop',.6,1260,460,0,chip('game','Games','font-size:52px'))+fxAt('pop',.8,1080,590,0,chip('wifi','Home internet','font-size:52px'))+fxAt('pop',1,1360,720,0,chip('phone','Apps','font-size:52px')))
 +xstep(11.9,15.4,'mist',3,'You get NRT','Spend it, trade it or withdraw it.',at(1040,330,760,`<div class="rc" style="font-size:36px">${DAY.map(([i,t,v],k)=>`<div data-fx="left" data-t="${.6+k*.3}"><i>${icon(i)}</i><span>${t}</span><b>${v}</b></div>`).join('')}<div class="sum"><span>Example of one day</span><b>Total ${count(0,9,.8)} NRT</b></div></div>`))
 +end(15.4,19,1920,1080,0)},
};
let V;
function startVideo(id){V=VIDEOS[id];document.getElementById('r').innerHTML=board(V.w,V.h,'ink',V.html());tick(0)}
const ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),4);
const bounce=x=>{x=Math.min(1,Math.max(0,x));return x===0?0:1+2.2*Math.pow(x-1,3)+1.2*Math.pow(x-1,2)};
// draws the picture of second t; the same second always gives the same picture
function tick(t){for(const s of document.querySelectorAll('section')){const a=+s.dataset.a,b=+s.dataset.b,l=t-a,on=l>=0&&t<b+.4;s.style.visibility=on?'visible':'hidden';if(!on)continue;
 s.style.clipPath=a?`inset(${(1-ease(l/.4))*100}% 0 0 0)`:'none';
 const lt=s.querySelector('.lat');if(lt)lt.style.transform=`rotate(${(l*1.4-2).toFixed(3)}deg) scale(${(1+l*.012).toFixed(4)})`;
 for(const e of s.querySelectorAll('[data-fx]')){const x=l-e.dataset.t-(a?.15:-.25),k=e.dataset.fx,u=ease(x/.6);let tr='';e.style.opacity=k==='drop'?(x>0?1:0):Math.min(1,Math.max(0,x/.18));
  if(k==='up')tr=`translateY(${(1-u)*90}px)`;if(k==='left')tr=`translateX(${(1-u)*260}px)`;if(k==='pop')tr=`scale(${.6+.4*bounce(x/.45)})`;
  if(k==='drop'){const d=Math.max(0,x),f=d<.32?Math.pow(d/.32,2):1,sq=d>=.32?Math.exp(-(d-.32)*9)*Math.cos((d-.32)*24)*.13:0,fl=d>.9?Math.sin((d-.9)*2.4)*9:0;tr=`translateY(${-(1-f)*1100-fl}px) scale(${1+sq},${1-sq})`;e.style.transformOrigin='50% 100%'}
  e.style.transform=tr}
 for(const c of s.querySelectorAll('[data-count]')){const[f,o,d]=c.dataset.count.split(',').map(Number);c.textContent=Math.round(f+(o-f)*ease((l-d-.15)/.7)).toLocaleString('en')}}}
