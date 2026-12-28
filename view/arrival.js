// 예시 운행 간격과 분 단위 오프셋. 실제 운행 정보와는 다릅니다.
const arrivalSchedules = [
  [[[5, 1], [5, 3]], [[8, 2], [8, 5]]],
  [[[6, 0], [6, 3]], [[7, 2], [7, 5]]]
];
const arrivalClock = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
});

function nextExampleArrival(stationIndex, lineIndex, directionIndex, now) {
  const [interval, offset] = arrivalSchedules[stationIndex][lineIndex][directionIndex];
  const seconds = Math.floor(now.getTime() / 1000);
  const remaining = ((offset * 60 - seconds) % (interval * 60) + interval * 60) % (interval * 60);
  const arrival = new Date(now.getTime() + remaining * 1000);
  return { remaining, arrival };
}

