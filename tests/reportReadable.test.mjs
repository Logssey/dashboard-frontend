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
const { ReadableSummary, Priorities, Vulnerabilities, groupPriorities } = await import(pathToFileURL(bundlePath).href)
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

test('위험 신호와 먼저 볼 대상을 요약에 보여주고, 없는 예전 리포트에서는 숨긴다', () => {
  const riskSignals = {
    items: [
      { label: '가상 신호 있음', found: true, count: 30, unit: '곳', origins: '운영 0 · 테스트 0 · 미분류 30', meaning: '가상 의미' },
      { label: '가상 신호 없음', found: false, count: 0, unit: '개 키', origins: null, meaning: '가상 범위 안내' },
    ],
    attention: [{ rank: 1, label: '키 1 (AWS · 테스트)', reasons: ['진짜 키 가능성', '검사에서 빠진 위치 2곳'] }],
  }
  const html = render(fixture({ part: 'SECRET', riskSignals }))
  assert.match(html, /위험 신호/)
  assert.match(html, /1개 신호 확인/)
  assert.match(html, /있음 30곳/)
  assert.match(html, /출처별: 운영 0 · 테스트 0 · 미분류 30/)
  assert.match(html, /가상 신호 없음[\s\S]*없음/)
  assert.match(html, /키 1 \(AWS · 테스트\)/)
  assert.match(html, /진짜 키 가능성 · 검사에서 빠진 위치 2곳/)

  const old = render(fixture({ part: 'SECRET' }))
  assert.doesNotMatch(old, /report-signals/)
  const disconnected = render(fixture({ part: 'SECRET', riskSignals, overview: { connected: false } }))
  assert.doesNotMatch(disconnected, /report-signals/)
})
