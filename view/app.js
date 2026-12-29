const stations = [
  { name: "강남역", lines: [["신분당선", "#ad2437"]] },
  { name: "여의도역", lines: [["5호선", "#8854a8"], ["9호선", "#967b3e"]] }
];
const parking = [
  { name: "한강공원 제1주차장", capacity: 120 },
  { name: "한강공원 제3주차장", capacity: 180 }
];
const format = value => value == null ? "—" : Math.round(value).toLocaleString("ko-KR");
const stationCards = document.querySelector("#stations");
const parkingCards = document.querySelector("#parking");
const parkingTime = document.querySelector("#parking-time");
const stationTime = document.querySelector("#station-time");
const forecastSlider = parkingTime || stationTime;
const stationStore = new Map();
let yeouidoSlots = new Map();
let yeouidoStatus = "5호선 데이터 조회 중";
let liveTrains = [];
let arrivalStatus = "실시간 도착정보 조회 중";
const yeouidoApi = (window.TRANSIT_CONFIG.yeouidoApiUrl || "").replace(/\/$/, "");
const apiStore = new Map();
const parkingStore = new Map();
const dateToday = Transit.date();
const lineGroups = [["gangnam-sinbundang"],["yeouido-9"]];
const parkingIds = ["parking-1","parking-3"];
let dataStatus = "데이터를 불러오는 중입니다.";
function latest(rows, key) {
  const map=new Map();
  for(const row of rows) {
    const id=key(row), old=map.get(id);
    if (!old || !old.generated_at || Date.parse(old.generated_at)<Date.parse(row.generated_at)) map.set(id,row);
  }
  return map;
}
async function loadDay(day, isParking) {
  if (!isParking) {
    const published = Transit.rows("station_latest_prediction",day).then(rows=>{
      stationStore.set(day,latest(rows,r=>r.station_line_id+":"+Transit.minute(r.target_at)));
    }).catch(error=>{dataStatus=error.message;});
    try {
      const payload = await Transit.yeouidoData(day);
      yeouidoSlots = new Map(payload.slots.map(slot => [slot.hour * 60, slot]));
      yeouidoStatus = "5·9호선 게시 예측을 확인하세요.";
      render();
    } catch (error) { yeouidoStatus = "Supabase 조회 실패: " + error.message; render(); }
    await published;
    return;
  }
  parkingStore.set(day,latest(await Transit.rows("parking_prediction",day),r=>r.parking_id+":"+Transit.minute(r.target_at)));
}
function forecastAt(minute) {
  const hour = Math.floor(minute/60)*60;
  const slot = Math.floor(minute/10)*10;
  return {
    stations: lineGroups.map((ids,index) => index===1 ? (yeouidoSlots.get(hour)?.prediction || [null,null]) : ["boarding","alighting"].map((key,i)=>{
      const values=ids.map(id=>stationStore.get(dateToday)?.get(id+":"+hour)?.[key] ?? apiStore.get(id+":"+hour)?.[i]);
      return values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0):null;
    })),
    parking: parkingIds.map(id=>parkingStore.get(dateToday)?.get(id+":"+slot)?.available ?? null)
  };
}
async function previewModel(button) {
  const slot=Math.floor(Number(time.value)/60)*60;
  const ids=lineGroups[Number(selectedStation)];
  button.disabled=true;
  try {
    const previews=await Promise.all(ids.map(async id=>[id,await Transit.model(Transit.lines.find(line=>line.id===id),dateToday,slot/60)]));
    for(const [id,values] of previews)apiStore.set(id+":"+slot,values);
    dataStatus=window.TRANSIT_CONFIG.modelApiUrl ? "모델 API 미리보기입니다." : "Supabase 게시 예측입니다.";
  } catch(error) {dataStatus=error.message;}
  render();
}

