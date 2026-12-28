// 시간대별 예시 데이터이며, 실제 예측 API 연결 전 화면 확인용입니다.
const predictions = {
  "08": { stations: [[4200, 8650], [2900, 6100]], parking: [34, 52] },
  "12": { stations: [[3610, 3840], [2150, 2380]], parking: [78, 116] },
  "18": { stations: [[8840, 4610], [7200, 3140]], parking: [22, 39] },
  "21": { stations: [[3950, 2600], [1820, 1340]], parking: [102, 148] }
};
const stations = [
  { name: "강남역", lines: [["2호선", "#009b62"], ["신분당선", "#ad2437"]] },
  { name: "여의도역", lines: [["5호선", "#8854a8"], ["9호선", "#967b3e"]] }
];
const parking = [
  { name: "한강공원 제1주차장", capacity: 120 },
  { name: "한강공원 제3주차장", capacity: 180 }
];
const format = value => value.toLocaleString("ko-KR");
const stationCards = document.querySelector("#stations");
const parkingCards = document.querySelector("#parking");
const parkingTime = document.querySelector("#parking-time");
const stationTime = document.querySelector("#station-time");
const forecastSlider = parkingTime || stationTime;
const forecastAnchors = [
  [0, [[0, 0], [0, 0]], [110, 165]],
  [5, [[320, 210], [180, 140]], [108, 160]],
  ...Object.entries(predictions).map(([hour, data]) => [Number(hour), data.stations, data.parking]),
  [24, [[0, 0], [0, 0]], [110, 165]]
];

function forecastAt(minute) {
  const hour = minute / 60;
  const right = forecastAnchors.findIndex(anchor => anchor[0] >= hour);
  const upper = forecastAnchors[Math.max(0, right)];
  const lower = forecastAnchors[Math.max(0, right - 1)];
  const fraction = upper[0] === lower[0] ? 0 : (hour - lower[0]) / (upper[0] - lower[0]);
  const interpolate = (a, b) => Math.round(a + (b - a) * fraction);
  return {
    stations: lower[1].map((pair, index) => pair.map((value, direction) => interpolate(value, upper[1][index][direction]))),
    parking: lower[2].map((value, index) => interpolate(value, upper[2][index]))
  };
}

function koreaMinute(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(date);
  return Number(parts.find(part => part.type === "hour").value) * 60 + Number(parts.find(part => part.type === "minute").value);
}
function minuteLabel(minute) {
  return String(Math.floor(minute / 60) % 24).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
}
function parkingForecastAt(date, index) {
  return forecastAt(Math.floor(koreaMinute(date) / 10) * 10).parking[index];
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
}
let previousParking = null;
let parkingGaugeFrame = 0;
let displayedParkingGauge = null;

function arrivalBoard(station, index) {
  const now = new Date();
  const directions = index === 0 ? [["내선", "외선"], ["상선", "하선"]] : [["상선", "하선"], ["상선", "하선"]];
  return `<section class="arrival-board"><div class="arrival-heading"><h4>현재 기준 다음 열차</h4><span>예시 운행 · <time>${arrivalClock.format(now)}</time></span></div><div class="arrival-grid">${station.lines.map(([name, color], lineIndex) =>
    `<div class="arrival-line"><span class="line" style="background:${color}">${name}</span>${directions[lineIndex].map((direction, directionIndex) => {
      const { remaining, arrival } = nextExampleArrival(index, lineIndex, directionIndex, now);
      const label = remaining === 0 ? "도착" : remaining < 60 ? `${remaining}초 후` : `${Math.floor(remaining / 60)}분 ${remaining % 60}초 후`;
      return `<div class="arrival-row"><span>${direction}</span><div class="arrival-result"><strong>${label}</strong><time>${arrivalClock.format(arrival)}</time></div></div>`;
    }).join("")}</div>`
  ).join("")}</div></section>`;
}

