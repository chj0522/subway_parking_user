// 작업일 - 2026년 12월 29일 화요일
// 작업자 - 양태건
// 적용 대상 - 강남역 2호선·신분당선 합산
// 설명 - 노선별 합계, 누락 상태와 새벽 집계 구간을 검증합니다.

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const context = vm.createContext({window: {}});
const source = await readFile(new URL('../../view/gangnam-combine.js', import.meta.url), 'utf8');
vm.runInContext(source, context);
const {combine, sinbundangAt} = context.window.GangnamCombined;
const plain = value => JSON.parse(JSON.stringify(value));

// 서로 다른 노선의 승차와 하차를 같은 방향끼리 합산합니다.
const full = combine([100, 200], [30, 40]);
assert.deepEqual(plain(full.prediction), [130, 240]);
assert.equal(full.complete, true);

// 누락된 노선을 0명인 정상 관측으로 표시하지 않습니다.
const partial = combine([100, 200], null);
assert.deepEqual(plain(partial.prediction), [100, 200]);
assert.deepEqual(plain(partial.missing), ['신분당선']);
assert.equal(partial.partial, true);
assert.equal(partial.complete, false);
assert.deepEqual(plain(combine(null, null).prediction), [null, null]);

// 실제 0명인 값은 누락과 구분합니다.
assert.equal(combine([100, 200], [0, 0]).complete, true);
assert.equal(combine([100, 200], [NaN, 10]).complete, false);

// 00~05시의 여섯 구간이 모두 있을 때만 새벽 인원을 합산합니다.
assert.deepEqual(plain(sinbundangAt(300, () => [10, 20])), [60, 120]);
assert.equal(sinbundangAt(300, hour => hour === 300 ? [10, 20] : null), null);
assert.deepEqual(plain(sinbundangAt(960, hour => hour === 960 ? [30, 40] : null)), [30, 40]);

console.log('강남역 합산·누락·새벽 구간 검사 통과');