function koreaMinute(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(date);
  return Number(parts.find(part => part.type === "hour").value) * 60 + Number(parts.find(part => part.type === "minute").value);
}
function minuteLabel(minute) {
  return String(Math.floor(minute / 60) % 24).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
}
async function parkingForecastAt(date, index) {
  const day=Transit.date(date);
  if (!parkingStore.has(day)) await loadDay(day,true);
  return parkingStore.get(day)?.get(parkingIds[index]+":"+Math.floor(koreaMinute(date)/10)*10)?.available ?? null;
}
const time = forecastSlider;
function updateForecastTime() {
  const minute = Number(time.value);
  const end = minute === 1440 ? " (자정)" : "";
  document.querySelector(parkingTime ? "#parking-time-label" : "#station-time-label").textContent = minuteLabel(minute) + end;
  time.setAttribute("aria-valuetext", minuteLabel(minute) + end);
  render();
}
function refreshParkingNow() {
  if (!parkingTime) return;
  parkingTime.value = Math.floor(koreaMinute() / 10) * 10;
  updateForecastTime();
  loadDay(dateToday,true).then(()=>{dataStatus="예측 데이터가 없습니다.";render();}).catch(error=>{dataStatus=error.message;render();});
}
let previousParking = null;
let parkingGaugeFrame = 0;
let displayedParkingGauge = null;

function arrivalBoard(station, index) {
  const now = new Date();
  const directions = index === 0 ? [["상선", "하선"]] : [["상선", "하선"], ["상선", "하선"]];
  return `<section class="arrival-board"><div class="arrival-heading"><h4>현재 기준 다음 열차</h4><span>예시 운행 · <time>${arrivalClock.format(now)}</time></span></div><div class="arrival-grid">${station.lines.map(([name, color], lineIndex) =>
    `<div class="arrival-line"><span class="line" style="background:${color}">${name}</span>${directions[lineIndex].map((direction, directionIndex) => {
      const { remaining, arrival } = nextExampleArrival(index, index === 0 ? 1 : lineIndex, directionIndex, now);
      const label = remaining === 0 ? "도착" : remaining < 60 ? `${remaining}초 후` : `${Math.floor(remaining / 60)}분 ${remaining % 60}초 후`;
      return `<div class="arrival-row"><span>${direction}</span><div class="arrival-result"><strong>${label}</strong><time>${arrivalClock.format(arrival)}</time></div></div>`;
    }).join("")}</div>`
  ).join("")}</div></section>`;
}

async function loadLiveArrivals() {
  try {
    if (!yeouidoApi) throw Error("실시간 도착정보 서버가 연결되지 않았습니다.");
    const response=await fetch(yeouidoApi+"/api/yeouido/arrivals");
    const payload=await response.json();
    if(!response.ok)throw Error(payload.detail||"실시간 정보 조회 실패");
    liveTrains=payload.trains;
    arrivalStatus="서울시 실시간 열차 정보";
  } catch(error) {liveTrains=[];arrivalStatus=error.message;}
  refreshArrivals();
}
function refreshArrivals() {
  const panel = document.querySelector("#arrival-panel");
  if (!panel) return;
  if(Number(selectedStation)!==1) {panel.innerHTML=arrivalBoard(stations[0],0);return;}
  panel.replaceChildren();
  const heading=document.createElement("h3");heading.textContent="5호선 실시간 열차";panel.append(heading);
  const status=document.createElement("p");status.textContent=arrivalStatus;panel.append(status);
  for(const direction of ["상행","하행"]) {
    const trains=liveTrains.filter(train=>train.direction===direction).sort((a,b)=>(a.remaining_seconds??Infinity)-(b.remaining_seconds??Infinity));
    const title=document.createElement("h4");title.textContent=direction;panel.append(title);
    for(const train of trains.slice(0,2)) {
      const row=document.createElement("p");
      row.textContent=[train.destination,train.remaining_seconds==null?train.message:Math.floor(train.remaining_seconds/60)+"분 "+train.remaining_seconds%60+"초",train.position?"현재 위치 "+train.position:null].filter(Boolean).join(" · ");
      panel.append(row);
    }
    if(!trains.length){const empty=document.createElement("p");empty.textContent="도착정보 없음";panel.append(empty);}
  }
}

