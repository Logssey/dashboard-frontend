import { useEffect, useRef } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { SecretGitHubTarget } from '@/components/SecretGitHubTarget'
import { ApiError } from '@/api/client'
import { fetchManagedScopes } from '@/api/secretConnections'
import { withSecretOrigin } from '@/lib/secretNavigation'
import { AttemptLink } from './SecretConnectionsPage'
import { SecretFilterDisclosure } from '@/components/SecretFilterDisclosure'
import { positiveId, scanDate, scanReason, scopeTypeLabel } from '@/lib/secretScan'
import { safeWorkbenchReturn } from '@/lib/secretWorkbench'
import { SecretScopeAliasForm } from '@/components/SecretScopeAliasForm'
import { PageHeader } from '@/components/PageHeader'
import { PageState } from '@/components/PageState'
import './secret-connections.css'
import './secret-scan.css'
import './secret-governance.css'
import './secret-scope-workspace.css'

const freshnessLabel = { CURRENT: '현재 승인 범위 확인', OVERDUE: '점검 지연', NEVER_SCANNED: '점검 전', NOT_SCHEDULED: '정기 일정 없음', UNKNOWN: '확인 불가' }
export function SecretConnectionScopesPage() {
  const { connectionId: rawId } = useParams()
  const connectionId = positiveId(rawId)
  const [rawParams, setParams] = useSearchParams()
  const params = new URLSearchParams(rawParams)
  if (params.has('origin')) { params.delete('origin'); params.set('page', '1') }
  const canonicalQuery = params.toString()
  useEffect(() => {
    if (rawParams.toString() !== canonicalQuery) setParams(new URLSearchParams(canonicalQuery), { replace: true })
  }, [rawParams, canonicalQuery, setParams])
  const title = useRef<HTMLHeadingElement>(null)
  const restored = useRef(false)
  const page = (positiveId(params.get('page')) ?? 1) - 1
  const origin = ''
  const gapOnly = params.get('gapOnly') === 'true'
  const valid = connectionId != null && ['', 'PRODUCTION', 'TEST', 'UNCLASSIFIED'].includes(origin)
  const scopes = useQuery({ queryKey: ['secret-connection-scopes', connectionId, page, origin, gapOnly], queryFn: () => fetchManagedScopes(connectionId!, page, origin, gapOnly), enabled: valid, placeholderData: keepPreviousData,
    retry: (count, error) => !(error instanceof ApiError && [403, 404].includes(error.status)) && count < 1,
    refetchInterval: (query) => query.state.error || !query.state.data?.items.some((item) => item.coverage?.isRunning) ? false : 5000,
  })
  useEffect(() => { title.current?.focus(); window.scrollTo({ top: 0 }) }, [connectionId])
  useEffect(() => {
    const scopeId = positiveId(params.get('scopeId'))
    if (!scopes.isSuccess || scopes.isPlaceholderData || !scopeId || restored.current) return
    const row = document.getElementById(`scope-${scopeId}`)
    if (row) { row.focus({ preventScroll: true }); row.scrollIntoView({ block: 'center' }); restored.current = true }
  }, [params, scopes.isSuccess, scopes.isPlaceholderData, scopes.data])
  const change = (key: string, value: string) => { const next = new URLSearchParams(params); next.set('page', '1'); if (value) next.set(key, value); else next.delete(key); setParams(next) }
  const items = scopes.data?.items ?? []
  return <>
    <Link className="secret-scan-back" to={params.get('return') === 'workbench' ? safeWorkbenchReturn(params.get('returnQuery'), params.get('scopeId') ?? undefined) : withSecretOrigin('/secrets/connections', params)}>← 목록으로 돌아가기</Link>
    <PageHeader title={<>연결 {connectionId ? `#${connectionId} ` : ''}점검 대상</>} description="현재 승인 버전에서 실제로 어디까지 읽었는지 확인하세요."
      headingRef={title} headingTabIndex={-1}
      actions={connectionId && <Link className="btn outline" to={withSecretOrigin(`/secrets/history?connectionId=${connectionId}`, params)}>연결의 실행 이력</Link>} />
    <div className="secret-connection-info"><span aria-hidden="true">ⓘ</span><span>인증 확인과 읽기 성공은 별개예요. 최근 시도와 마지막 완전 성공을 구분하며, 이전 버전의 성공을 현재 범위에 재사용하지 않아요.</span></div>
    <SecretFilterDisclosure label="점검 대상" values={{ gapOnly: gapOnly ? 'true' : '' }}
      fields={[{ key: 'gapOnly', label: '점검 상태', options: { '': '전체 대상', true: '점검 누락만' }, defaultValue: '' }]}
      onApply={(values) => change('gapOnly', values.gapOnly)} onReset={() => setParams(new URLSearchParams())} />
    {!valid ? <PageState compact kind="error" title="연결 주소 또는 조회 조건이 올바르지 않아요" description="연결 목록에서 점검 대상을 다시 선택해 주세요." /> : scopes.isPending ? <PageState compact kind="loading" title="승인 범위와 읽기 상태를 불러오는 중이에요" description="현재 승인 버전의 점검 대상과 최근 읽기 결과를 확인하고 있습니다." /> : scopes.isError ? <PageState compact kind="error" title={scopes.error instanceof ApiError && scopes.error.status === 403 ? '범위를 조회할 권한이 없어요' : scopes.error instanceof ApiError && scopes.error.status === 404 ? '연결을 찾을 수 없어요' : '승인 범위를 불러오지 못했어요'} description="조회 실패를 승인 범위 없음으로 표시하지 않습니다." action={!(scopes.error instanceof ApiError && [403, 404].includes(scopes.error.status)) && <button className="btn outline" onClick={() => void scopes.refetch()}>다시 조회</button>} /> : <section className="card list-card secret-history-list" aria-labelledby="scope-list-title" aria-busy={scopes.isFetching}><div className="card-head"><div><h2 id="scope-list-title">점검 대상별 읽기 결과</h2><p className="caption">{scopes.data.total}개 범위{scopes.data.asOf ? ` · 기준 ${scanDate(scopes.data.asOf)}` : ''}</p></div></div>
      {!items.length ? <p className="secret-scan-message">조건에 맞는 승인 범위가 없어요. 점검 성공이나 안전을 뜻하지 않아요.</p> : <div className="table-scroll" tabIndex={0} role="region" aria-label="점검 대상별 읽기 결과"><table className="secret-coverage-table"><thead><tr><th scope="col">승인 범위</th><th scope="col">현재 확인 상태</th><th scope="col">최근 시도</th><th scope="col">마지막 완전 성공</th><th scope="col">누락·다음 점검</th></tr></thead><tbody>{items.map((scope) => {
        const coverage = scope.coverage
        return <tr id={`scope-${scope.scopeId}`} tabIndex={-1} key={scope.scopeId}><td><strong>{scope.safeDisplayAlias ?? `범위 #${scope.scopeId}`}</strong><SecretGitHubTarget target={scope.githubTarget} /><span className="asset">{scopeTypeLabel(scope.contentType)}{scope.region ? ` · ${scope.region}` : ''}</span>{['NOTION_PAGE_CONTENT', 'NOTION_PAGE_BLOCKS'].includes(scope.contentType) && <span className="asset">현재 페이지 텍스트 · 하위 페이지·외부 본문은 별도 대상</span>}<span className="asset">승인 버전 {scope.scopeRevision ?? '미기록'}</span><span className="asset"><Link to={withSecretOrigin(`/secrets/connections/${connectionId}/scopes/${scope.scopeId}`, params)} className="secret-scope-settings-link">보관 정책·검증 설정</Link></span><SecretScopeAliasForm key={`${scope.scopeId}:${scope.scopeRevision}:${scope.aliasVersion}`} scope={scope} disabled={scopes.isPlaceholderData || scopes.isFetching} onReload={() => void scopes.refetch()} /><span className="asset"><Link to={withSecretOrigin(`/secrets/connections/${connectionId}/scopes/${scope.scopeId}?settings=validation`, params)}>키 인증 확인 설정</Link></span></td><td><strong>{coverage ? freshnessLabel[coverage.freshness] ?? '확인 불가' : '확인 불가'}</strong>{coverage?.isPaused && <span className="asset">일시중지</span>}{coverage?.isRunning && <span className="asset">점검 진행 중 · 기존 누락은 유지</span>}</td><td><AttemptLink attempt={coverage?.lastAttempt} origin={origin} /></td><td><AttemptLink attempt={coverage?.lastSuccessfulScan} origin={origin} /></td><td>{coverage?.gapReasonCodes?.length ? <ul className="secret-coverage-reasons">{coverage.gapReasonCodes.map((code) => <li key={code}>{scanReason(code)}</li>)}</ul> : <span>{coverage?.freshness === 'CURRENT' ? '현재 확인된 점검 누락 없음' : '누락 근거 미확인'}</span>}<span className="asset">다음 예정 {coverage?.nextDueAt ? scanDate(coverage.nextDueAt) : '미확인'}</span>{coverage?.gapReasonCodes?.length > 0 && <details className="secret-scope-error-info"><summary>오류 정보</summary><ul>{coverage.gapReasonCodes.map((code) => <li key={code}><code>{code}</code></li>)}</ul>{coverage.lastAttempt && <p>최근 실행 SCAN-{coverage.lastAttempt.runId}</p>}</details>}</td></tr>
      })}</tbody></table></div>}
      <div className="table-foot secret-table-foot"><span>현재 {items.length}개 표시</span><div className="row"><button className="btn outline" disabled={page === 0} onClick={() => { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next) }}>이전</button><span>{page + 1} / {Math.max(1, Math.ceil(scopes.data.total / scopes.data.size))}</span><button className="btn outline" disabled={(page + 1) * scopes.data.size >= scopes.data.total || scopes.isPlaceholderData} onClick={() => { const next = new URLSearchParams(params); next.set('page', String(page + 2)); setParams(next) }}>다음</button></div></div>
    </section>}
  </>
}
