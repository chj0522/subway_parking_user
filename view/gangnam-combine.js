// 작업일 - 2026년 12월 29일 화요일
// 작업자 - 양태건
// 적용 대상 - 강남역 2호선·신분당선 합산
// 설명 - 노선별 승하차를 합산하고 누락된 노선과 새벽 집계 범위를 구분합니다.

(() => {
  // 실제 0명은 유효한 값으로 유지하고 누락·음수·비수치 자료를 거릅니다.
  const validPair = value => Array.isArray(value) && value.length === 2 &&
    value.every(number => Number.isFinite(number) && number >= 0);

  // 합산 구간에는 00~05시 자료가 모두 있어야 하며 05시 한 행으로 대체하지 않습니다.
  function sinbundangAt(minute, readPair) {
    const hour = Math.floor(minute / 60) * 60;
    if (hour >= 360) return readPair(hour);
    const pairs = Array.from({length: 6}, (_, index) => readPair(index * 60));
    if (!pairs.every(validPair)) return null;
    return [0, 1].map(direction => pairs.reduce((sum, pair) => sum + pair[direction], 0));
  }

  // 제공된 노선만 더하고 전체 합산의 완료 여부를 별도로 반환합니다.
  function combine(line2, sinbundang) {
    const values = [validPair(line2) ? line2 : null, validPair(sinbundang) ? sinbundang : null];
    const names = ["2호선", "신분당선"];
    const available = values.map((pair, index) => pair ? names[index] : null).filter(Boolean);
    const missing = names.filter(name => !available.includes(name));
    const prediction = available.length ? [0, 1].map(direction =>
      values.reduce((sum, pair) => sum + (pair ? pair[direction] : 0), 0)) : [null, null];
    return {prediction, line2: values[0], sinbundang: values[1], available, missing,
      complete: missing.length === 0, partial: available.length > 0 && missing.length > 0};
  }

  window.GangnamCombined = {validPair, sinbundangAt, combine};
})();