function stationScene(boarding, alighting) {
  const colors = ['#ef8b67', '#e9c454', '#6ab3dc', '#8c80cd', '#5db49a'];
  const waitingCount = Math.round(boarding / 350);
  const exitingCount = Math.round(alighting / 350);
  const doors = [30, 70];
  const waiting = Array.from({ length: waitingCount }, (_, index) => {
    const door = doors[index % 2];
    const side = Math.floor(index / 2) % 2 === 0 ? -1 : 1;
    const position = Math.floor(index / 4);
    const column = position % 2;
    const row = Math.floor(position / 2);
    const x = door + side * (6 + column * 3.5);
    const y = 26 + row * 23;
    return `<span class="person waiting-person" style="left:${x}%;top:${y}px;--shirt:${colors[index % colors.length]};--delay:${index * -0.17}s"></span>`;
  }).join("");
  const exiting = Array.from({ length: exitingCount }, (_, index) => {
    const door = doors[index % 2];
    const duration = 7 + (index % 3) * 0.8;
    return `<span class="person exiting-person" style="left:${door}%;--shirt:${colors[(index + 2) % colors.length]};--exit-x:${door === 30 ? 54 : 14}cqw;--duration:${duration}s;--delay:${-index * duration / Math.max(1, exitingCount)}s"></span>`;
  }).join("");
  return `<div class="station-scene" aria-hidden="true">
    <div class="rail"></div>
    <div class="train"><div class="train-window"></div><div class="train-door open"></div><div class="train-window"></div><div class="train-door open"></div><div class="train-window"></div></div>
    <div class="platform"><div class="safety-line"></div>
      <div class="queue-zone first-left"></div><div class="queue-zone first-right"></div><div class="queue-zone second-left"></div><div class="queue-zone second-right"></div><div class="door-aisle first-aisle"></div><div class="door-aisle second-aisle"></div>
      <div class="exit-path"></div>
      <div class="stairs">▤</div>
      ${waiting}${exiting}
      <div class="platform-sign">출구 →</div>
    </div>
  </div>
  <div class="scene-legend"><span><i class="waiting-dot"></i>승차 대기 ${waitingCount}명 표현</span><span><i class="exiting-dot"></i>하차 이동 ${exitingCount}명 표현</span></div>`;
}
// Visual preview only, used while parking forecasts are unavailable.
function parkingPreview(minute, index, capacity) {
  const anchors = [[0,.92],[480,.29],[720,.65],[1080,.18],[1260,.84],[1440,.92]];
  const upper = anchors.findIndex(([time]) => time >= minute);
  const [end, endRatio] = anchors[Math.max(0,upper)];
  const [start, startRatio] = anchors[Math.max(0,upper-1)];
  const progress = end === start ? 0 : (minute-start)/(end-start);
  const ratio = Math.max(0, Math.min(1, startRatio+(endRatio-startRatio)*progress+(index===1?.03:0)));
  return Math.round(capacity*ratio);
}
function parkingScene(available, capacity, previousAvailable) {
  const spaceCount = 24;
  const freeSpaces = Math.round(available / capacity * spaceCount);
  const previousFree = previousAvailable === null ? freeSpaces : Math.round(previousAvailable / capacity * spaceCount);
  const colors = ['#d75d49','#4d91c9','#f4e5c6','#e5a534','#91a6a9','#668574'];
  const spaces = Array.from({ length: spaceCount }, (_, index) => {
    const rank = index * 7 % spaceCount;
    const occupied = rank >= freeSpaces;
    const previouslyOccupied = rank >= previousFree;
    const change = occupied === previouslyOccupied ? "" : occupied ? " arriving" : " departing";
    const direction = index < 12 ? 1 : -1;
    const column = index % 12;
    const turn = direction * -90;
    const delay = Math.min(0.35, (index % 6) * 0.055);
    const car = `<span class="car${change}" style="--car:${colors[index % colors.length]};--direction:${direction};--column:${column};--turn:${turn}deg;--car-delay:${delay}s"><i></i></span>`;
    return `<div class="space">${!occupied ? '<span class="empty-space">P</span>' : ''}${occupied || previouslyOccupied ? car : ''}</div>`;
  });
  return '<div class="lot-scene" aria-hidden="true"><div class="lot-edge"><span>🌳</span><span>🌳</span><span>🌳</span></div><div class="spaces">' + spaces.slice(0,12).join("") + '</div><div class="driveway"><span class="road-gate">입구 →</span><span>→</span><span>→</span><span class="road-gate">→ 출구</span></div><div class="spaces">' + spaces.slice(12).join("") + '</div><div class="lot-edge bottom"><span>🌳</span><span>🌳</span><span>🌳</span></div></div>';
}

const mapTarget = new URLSearchParams(location.search).get("target") === "1" ? "1" : "0";
let selectedStation = mapTarget;
let selectedParking = mapTarget;
const parkingFilter = document.querySelector("#parking-filter");
const stationFilter = document.querySelector("#station-filter");
stationFilter?.querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.station === selectedStation)));
parkingFilter?.querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.parking === selectedParking)));
const destinationSelect = document.querySelector("#destination");
if (destinationSelect) destinationSelect.value = selectedParking;

