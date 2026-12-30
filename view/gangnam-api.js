// 작업일 - 2026년 12월 30일 수요일
// 작업자 - 양태건
// 적용 대상 - 사용자 강남역 2호선 평일·주말공휴일 화면 연결
// 설명 - 정적 예측 파일을 기본으로 읽고 명시적으로 설정된 경우에만 API를 사용합니다.

(() => {
  const pending = new Map();
  const manifests = new Map();

  // 정적 호스팅의 프로젝트 하위 경로를 유지해 모델 결과를 읽습니다.
  async function requestStatic(day, config) {
    if (!config.gangnamDataUrl) throw new Error("2호선 정적 예측 경로가 설정되지 않았습니다.");
    const base = config.gangnamDataUrl.replace(/\/?$/, "/");
    if (!manifests.has(base)) {
      manifests.set(base, fetch(base+"manifest.json").then(async response => {
        if (!response.ok) throw new Error("2호선 정적 예측 목록을 읽을 수 없습니다. 배포 파일을 확인해 주세요.");
        const value = await response.json();
        if (value.schema_version !== 1 || value.station_line_id !== "gangnam-2" || !value.dates) throw new Error("정적 예측 목록 형식이 올바르지 않습니다.");
        return value;
      }).catch(error => {manifests.delete(base); throw error;}));
    }
    const manifest = await manifests.get(base);
    const scope = ["weekday", "weekend"].find(name => manifest.dates[name]?.includes(day));
    if (!scope) throw new Error(`2호선 정적 예측 지원 기간은 ${manifest.date_start}~${manifest.date_end}입니다. 해당 날짜의 모델 결과를 다시 내보내야 합니다.`);
    const response = await fetch(`${base}${scope}/${day}.json`);
    if (!response.ok) throw new Error("해당 날짜의 2호선 예측 파일이 없습니다.");
    return validate(await response.json(), day, scope);
  }

  // 자료의 날짜와 인원·시간대를 검증해 누락을 임의의 0명으로 바꾸지 않습니다.
  function validate(payload, day, scope) {
    if (payload.station_line_id !== "gangnam-2" || payload.date !== day || !Array.isArray(payload.slots) || payload.slots.length !== 19) throw new Error("2호선 예측 응답 형식을 확인해 주세요.");
    const labels = new Set();
    for (const slot of payload.slots) {
      labels.add(slot.time_slot);
      if (!Array.isArray(slot.prediction) || slot.prediction.length !== 2 || !slot.prediction.every(value => Number.isFinite(value) && value >= 0)) throw new Error("2호선 예측값을 확인해 주세요.");
    }
    if (labels.size !== 19 || !labels.has("06시이전")) throw new Error("2호선 시간대가 누락되어 있습니다.");
    return {...payload, model_scope: scope};
  }

  // 저장된 달력의 판정 결과에 따라 해당 날짜를 지원하는 모델을 조회합니다.
  async function requestDay(day) {
    const config = window.TRANSIT_CONFIG || {};
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("날짜는 YYYY-MM-DD 형식이어야 합니다.");
    if ((config.gangnamSource || "static") === "static") return requestStatic(day, config);
    if (config.gangnamSource !== "api") throw new Error("2호선 데이터 모드가 올바르지 않습니다.");
    const base = (config.gangnamApiUrl || "").replace(/\/$/, "");
    if (!base) throw new Error("별도 배포한 2호선 API의 HTTPS 주소를 설정해 주세요.");
    let unsupported;
    for (const scope of ["weekday", "weekend"]) {
      const response = await fetch(`${base}/api/gangnam-2/${scope}/day?day=${encodeURIComponent(day)}`, {
        signal: AbortSignal.timeout(30000),
      });
      const payload = await response.json();
      if (response.status === 422) {
        unsupported = typeof payload.detail === "string" ? payload.detail : "이 날짜는 지원하지 않습니다.";
        continue;
      }
      if (!response.ok) throw new Error(payload.detail || `2호선 조회 실패 (${response.status})`);
      return validate(payload, day, scope);
    }
    throw new Error(unsupported || "이 날짜를 지원하는 2호선 모델이 없습니다.");
  }

  // 같은 날짜의 동시 요청을 합치고 실패한 요청은 다시 시도할 수 있게 합니다.
  function day(day, {refresh = false} = {}) {
    const config = window.TRANSIT_CONFIG || {};
    const key = [config.gangnamSource || "static", config.gangnamDataUrl || config.gangnamApiUrl || "", day].join("|");
    if (refresh) pending.delete(key);
    if (!pending.has(key)) {
      pending.set(key, requestDay(day).catch(error => {
        pending.delete(key);
        throw error;
      }));
    }
    return pending.get(key);
  }

  window.Gangnam2API = {day};
})();
