// 아래 데이터는 실제 서비스 응답이 아닌 테스트용 가상 데이터입니다.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { writeFile, unlink } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'esbuild'

const result = await build({
  entryPoints: [resolve('src/report/ReportViewPage.tsx')],
  alias: { '@': resolve('src') },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.css': 'empty' },
  external: ['react', 'react/jsx-runtime', 'react-router-dom', '@tanstack/react-query'],
})
const bundlePath = resolve('node_modules/.report-readable-test.mjs')
await writeFile(bundlePath, result.outputFiles[0].contents)
const { ReadableSummary, Priorities, Vulnerabilities, Remediation, groupPriorities } = await import(pathToFileURL(bundlePath).href)
after(() => unlink(bundlePath))

function fixture(extra = {}) {
  return {
    name: '테스트', part: 'VULNERABILITY', periodFrom: '2026-01-01', periodTo: '2026-01-31',
    createdAt: '2026-01-31', createdBy: '테스트',
    overview: { connected: true, headline: '가상 위험 요약', keyMetric: null, dataAsOf: null, stale: false, newInPeriod: null, resolvedInPeriod: null, note: null },
    vulnerabilities: { unit: '가상 범위', severityCounts: { HIGH: 3 }, overdue: 0, dueSoon: 0, byDefault: 0, findings: [] },
    priorities: [{ rank: 1, finding: { id: 'example', title: '가상 발견', severity: 'HIGH', evidence: '가상 근거', asset: null, location: null }, overdue: false }],
    remediation: { actions: [
      { rank: 2, title: '가상 두 번째 조치', how: '테스트 방법', impact: null, findingIds: ['a'] },
      { rank: 1, title: '가상 첫 번째 조치', how: '테스트 방법', impact: '테스트 영향', findingIds: ['b'] },
    ], advice: null },
    appendix: { scope: [], criteria: [], links: [] },
    ...extra,
  }
}
const render = (content) => renderToStaticMarkup(React.createElement(ReadableSummary, { content }))

test('미연결 상태를 0건이 아닌 판단 불가로 표시한다', () => {
  const html = render(fixture({ part: 'SECRET', overview: { connected: false } }))
  assert.match(html, /데이터가 연결되지 않았습니다/)
  assert.doesNotMatch(html, /가상 첫 번째 조치/)
  assert.doesNotMatch(html, /가상 근거/)
})

test('API에 빠진 심각도를 0이 아닌 미제공으로 표시한다', () => {
  const html = render(fixture())
  assert.match(html, /값이 제공되지 않았어요/)
  assert.match(html, /가상 범위/)
  assert.match(html, /가상 근거/)
  assert.match(html, /<strong>3<\/strong>/)
})

test('API 조치는 실제 rank 순서로 표시한다', () => {
  const html = render(fixture())
  assert.ok(html.indexOf('가상 첫 번째 조치') < html.indexOf('가상 두 번째 조치'))
  assert.match(html, /테스트 영향/)
})

test('시크릿 대상을 임의 식별하지 않고 미평가 확인을 안내한다', () => {
  const html = render(fixture({ part: 'SECRET' }))
  assert.match(html, /개별 대상이나 판정 이유가 제공되지 않으면/)
  assert.match(html, /미평가 항목은 안전하다고 판단하지 말고/)
})

test('API의 집계 누락은 미제공으로, 실제 0은 그대로 표시한다', () => {
  const base = fixture()
  const html = render(fixture({ vulnerabilities: { ...base.vulnerabilities, severityCounts: { CRITICAL: 0, HIGH: 3 } } }))
  assert.match(html, /<strong>0<\/strong>/)
  assert.match(html, /값이 제공되지 않았어요/)
  assert.match(html, /데이터 기준 시각이 제공되지 않아 검사 완료 여부를 확인할 수 없습니다/)
})

