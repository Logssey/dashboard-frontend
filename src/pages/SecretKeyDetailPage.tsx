import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { withSecretOrigin } from '@/lib/secretNavigation'
import { keyContextPath } from '@/lib/secretDetailNavigation'
import { canonicalSecretLocationParams } from '@/lib/secretReadSelection'
import { ApiError } from '@/api/client'
import { fetchKeyLocations, fetchSecretDetail, type KeyLocation, type KeyLocationsResponse, type SecretDetail } from '@/api/secrets'
import { SecretRemediationSummary } from '@/components/SecretRemediationSummary'
import { SecretDiscoveryContext, SecretSourceCoordinates } from '@/components/SecretDiscoveryContext'
import { SecretRiskPanel } from '@/components/SecretRiskPanel'
import { SecretKeyHistory } from '@/components/SecretKeyHistory'
import { SecretTaskGuidance } from '@/components/SecretTaskGuidance'
import { severityText } from '@/lib/secretRisk'
import { immediateSecretCaseGuide } from '@/lib/secretCaseGuide'
import { Badge } from '@/components/Badge'
import { SecretValidationCard } from '@/components/SecretValidation'
import { PageHeader } from '@/components/PageHeader'
import { PageState } from '@/components/PageState'
import { componentStateLabel, credentialTypeLabel, issuerLabel, secretEnvironmentLabel, secretValidationLabel, secretValidationReasonLabel } from '@/lib/labels'
import { actionLabels, exposureLabels, inventoryReturnPath, parseLocationFilters, presenceLabels, whyLabel } from '@/lib/secretInventory'
import { positiveId, scanDate, scanReason } from '@/lib/secretScan'
import '@/components/action-records.css'
import './secret-inventory.css'
import './secret-scan.css'

function hasCurrentCoverage(coverage: KeyLocation['coverage'] | undefined): boolean {
  return !!coverage?.lastSuccessfulScan && Array.isArray(coverage.gapReasonCodes) && coverage.gapReasonCodes.length === 0
}

function CheckEvidence({ label, check }: { label: string; check: { status: string; reasonCode: string | null; verificationLevel?: string; coverageLimit?: string } | undefined }) {
  const result = check?.status !== 'PASSED' ? check?.status === 'BLOCKED' ? '조건 미충족' : '근거 확인 필요' : check.coverageLimit === 'SIMULATION' ? '테스트용 키 종료 근거' : check.verificationLevel === 'APPROVED_MANUAL' ? '수동 승인 근거 · 제한 확인' : check.verificationLevel === 'PROVIDER_VERIFIED' ? '공급자 상태 확인' : '근거 확인'
  return <div><dt>{label}</dt><dd>{result}</dd></div>
}

export function SecretDetectionEvidence({ evidence }: { evidence: KeyLocation['detectionEvidence'] }) {
  const observations = [...(evidence ?? [])].sort((a, b) => (Date.parse(b.detectedAt) || 0) - (Date.parse(a.detectedAt) || 0))
  const rules = new Map<string, NonNullable<KeyLocation['detectionEvidence']>[number]>()
  for (const item of observations) if (!rules.has(item.ruleId)) rules.set(item.ruleId, item)
  const latest = [...rules.values()].slice(0, 3)
  const record = (item: NonNullable<KeyLocation['detectionEvidence']>[number], index: number) => <li key={`${item.runId}:${item.ruleId}:${index}`}><strong>{item.ruleId}</strong><p className="caption">{scanDate(item.detectedAt)} · SCAN-{item.runId}</p></li>
  return <section className="secret-location-detection"><h3>탐지한 규칙</h3>{latest.length ? <><ul>{latest.map(record)}</ul>{observations.length > latest.length && <details className="secret-scan-technical"><summary>최근 탐지 기록 {observations.length}건</summary><ul>{observations.map(record)}</ul></details>}</> : <p className="caption">상세 탐지 규칙 기록 없음 · 최신 점검에서 다시 확인하세요.</p>}</section>
}

/** Publication observed by the collector; only shown, never used as severity evidence. */
function exposureRangeText(location: KeyLocation): string | null {
  const notion = location.source === 'NOTION'
  if (location.exposureRange === 'BROAD') return notion ? '웹 공개' : '접근 범위 광범위'
  if (location.exposureRange === 'BOUNDED') return notion ? '웹 미게시 (비공개)' : '제한된 접근 대상'
  return null
}