function refreshArrivals() {
  const panel = document.querySelector("#arrival-panel");
  if (panel) panel.innerHTML = arrivalBoard(stations[Number(selectedStation)], Number(selectedStation));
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

function renderOverview() {
  const summary = document.querySelector("#summary");
  if (!summary) return;
  const indices = [Number(selectedStation)];
  document.querySelector("#overview-title").textContent = stations[indices[0]].name + " 시간대별 이용 현황";
  const totals = hour => indices.reduce(([boarding, alighting], index) => [
    boarding + forecastAt(hour).stations[index][0],
    alighting + forecastAt(hour).stations[index][1]
  ], [0, 0]);
  const [boarding, alighting] = totals(Number(time.value));
  summary.innerHTML = [["예측 승차", boarding], ["예측 하차", alighting], ["전체 이용 인원", boarding + alighting]].map(([label, value]) =>
    `<div class="summary-item"><span>${label}</span><strong>${format(value)}<small>명</small></strong></div>`
  ).join("");
  const hours = Array.from({length: 20}, (_, index) => (index + 5) * 60);
  const max = Math.max(...hours.flatMap(totals));
  document.querySelector("#forecast-chart").innerHTML = hours.map(hour => {
    const [up, down] = totals(hour);
    return `<div class="chart-group ${hour === Number(time.value) ? 'selected' : ''}"><div class="bars"><div class="bar boarding-bar" style="height:${up / max * 100}%" title="승차 ${format(up)}명"></div><div class="bar alighting-bar" style="height:${down / max * 100}%" title="하차 ${format(down)}명"></div></div><span>${minuteLabel(hour)}</span></div>`;
  }).join("");
}

function renderParkingOverview() {
  const summary = document.querySelector("#parking-summary");
  if (!summary) return;
  const index = Number(selectedParking);
  const lot = parking[index];
  const available = forecastAt(Number(time.value)).parking[index];
  document.querySelector("#parking-overview-title").textContent = lot.name + " 시간대별 현황";
  summary.innerHTML = [["주차 가능", available], ["예상 주차 차량", lot.capacity - available], ["예시 전체 대수", lot.capacity]].map(([label, value]) =>
    `<div class="summary-item"><span>${label}</span><strong>${format(value)}<small>대</small></strong></div>`
  ).join("");
  document.querySelector("#parking-chart").innerHTML = Array.from({length: 24}, (_, index) => index * 60).map(hour => {
    const amount = forecastAt(hour).parking[index];
    return `<div class="chart-group ${hour === Math.floor(Number(time.value) / 60) * 60 ? 'selected' : ''}"><div class="bars"><div class="bar boarding-bar" style="height:${amount / lot.capacity * 100}%" title="${amount}대"></div></div><span>${minuteLabel(hour)}</span></div>`;
  }).join("");
}

function render() {
  refreshArrivals();
  renderOverview();
  renderParkingOverview();
  const data = forecastAt(Number(time.value));
  if (stationCards) stationCards.innerHTML = stations.map((station, index) => {
    if (Number(selectedStation) !== index) return "";
    const [boarding, alighting] = data.stations[index];
    return `<article class="station-panel" data-station="${index}">
      <div class="station-indicator"><span class="station-signal"></span> 선택한 역</div><h3>${station.name}</h3>
      <div class="lines">${station.lines.map(([name, color]) => `<span class="line" style="background:${color}">${name}</span>`).join("")}</div>
      ${stationScene(boarding, alighting)}
      <div class="metrics">
        <div class="metric"><div class="label">예측 승차 인원</div><div class="value">${format(boarding)}<span class="unit">명</span></div></div>
        <div class="metric"><div class="label">예측 하차 인원</div><div class="value">${format(alighting)}<span class="unit">명</span></div></div>
      </div>
    </article>`;
  }).join("");
  if (parkingCards) parkingCards.innerHTML = parking.map((lot, index) => {
    if (Number(selectedParking) !== index) return "";
    const available = data.parking[index];
    const percentage = Math.round(available / lot.capacity * 100);
    const prior = previousParking?.index === index ? previousParking.available : null;
    previousParking = { index, available };
    const difference = prior === null ? 0 : prior - available;
    return `<article class="parking-panel"><div class="station-indicator"><span class="station-signal"></span> 선택한 주차장</div>
      <h3>${lot.name}</h3>
      <div class="label">예측 주차 가능 대수</div>
      <div class="value parking-value">${format(available)}<span class="unit">대</span></div>
      ${parkingScene(available, lot.capacity, prior)}
      <div class="vehicle-change" role="status">${difference > 0 ? `입차 예측 ↑ ${format(difference)}대` : difference < 0 ? `출차 예측 ↓ ${format(-difference)}대` : "선택 시간대 주차 현황"}</div>
      <div class="track" role="meter" aria-label="예상 여유 비율" aria-valuenow="${percentage}" aria-valuemin="0" aria-valuemax="100"><div class="fill" style="width:${percentage}%"></div></div>
      <div class="detail"><span>예상 여유 <span class="parking-percentage">${percentage}%</span></span><span>예시 전체 ${lot.capacity}대</span></div>
    </article>`;
  }).join("");
  if (parkingCards) animateParkingGauge();
  const table = document.querySelector("#admin-data");
  if (table) {
    const stationRows = stations.map((station, index) => `<tr><td>${station.name}</td><td>승차</td><td>${format(data.stations[index][0])}명</td><td>예시</td></tr><tr><td>${station.name}</td><td>하차</td><td>${format(data.stations[index][1])}명</td><td>예시</td></tr>`);
    const parkingRows = parking.map((lot, index) => `<tr><td>${lot.name}</td><td>주차 가능</td><td>${format(data.parking[index])}대</td><td>예시</td></tr>`);
    table.innerHTML = (stationCards ? stationRows : parkingRows).join("");
  }
}
function animateParkingGauge() {
  cancelAnimationFrame(parkingGaugeFrame);
  const meter = parkingCards.querySelector(".track");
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
  }
}
if (stationCards) setInterval(refreshArrivals, 1000);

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
