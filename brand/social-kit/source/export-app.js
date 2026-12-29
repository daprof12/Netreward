// Runs inside art.html. Turns a sample post or video into the editable form that the CRM's social studio uses.
function exportDesign(id){
 const V=typeof VIDEOS!=='undefined'?VIDEOS[id]:null,ab=document.querySelector('.ab'),o=ab.getBoundingClientRect();
 const hex=c=>{const m=c.match(/[\d.]+/g)?.map(Number);if(!m)return null;const a=m[3]??1;if(!a)return null;return '#'+m.slice(0,3).map(n=>Math.round(n).toString(16).padStart(2,'0')).join('')+(a<1?Math.round(a*255).toString(16).padStart(2,'0'):'')};
 const R=n=>Math.round(n*10)/10;const iconOf=s=>Object.keys(ICON).find(k=>ICON[k].match(/>(.*)<\/svg>/s)[1].replace(/\s*\/>|><\/\w+>/g,'')===s.innerHTML.replace(/\s*\/>|><\/\w+>/g,''));
 const page=(root,bg,dur)=>{const els=[];let g=0;const box=e=>{const r=e.getBoundingClientRect();return{x:R(r.left-o.left),y:R(r.top-o.top),w:R(r.width),h:R(r.height)}};
  const walk=(e,c)=>{if(e.nodeType!==1||getComputedStyle(e).display==='none')return;const s=getComputedStyle(e),z=e.currentCSSZoom||1;c={...c,op:c.op*(+s.opacity)};
   if(e.matches('.rc,.btn,.chip,.brand,.dots'))c.g=c.g||'g'+(++g);if(e.dataset.fx&&!c.off){c.fx=e.dataset.fx;c.at=+e.dataset.t}
   const add=x=>{const y={...x};if(c.op<.995)y.op=R(c.op*100)/100;if(c.g)y.g=c.g;if(c.fx){y.fx=c.fx;y.at=c.at}els.push(y)};
   if(e.tagName==='svg'||e.tagName==='SVG'){const b=box(e);
    if(e.matches('.lat'))return add({t:'art',name:'lattice',...b,color:hex(s.stroke)});if(e.matches('.cube'))return add({t:'art',name:'cube',...b});if(e.matches('.ic'))return add({t:'art',name:iconOf(e),...b,color:hex(s.color)});
    if(e.closest('.brand'))return add({t:'art',name:'mark',...b,...(e.closest('.g-lime')?{ring:'#ffffff'}:{})});
    if(e.getAttribute('font-family')){if(id==='chart-bars')return add({t:'chart',kind:'bars',...b,data:[['Mon',4],['Tue',6],['Wed',3],['Thu',7],['Fri',9],['Sat',14],['Sun',11]],hi:5});return add({t:'chart',kind:'line',...b,data:[0,3,7,12,18,25,33,42,50,57,63,68,74,78].map((v,i)=>[String(i+1),v]),hi:8})}
    return add({t:'art',name:'lines',...b,color:'#ffffff'})}
   if(id==='chart-rows'&&e.matches('.at')&&/0 8px 8px 0/.test(e.innerHTML))return add({t:'chart',kind:'rows',...box(e),data:[['Film',95,'film'],['Game',45,'game'],['Browsing',30,'globe'],['Music',20,'music']],unit:'min',hi:0});
   if(e!==root){const f=hex(s.backgroundColor),gr=s.backgroundImage!=='none';if(f||gr)add({t:'box',...box(e),fill:f||'#1ca404',...(gr?{grad:['#6fd41c','#1ca404','#008c00']}:{}),r:R(Math.min(parseFloat(s.borderTopLeftRadius)*z||0,1e3)),...(s.boxShadow!=='none'&&!e.matches('.brand svg')?{shadow:1}:{})});
    const bt=parseFloat(s.borderTopWidth);if(bt&&s.borderTopStyle!=='none'){const b=box(e);add({t:'box',x:b.x,y:b.y,w:b.w,h:bt*z,fill:hex(s.borderTopColor),r:0})}}
   let run=null;const flush=()=>{if(!run)return;const q=run;run=null;const txt=q.txt.replace(/[ \t\n]+/g,' ').replace(/ ?\u0001 ?/g,'\n').trim();if(!txt)return;const rs=[...q.r.getClientRects()].filter(r=>r.width>1);if(!rs.length)return;const l=Math.min(...rs.map(r=>r.left)),rt=Math.max(...rs.map(r=>r.right)),top=Math.min(...rs.map(r=>r.top)),lineTops=[...new Set(rs.map(r=>Math.round(r.top/4)))];
     const cs=q.cs,fs=parseFloat(cs.fontSize)*z,lh=cs.lineHeight==='normal'?1.25:parseFloat(cs.lineHeight)*z/fs,mid=rs[0].top+rs[0].height/2;const ctr=cs.textAlign==='center'&&!/flex/.test(cs.display),lead=/^\s/.test(q.txt)&&!ctr?fs*.24:0,B=q.block.getBoundingClientRect();
     add({t:'text',text:txt,x:R((ctr?B.left:l+lead)-o.left),y:R(mid-lh*fs/2-o.top),w:R(ctr?B.width:rt-l+Math.max(6,fs*.12)),size:R(fs),font:/Outfit/.test(cs.fontFamily)?'Outfit':'Inter',weight:+cs.fontWeight,color:hex(cs.color),lh:Math.round(lh*1000)/1000,...(parseFloat(cs.letterSpacing)?{ls:Math.round(parseFloat(cs.letterSpacing)*z/fs*1000)/1000}:{}),...(ctr?{align:'center'}:cs.textAlign==='right'?{align:'right'}:{}),...(q.count?{count:q.count}:{})})};
   for(const n of e.childNodes){if(n.nodeType===3){if(!n.textContent.trim()&&!run)continue;if(!run){run={txt:'',r:document.createRange(),cs:s,block:e};run.r.setStart(n,0)}run.txt+=n.textContent;run.r.setEnd(n,n.length)}
    else if(n.nodeName==='BR'){if(run)run.txt+='\u0001'}
    else if(n.dataset?.count){if(!run){run={txt:'',r:document.createRange(),cs:s,block:e};run.r.setStart(n,0)}const[a,b]=n.dataset.count.split(',').map(Number);run.txt+='{n}';run.count=[a,b];run.r.setEnd(n,n.childNodes.length)}
    else{flush();walk(n,c)}}
   flush()};
  walk(root,{op:1,g:null});return{bg,dur,els}};
 if(!V){return{w:Math.round(o.width),h:Math.round(o.height),pages:[page(ab,hex(getComputedStyle(ab).backgroundColor),4)]}}
 const pages=[];for(const s of document.querySelectorAll('section')){const a=+s.dataset.a,b=+s.dataset.b;tick(b-.02);for(const e of s.querySelectorAll('[data-fx]')){e.style.transform='none';e.style.opacity=1}const l=s.querySelector('.lat');if(l)l.style.transform='none';s.style.clipPath='none';pages.push(page(s,hex(getComputedStyle(s).backgroundColor),Math.round((b-a)*10)/10))}
 return{w:V.w,h:V.h,sound:1,pages}}