function LocationEvidence({ location }: { location: KeyLocation }) {
  return <div className="secret-location-evidence" aria-label={`${location.safeLocationLabel} 근거`}>
    <div className="secret-location-source"><h3>발견 위치</h3><SecretSourceCoordinates location={location} /></div>
    <div className="secret-location-core-facts"><h3>확인된 사실</h3><p className="caption">{whyLabel(location.whyHereCode)}{location.held ? ' · 기존 판단 유지' : ''}</p><dl className="secret-location-facts"><div><dt>마지막 위치 점검</dt><dd>{presenceLabels[location.presence] ?? '현재 확인 불가'}</dd></div><div><dt>노출 판단</dt><dd>{exposureLabels[location.exposure] ?? '노출 미확인'}</dd></div><div><dt>공개 여부</dt><dd>{exposureRangeText(location) ?? '확인 전'}</dd></div><div><dt>보관 정책</dt><dd>{location.storagePolicy?.result === 'ALLOWED' ? '보관 허용 근거 있음' : location.storagePolicy?.result === 'DENIED' ? '보관 정책 위반' : '정책 근거 확인 필요'}</dd></div><div><dt>키 인증 결과</dt><dd>{secretValidationLabel(location.validity?.result ?? 'UNKNOWN')} · {secretValidationReasonLabel(location.validity?.reasonCode ?? 'NO_VERIFICATION_ATTEMPT')}</dd></div><div><dt>공급자 확인 시각</dt><dd>{location.validity?.providerCheckedAt ? scanDate(location.validity.providerCheckedAt) : '—'}</dd></div><div><dt>담당자</dt><dd>{location.assignedUserId != null ? `사용자 #${location.assignedUserId}` : '담당 미지정'}</dd></div></dl></div>
    <SecretDetectionEvidence evidence={location.detectionEvidence} />
    <details className="secret-location-investigation-details secret-scan-technical"><summary>조치·점검 근거 자세히</summary>
    {location.validity?.lastObservation && <details className="secret-scan-technical"><summary>이전 유효성 관측</summary><p>{secretValidationLabel(location.validity.lastObservation.result)} · {scanDate(location.validity.lastObservation.providerCheckedAt ?? location.validity.lastObservation.observedAt)}</p><p className="caption">현재 유효성의 결론으로 재사용하지 않아요.</p></details>}
    {location.caseId && <div><h3>해결에 필요한 근거</h3><dl className="secret-location-facts"><CheckEvidence label="조치 후 위치 미발견" check={location.locationAbsenceCheck} /><CheckEvidence label="키 교체·폐기" check={location.credentialLifecycleCheck} /><CheckEvidence label="점검 범위" check={location.coverageCheck} /></dl><p className="caption">미발견과 체크 완료만으로 키 폐기·해결을 확정하지 않아요.</p></div>}
    <div><h3>점검의 확인 범위</h3><p>{hasCurrentCoverage(location.coverage) ? '기록된 승인 범위 확인' : '현재 승인 범위 확인 필요'}</p><dl className="secret-location-facts"><div><dt>최근 점검 시도</dt><dd>{scanDate(location.coverage?.lastAttempt?.requestedAt)}</dd></div><div><dt>마지막 점검 성공</dt><dd>{scanDate(location.coverage?.lastSuccessfulScan?.finishedAt)}</dd></div><div><dt>점검 누락</dt><dd>{location.coverage?.gapReasonCodes?.length ? location.coverage.gapReasonCodes.map(scanReason).join(' · ') : location.coverage?.lastSuccessfulScan && Array.isArray(location.coverage.gapReasonCodes) ? '확인된 누락 없음' : '현재 범위 확인 전'}</dd></div></dl><p className="caption">승인 범위 #{location.scopeId} · 버전 {location.scopeRevision ?? '미기록'}</p><p className="caption">처음 발견 {scanDate(location.firstSeenAt)}<br />최근 발견 {scanDate(location.lastSeenAt)}</p>
    </div></details>
  </div>
}

