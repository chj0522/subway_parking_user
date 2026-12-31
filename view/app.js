// 작업일 - 2026년 12월 29일 화요일
// 작업자 - 양태건
// 적용 대상 - 강남역 2호선·신분당선 합산 화면
// 설명 - 날짜별 모델 예측을 기존 역별 화면과 그래프에 표시합니다.

const stations = [
  { name: "강남역", lines: [["2호선", "#009b62"], ["신분당선", "#ad2437"]] },
  { name: "여의도역", lines: [["5호선", "#8854a8"], ["9호선", "#967b3e"]] }
];
const parking = [
  // capacity: 정식 주차면, maybeFull: "만차 가능성" 폭. 예측 모델(parking_model.py)과 같은 값입니다. (신현진, 2026-12-30)
  { name: "한강공원 제1주차장", capacity: 462, maybeFull: 15 },
  { name: "한강공원 제3주차장", capacity: 785, maybeFull: 35 }
];
const format = value => value == null ? "—" : Math.round(value).toLocaleString("ko-KR");
const stationCards = document.querySelector("#stations");
const parkingCards = document.querySelector("#parking");
const parkingTime = document.querySelector("#parking-time");
const stationTime = document.querySelector("#station-time");
const forecastSlider = parkingTime || stationTime;
const stationStore = new Map();
let gangnamSlots = new Map();
let gangnamStatus = "2호선 예측 조회 중";
let gangnamDayType = "";
let sinbundangStatus = "신분당선 게시 예측 조회 중";
let yeouidoSlots = new Map();
let yeouidoStatus = "5호선 데이터 조회 중";
let liveTrains = [];
let arrivalStatus = "실시간 도착정보 조회 중";
const apiStore = new Map();
const parkingStore = new Map();
let dateToday = Transit.date();
const stationDateInput = document.querySelector("#station-date");
const requestedDay = new URLSearchParams(location.search).get("date");
if (stationDateInput && /^\d{4}-\d{2}-\d{2}$/.test(requestedDay || "")) dateToday = requestedDay;
const lineGroups = [["gangnam-2", "gangnam-sinbundang"],["yeouido-9"]];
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
// 모델이 판정한 날짜 유형과 합산 시간대 정보를 보존해 화면에 연결합니다.
async function loadGangnamDay(day, refresh = false) {
  try {
    const payload = await window.Gangnam2API.day(day, {refresh});
    if (day !== dateToday) return;
    gangnamSlots = new Map(payload.slots.map(slot => [slot.time_slot === "06시이전" ? "early" : slot.hour * 60, slot]));
    gangnamDayType = payload.day_type;
    gangnamStatus = `${day} · ${payload.day_type} · 2호선 게시 예측`;
  } catch (error) {
    if (day !== dateToday) return;
    gangnamSlots = new Map();
    gangnamDayType = "";
    gangnamStatus = error.name === "TypeError" ? "2호선 게시 예측을 조회할 수 없습니다. DB 연결을 확인해 주세요." : error.message;
  }
  render();
}

// 게시된 예측을 날짜별로 보관하고 다른 노선의 로컬 모델 예측과 섞어 덮어쓰지 않습니다.
async function loadPublishedDay(day) {
  try {
    const rows = await Transit.rows("station_latest_prediction",day);
      stationStore.set(day,latest(rows,r=>r.station_line_id+":"+Transit.minute(r.target_at)));
    if (day !== dateToday) return;
    const count = rows.filter(row => row.station_line_id === "gangnam-sinbundang" &&
      window.GangnamCombined.validPair([row.boarding, row.alighting])).length;
    sinbundangStatus = count ? `${day} · 신분당선 게시 예측 연결됨` : "선택한 날짜의 신분당선 게시 예측이 없습니다.";
  } catch (error) {
    if (day !== dateToday) return;
    sinbundangStatus = `신분당선 게시 예측 조회 실패: ${error.message}`;
  }
  render();
}

