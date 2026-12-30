// 작업일 - 2026년 12월 30일 수요일
// 작업자 - 양태건
// 설명 - GitHub Pages 하위 경로에서 로컬 API 없이 예측 파일을 읽는지 검증합니다.

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const origin = 'https://chj0522.github.io';
const prefix = '/subway_parking_user/view/';
const requests = [];
const window = {};
const context = vm.createContext({window, URL, AbortSignal,
  document: {currentScript: {src: origin + prefix + 'connection.js'}},
  fetch: async address => {
    const url = new URL(address);
    requests.push(url.href);
    assert.equal(url.origin, origin);
    assert(url.pathname.startsWith(prefix + 'data/gangnam-2/'));
    const relative = url.pathname.slice(prefix.length);
    const text = await readFile(new URL('../../view/' + relative, import.meta.url), 'utf8');
    return {ok: true, json: async () => JSON.parse(text)};
  },
});
vm.runInContext(await readFile(new URL('../../view/connection.js', import.meta.url), 'utf8'), context);
vm.runInContext(await readFile(new URL('../../view/gangnam-api.js', import.meta.url), 'utf8'), context);
assert.equal(window.TRANSIT_CONFIG.gangnamSource, 'static');
assert.equal(window.TRANSIT_CONFIG.gangnamApiUrl, '');
for (const [date, scope] of [['2026-12-30', 'weekday'], ['2026-12-19', 'weekend'], ['2026-05-01', 'weekend']]) {
  const payload = await window.Gangnam2API.day(date);
  assert.equal(payload.date, date);
  assert.equal(payload.model_scope, scope);
  assert.equal(payload.slots.length, 19);
  assert.equal(payload.slots[0].hour, null);
  assert.equal(payload.source, 'frozen_model_static_export');
}
await assert.rejects(() => window.Gangnam2API.day('2028-01-01'), /지원 기간/);
await assert.rejects(() => window.Gangnam2API.day('../other'), /YYYY-MM-DD/);
assert(requests.every(address => !/localhost|127\.0\.0\.1/.test(address)));
console.log('정적 모델 조회·날짜 유형·GitHub Pages 하위 경로·로컬 요청 없음 검사 통과');