function LocationDetailContent({ location, credentialSetId }: { location: KeyLocation; credentialSetId: number }) {
  const [params] = useSearchParams()
  return <div className="secret-selected-location">
    <h2>상세 근거</h2>
    <p className="secret-location-label">{location.safeLocationLabel}</p>
    <div className="row secret-location-actions">
      {location.capabilities?.canViewCase && location.caseId && <Link className="btn primary" to={keyContextPath(`/secrets/cases/${location.caseId}?origin=ALL&occurrence=${location.occurrenceId}`,credentialSetId,params)}>조치 관리 열기</Link>}
      {location.capabilities?.canReview && <Link className={`btn ${location.caseId ? 'outline' : 'primary'}`} to={keyContextPath(`/secrets/triage/${credentialSetId}?origin=ALL&occurrence=${location.occurrenceId}`,credentialSetId,params)}>{location.caseId ? '보관 위치 검토 내용' : '보관 위치 검토하기'}</Link>}
    </div>
    {location.legacyExposureAssessment?.needsReconfirmation && <p className="notice">이전 판단 이후 현재 접근 범위가 확인되지 않았어요. 다시 검토해 주세요.</p>}
    <LocationEvidence location={location} />
    {location.capabilities?.canViewCoverage && <Link className="finding-link" to={withSecretOrigin(`/secrets/connections/${location.connectionId}/scopes/${location.scopeId}`,location.origin)}>이 위치의 점검 범위 확인</Link>}
    <SecretRiskPanel occurrenceId={location.occurrenceId} location={location} credentialSetId={credentialSetId} />
  </div>
}

function PresenceSummary({ data }: { data: KeyLocationsResponse }) {
  const counts = data.locationStateCounts?.presence
  const states = ['PRESENT', 'MISSING', 'UNKNOWN']
  const complete = counts && states.reduce((sum, key) => sum + (counts[key] ?? 0), 0) === data.visibleLocationCount
  return <p className="caption" aria-label="조회 조건에 맞는 위치의 마지막 점검 결과">마지막 점검 결과 · {states.map((state) => `${presenceLabels[state]} ${complete ? counts[state] ?? 0 : '—'}곳`).join(' · ')}</p>
}

function KeyInfo({ detail }: { detail: SecretDetail }) {
  return <section className="card secret-scan-section secret-key-info"><h2>키 정보</h2><dl className="secret-scan-facts"><div><dt>발급자</dt><dd>{issuerLabel[detail.issuer] ?? '미확인'}</dd></div><div><dt>키 유형</dt><dd>{credentialTypeLabel(detail.credentialType)}</dd></div><div><dt>구성</dt><dd>{componentStateLabel[detail.componentState]}</dd></div><div><dt>위험도</dt><dd>{severityText(detail.severity, detail.assessmentStatus)}</dd></div><div><dt>첫 발견</dt><dd>{scanDate(detail.firstSeenAt)}</dd></div><div><dt>최근 발견</dt><dd>{scanDate(detail.lastSeenAt)}</dd></div><div><dt>만료 시각</dt><dd>{detail.expiresAt ? scanDate(detail.expiresAt) : '미확인'}</dd></div><div><dt>키 수명주기</dt><dd>{detail.lifecycleStatus === 'REVOKED' ? '폐기 확인' : detail.lifecycleStatus === 'ROTATED' ? '교체 확인' : '근거 확인 필요'}</dd></div></dl>
    {detail.iamMetadata && <><h3 className="secret-key-info-subtitle">IAM 메타데이터</h3><dl className="secret-scan-facts"><div><dt>기록된 키 상태</dt><dd>{{ ACTIVE: '활성', INACTIVE: '비활성', EXPIRED: '만료', UNKNOWN: '미확인' }[detail.iamMetadata.keyStatus] ?? '미확인'}</dd></div><div><dt>발급</dt><dd>{scanDate(detail.iamMetadata.issuedAt)}</dd></div><div><dt>최근 사용</dt><dd>{scanDate(detail.iamMetadata.lastUsedAt)}</dd></div><div><dt>관측</dt><dd>{scanDate(detail.iamMetadata.observedAt)}</dd></div></dl><p className="notice">접근키의 존재 정보예요. 비밀 값 노출이나 현재 유효성을 확인한 결과는 아니에요.</p></>}
  </section>
}

export function SecretKeyActionGuide({ issuer }: Pick<SecretDetail, 'issuer'>) {
  const guide = immediateSecretCaseGuide({ issuer })
  return <details className="card secret-key-action-guide"><summary><strong>키 조치 안내</strong><span>기본 절차 확인</span></summary><div className="secret-key-action-guide-content"><h2>{guide.title}</h2><p className="caption">대응 건이 없어도 기본 절차를 확인할 수 있어요. 실제 키 여부와 현재 상태는 유효성·테스트용 키 확인 결과를 따로 확인하세요.</p><ol>{guide.steps.map((step) => <li key={step.code}><strong>{step.title}</strong><p>{step.description}</p></li>)}</ol><p className="notice">{guide.notice}</p><p className="caption">외부 AI를 사용하지 않는 기본 안내예요. 이 안내를 열어도 대응 건을 만들거나 조치 완료로 기록하지 않아요.</p></div></details>
}