async function loadDay(day, isParking) {
  if (!isParking) {
    const gangnam = loadGangnamDay(day);
    const published = loadPublishedDay(day);
    try {
      const payload = await Transit.yeouidoData(day);
      if (day !== dateToday) return;
      yeouidoSlots = new Map(payload.slots.map(slot => [slot.hour * 60, slot]));
      yeouidoStatus = "5·9호선 게시 예측을 확인하세요.";
      render();
    } catch (error) { if(day===dateToday){yeouidoStatus = "Supabase 조회 실패: " + error.message; render();} }
    await Promise.allSettled([published, gangnam]);
    return;
  }
  // 재학습 모델의 버전은 "parking1-날짜"입니다. 옛 모델이 저장한 "parking-1-..." 예측은 제외합니다. (신현진, 2026-12-30)
  const rows = (await Transit.rows("parking_prediction",day)).filter(row => !row.model_version.startsWith("parking-"));
  parkingStore.set(day,latest(rows,r=>r.parking_id+":"+Transit.minute(r.target_at)));
}
// 작업자 : 신현진 / 작업일 : 2026-12-30
// 만차 기준은 최대 빈자리(capacity)에서 정식 주차면을 뺀 값입니다. 예측 모델·backend와 같은 기준으로 상태를 정합니다.
function parkingStatus(record, index) {
  const full = record.capacity - parking[index].capacity;
  return {
    label: record.available <= full ? "만차" : record.available <= full + parking[index].maybeFull ? "만차 가능성" : "여유",
    officialLeft: Math.max(record.available - full, 0)
  };
}
// 예측을 만든 시각을 한국 시간으로 표시합니다. 오늘 만든 예측이 아니면 날짜도 붙입니다.
function madeLabel(record) {
  const made = new Date(record.generated_at), day = Transit.date(made);
  return `${day === Transit.date() ? "" : day.slice(5) + " "}${minuteLabel(koreaMinute(made))}에 만든 예측`;
}
// 가장 최근 예측이 30분 넘게 오래됐으면 갱신이 멈춘 것으로 봅니다. 지난 시각의 예측은 원래 오래됐으므로 전체에서 최신 시각을 찾습니다.
function parkingStale(index) {
  const times = [...(parkingStore.get(dateToday) || [])].filter(([key]) => key.startsWith(parkingIds[index] + ":")).map(([, row]) => Date.parse(row.generated_at));
  return times.length > 0 && Date.now() - Math.max(...times) > 30 * 60000;
}
// 시간대와 날짜가 같은 게시 예측만 사용합니다.
function publishedSinbundang(hour) {
  const row = stationStore.get(dateToday)?.get("gangnam-sinbundang:" + hour);
  const pair = row ? [row.boarding, row.alighting] : null;
  return window.GangnamCombined.validPair(pair) ? pair : null;
}

// 두 노선의 합계와 각 노선의 제공 여부를 함께 계산합니다.
function gangnamForecast(minute) {
  const hour = Math.floor(minute / 60) * 60;
  const line2 = gangnamSlots.get(hour < 360 ? "early" : hour)?.prediction;
  const sinbundang = window.GangnamCombined.sinbundangAt(minute, publishedSinbundang);
  return window.GangnamCombined.combine(line2, sinbundang);
}

