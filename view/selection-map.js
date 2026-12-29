const root = document.querySelector("#selection-map");
const subway = document.body.dataset.screen === "station-map";
const legend = document.querySelector("#map-legend");
const theme = document.querySelector("#theme-toggle");
function setMapTheme(value) {
  document.body.dataset.theme = value;
  theme.checked = value === "dark";
  try { localStorage.setItem("station-theme",value); } catch {}
}
try { setMapTheme(localStorage.getItem("station-theme") === "light" ? "light" : "dark"); } catch { setMapTheme("dark"); }
theme.addEventListener("change",()=>setMapTheme(theme.checked?"dark":"light"));
const routes = [
  {name:"2호선",color:"#009b62",station:0,line:0,points:[[490,78],[790,78],[850,138],[850,385],[790,445],[550,445],[490,385],[490,78]],target:[690,445]},
  {name:"신분당선",color:"#ae263d",station:0,line:1,points:[[690,275],[690,570]],target:[690,445]},
  {name:"9호선",color:"#aa8a45",station:1,line:1,points:[[45,300],[225,300],[290,235],[390,235],[520,365],[920,365]],target:[290,235]}
];
const grayLines = [
  ["1호선","M90 40 L390 340 L390 560",210,143],["3호선","M550 35 L550 240 L800 490 L900 490",558,105],
  ["4호선","M390 35 L390 100 L620 330 L620 565",415,125],["6호선","M40 105 H220 L330 215 L460 215",85,95],
  ["7호선","M940 48 L940 265 L790 415 H460",948,260],["8호선","M920 50 V320 L970 370 V550",923,65],
  ["기타 노선","M40 410 H210 L340 540 H950",85,400]
];
const stationNode=(x,y,label)=>`<circle cx="${x}" cy="${y}" r="5" class="map-station-dot"/><text x="${x}" y="${y-12}" text-anchor="middle" class="map-label">${label}</text>`;
function linkNode(x,y,label,href) {
  return `<a href="${href}" aria-label="${label} 예측 상세"><circle cx="${x}" cy="${y}" r="23" class="map-target-halo"/><circle cx="${x}" cy="${y}" r="11" class="map-target-dot"/><rect x="${x-56}" y="${y+18}" width="112" height="32" rx="9" class="map-target-box"/><text x="${x}" y="${y+39}" text-anchor="middle" class="map-target-text">${label} →</text></a>`;
}
if(subway) {
  // The 3D station simulator is initialized by station-3d.js.
  root.innerHTML=`<svg viewBox="0 0 1000 600" class="selection-svg" aria-label="서울 지하철 개략 노선도">
  ${grayLines.map(([name,d,x,y])=>`<path d="${d}" class="inactive-route"/><text x="${x}" y="${y}" class="map-label muted">${name}</text>`).join("")}
  ${routes.map(route=>`<polyline points="${route.points.map(p=>p.join(",")).join(" ")}" fill="none" stroke="${route.color}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}
  ${stationNode(220,165,"영등포시장")}${stationNode(390,235,"여의나루")}${stationNode(225,300,"국회의사당")}${stationNode(520,365,"샛강")}${stationNode(550,445,"교대")}${stationNode(790,445,"역삼")}${stationNode(690,275,"신논현")}${stationNode(690,550,"양재")}
  ${routes.map((route,i)=>route.name==="5호선"?"":[0,1].map(direction=>`<g class="train-marker" data-route="${i}" data-direction="${direction}"><rect x="-13" y="-8" width="26" height="16" rx="5" fill="${route.color}" stroke="white" stroke-width="2"/><path d="M-6 -3 H4 V3 H-6Z" fill="white"/><path d="M7 0 L11 -3 V3Z" fill="white"/><title>${route.name} 접근 열차 (예시)</title></g>`).join("")).join("")}
  ${linkNode(290,235,"여의도역","station.html?target=1")}${linkNode(690,445,"강남역","station.html?target=0")}
  </svg>`;
  legend.innerHTML=routes.map(route=>`<span><i style="background:${route.color}"></i>${route.name}</span>`).join("")+'<span><i style="background:#8994a3"></i>기타 노선</span><span>▰ 접근 열차 (예시)</span>';
  const paths=[
    [[[550,445],[690,445]],[[790,445],[690,445]]],
    [[[690,275],[690,445]],[[690,550],[690,445]]],
    [[[220,165],[290,235]],[[390,235],[290,235]]],
    [[[225,300],[290,235]],[[390,235],[290,235]]]
  ];
  function updateTrains() {
    const now=new Date();
    root.querySelectorAll(".train-marker").forEach(marker=>{
      const routeIndex=Number(marker.dataset.route), direction=Number(marker.dataset.direction), route=routes[routeIndex];
      const {remaining}=nextExampleArrival(route.station,route.line,direction,now);
      const interval=arrivalSchedules[route.station][route.line][direction][0]*60;
      const t=1-remaining/interval;
      const [start,end]=paths[routeIndex][direction];
      const x=start[0]+(end[0]-start[0])*t, y=start[1]+(end[1]-start[1])*t;
      const angle=Math.atan2(end[1]-start[1],end[0]-start[0])*180/Math.PI;
      marker.style.transform=`translate(${x}px,${y}px) rotate(${angle}deg)`;
    });
  }
  updateTrains(); setInterval(updateTrains,1000);
  const live=document.createElement("section");live.className="five-line-panel";root.after(live);
  async function updateFiveLine() {
    try {
      const response=await fetch("http://127.0.0.1:8001/api/yeouido/arrivals");
      const data=await response.json();
      if(!response.ok)throw Error(data.detail);
      live.replaceChildren();
      const title=document.createElement("h3");title.textContent="5호선 여의도역 접근 열차 · 실제 위치";live.append(title);
      for(const train of data.trains){const p=document.createElement("p");p.textContent=[train.direction,train.destination,train.position,train.remaining_seconds==null?train.message:train.remaining_seconds+"초 후"].filter(Boolean).join(" · ");live.append(p);}
      if(!data.trains.length){const p=document.createElement("p");p.textContent="도착정보 없음";live.append(p);}
    }catch(error){live.textContent="5호선 실시간 열차 위치 · "+error.message;}
  }
  updateFiveLine();setInterval(updateFiveLine,30000);
} else {
  const repeat = (count, draw) => Array.from({length:count}, (_,i)=>draw(i)).join("");
  // Schematic projection along Yeouido's waterfront, west to east.
  const bank = "M-20 181 C140 179 280 162 380 193 S620 261 724 298 Q860 343 1020 390";
  function road(d,width=18,color="#879eaf") {
    return `<path d="${d}" stroke="#f8fbfc" stroke-width="${width+4}" fill="none"/>
      <path d="${d}" stroke="${color}" stroke-width="${width}" fill="none"/>
      <path d="${d}" stroke="white" stroke-width="1.5" stroke-dasharray="9 7" fill="none"/>`;
  }
  function label(x,y,name,size=16) {
    return `<text x="${x}" y="${y}" font-size="${size}" fill="#244b5a" stroke="#f7fcff" stroke-width="4" paint-order="stroke">${name}</text>`;
  }
  function tree(x,y,size=1) {
    return `<use href="#park-tree" transform="translate(${x} ${y}) scale(${size})"/>`;
  }
  function bridge(x,end,angle,name) {
    return `<g transform="translate(${x} 0)">
      <g transform="skewX(${angle})">
        <rect x="-9" width="36" height="${end}" fill="#185876" opacity=".22"/>
        ${repeat(Math.floor((end-60)/46),i=>`<path transform="translate(0 ${20+i*46})" d="M-13 0l-5 19h28l4 -19" fill="#668c9e" stroke="#accad2" stroke-width="3"/>`)}
        ${road("M0 -5V"+end,27)}
      </g>
      <g transform="translate(${45*Math.tan(angle*Math.PI/180)} 45)">
        <rect x="-51" y="-17" width="102" height="34" rx="17" fill="#23516c"/>
        <text y="6" fill="white" font-size="17">${name}</text>
      </g>
    </g>`;
  }
  function building(x,y,h) {
    return `<g transform="translate(${x} ${y})">
      <path d="M-30 0l60 0 40 -19 -60 -8Z" fill="#9ab6ba" opacity=".45"/>
      <path d="M-30 0H14V-${h}H-30Z" fill="#eaf2f4"/>
      <path d="M14 0l21 -12v-${h}l-21 12Z" fill="#99b6c8"/>
      <path d="M-30 -${h}h44l21 -12h-44Z" fill="#fff"/>
      ${repeat(Math.floor(h/11),i=>`<path d="M-24 -${7+i*11}h33" stroke="#a5c7d7" stroke-width="5" stroke-dasharray="8 4"/>`)}
    </g>`;
  }
  function parking(x,y,angle,n,area,target) {
    const active = target !== undefined;
    const color = active ? "#079b72" : "#76889c";
    // Scale both axes so the footprint follows the published area in m².
    const scale = Math.sqrt(area/21630);
    const lot = `<g transform="translate(${x} ${y})">
      <g transform="rotate(${angle}) scale(${scale})">
        <rect x="-64" y="-20" width="128" height="43" rx="6" fill="#627789" stroke="white" stroke-width="3"/>
        ${repeat(7,i=>`<path d="M${i*18-54} -17v16m0 6v15" stroke="#c2d5dd" stroke-width="2"/>`)}
        ${[0,1,4,5].map((i,j)=>`<rect x="${i*18-50}" y="${j%2?4:-16}" width="10" height="15" rx="3" fill="${["#ffd37c","#fff","#81d4fa","#fff"][j]}"/>`).join("")}
      </g>
      <ellipse rx="15" ry="7" fill="#213f52" opacity=".45"/>
      <g class="lot-sign" transform="scale(${active?1:0.8})">
        <rect x="-67" y="-88" width="134" height="70" rx="16" fill="#163c49" opacity=".28"/>
        <path d="M-12 -23L0 -4 12 -23" fill="${color}" stroke="white" stroke-width="4"/>
        <rect x="-67" y="-94" width="134" height="73" rx="15" fill="${color}" stroke="white" stroke-width="4"/>
        <text y="-60" font-size="29" fill="white">P ${n}${active?" →":""}</text>
        <text y="-35" font-size="18" fill="white">제${n}주차장</text>
      </g>
    </g>`;
    return active ? `<a href="parking.html?target=${target}" aria-label="제${n}주차장 예측 상세">${lot}</a>` : lot;
  }
  root.innerHTML=`<svg viewBox="0 0 1000 580" class="selection-svg park-map" text-anchor="middle" font-weight="800" aria-label="여의도 한강공원 입체 안내도">
    <defs>
      <linearGradient id="river" x2="0" y2="1"><stop stop-color="#60b7df"/><stop offset="1" stop-color="#a6ebed"/></linearGradient>
      <g id="park-tree">
        <ellipse cx="7" rx="14" ry="5" fill="#30775b" opacity=".32"/>
        <path d="M0 0v-16" stroke="#78614c" stroke-width="4"/>
        <ellipse cy="-19" rx="11" ry="15" fill="#278762"/>
        <ellipse cx="-3" cy="-23" rx="8" ry="11" fill="#55b66c"/>
        <ellipse cx="-5" cy="-27" rx="4" ry="5" fill="#95d879"/>
      </g>
    </defs>
    <rect width="1000" height="580" fill="url(#river)"/>
    ${repeat(95,i=>`<path d="M${i*173%1000} ${i*79%290}h${10+i%5*7}" stroke="white" stroke-width="3" stroke-linecap="round" opacity=".32"/>`)}
    <g transform="translate(154 99) rotate(-3)">
      <path d="M-87 0Q-64 -36 10 -23T171 9Q181 36 80 23L22 8Q-46 32 -87 0" fill="#99d980" stroke="#67b6a3" stroke-width="5"/>
      ${repeat(15,i=>tree(-61+i*15,4+8*Math.sin(i*.6),.63))}
    </g>
    ${label(236,115,"밤섬")}
    <text x="656" y="109" fill="#236a90" font-size="32" letter-spacing="10">한강</text>
    <path d="${bank}V600H-20Z" fill="#7da499" stroke="#dcffff" stroke-width="6"/>
    <path d="${bank}V600H-20Z" transform="translate(0 9)" fill="#afe18e"/>
    <path d="${bank}V600H-20Z" transform="translate(0 115)" fill="#d6e3df"/>
    <path d="${bank}" transform="translate(0 29)" stroke="#fff4d7" stroke-width="11" fill="none"/>
    <path d="M320 273L104 580H239L371 281Z" fill="#96cf91"/>
    <path d="M335 284L169 590" stroke="#faf2d9" stroke-width="12"/>
    ${repeat(16,i=>tree(314-i*10+(i%2?25:-14),322+i*17,.85))}
    ${repeat(10,i=>tree(25+i*10,236+i%3*12,.72))}
    ${repeat(10,i=>tree(486+i*14,281+i*4+i%2*18,.76))}
    ${repeat(6,i=>tree(902+i*15,422+i*5,.8))}
    <g transform="translate(526 226) rotate(17)">
      <path d="M0 10V-30H68V10" fill="none" stroke="#987963" stroke-width="8"/>
      <rect x="-18" y="-44" width="104" height="22" rx="6" fill="#477895" stroke="white" stroke-width="4"/>
      <path d="M-9 -33H78" stroke="#b8e3ed" stroke-width="8" stroke-dasharray="9 4"/>
    </g>
    ${road("M-10 398L254 420Q324 424 377 441L789 581",14)}
    ${road("M354 589L524 349M581 590L712 404M745 598L837 457",13)}
    ${road("M-10 293C160 290 310 270 389 306S586 367 661 398L1010 510",24)}
    ${road("M143 292L239 245M436 324L456 288M745 425L797 407",10)}
    ${road("M142 287L73 590M379 299L179 592M666 399L435 592",25)}
    ${bridge(119,291,4.5,"서강대교")}
    ${bridge(508,302,-23,"마포대교")}
    ${bridge(919,400,-32.5,"원효대교")}
    ${building(43,376,47)}${building(82,379,63)}
    ${building(332,528,70)}${building(401,501,41)}
    ${building(439,425,35)}${building(544,452,49)}
    ${building(668,552,40)}${building(946,573,46)}
    <g transform="translate(881 554)">
      <path d="M-26 0Q-15 -58 -23 -123H11Q4 -56 16 0Z" fill="#e5a541"/>
      <path d="M16 0L34 -11 27 -132 11 -123Z" fill="#ac6c29"/>
      <path d="M-23 -123L-7 -132H27L11 -123Z" fill="#ffe199"/>
      ${repeat(18,i=>`<path d="M-17 -${5+i*6.5}h24" stroke="#ffe09a" stroke-width="3"/>`)}
    </g>
    ${label(881,576,"63빌딩",18)}
    ${label(192,457,"여의도공원",18)}
    ${label(340,567,"여의도",23)}
    ${label(322,305,"여의서로",14)}
    ${label(576,383,"여의동로",15)}
    ${label(552,172,"여의도 선착장")}
    ${label(592,326,"여의도 한강공원",18)}
    <circle cx="491" cy="344" r="9" fill="#8952bd" stroke="white" stroke-width="3"/>
    ${label(443,365,"여의나루역",17)}
    ${parking(239,240,-3,3,21630,1)}
    ${parking(459,280,21,2,6630)}
    ${parking(798,397,18,1,17483,0)}
  </svg>`;
  legend.innerHTML='<span><i style="background:#079b72"></i>선택 가능 · 제1·3주차장</span><span><i style="background:#76889c"></i>기타 주차장</span>';
}