export function SecretKeyDetailPage() {
  const [showConnections, setShowConnections] = useState(false)
  const { secretId: rawId } = useParams()
  const secretId = positiveId(rawId)
  const [params, setParams] = useSearchParams()
  const canonicalLocationQuery = canonicalSecretLocationParams(params).toString()
  useEffect(() => {
    if (params.toString() !== canonicalLocationQuery) setParams(new URLSearchParams(canonicalLocationQuery), { replace: true })
  }, [params, canonicalLocationQuery, setParams])
  const { filters, errors } = parseLocationFilters(params)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const detail = useQuery({ queryKey: ['secret-detail', secretId, filters.origin], queryFn: () => fetchSecretDetail(secretId!, filters.origin), enabled: secretId != null && !errors.length,
    retry: (count, error) => !(error instanceof ApiError && [403, 404].includes(error.status)) && count < 1,
    refetchOnWindowFocus: false,
  })
  const locations = useQuery({ queryKey: ['secret-key-locations', secretId, filters, refreshVersion], queryFn: () => fetchKeyLocations(secretId!, filters), enabled: secretId != null && !errors.length,
    retry: (count, error) => !(error instanceof ApiError && [400, 403, 404, 409].includes(error.status)) && count < 1,
    refetchOnWindowFocus: false, refetchOnReconnect: false,
  })
  useEffect(() => { heading.current?.focus(); window.scrollTo({ top: 0 }) }, [secretId])
  useEffect(() => {
    if (locations.data?.detailVersion && !filters.expectedDetailVersion) { const next = new URLSearchParams(params); next.set('detailVersion', locations.data.detailVersion); setParams(next, { replace: true }) }
  }, [locations.data?.detailVersion, filters.expectedDetailVersion, params, setParams])
  const refresh = () => { const next = new URLSearchParams(params); next.delete('detailVersion'); setRefreshVersion((version) => version + 1); setParams(next); void detail.refetch() }
  const selected = positiveId(params.get('occurrence') ?? params.get('validationOccurrence'))
  const select = (id: number) => { const next = new URLSearchParams(params); next.set('occurrence', String(id)); next.delete('validationOccurrence'); next.delete('locationPanel'); next.delete('tab'); setParams(next) }
  const hasExplicitLocation = params.has('occurrence') || params.has('validationOccurrence')
  const selectedLocation = locations.isSuccess ? hasExplicitLocation
    ? locations.data.items.find(location => location.occurrenceId === selected)
    : locations.data.items[0] : undefined
  const error = detail.error
  const data = locations.data
  const displayDetail = detail.isSuccess ? detail.data : undefined
  const hasCurrentCase = !!displayDetail?.currentCaseId || displayDetail?.casesByOrigin?.some((item) => item.origin === filters.origin && item.caseId > 0) || locations.isSuccess && locations.data.items.some((item) => item.caseId != null && item.caseId > 0)
  const activeTab = params.get('tab') === 'cases' ? 'cases' : 'results'
  return <>
    <Link className="secret-scan-back" to={withSecretOrigin(inventoryReturnPath(params, secretId), params)}>← 탐지 결과로 돌아가기</Link>
    <PageHeader title={displayDetail?.maskedLabel || (secretId ? `키 #${secretId}` : '키 상세')} description="키가 발견된 위치와 인증 결과, 필요한 조치를 확인하세요." headingRef={heading} headingTabIndex={-1}
      actions={<button className="btn outline" onClick={refresh} disabled={!secretId || detail.isFetching || locations.isFetching}>새로고침</button>} />
    {!secretId || errors.length ? <PageState compact kind="error" title="키 주소 또는 위치 조회 조건이 올바르지 않아요" description="탐지 결과 목록에서 키를 다시 선택해 주세요." /> : detail.isPending ? <PageState compact kind="loading" title="키 정보를 불러오는 중이에요" description="발견 위치와 인증 결과, 필요한 조치를 확인하고 있습니다." /> : detail.isError ? <PageState compact kind="error" title={error instanceof ApiError && error.status === 403 ? '키를 조회할 권한이 없어요' : error instanceof ApiError && error.status === 404 ? '키를 찾을 수 없어요' : '키 정보를 불러오지 못했어요'} description="허용된 탐지 목록으로 돌아가거나 다시 조회해 주세요." action={!(error instanceof ApiError && [403, 404].includes(error.status)) && <button className="btn outline" onClick={() => void detail.refetch()}>다시 조회</button>} /> : <>
      <KeyInfo detail={detail.data} />
      <p className="caption secret-key-scan-time">최근 점검 시도 {locations.isSuccess ? scanDate(locations.data.items.map(item => item.coverage?.lastAttempt?.requestedAt).filter((value): value is string => !!value).sort().at(-1)) : '—'}{(data?.restrictedCoverage || detail.data.restrictedCoverage) && ' · 열람 가능한 위치 기준'}</p>
      <nav className="secret-key-tabs" aria-label="키 상세 보기">{[['results', '점검 결과'], ['cases', '조치 기록']].map(([tab, label]) => <button key={tab} className={activeTab === tab ? 'active' : ''} aria-current={activeTab === tab ? 'page' : undefined} onClick={() => { const next = new URLSearchParams(params); if (tab === 'results') next.delete('tab'); else next.set('tab', tab); next.delete('locationPanel'); setParams(next) }}>{label}</button>)}</nav>
      <div className="secret-key-tab-content">
      {activeTab === 'cases' ? <section className="card secret-scan-section"><h2>조치 기록</h2><SecretTaskGuidance guidance={detail.data.taskGuidance} compact showLink /><SecretRemediationSummary data={locations.isSuccess ? locations.data.credential.remediationSummary : detail.data.remediationSummary} />{detail.data.casesByOrigin?.length ? <ul>{detail.data.casesByOrigin.map((item) => <li key={item.caseId}><Link to={keyContextPath(`/secrets/cases/${item.caseId}?origin=ALL`, secretId!, params)}>대응 건 #{item.caseId}</Link></li>)}</ul> : <p>열람 가능한 연결 대응 건이 없어요. 발견 위치의 노출 판단과 필요한 조치를 확인하세요.</p>}</section> : <><section className="card secret-scan-section" aria-labelledby="key-location-title"><h2 id="key-location-title">발견 위치</h2><p className="caption">선택한 위치의 발견 근거와 위험 판단을 아래에서 확인하세요.</p><button type="button" className="btn outline" aria-expanded={showConnections} aria-controls="key-discovery-connections" onClick={() => setShowConnections(value => !value)}>{showConnections ? '위치 연결 접기' : '발견 위치 연결 보기'}</button>
        {showConnections && <div id="key-discovery-connections"><SecretDiscoveryContext detail={detail.data} locations={locations.isSuccess ? locations.data.items : []} onSelect={select} visibleLocationCount={locations.isSuccess ? locations.data.visibleLocationCount : undefined} loading={locations.isPending} />
          {locations.data?.sourceGroups && <div className="secret-source-map" aria-label="현재 위치 필터의 소스별 분포">{locations.data.sourceGroups.map(group=><div key={group.source}><strong>{issuerLabel[group.source as keyof typeof issuerLabel] ?? group.source}</strong><span>{group.scopeCount}개 범위 · {group.locationCount}곳</span><span>발견 {group.presenceCounts.PRESENT ?? 0} · 미발견 {group.presenceCounts.MISSING ?? 0} · 미확인 {group.presenceCounts.UNKNOWN ?? 0}</span></div>)}</div>}
        </div>}
        {locations.isPending ? <p className="secret-scan-message" role="status">위치별 근거를 불러오는 중이에요.</p> : locations.isError ? <div className="secret-scan-message notice error" role="alert"><p>{locations.error instanceof ApiError && locations.error.status === 409 ? '위치 정보가 바뀌었어요. 최신 기준으로 다시 확인해 주세요.' : locations.error instanceof ApiError && locations.error.status === 403 ? '발견 위치를 열람할 권한이 없어요.' : '위치 근거를 불러오지 못했어요. 결과 없음으로 판단하지 않아요.'}</p><button className="btn outline" onClick={refresh}>현재 위치 다시 조회</button></div> : <>
          <PresenceSummary data={locations.data} />
          {!locations.data.items.length ? <p className="secret-scan-message">조건에 맞는 열람 위치가 없어요. 다른 위치의 상태는 이 결과로 판단하지 않아요.</p> : <div className="table-scroll" tabIndex={0} role="region" aria-label="키별 발견 위치 비교"><table className="secret-location-table"><thead><tr><th scope="col">발견 위치</th><th scope="col">마지막 위치 점검</th><th scope="col">위험도</th><th scope="col">조치</th><th scope="col">최근 발견</th></tr></thead><tbody>{locations.data.items.map((location) => <LocationRows key={location.occurrenceId} credentialSetId={secretId!} location={location} expanded={selectedLocation?.occurrenceId === location.occurrenceId} onSelect={() => select(location.occurrenceId)} />)}</tbody></table></div>}
          <div className="table-foot secret-table-foot"><span>조회 가능한 {locations.data.visibleLocationCount}곳 중 {locations.data.items.length}곳 표시 · 위치 필터 기준</span><div className="row"><button className="btn outline" disabled={filters.page === 0} onClick={() => { const next = new URLSearchParams(params); next.set('locationPage', String(filters.page)); setParams(next) }}>이전</button><span>{filters.page + 1} / {Math.max(1, Math.ceil(locations.data.total / filters.size))}</span><button className="btn outline" disabled={(filters.page + 1) * filters.size >= locations.data.total} onClick={() => { const next = new URLSearchParams(params); next.set('locationPage', String(filters.page + 2)); setParams(next) }}>다음</button></div></div>
          {selectedLocation && <LocationDetailContent key={selectedLocation.occurrenceId} location={selectedLocation} credentialSetId={secretId!} />}
        </>}
      </section>
      <section className="secret-key-authentication" aria-label="인증과 사용 이력">
        <SecretValidationCard key={`${secretId}:${filters.origin}`} secretId={secretId!} locations={locations.isSuccess ? locations.data.items : []} metadataOnly={detail.data.componentState === 'METADATA_ONLY'} />
        <SecretKeyHistory secretId={secretId!} detail={detail.data} locations={locations.isSuccess ? locations.data.items : []} combined />
      </section></>}
      </div>
      {selected && locations.isSuccess && !selectedLocation && <p className="notice">선택한 위치가 현재 필터·페이지에 없어요. 목록에서 위치를 다시 선택하세요.</p>}
      {!hasCurrentCase && ['AWS', 'GITHUB'].includes(detail.data.issuer) && <SecretKeyActionGuide issuer={detail.data.issuer} />}
    </>}
  </>
}

function LocationRows({ location, credentialSetId, expanded, onSelect }: { location: KeyLocation; credentialSetId: number; expanded: boolean; onSelect: () => void }) {
  const [params] = useSearchParams()
  return <><tr className={expanded ? 'selected' : ''}><td data-label="발견 위치"><button id={`key-location-${location.occurrenceId}`} className="finding-link" onClick={onSelect}>{location.safeLocationLabel || `위치 #${location.occurrenceId}`}</button><span className="asset">{issuerLabel[location.source] ?? '소스 미확인'} · {location.environment === 'UNKNOWN' ? '환경 미확인' : secretEnvironmentLabel[location.environment] ?? '환경 미확인'}</span></td><td data-label="마지막 위치 점검"><span className={`secret-location-status ${(location.presence ?? 'UNKNOWN').toLowerCase()}`}>{presenceLabels[location.presence] ?? '현재 확인 불가'}</span>{!hasCurrentCoverage(location.coverage) && <span className="asset">현재 존재 확인 불가 · 점검 범위 확인 필요</span>}</td><td data-label="위험도"><Badge label={severityText(location.severity, location.assessmentStatus)} tone={location.assessmentStatus === 'NOT_APPLICABLE' ? undefined : location.severity?.toLowerCase()} />{location.held && <span className="asset">기존 판단 유지</span>}</td><td data-label="대응">{location.actionStatus ? actionLabels[location.actionStatus] ?? '상태 확인 필요' : location.caseLinkStatus === 'NEEDS_CASE_LINK' ? '건 연결 필요' : '대응 건 없음'}{location.capabilities?.canViewCase && location.caseId && <span className="asset"><Link to={keyContextPath(`/secrets/cases/${location.caseId}?origin=ALL&occurrence=${location.occurrenceId}`, credentialSetId, params)}>CASE-{location.caseId}</Link></span>}</td><td data-label="최근 발견">{scanDate(location.lastSeenAt)}</td></tr></>

}
