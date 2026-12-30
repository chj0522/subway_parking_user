<!--
작업일 - 2026년 12월 29일 화요일
작업자 - 양태건
적용 대상 - 주말·공휴일용
설명 - HTML에서 호출할 주소와 응답 필드를 설명합니다.
-->

# HTML 조회

```javascript
const response = await fetch('/api/gangnam-2/weekend/day?day=2026-12-19');
const data = await response.json();
if (!response.ok) throw new Error(data.detail);
const labels = data.slots.map(row => row.time_slot);
const boarding = data.slots.map(row => row.prediction[0]);
const alighting = data.slots.map(row => row.prediction[1]);
```

실제 관측값과 예측값을 구분하며 `actual: null`을 0명으로 바꾸지 않습니다.
