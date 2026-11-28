import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

test('shared dashboard states distinguish loading, failure and a real empty result', async () => {
  const state = await readFile(resolve('src/components/PageState.tsx'), 'utf8')
  const runtime = await readFile(resolve('src/pages/RuntimePage.tsx'), 'utf8')
  const compliance = await readFile(resolve('src/pages/CompliancePage.tsx'), 'utf8')
  const vulnerabilities = await readFile(resolve('src/pages/VulnerabilitiesPage.tsx'), 'utf8')

  assert.match(state, /embedded\?: boolean/)
  assert.match(state, /embedded \? ' embedded' : ''/)

  assert.match(runtime, /sensors\.isError/)
  assert.match(runtime, /조회 실패를 센서 미등록으로 표시하지 않습니다/)
  assert.match(runtime, /findings\.isSuccess && <div className="table-foot"/)

  assert.match(compliance, /targets\.isError \? \(/)
  assert.match(compliance, /조회 실패를 등록된 대상 없음으로 표시하지 않습니다/)
  assert.match(compliance, /overview\.isError \? \(/)
  assert.match(compliance, /runs\.isError \? \(/)

  assert.match(vulnerabilities, /탐지 결과를 불러오지 못했어요/)
  assert.doesNotMatch(vulnerabilities, /탐지 결과을/)
})
