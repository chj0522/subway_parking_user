(() => {
  const track = document.querySelector('.destination-track');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const places = [
    {name:'지하철',kind:'station',href:'station-map.html',lines:'서울 지하철 노선도에서 역을 선택하세요.',color:'#6bdeff',number:'01',label:'SEOUL METRO',action:'지하철 노선도 보기',tags:'강남역 · 여의도역'},
    {name:'주차장',kind:'parking',href:'parking-map.html',lines:'여의도 한강공원에서 주차장을 선택하세요.',color:'#7cd8c2',number:'02',label:'HANGANG PARK',action:'여의도 한강공원 보기',tags:'여의도 한강공원 · 제1·3주차장'}
  ];
  function art(place) {
    const parking = place.kind === 'parking';
    const buildings = Array.from({length:8},(_,i)=>{
      const x=25+i*35,y=55+(i%3)*15,h=25+(i*17)%65;
      return `<g opacity="${.3+i%3*.15}"><path d="M${x} ${y+85}v-${h}l14 -8 17 10v${h}l-15 8Z" fill="#1c4057" stroke="#49758b" stroke-width=".6"/><path d="M${x+14} ${y+77-h}v${h}l17 10v-${h}" fill="#0b2638"/>${Array.from({length:4},(_,j)=>`<path d="M${x+3} ${y+83-h+j*8}l8 -4" stroke="${place.color}" opacity=".5"/>`).join('')}</g>`;
    }).join('');
    const main = parking ? `<path d="M30 158l146 -70 106 64 -145 74Z" fill="#244d61" stroke="${place.color}"/><path d="M30 158v10l107 66v-8m0 8 145 -74v-8" fill="#0a2438" stroke="#41748c"/>
      ${Array.from({length:7},(_,i)=>`<path d="M${52+i*18} ${153-i*8.6}l31 19m-19 9 31 19" stroke="#90b3be" stroke-width="1"/>`).join('')}
      ${Array.from({length:9},(_,i)=>{const x=62+(i%5)*25,y=149-(i%5)*12+(i>4?35:0);return `<g transform="translate(${x} ${y})"><path d="M-9 0l9 -4 14 8 -9 5Z" fill="${i%3===0?place.color:'#aac0cd'}"/><path d="M-9 0v5l14 9v-5m0 5 9 -5v-5" fill="#477085"/></g>`;}).join('')}
      <path d="M222 141V92" stroke="#b3d8e6" stroke-width="3"/><path d="M207 76h30v29h-30Z" fill="${place.color}"/><text x="222" y="98" text-anchor="middle" fill="#10283c" font-size="22" font-weight="700">P</text>` :
      `<path d="M20 190l218 -105M32 202 250 97" stroke="#173a51" stroke-width="17"/><path d="M20 190l218 -105M32 202 250 97" stroke="${place.color}" stroke-width="2"/>
      <path d="M90 160l92 -44 48 28 -93 46Z" fill="#31566d" stroke="#5b879e"/><path d="M90 160v13l47 29v-12m0 12 93 -46v-12" fill="#102c43" stroke="#3a5f76"/>
      <path d="M105 141l92 -45 39 23 -92 45Z" fill="${place.color}" opacity=".8"/><path d="M105 141v8l39 24v-9m0 9 92 -46v-8" fill="#24576d"/>
      <path d="M112 147v23m108 -47v24" stroke="#7daec1" stroke-width="2"/>
      <g transform="translate(56 177)"><path d="M0 0l71 -34 16 8 -71 35Z" fill="#d0e7ed"/><path d="M0 0v9l16 9v-9m0 9 71 -35v-9" fill="#6da4bc"/><path d="M8 2l62 -30" stroke="#14384f" stroke-width="5" stroke-dasharray="8 3"/></g>
      <circle cx="184" cy="80" r="5" fill="${place.color}"/><path d="M184 86v25" stroke="${place.color}"/><ellipse cx="184" cy="113" rx="13" ry="6" fill="none" stroke="${place.color}"/>`;
    return `<svg viewBox="0 0 310 240" aria-hidden="true"><defs><pattern id="grid-${place.number}" width="30" height="18" patternUnits="userSpaceOnUse" patternTransform="skewY(-25)"><path d="M30 0H0V18" fill="none" stroke="#254255" stroke-width=".5"/></pattern></defs><rect width="310" height="240" fill="url(#grid-${place.number})"/>${buildings}${main}<circle cx="184" cy="80" r="19" fill="none" stroke="${place.color}" opacity=".18"/></svg>`;
  }
  function renderCards() {
    const visible=places;
    track.innerHTML=visible.map(p=>`<a class="place-card service-card" href="${p.href}" aria-label="${p.name} · ${p.action}"><span class="hover-name">${p.name} ↗</span><div class="card-art">${art(p)}<span class="service-coordinate">SEOUL / ${p.number}</span></div><div class="card-copy"><div class="card-index"><span>${p.label}</span><span>${p.number} / ${String(places.length).padStart(2,'0')}</span></div><h3>${p.name}</h3><p>${p.lines}</p><div class="service-tags">${p.tags}</div><div class="card-action"><span>${p.action}</span><b>↗</b></div></div></a>`).join('');
    track.scrollLeft=0;
    document.querySelector('#collection-count').textContent=`01 — ${String(visible.length).padStart(2,'0')}`;
    updateProgress();
  }
  function updateProgress(){const bar=document.querySelector('.track-progress i');const ratio=track.clientWidth/Math.max(track.scrollWidth,1);bar.style.width=`${Math.min(100,ratio*100)}%`;bar.style.marginLeft=`${track.scrollWidth<=track.clientWidth?0:(track.scrollLeft/(track.scrollWidth-track.clientWidth))*(100-ratio*100)}%`;}
  track.addEventListener('scroll',updateProgress,{passive:true});
  track.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&track.scrollWidth>track.clientWidth){const next=Math.max(0,Math.min(track.scrollWidth-track.clientWidth,track.scrollLeft+e.deltaY));if(next!==track.scrollLeft){e.preventDefault();track.scrollLeft=next;}}},{passive:false});
  let drag = null, dragged = false;
  track.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0)return;drag={x:e.clientX,scroll:track.scrollLeft};dragged=false;});
  window.addEventListener('pointermove',e=>{if(!drag)return;const delta=e.clientX-drag.x;if(Math.abs(delta)>6){dragged=true;track.classList.add('dragging');track.scrollLeft=drag.scroll-delta;}});
  window.addEventListener('pointerup',()=>{drag=null;track.classList.remove('dragging');});
  track.addEventListener('click',e=>{if(dragged){e.preventDefault();dragged=false;}},true);
  track.addEventListener('dragstart',e=>e.preventDefault());
  track.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const cards=[...track.querySelectorAll('a')],i=cards.indexOf(document.activeElement);cards[Math.max(0,Math.min(cards.length-1,i+(e.key==='ArrowRight'?1:-1)))]?.focus();}});
  document.querySelector('#previous').onclick=()=>track.scrollBy({left:-330,behavior:reduced?'instant':'smooth'});
  document.querySelector('#next').onclick=()=>track.scrollBy({left:330,behavior:reduced?'instant':'smooth'});

  new ResizeObserver(updateProgress).observe(track);
  renderCards();
  if(!reduced)track.classList.add('reveal');
})();