test('취약점 판정 용어와 API가 준 제한 사항을 표시한다', () => {
  const base = fixture()
  const html = render(fixture({ overview: { ...base.overview, note: '가상 범위 제한' } }))
  assert.match(html, /‘판정 전’은 아직 판단하지 않은 상태/)
  assert.match(html, /‘확인 못 함’은 추가 확인이 필요한 상태/)
  assert.match(html, /가상 범위 제한/)
})

test('우선순위는 연속된 동일 조치만 묶고 순서를 바꾸지 않는다', () => {
  const item = (rank, action) => ({ rank, finding: { id: String(rank), action }, overdue: false })
  const groups = groupPriorities([item(1, '가상 조치'), item(2, '가상 조치'), item(3, '다른 조치'), item(4, '가상 조치')])
  assert.deepEqual(groups.map((group) => group.items.map((entry) => entry.rank)), [[1, 2], [3], [4]])
})

test('상위 목록이 없어도 처리할 항목이 없다고 단정하지 않는다', () => {
  const base = fixture()
  const advice = { saved: () => undefined, shown: () => undefined, busy: () => false, anyBusy: false, aiEnabled: false, toggle: () => {} }
  const html = renderToStaticMarkup(React.createElement(Priorities, { content: { ...base, priorities: [] }, advice }))
  assert.match(html, /우선순위 목록이 제공되지 않았어요/)
  assert.doesNotMatch(html, /처리할 취약점이 없어요/)
})

test('기한이 없는 상세 항목은 기한 초과 0으로 오인하지 않게 한다', () => {
  const base = fixture()
  const advice = { saved: () => undefined, shown: () => undefined, busy: () => false, anyBusy: false, aiEnabled: false, toggle: () => {} }
  const finding = { id: 'sample', title: '가상 항목', severity: 'HIGH', evidence: null, location: null, foundAt: null, dueAt: null, dueDefault: false }
  const content = { ...base, vulnerabilities: { ...base.vulnerabilities, findings: [finding] } }
  const html = renderToStaticMarkup(React.createElement(Vulnerabilities, { content, advice }))
  assert.match(html, /기한 정보가 없어 기한 초과 여부를 집계할 수 없습니다/)
  assert.doesNotMatch(html, /기한 초과 <strong/)
})

test('동일 조치 묶음은 원래 상세 항목을 펼침 안에 보존한다', () => {
  const base = fixture()
  const advice = { saved: () => undefined, shown: () => undefined, busy: () => false, anyBusy: false, aiEnabled: false, toggle: () => {} }
  const item = (rank) => ({ rank, finding: { id: `sample-${rank}`, title: `가상 항목 ${rank}`, severity: 'HIGH', action: '같은 조치', dueAt: null, foundAt: null }, overdue: false })
  const html = renderToStaticMarkup(React.createElement(Priorities, { content: { ...base, priorities: [item(1), item(2)] }, advice }))
  assert.match(html, /<details/)
  assert.match(html, /우선순위 항목 2건에 같은 조치/)
  assert.ok(html.indexOf('가상 항목 1') < html.indexOf('가상 항목 2'))
})