function displayForecast(hour,index) {
  const actual=forecastAt(hour).stations[index];
  return actual.every(Number.isFinite) ? actual : index===1 ? yeouidoSlots.get(Math.floor(hour/60)*60)?.display_prediction||[null,null] : actual;
}
function renderOverview() {
  const summary = document.querySelector("#summary");
  if (!summary) return;
  const indices = [Number(selectedStation)];
  document.querySelector("#overview-title").textContent = stations[indices[0]].name + (indices[0]===1 ? " 호선별 예측 합계" : " 신분당선") + " 시간대별 이용 현황";
  const totals = hour => displayForecast(hour,indices[0]);
  const [boarding, alighting] = totals(Number(time.value));
  const demo=indices[0]===1&&!forecastAt(Number(time.value)).stations[1].every(Number.isFinite)&&yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.display_source==="estimate";
  const slot=indices[0]===1?yeouidoSlots.get(Math.floor(Number(time.value)/60)*60):null;
  const partial=slot?.display_prediction&&(!slot.line5_display_prediction||!slot.line9_prediction);
  summary.innerHTML = (partial ? `<p class="demo-data-label">일부 호선 예측 미게시 · 확보된 호선만 표시</p>` : "") + (demo ? `<p class="demo-data-label">학습 모델 예측 · 최근 실측 미입력</p>` : "") + [["예측 승차", boarding], ["예측 하차", alighting], ["전체 이용 인원", (boarding == null || alighting == null ? null : boarding + alighting)]].map(([label, value]) =>
    `<div class="summary-item"><span>${label}</span><strong>${format(value)}<small>명</small></strong></div>`
  ).join("");
  const hours = Array.from({length: 19}, (_, index) => (index + 5) * 60);
  const max = Math.max(1,...hours.flatMap(totals));
  document.querySelector("#forecast-chart").innerHTML = hours.map(hour => {
    const [up, down] = totals(hour);
    return `<div class="chart-group ${hour === Number(time.value) ? 'selected' : ''}"><div class="bars"><div class="bar boarding-bar" style="height:${up / max * 100}%" title="${up == null ? "미게시 · " : ""}승차 ${format(up)}명"></div><div class="bar alighting-bar" style="height:${down / max * 100}%" title="${down == null ? "미게시 · " : ""}하차 ${format(down)}명"></div></div><span>${minuteLabel(hour)}</span></div>`;
  }).join("");
}

function renderParkingOverview() {
  const summary = document.querySelector("#parking-summary");
  if (!summary) return;
  const index = Number(selectedParking);
  const lot = parking[index];
  const record=parkingStore.get(dateToday)?.get(parkingIds[index]+":"+Math.floor(Number(time.value)/10)*10);
  if (!record) {
    summary.textContent=dataStatus;
    document.querySelector("#parking-chart").replaceChildren();
    return;
  }
  const available = forecastAt(Number(time.value)).parking[index];
  document.querySelector("#parking-overview-title").textContent = lot.name + " 시간대별 현황";
  summary.innerHTML = [["주차 가능", available], ["예상 주차 차량", record.capacity - available], ["전체 대수", record.capacity]].map(([label, value]) =>
    `<div class="summary-item"><span>${label}</span><strong>${format(value)}<small>대</small></strong></div>`
  ).join("");
  document.querySelector("#parking-chart").innerHTML = Array.from({length: 24}, (_, index) => index * 60).map(hour => {
    const amount = forecastAt(hour).parking[index];
    return `<div class="chart-group ${hour === Math.floor(Number(time.value) / 60) * 60 ? 'selected' : ''}"><div class="bars"><div class="bar boarding-bar" style="height:${amount / (parkingStore.get(dateToday)?.get(parkingIds[index]+":"+hour)?.capacity || record.capacity) * 100}%" title="${amount}대"></div></div><span>${minuteLabel(hour)}</span></div>`;
  }).join("");
}

