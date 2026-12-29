// NetReward social kit: small building blocks. Each one returns HTML.
const LINES='M258 160H413V392L258 456L103 392V160ZM258 158L179 210L103 160L152 268L103 392L179 340L258 381M258 158L337 210L413 160L364 268L413 392L337 340L258 381M258 456L179 340L152 268L179 210L258 268L179 340M258 456L337 340L364 268L337 210L258 268L337 340M258 158V456M152 268H364';
const BOW='M258 158C218 144 156 120 156 91C156 73 179 66 199 72C225 81 241 116 258 158M258 158C298 144 360 120 360 91C360 73 337 66 317 72C291 81 275 116 258 158';
const NODES=[[258,158,17],[102,162,15],[414,162,15],[179,210,13],[337,210,13],[152,268,13],[258,268,14],[364,268,13],[179,340,13],[337,340,13],[103,392,15],[413,392,15],[258,381,13],[258,454,16]];
let uid=0;
const dots=NODES.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
const mark=()=>{const g='g'+uid++;return `<svg viewBox="0 0 512 512"><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#6fd41c"/><stop offset=".55" stop-color="#1ca404"/><stop offset="1" stop-color="#008c00"/></linearGradient><rect width="512" height="512" rx="100" fill="url(#${g})"/><g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="13" d="${LINES}"/><path stroke-width="15" d="${BOW}"/></g><g fill="#fff">${dots}</g></svg>`};
const brand=(s=40,st='')=>`<div class="brand" style="--s:${s}px;${st}">${mark()}NetReward</div>`;
const lattice=(x,y,s,o=.3)=>`<svg class="lat" viewBox="80 50 356 420" style="left:${x}px;top:${y}px;width:${s}px;opacity:${o}"><path stroke-width="7" d="${LINES}"/><path stroke-width="8" d="${BOW}"/>${dots}</svg>`;
// The NRT cube: the box from the logo as a solid object. Light comes from the top left.
const cube=(x,y,s,cls='',st='')=>`<svg class="cube ${cls}" viewBox="0 -62 200 292" style="left:${x}px;top:${y}px;width:${s}px;${st}"><path fill="#b4f06a" d="M100 0 200 57 100 115 0 57Z"/><path fill="#2fb40f" d="M0 57 100 115V230L0 172Z"/><path fill="#0b7d05" d="M200 57 100 115V230L200 172Z"/><path fill="#fff" d="M39 80 61 92 161 35 139 23ZM161 80 139 92 39 35 61 23Z"/><path fill="#e3f7d3" d="M39 80 61 92V207L39 195Z"/><path fill="#bfe3ad" d="M161 80 139 92V207L161 195Z"/><path fill="none" stroke="#fff" stroke-width="11" stroke-linejoin="round" d="M100 57C74 48 34 32 34 5C34-13 52-20 66-15C86-8 94 24 100 57C106 24 114-8 134-15C148-20 166-13 166 5C166 32 126 48 100 57Z"/><path fill="none" stroke="#e3f7d3" stroke-width="4" opacity=".9" d="M0 57 100 115 200 57M100 115V230"/></svg>`;
const icon=k=>ICON[k];
const receipt=(rows,sum)=>`<div class="rc">${rows.map(([i,t,v,no])=>`<div class="${no?'no':''}"><i>${icon(i)}</i><span>${t}</span><b>${v}</b></div>`).join('')}${sum?`<div class="sum"><span>${sum[0]}</span><b>${sum[1]}</b></div>`:''}</div>`;
const btn=(t,st='')=>`<div class="btn" style="${st}">${t}${icon('arrow')}</div>`;
const chip=(i,t,st='')=>`<div class="chip" style="${st}">${icon(i)}${t}</div>`;
const foot=(r='',l='netreward.online')=>`<div class="foot"><span>${l}</span><span>${r}</span></div>`;
const step=(n,of)=>`<div class="dots">${Array.from({length:of},(_,i)=>`<i class="${i===n?'on':''}"></i>`).join('')}</div>`;
const at=(x,y,w,html,st='')=>`<div class="at" style="left:${x}px;top:${y}px;${w?`width:${w}px;`:''}${st}">${html}</div>`;
const h=(px,t,st='')=>`<h1 style="font-size:${px}px;${st}">${t}</h1>`;
const p=(px,t,st='')=>`<p style="font-size:${px}px;${st}">${t}</p>`;
const board=(w,hh,g,html,st='')=>`<div class="ab g-${g}" style="width:${w}px;height:${hh}px;${st}">${html}</div>`;