test('결론을 0 숫자보다 먼저 보여주고, 먼저 할 일과 묶음별 신호를 이어서 보여준다', () => {
  const riskSignals = {
    verdict: { level: 'WARNING', title: '가상 결론 제목', detail: '가상 결론 설명' },
    items: [
      { group: 'KEY_RISK', label: '가상 키 신호 있음', found: true, count: 1, unit: '개 키', origins: '테스트 1', meaning: '가상 의미' },
      { group: 'KEY_RISK', label: '가상 키 신호 없음', found: false, count: 0, unit: '개 키', origins: null, meaning: '숨김 의미' },
      { group: 'COVERAGE', label: '가상 검사 신호', found: true, count: 30, unit: '곳', origins: '미분류 30', meaning: '가상 멈춤' },
    ],
    attention: [{ rank: 1, label: '키 1 (AWS · 테스트)', reasons: ['진짜일 수 있는 테스트 키', '있는지 모름 1곳'] }],
  }
  const remediation = { actions: [
    { rank: 1, title: '가상 신호 조치', how: '가상 방법', impact: '키 1개', link: '/secrets', findingIds: [] },
  ], advice: null }
  const html = render(fixture({ part: 'SECRET', riskSignals, remediation, priorities: [], overview: { connected: true, headline: '운영 기준 조치 검토 0건', keyMetric: { label: '운영 기준 조치 검토', value: 0 }, dataAsOf: '2026-12-01', stale: false, note: null } }))
  assert.match(html, /verdict-warning/)
  assert.match(html, /가상 결론 제목/)
  assert.match(html, /가상 결론 설명/)
  assert.match(html, /report-readable-metric muted/)
  // 결론 → 먼저 할 일 → 신호 순서
  assert.ok(html.indexOf('가상 결론 제목') < html.indexOf('먼저 할 일'))
  assert.ok(html.indexOf('먼저 할 일') < html.indexOf('키가 위험한가'))
  assert.ok(html.indexOf('키가 위험한가') < html.indexOf('검사 결과를 믿을 수 있나'))
  assert.match(html, /가상 신호 조치/)
  assert.match(html, /href="\/secrets"/)
  assert.doesNotMatch(html, /관련 항목 0건/)
  // 있음은 자세히, 없음은 한 줄
  assert.match(html, /가상 의미/)
  assert.match(html, /없음: 가상 키 신호 없음/)
  assert.doesNotMatch(html, /숨김 의미/)
  assert.match(html, /미분류 30/)
  assert.match(html, /먼저 볼 키/)
  assert.match(html, /진짜일 수 있는 테스트 키 · 있는지 모름 1곳/)
  // 결론이 있으면 빈 근거 안내를 반복하지 않는다
  assert.doesNotMatch(html, /요약에 표시할 개별 근거가 없습니다/)
  // 먼저 할 일은 한 번만
  assert.equal(html.split('먼저 할 일').length - 1, 1)
})

test('결론·묶음이 없는 이전 형식 신호는 한 묶음으로, 신호가 없는 리포트는 이전처럼 보여준다', () => {
  const old = render(fixture({ part: 'SECRET', riskSignals: { items: [
    { label: '이전 신호', found: true, count: 30, unit: '곳', origins: '운영 0 · 테스트 0 · 미분류 30', meaning: '이전 의미' },
  ], attention: [] } }))
  assert.match(old, /위험 신호/)
  assert.match(old, /이전 신호/)
  assert.doesNotMatch(old, /verdict-/)
  assert.match(old, /먼저 읽는 요약/)

  const plain = render(fixture({ part: 'SECRET' }))
  assert.doesNotMatch(plain, /report-signals/)
  assert.doesNotMatch(plain, /verdict-/)
  assert.match(plain, /먼저 할 일/)
  const disconnected = render(fixture({ part: 'SECRET', riskSignals: { items: [], attention: [], verdict: { level: 'DANGER', title: '숨겨야 함', detail: null } }, overview: { connected: false } }))
  assert.doesNotMatch(disconnected, /숨겨야 함/)
})

test('공통 조치 방안에서 관련 항목이 없는 조치는 "관련 항목 0건" 대신 대상을 적는다', async () => {
  const { MemoryRouter } = await import('react-router-dom')
  const advice = { status: 'DISABLED', reason: 'DISABLED', model: null, request: null, points: [], items: [], generatedAt: null }
  const content = fixture({ remediation: { advice, actions: [
    { rank: 1, title: '가상 신호 조치', how: '가상 방법', impact: '멈춘 키 24개', link: '/secrets', findingIds: [] },
    { rank: 2, title: '가상 케이스 조치', how: '가상 방법', impact: '가상 영향', link: null, findingIds: ['F1'] },
  ] } })
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Remediation, { content })))
  assert.doesNotMatch(html, /관련 항목 <strong>0건/)
  assert.match(html, /대상: 멈춘 키 24개/)
  assert.match(html, /관련 항목 <strong>1건<\/strong> · 리포트가 제시한 영향: 가상 영향/)
})