function escapeMessage(message) {
  const text=document.createElement("span");
  text.textContent=message;
  return text.innerHTML;
}
function render() {
  refreshArrivals();
  renderOverview();
  renderParkingOverview();
  const data = forecastAt(Number(time.value));
  if (stationCards) stationCards.innerHTML = stations.map((station, index) => {
    if (Number(selectedStation) !== index) return "";
    const [boarding, alighting] = displayForecast(Number(time.value),index);
    const missing=boarding==null||alighting==null;
    const livePreview=lineGroups[index].some(id=>apiStore.has(id+":"+Math.floor(Number(time.value)/60)*60));
    if(missing && index===1) {
      const slot = yeouidoSlots.get(Math.floor(Number(time.value) / 60) * 60);
      const lineText = (label, values) => `<p>${label}: ${values ? `승차 ${format(values[0])}명 · 하차 ${format(values[1])}명` : "게시된 예측 없음"}</p>`;
      return `<article class="station-panel"><h3>여의도역</h3><p>${escapeMessage(yeouidoStatus)}</p>${lineText("5호선", slot?.line5_prediction)}${lineText("9호선", slot?.line9_prediction)}<p>확보된 호선의 예측값을 표시합니다.</p></article>`;
    }
    if(missing) return `<article class="station-panel"><h3>${station.name}</h3><p>${escapeMessage(dataStatus)}</p><button id="preview-model" type="button">게시 예측 조회</button></article>`;
    return `<article class="station-panel" data-station="${index}">
      <div class="station-indicator"><span class="station-signal"></span> 선택한 역</div><h3>${station.name} ${index===1?(yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.line5_display_prediction && yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.line9_prediction ? "5·9호선 합산" : yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.line5_display_prediction ? "5호선" : "9호선"):"신분당선"}</h3>
      <div class="lines">${station.lines.map(([name, color]) => `<span class="line" style="background:${color}">${name}</span>`).join("")}</div>
      ${index===1&&yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.display_source==="estimate"?"<p class=\"demo-data-label\">학습 모델 예측 · 최근 실측 미입력</p>":livePreview ? "<p>모델 API 미리보기</p>" : ""}${stationScene(boarding, alighting)}
      <div class="metrics">
        <div class="metric"><div class="label">예측 승차 인원</div><div class="value">${format(boarding)}<span class="unit">명</span></div></div>
        <div class="metric"><div class="label">예측 하차 인원</div><div class="value">${format(alighting)}<span class="unit">명</span></div></div>
      </div>
    </article>`;
  }).join("");
  if (stationCards && Number(selectedStation) === 1) {
    const hour=Math.floor(Number(time.value)/60)*60;
    const slot=yeouidoSlots.get(hour);
    const card=document.createElement("article");
    card.className="station-panel five-line-panel";
    const title=document.createElement("h3");title.textContent="호선별 승하차 예측";card.append(title);
    if(slot?.display_source==="estimate"){const source=document.createElement("p");source.textContent="5호선 학습 모델 예측 · 최근 실측 미입력";card.append(source);}
    for(const [label,pair] of [["5호선 예측",slot?.line5_display_prediction],["9호선 예측",slot?.line9_prediction]]) {
      const row=document.createElement("p");
      row.textContent=label+" · 승차 "+format(pair?.[0])+"명 / 하차 "+format(pair?.[1])+"명";
      card.append(row);
    }
    if(!slot?.line9_prediction_available){const note=document.createElement("p");note.textContent="9호선 게시 예측 없음";card.append(note);}
    stationCards.append(card);
  }

  if (parkingCards) parkingCards.innerHTML = parking.map((lot, index) => {
    if (Number(selectedParking) !== index) return "";
    const record=parkingStore.get(dateToday)?.get(parkingIds[index]+":"+Math.floor(Number(time.value)/10)*10);
    const hasPrediction = Number.isFinite(record?.available) && Number.isFinite(record?.capacity) && record.capacity > 0;
    const capacity = hasPrediction ? record.capacity : lot.capacity;
    const available = hasPrediction ? record.available : parkingPreview(Number(time.value),index,capacity);
    const percentage = Math.round(available / capacity * 100);
    const prior = previousParking?.index === index && previousParking.capacity === capacity && previousParking.hasPrediction === hasPrediction ? previousParking.available : null;
    previousParking = { index, available, capacity, hasPrediction };
    const difference = prior === null ? 0 : prior - available;
    return `<article class="parking-panel"><div class="station-indicator"><span class="station-signal"></span> 선택한 주차장</div>
      <h3>${lot.name}</h3>
      <div class="label">예측 주차 가능 대수</div>
      <div class="value parking-value">${format(hasPrediction ? available : null)}<span class="unit">대</span></div>
      ${hasPrediction ? "" : `<p class="demo-data-label">예측 데이터 미수집 · 예시 차량 배치</p>`}
      ${parkingScene(available, capacity, prior)}
      <div class="vehicle-change" role="status">${difference > 0 ? `${hasPrediction ? "입차 예측" : "예시 입차"} ↑ ${format(difference)}대` : difference < 0 ? `${hasPrediction ? "출차 예측" : "예시 출차"} ↓ ${format(-difference)}대` : hasPrediction ? "선택 시간대 주차 현황" : "예시 차량 이동 · 시간대를 변경해 보세요"}</div>
      <div class="track" role="meter" aria-label="${hasPrediction ? "예상 여유 비율" : "예시 여유 비율"}" aria-valuenow="${percentage}" aria-valuemin="0" aria-valuemax="100"><div class="fill" style="width:${percentage}%"></div></div>
      <div class="detail"><span>${hasPrediction ? "예상 여유" : "예시 여유"} <span class="parking-percentage">${percentage}%</span></span><span>${hasPrediction ? "전체" : "예시 전체"} ${capacity}대</span></div>
    </article>`;
  }).join("");
  if (parkingCards) animateParkingGauge();
  document.querySelector("#preview-model")?.addEventListener("click",event=>previewModel(event.currentTarget));

}
function animateParkingGauge() {
  cancelAnimationFrame(parkingGaugeFrame);
  const meter = parkingCards.querySelector(".track");
  if (!meter) return;
  const fill = meter.querySelector(".fill");
  const label = parkingCards.querySelector(".parking-percentage");
  const target = Number(meter.getAttribute("aria-valuenow"));
  const index = Number(selectedParking);
  const start = displayedParkingGauge?.index === index ? displayedParkingGauge.value : target;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const started = performance.now();
  function draw(value) {
    displayedParkingGauge = { index, value };
    fill.style.width = value + "%";
    label.textContent = Math.round(value) + "%";
  }
  draw(start);
  if (reducedMotion || start === target) {
    draw(target);
    return;
  }
  function tick(now) {
    const progress = Math.min(1, (now - started) / 1200);
    const eased = 1 - Math.pow(1 - progress, 3);
    draw(start + (target - start) * eased);
    if (progress < 1) parkingGaugeFrame = requestAnimationFrame(tick);
  }
  parkingGaugeFrame = requestAnimationFrame(tick);
}
stationFilter?.addEventListener("click", event => {
  const button = event.target.closest("button[data-station]");
  if (!button) return;
  if (selectedStation === button.dataset.station) return;
  selectedStation = button.dataset.station;
  stationFilter.querySelectorAll("button").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
  render();
  stationCards.querySelector(".station-panel")?.classList.add("station-enter");
});
parkingFilter?.addEventListener("click", event => {
  const button = event.target.closest("button[data-parking]");
  if (!button || selectedParking === button.dataset.parking) return;
  selectedParking = button.dataset.parking;
  document.dispatchEvent(new CustomEvent("parking-selection", { detail: Number(selectedParking) }));
  parkingFilter.querySelectorAll("button").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
  render();
  parkingCards.querySelector(".parking-panel")?.classList.add("station-enter");
});
if (forecastSlider) {
  forecastSlider.addEventListener("input", updateForecastTime);
  if (parkingTime) refreshParkingNow();
  else {
    stationTime.value = Math.max(300, Math.floor(koreaMinute() / 60) * 60);
    updateForecastTime();
    loadDay(dateToday,false).then(()=>{dataStatus="게시된 예측이 없습니다.";render();}).catch(error=>{dataStatus=error.message;render();});
  }
}
if (stationCards) {
  loadLiveArrivals();
  setInterval(loadLiveArrivals,30000);
  setInterval(()=>loadDay(dateToday,false).then(render).catch(error=>{dataStatus=error.message;render();}),60000);
}

const themeToggle = document.querySelector("#theme-toggle");
if (themeToggle) {
  function setTheme(theme) {
    document.body.dataset.theme = theme;
    themeToggle.checked = theme === "dark";
    try { localStorage.setItem("station-theme", theme); } catch {}
  }
  let savedTheme = "dark";
  try { if (localStorage.getItem("station-theme") === "light") savedTheme = "light"; } catch {}
  setTheme(savedTheme);
  themeToggle.addEventListener("change", () => setTheme(themeToggle.checked ? "dark" : "light"));
}