function forecastAt(minute) {
  const hour = Math.floor(minute/60)*60;
  const slot = Math.floor(minute/10)*10;
  return {
    stations: [
      window.GangnamCombined ? gangnamForecast(minute).prediction : [null,null],
      yeouidoSlots.get(hour)?.prediction || [null,null]
    ],
    parking: parkingIds.map(id=>parkingStore.get(dateToday)?.get(id+":"+slot)?.available ?? null)
  };
}
async function previewModel(button) {
  if (Number(selectedStation) === 0) {
    button.disabled = true;
    gangnamStatus = "2호선 예측을 다시 조회하고 있습니다.";
    await Promise.allSettled([loadGangnamDay(dateToday, true), loadPublishedDay(dateToday)]);
    return;
  }
  const slot=Math.floor(Number(time.value)/60)*60;
  const ids=lineGroups[Number(selectedStation)];
  button.disabled=true;
  try {
    const previews=await Promise.all(ids.map(async id=>[id,await Transit.model(Transit.lines.find(line=>line.id===id),dateToday,slot/60)]));
    for(const [id,values] of previews)apiStore.set(id+":"+slot,values);
    dataStatus="Supabase 게시 예측입니다.";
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
// 도착 시각의 예측 행 전체를 돌려줍니다. 길찾기에서 상태와 만든 시각까지 표시하는 데 씁니다. (신현진, 2026-12-30)
async function parkingRecordAt(date, index) {
  await parkingForecastAt(date, index);
  return parkingStore.get(Transit.date(date))?.get(parkingIds[index]+":"+Math.floor(koreaMinute(date)/10)*10) ?? null;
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
  const label = stationTime && Number(selectedStation) === 0 && minute < 360 ? "06시이전 (합산)" : minuteLabel(minute) + end;
  document.querySelector(parkingTime ? "#parking-time-label" : "#station-time-label").textContent = label;
  time.setAttribute("aria-valuetext", label);
  render();
}
function refreshParkingNow() {
  if (!parkingTime) return;
  // 자정이 지났으면 오늘 날짜로 바꿉니다. (신현진, 2026-12-30)
  dateToday = Transit.date();
  parkingTime.value = Math.floor(koreaMinute() / 10) * 10;
  parkingNowSlot = parkingTime.value;
  updateForecastTime();
  loadParking();
}
// 작업자 : 신현진 / 작업일 : 2026-12-30
// 주차 예측을 새로 읽습니다. 실패하면 이미 받은 예측은 그대로 두고 이유만 기록합니다.
let parkingNowSlot = "";
let parkingLoadedAt = 0;
async function loadParking() {
  parkingLoadedAt = Date.now();
  try {
    await loadDay(dateToday, true);
    // 길찾기에서 받아 둔 다른 날짜의 예측은 오래됐으므로 지우고, 필요할 때 다시 읽습니다.
    for (const day of [...parkingStore.keys()]) if (day !== dateToday) parkingStore.delete(day);
    dataStatus = "예측 준비 중";
  } catch (error) { dataStatus = "예측을 불러오지 못했습니다. " + error.message; }
  render();
}
// 페이지를 켜 둔 동안 10분마다 새 예측을 읽습니다. 직접 고른 시간대는 유지하고, 현재 시각을 보고 있었으면 현재 시각을 따라갑니다.
function refreshParkingPeriodically() {
  if (dateToday !== Transit.date() || parkingTime.value === parkingNowSlot) refreshParkingNow();
  else loadParking();
}
let previousParking = null;
let parkingGaugeFrame = 0;
let displayedParkingGauge = null;

let arrivalsLoading = false;
async function loadLiveArrivals() {
  if (arrivalsLoading) return;
  arrivalsLoading = true;
  try {
    liveTrains = await LiveArrivals.load();
    arrivalStatus = "서울시 실시간 도착정보 · 30초 갱신";
  } catch (error) {
    liveTrains = [];
    arrivalStatus = error.message;
  } finally {
    arrivalsLoading = false;
  }
  refreshArrivals();
}

function refreshArrivals() {
  const panel = document.querySelector("#arrival-panel");
  if (panel) LiveArrivals.render(panel, Number(selectedStation), liveTrains, arrivalStatus);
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
// 현재 시간 표시와 사용자가 고른 시간 표시를 독립적으로 관리합니다.
function chartCurrentMinute() {
  if (dateToday !== Transit.date()) return null;
  const now = koreaMinute();
  if (parkingTime) return Math.floor(now / 10) * 10;
  if (Number(selectedStation) === 0 && now < 360) return 300;
  return now >= 300 ? Math.floor(now / 60) * 60 : null;
}
function chartSlot(minute, label, description, bars) {
  const current = minute === chartCurrentMinute();
  const selected = minute === Number(time.value);
  return `<button type="button" class="chart-group${current ? ' current' : ''}${selected ? ' selected' : ''}" data-minute="${minute}" aria-pressed="${selected}" aria-label="${escapeMessage(label + ' · ' + description + (current ? ' · 현재 시간' : ''))}"><span class="bars" aria-hidden="true">${bars}</span><span class="chart-time">${label}</span>${current ? '<span class="chart-now-label">현재</span>' : '<span class="chart-now-label" aria-hidden="true"></span>'}</button>`;
}
function chartBar(value, max, className) {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return '';
  return `<span class="bar ${className}" style="height:${Math.max(0, Math.min(100, value / max * 100))}%"></span>`;
}
function renderChart(chart, markup) {
  const focused = document.activeElement?.closest('.chart-group');
  const focusMinute = chart.contains(focused) ? focused.dataset.minute : null;
  const selectedMinute = time.value;
  const shouldReveal = chart.dataset.selectedMinute !== selectedMinute;
  chart.innerHTML = markup;
  chart.dataset.selectedMinute = selectedMinute;
  const selected = chart.querySelector('.chart-group.selected');
  if (shouldReveal && selected) {
    const offset = selected.getBoundingClientRect().left - chart.getBoundingClientRect().left;
    if (offset < 0 || offset + selected.offsetWidth > chart.clientWidth) {
      chart.scrollLeft += offset - (chart.clientWidth - selected.offsetWidth) / 2;
    }
  }
  if (focusMinute !== null) chart.querySelector(`[data-minute="${focusMinute}"]`)?.focus({preventScroll:true});
}

function renderOverview() {
  const summary = document.querySelector("#summary");
  if (!summary) return;
  const indices = [Number(selectedStation)];
  document.querySelector("#overview-title").textContent = stations[indices[0]].name + (indices[0]===1 ? " 호선별 예측 합계" : " 2호선·신분당선 합산") + " 시간대별 이용 현황";
  document.querySelector("#station-first-tick").textContent = indices[0] === 0 ? "06시이전" : "05시";
  const selectedLabel = indices[0] === 0 && Number(time.value) < 360 ? "06시이전 (합산)" : minuteLabel(Number(time.value));
  document.querySelector("#station-time-label").textContent = selectedLabel;
  time.setAttribute("aria-valuetext", selectedLabel);
  const totals = hour => displayForecast(hour,indices[0]);
  const [boarding, alighting] = totals(Number(time.value));
  const combined = indices[0] === 0 ? gangnamForecast(Number(time.value)) : null;
  const incomplete = combined && !combined.complete;
  const combinedNote = incomplete ? `<p class="demo-data-label">합산 미완료 · ${escapeMessage(combined.missing.join("·"))} 자료 없음${combined.available.length?` · ${escapeMessage(combined.available.join("·"))}만 반영`:""}</p>` : "";
  const demo=indices[0]===1&&!forecastAt(Number(time.value)).stations[1].every(Number.isFinite)&&yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.display_source==="estimate";
  const slot=indices[0]===1?yeouidoSlots.get(Math.floor(Number(time.value)/60)*60):null;
  const partial=slot?.display_prediction&&(!slot.line5_display_prediction||!slot.line9_prediction);
  summary.innerHTML = (partial ? `<p class="demo-data-label">일부 호선 예측 미게시 · 확보된 호선만 표시</p>` : "") + combinedNote + (demo ? `<p class="demo-data-label">학습 모델 예측 · 과거 관측 패턴 기반 · 신규 실측 미입력</p>` : "") + [[incomplete?"반영된 노선 승차":"예측 승차", boarding], [incomplete?"반영된 노선 하차":"예측 하차", alighting], [incomplete?"반영된 노선 이용 인원":"전체 이용 인원", (boarding == null || alighting == null ? null : boarding + alighting)]].map(([label, value]) =>
    `<div class="summary-item"><span>${label}</span><strong>${format(value)}<small>명</small></strong></div>`
  ).join("");
  const hours = Array.from({length: 19}, (_, index) => (index + 5) * 60);
  const max = Math.max(1,...hours.flatMap(totals));
  document.querySelector("#station-chart-time").textContent = selectedLabel + " 선택";
  renderChart(document.querySelector("#forecast-chart"), hours.map(hour => {
    const [up, down] = totals(hour);
    const label = indices[0] === 0 && hour < 360 ? "06시이전" : minuteLabel(hour);
    return chartSlot(hour, label, `승차 ${format(up)}명 · 하차 ${format(down)}명`,
      chartBar(up, max, "boarding-bar") + chartBar(down, max, "alighting-bar"));
  }).join(""));
}

function renderParkingOverview() {
  const summary = document.querySelector("#parking-summary");
  if (!summary) return;
  const index = Number(selectedParking);
  const lot = parking[index];
  const record=parkingStore.get(dateToday)?.get(parkingIds[index]+":"+Math.floor(Number(time.value)/10)*10);
  document.querySelector("#parking-overview-title").textContent = lot.name + " 시간대별 현황";
  document.querySelector("#parking-chart-time").textContent = minuteLabel(Number(time.value)) + " 선택";
  if (!record) {
    summary.textContent=dataStatus;
  } else {
    const available = record.available;
    summary.innerHTML = [["주차 가능", available], ["정식 면 남은 자리", parkingStatus(record, index).officialLeft], ["예상 주차 차량", record.capacity - available]].map(([label, value]) =>
      `<div class="summary-item"><span>${label}</span><strong>${format(value)}<small>대</small></strong></div>`
    ).join("");
  }
  const dayRows = parkingStore.get(dateToday);
  renderChart(document.querySelector("#parking-chart"), Array.from({length: 144}, (_, slot) => {
    const minute = slot * 10;
    const row = dayRows?.get(parkingIds[index]+":"+minute);
    return chartSlot(minute, minuteLabel(minute), row ? `예측 주차 가능 ${format(row.available)}대` : "예측 없음",
      row ? chartBar(row.available, row.capacity, "boarding-bar") : "");
  }).join(""));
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
  if (stationCards) {
    const index=Number(selectedStation), minute=Number(time.value), pair=displayForecast(minute,index);
    const slot=yeouidoSlots.get(Math.floor(minute/60)*60);
    const valid=pair.every(value=>Number.isFinite(value)&&value>=0);
    const demo=index===1&&slot?.display_source==="demo";
    const referenceTotal=Math.max(0,...Array.from({length:19},(_,i)=>displayForecast((i+5)*60,index)).filter(values=>values.every(value=>Number.isFinite(value)&&value>=0)).map(values=>values[0]+values[1]));
    window.StationSimulation?.update({index,name:stations[index].name,day:dateToday,minute,boarding:valid?pair[0]:null,alighting:valid?pair[1]:null,referenceTotal,hasPrediction:valid&&!demo,partial:valid&&(index===0?!gangnamForecast(minute).complete:!slot?.line5_display_prediction||!slot?.line9_prediction),estimate:index===1&&slot?.display_source==="estimate",demo});
  }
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
    if(missing) return `<article class="station-panel"><h3>${station.name} 2호선·신분당선 합산</h3><p>${escapeMessage(gangnamStatus)}</p><p>${escapeMessage(sinbundangStatus)}</p><button id="preview-model" type="button">예측 다시 조회</button></article>`;
    return `<article class="station-panel" data-station="${index}">
      <div class="station-indicator"><span class="station-signal"></span> 선택한 역</div><h3>${station.name} ${index===1?(yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.line5_display_prediction && yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.line9_prediction ? "5·9호선 합산" : yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.line5_display_prediction ? "5호선" : "9호선"):"2호선·신분당선 합산"}</h3>
      <div class="lines">${station.lines.map(([name, color]) => `<span class="line" style="background:${color}">${name}</span>`).join("")}</div>
      ${index===0?`<p>${escapeMessage(gangnamStatus)}</p><p>${escapeMessage(sinbundangStatus)}</p>${gangnamForecast(Number(time.value)).complete?"<p>2호선과 신분당선의 승차·하차를 각각 더한 인원입니다.</p>":`<p class="demo-data-label">합산 미완료 · ${escapeMessage(gangnamForecast(Number(time.value)).available.join("·"))}만 반영</p>`}`:""}
      ${index===1&&yeouidoSlots.get(Math.floor(Number(time.value)/60)*60)?.display_source==="estimate"?"<p class=\"demo-data-label\">학습 모델 예측 · 과거 관측 패턴 기반 · 신규 실측 미입력</p>":livePreview ? "<p>게시 예측 조회</p>" : ""}
      <div class="metrics">
        <div class="metric"><div class="label">${index===0&&!gangnamForecast(Number(time.value)).complete?"반영된 노선 승차 인원":"예측 승차 인원"}</div><div class="value">${format(boarding)}<span class="unit">명</span></div></div>
        <div class="metric"><div class="label">${index===0&&!gangnamForecast(Number(time.value)).complete?"반영된 노선 하차 인원":"예측 하차 인원"}</div><div class="value">${format(alighting)}<span class="unit">명</span></div></div>
      </div>
    </article>`;
  }).join("");
  if (stationCards && Number(selectedStation) === 0) {
    const combined = gangnamForecast(Number(time.value));
    const card = document.createElement("article");
    card.className = "station-panel";
    const title = document.createElement("h3");
    title.textContent = "호선별 승하차 예측";
    card.append(title);
    for (const [label, pair] of [["2호선 예측", combined.line2], ["신분당선 예측", combined.sinbundang]]) {
      const row = document.createElement("p");
      row.textContent = pair ? `${label} · 승차 ${format(pair[0])}명 / 하차 ${format(pair[1])}명` : `${label} · 자료 없음`;
      card.append(row);
    }
    if (!combined.complete) {
      const note = document.createElement("p");
      note.textContent = Number(time.value) < 360 ? "06시이전은 합산 구간입니다. 신분당선 00~05시 자료가 모두 있어야 전체 합산할 수 있습니다." : "자료가 없는 노선은 전체 합산에서 미수집 상태로 표시합니다.";
      card.append(note);
    }
    stationCards.append(card);
  }
  if (stationCards && Number(selectedStation) === 1) {
    const hour=Math.floor(Number(time.value)/60)*60;
    const slot=yeouidoSlots.get(hour);
    const card=document.createElement("article");
    card.className="station-panel five-line-panel";
    const title=document.createElement("h3");title.textContent="호선별 승하차 예측";card.append(title);
    if(slot?.display_source==="estimate"){const source=document.createElement("p");source.textContent="5호선 학습 모델 예측 · 과거 관측 패턴 기반 · 신규 실측 미입력";card.append(source);}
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
    const hasPrediction = Number.isFinite(record?.available) && Number.isFinite(record?.capacity) && record.capacity > 0 && record.available >= 0 && record.available <= record.capacity;
    if(!hasPrediction){
      window.ParkingSimulation?.update({index,name:lot.name,available:null,capacity:lot.capacity,hasPrediction:false,minute:Number(time.value),day:dateToday});
      return '<article class="parking-panel"><h3>'+lot.name+'</h3><div class="metric"><div class="label">예측 주차 가능 대수</div><div class="value">—</div></div><p class="parking-pending" role="status">'+escapeMessage(dataStatus)+'</p></article>';
    }
    const capacity = record.capacity;
    const available = record.available;
    // 상태, 정식 면 남은 자리, 예측을 만든 시각을 함께 보여줍니다. (신현진, 2026-12-30)
    const status = parkingStatus(record, index);
    window.ParkingSimulation?.update({index, name:lot.name, available, capacity, hasPrediction, status:status.label, minute:Number(time.value), day:dateToday});
    const percentage = Math.round(available / capacity * 100);
    const prior = previousParking?.index === index && previousParking.capacity === capacity && previousParking.hasPrediction === hasPrediction ? previousParking.available : null;
    previousParking = { index, available, capacity, hasPrediction };
    const difference = prior === null ? 0 : prior - available;
    return `<article class="parking-panel parking-forecast-summary"><div class="parking-summary-top"><div><div class="station-indicator"><span class="station-signal"></span> 선택한 주차장</div>
      <h3>${lot.name}</h3></div><div class="parking-primary">
      <div class="label">예측 주차 가능 대수</div>
      <div class="value parking-value">${format(hasPrediction ? available : null)}<span class="unit">대</span></div></div></div>
      <div class="parking-status-line"><span class="parking-status" data-status="${status.label}">${status.label}</span><span>정식 면 남은 자리 ${format(status.officialLeft)}대</span><span>${madeLabel(record)}</span></div>
      ${parkingStale(index) ? `<p class="parking-stale">30분 넘게 새 예측이 없습니다. 실제와 다를 수 있습니다.</p>` : ""}
      ${hasPrediction ? "" : `<p class="demo-data-label">예측 데이터 미수집 · 아래 시뮬레이션은 예시 점유율을 표시합니다.</p>`}

      <div class="vehicle-change" role="status">${difference > 0 ? `이전 선택 대비 ${hasPrediction ? "예측" : "예시"} 주차 차량 +${format(difference)}대` : difference < 0 ? `이전 선택 대비 ${hasPrediction ? "예측" : "예시"} 주차 차량 −${format(-difference)}대` : hasPrediction ? "선택 시간대 주차 현황" : "아래 시뮬레이션에서 차량 흐름을 확인하세요"}</div>
      <div class="track" role="meter" aria-label="${hasPrediction ? "예상 여유 비율" : "예시 여유 비율"}" aria-valuenow="${percentage}" aria-valuemin="0" aria-valuemax="100"><div class="fill" style="width:${percentage}%"></div></div>
      <div class="detail"><span>${hasPrediction ? "예상 여유" : "예시 여유"} <span class="parking-percentage">${percentage}%</span></span><span>최대 ${capacity}대 (이중주차·갓길 포함)</span></div>
      <p class="parking-disclaimer">예측값은 자리를 보장하지 않습니다.</p>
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
// 날짜를 변경하면 이전 표시를 지우고 선택한 날짜의 예측을 조회합니다.
if (stationDateInput) {
  stationDateInput.value = dateToday;
  stationDateInput.addEventListener("change", () => {
    if (!stationDateInput.value || !stationDateInput.checkValidity()) return;
    dateToday = stationDateInput.value;
    gangnamSlots = new Map();
    yeouidoSlots = new Map();
    gangnamStatus = "2호선 예측 조회 중";
    gangnamDayType = "";
    sinbundangStatus = "신분당선 게시 예측 조회 중";
    yeouidoStatus = "5호선 데이터 조회 중";
    render();
    loadDay(dateToday, false).catch(error => {dataStatus=error.message;render();});
  });
}
if (forecastSlider) {
  forecastSlider.addEventListener("input", updateForecastTime);
  const chart = document.querySelector(parkingTime ? "#parking-chart" : "#forecast-chart");
  chart?.addEventListener("click", event => {
    const button = event.target.closest("button[data-minute]");
    if (!button) return;
    forecastSlider.value = button.dataset.minute;
    updateForecastTime();
  });
  if (parkingTime) {
    refreshParkingNow();
    // 10분마다 새로 읽고, 화면을 닫아 뒀다가 다시 열면 10분이 지났을 때 바로 읽습니다. (신현진, 2026-12-30)
    setInterval(refreshParkingPeriodically, 600000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && Date.now() - parkingLoadedAt >= 600000) refreshParkingPeriodically();
    });
  }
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
