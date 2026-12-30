// 작업일 - 2026년 12월 29일 화요일
// 작업자 - 양태건
// 적용 대상 - 강남역 2호선 평일·주말공휴일 화면 연결
// 설명 - 날짜 유형별 예측 API를 조회하고 화면에서 사용할 응답을 검증합니다.

(() => {
  const pending = new Map();

  // 저장된 달력의 판정 결과에 따라 해당 날짜를 지원하는 모델을 조회합니다.
  async function requestDay(day) {
    const config = window.TRANSIT_CONFIG || {};
    const base = (config.gangnamApiUrl || config.yeouidoApiUrl || "http://127.0.0.1:8001").replace(/\/$/, "");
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
      if (payload.station_line_id !== "gangnam-2" || payload.date !== day || !Array.isArray(payload.slots) || payload.slots.length !== 19) {
        throw new Error("2호선 예측 응답 형식을 확인해 주세요.");
      }
      const labels = new Set();
      for (const slot of payload.slots) {
        labels.add(slot.time_slot);
        if (!Array.isArray(slot.prediction) || slot.prediction.length !== 2 || !slot.prediction.every(value => Number.isFinite(value) && value >= 0)) {
          throw new Error("2호선 예측값을 확인해 주세요.");
        }
      }
      if (labels.size !== 19 || !labels.has("06시이전")) throw new Error("2호선 시간대가 누락되어 있습니다.");
      return {...payload, model_scope: scope};
    }
    throw new Error(unsupported || "이 날짜를 지원하는 2호선 모델이 없습니다.");
  }

  // 같은 날짜의 동시 요청을 합치고 실패한 요청은 다시 시도할 수 있게 합니다.
  function day(day, {refresh = false} = {}) {
    if (refresh) pending.delete(day);
    if (!pending.has(day)) {
      pending.set(day, requestDay(day).catch(error => {
        pending.delete(day);
        throw error;
      }));
    }
    return pending.get(day);
  }

  window.Gangnam2API = {day};
})();
