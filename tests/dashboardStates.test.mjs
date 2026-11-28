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

test('security detail screens keep focus behavior while sharing headers and data states', async () => {
  const header = await readFile(resolve('src/components/PageHeader.tsx'), 'utf8')
  const detailLayout = await readFile(resolve('src/components/SecurityDetailLayout.tsx'), 'utf8')
  const detailFiles = [
    'SecretConnectionScopesPage.tsx',
    'SecretAlertPages.tsx',
    'SecretCaseDetailPage.tsx',
    'SecretTriagePage.tsx',
    'SecretKeyDetailPage.tsx',
    'SecretRunDetailPage.tsx',
    'SecretPolicyPages.tsx',
    'SecretInvestigationPages.tsx',
    'SecretScopeClassificationPage.tsx',
  ]
  const detailPages = await Promise.all(detailFiles.map((file) => readFile(resolve('src/pages', file), 'utf8')))
  const iacFiles = ['IacPage.tsx', 'GateSection.tsx', 'JobSection.tsx', 'RemediationSection.tsx', 'StateSection.tsx']
  const iacPages = await Promise.all(iacFiles.map((file) => readFile(resolve('src/iac', file), 'utf8')))
  const wordingFiles = await Promise.all([
    readFile(resolve('src/components/SecretPermissionAssistance.tsx'), 'utf8'),
    readFile(resolve('src/components/SecretRiskActions.tsx'), 'utf8'),
    readFile(resolve('src/components/SecretValidationPolicy.tsx'), 'utf8'),
    readFile(resolve('src/lib/secretValidation.ts'), 'utf8'),
    ...detailPages,
  ])

  assert.match(header, /headingRef\?: Ref<HTMLHeadingElement>/)
  assert.match(header, /headingTabIndex\?: number/)
  assert.match(detailLayout, /<PageHeader title=\{title\} headingRef=\{heading\} headingTabIndex=\{-1\}/)

  for (const page of detailPages) {
    assert.match(page, /<PageHeader/)
    assert.match(page, /<PageState/)
    assert.doesNotMatch(page, /<section className="page-head"/)
  }
  for (const page of iacPages) {
    assert.match(page, /<PageState embedded compact/)
  }
  for (const source of wordingFiles) {
    assert.doesNotMatch(source, /키 키|항목를|점검나/)
  }
})
