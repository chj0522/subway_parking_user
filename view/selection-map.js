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
  root.innerHTML=`<svg viewBox="0 0 1000 580" class="selection-svg park-map" aria-label="여의도 한강공원 개략 안내도">
  <rect width="1000" height="580" fill="#a8d8eb"/><path d="M0 320 Q170 245 340 210 Q520 165 670 220 Q840 270 1000 348 V580 H0Z" fill="#b9d7a2"/>
  <path d="M0 385 Q170 310 340 275 Q520 230 670 285 Q840 335 1000 413 V580 H0Z" fill="#dbdfd4"/>
  <path d="M0 355 Q170 280 340 245 Q520 200 670 255 Q840 305 1000 383" stroke="#f5f2dc" stroke-width="17" fill="none"/>
  <path d="M0 411 Q170 336 340 301 Q520 256 670 311 Q840 361 1000 439" stroke="#8a989a" stroke-width="14" fill="none"/>
  <path d="M170 20 L290 440 M500 10 L535 420 M790 10 L760 490" stroke="#f9fbf5" stroke-width="20"/><path d="M170 20 L290 440 M500 10 L535 420 M790 10 L760 490" stroke="#83989c" stroke-width="12"/>
  <ellipse cx="365" cy="115" rx="86" ry="24" fill="#8abf8e"/><text x="365" y="120" text-anchor="middle" fill="#375745" font-size="15">밤섬</text>
  <text x="660" y="100" fill="#477e9b" font-size="32" font-weight="800">한강</text><text x="530" y="510" fill="#65746d" font-size="29" font-weight="800">여의도</text>
  <g fill="#3f6874" font-size="14" font-weight="700"><text x="148" y="55">서강대교</text><text x="480" y="55">마포대교</text><text x="810" y="55">원효대교</text></g>
  <g fill="#679f6a">${Array.from({length:28},(_,i)=>`<circle cx="${25+i*35}" cy="${337-80*Math.sin(i/27*Math.PI)+i*1.7}" r="7"/>`).join("")}</g>
  <text x="420" y="190" fill="#416d47" font-size="19" font-weight="800">여의도 한강공원</text>
  <g class="unavailable-parking" transform="translate(535 306)"><rect x="-25" y="-19" width="50" height="38" rx="7"/><text text-anchor="middle" y="5">P 2</text></g>
  <a href="parking.html?target=1" aria-label="제3주차장 예측 상세"><rect x="228" y="285" width="100" height="50" rx="10" class="park-target"/><text x="278" y="315" text-anchor="middle" class="park-target-label">P 3 →</text><text x="278" y="351" text-anchor="middle" class="park-label">제3주차장</text></a>
  <a href="parking.html?target=0" aria-label="제1주차장 예측 상세"><rect x="820" y="348" width="100" height="50" rx="10" class="park-target"/><text x="870" y="378" text-anchor="middle" class="park-target-label">P 1 →</text><text x="870" y="421" text-anchor="middle" class="park-label">제1주차장</text></a>
  </svg>`;
  legend.innerHTML='<span><i style="background:#079b72"></i>선택 가능 · 제1·3주차장</span><span><i style="background:#8994a3"></i>기타 주차장</span>';
}
