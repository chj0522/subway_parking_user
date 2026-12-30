// Configure a public Maps JavaScript client ID and server-side Directions endpoint.
const mapConfig = {
  clientId: "roovmxdr7t",
  directionsEndpoint: "https://hbvzouvjissprfzsiqtw.supabase.co/functions/v1/directions",
  destinations: [[126.9398295, 37.5226], [126.9244149, 37.5323795]] // 제1, 제3주차장 [경도, 위도]
};
const destination = document.querySelector("#destination");
const locate = document.querySelector("#locate");
const routeButton = document.querySelector("#route-search");
const locationStatus = document.querySelector("#location-status");
const routeStatus = document.querySelector("#route-status");
const duration = document.querySelector("#route-duration");
const arrival = document.querySelector("#route-arrival");
let origin = null;
let map, originMarker, destinationMarker, routeLine;
let routeRequest = 0;
const arrivalParking = document.querySelector("#arrival-parking");
const arrivalParkingTime = document.querySelector("#arrival-parking-time");
const refreshParking = document.querySelector("#refresh-parking");

function selectedCoordinates() {
  return mapConfig.destinations[Number(destination.value)];
}
function updateRouteButton() {
  routeButton.disabled = !origin || !selectedCoordinates() || !mapConfig.directionsEndpoint;
}
function clearRoute() {
  routeRequest++;
  duration.textContent = "—";
  arrival.textContent = "—";
  arrivalParking.textContent = "—";
  arrivalParkingTime.textContent = "";
  routeLine?.setMap(null);
  routeStatus.textContent = !mapConfig.directionsEndpoint ? "네이버 길찾기 API 연결 필요" : !selectedCoordinates() ? "주차장 좌표 설정 필요" : "경로 조회 대기";
  updateRouteButton();
}
function updateMap() {
  if (!map) return;
  const goal = selectedCoordinates();
  if (origin) {
    const point = new naver.maps.LatLng(origin[1], origin[0]);
    originMarker.setPosition(point);
    originMarker.setMap(map);
    map.setCenter(point);
  }
  if (goal) {
    const point = new naver.maps.LatLng(goal[1], goal[0]);
    destinationMarker.setPosition(point);
    destinationMarker.setMap(map);
    if (!origin) map.setCenter(point);
  } else destinationMarker.setMap(null);
}
destination.addEventListener("change", () => {
  clearRoute();
  updateMap();
});
document.addEventListener("parking-selection", event => {
  destination.value = String(event.detail);
  clearRoute();
  updateMap();
});
locate.addEventListener("click", () => acquireLocation(false));
function acquireLocation(refreshRoute) {
  if (!navigator.geolocation) {
    locationStatus.textContent = "현재 위치를 지원하지 않는 브라우저입니다.";
    return;
  }
  locationStatus.textContent = "현재 위치 확인 중…";
  navigator.geolocation.getCurrentPosition(position => {
    origin = [position.coords.longitude, position.coords.latitude];
    locationStatus.textContent = "현재 위치 확인 완료";
    clearRoute();
    updateMap();
    if (refreshRoute && !routeButton.disabled) routeButton.click();
  }, () => {
    locationStatus.textContent = "위치를 확인할 수 없습니다. 브라우저의 위치 권한을 확인해 주세요.";
  }, { timeout: 15000, enableHighAccuracy: true, maximumAge: 0 });
}
refreshParking.addEventListener("click", () => {
  refreshParkingNow();
  const hadRoute = duration.textContent !== "—";
  clearRoute();
  acquireLocation(hadRoute);
});
routeButton.addEventListener("click", async () => {
  const goal = selectedCoordinates();
  if (!origin || !goal || !mapConfig.directionsEndpoint) return;
  const request = ++routeRequest;
  routeButton.disabled = true;
  routeStatus.textContent = "자동차 경로 조회 중…";
  try {
    const url = new URL(mapConfig.directionsEndpoint, location.href);
    url.searchParams.set("start", origin.join(","));
    url.searchParams.set("goal", goal.join(","));
    const response = await fetch(url);
    if (!response.ok) throw Error("경로 조회 실패");
    const result = await response.json();
    const route = result.route?.traoptimal?.[0];
    if (!route || !Number.isFinite(route.summary?.duration)) throw Error("경로 정보 없음");
    if (request !== routeRequest) return;
    duration.textContent = Math.ceil(route.summary.duration / 60000) + "분";
    const eta = new Date(Date.now() + route.summary.duration);
    // 도착 시각의 예상 빈자리에 상태와 예측을 만든 시각을 함께 표시합니다. (신현진, 2026-12-30)
    const lotIndex = Number(destination.value);
    const predicted = await parkingRecordAt(eta, lotIndex);
    arrivalParking.textContent = predicted ? `${predicted.available}대 · ${parkingStatus(predicted, lotIndex).label}` : "예측 준비 중";
    arrivalParkingTime.textContent = minuteLabel(Math.floor(koreaMinute(eta) / 10) * 10) + " 기준" + (predicted ? " · " + madeLabel(predicted) : "");
    arrival.textContent = eta.toLocaleTimeString("ko-KR", {timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit"});
    routeStatus.textContent = "네이버 지도 자동차 경로";
    if (map && route.path?.length) {
      routeLine?.setMap(null);
      const path = route.path.map(([lng, lat]) => new naver.maps.LatLng(lat, lng));
      routeLine = new naver.maps.Polyline({ map, path, strokeColor: "#3182ce", strokeWeight: 5 });
      const bounds = new naver.maps.LatLngBounds(path[0], path[0]);
      path.forEach(point => bounds.extend(point));
      map.fitBounds(bounds);
    }
  } catch {
    if (request === routeRequest) routeStatus.textContent = "길찾기 결과를 가져오지 못했습니다.";
  } finally {
    if (request === routeRequest) updateRouteButton();
  }
});
if (mapConfig.clientId) {
  window.initParkingMap = () => {
    map = new naver.maps.Map("naver-map", { center: new naver.maps.LatLng(37.53, 126.98), zoom: 12 });
    originMarker = new naver.maps.Marker();
    destinationMarker = new naver.maps.Marker();
    updateMap();
  };
  const script = document.createElement("script");
  script.src = "https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=" + encodeURIComponent(mapConfig.clientId);
  script.onload = () => window.initParkingMap();
  script.onerror = () => { document.querySelector("#naver-map").textContent = "네이버 지도 불러오기 실패"; };
  document.head.append(script);
}
clearRoute();
