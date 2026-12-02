import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchComplianceCatalog,
  fetchComplianceOverview,
  fetchComplianceRun,
  fetchComplianceRuns,
  importProwlerResults,
  complianceReportUrl,
  cancelComplianceJob,
  createComplianceJob,
  type ComplianceEnvironment,
  type ComplianceJobStatus,
  type ComplianceReportFramework,
  type ComplianceResult,
  type FrameworkSummary,
  fetchComplianceJobs,
  fetchComplianceScopeCatalog,
  fetchComplianceTargets,
} from '@/api/compliance'
import { ApiError } from '@/api/client'
import { Badge } from '@/components/Badge'
import { EmptyState } from '@/components/EmptyState'
import { Icon } from '@/components/Icon'
import { ComplianceScanDialog } from '@/components/ComplianceScanDialog'
import { ComplianceTargetPanel } from '@/components/ComplianceTargetPanel'
import { MetricCard } from '@/components/MetricCard'
import { PageFilterBar } from '@/components/PageFilterBar'
import { PageHeader } from '@/components/PageHeader'
import { PageScopeBar } from '@/components/PageScopeBar'
import { PageState } from '@/components/PageState'
import { ScanCadence } from '@/components/ScanCadence'
import { useMe } from '@/layout/useMe'
import './compliance.css'

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

const resultLabel: Record<ComplianceResult, string> = {
  PASS: '준수',
  FAIL: '미준수',
  ERROR: '수집 오류',
  NEEDS_REVIEW: '확인 필요',
}

const resultTone: Record<ComplianceResult, string> = {
  PASS: 'success',
  FAIL: 'critical',
  ERROR: 'high',
  NEEDS_REVIEW: 'medium',
}

const jobStatus: Record<ComplianceJobStatus, { label: string; tone: string }> = {
  QUEUED: { label: '대기 중', tone: 'medium' },
  LEASED: { label: '점검 중', tone: 'primary' },
  SUCCEEDED: { label: '완료', tone: 'success' },
  FAILED: { label: '실패', tone: 'critical' },
  CANCELLED: { label: '취소', tone: '' },
}

const scopeLabel = (scope: { regions: string[]; services: string[]; checks: string[] }) => {
  if (scope.services.length) return `서비스 ${scope.services.length}개`
  if (scope.checks.length) return `Check ${scope.checks.length}개`
  return '전체 Check'
}

const assessmentProfileSummary = (profile: {
  serviceUsage: Record<string, string>
  requirements: Record<string, string>
}) => {
  const used = Object.values(profile.serviceUsage).filter((status) => status === 'USED').length
  const notUsed = Object.values(profile.serviceUsage).filter((status) => status === 'NOT_USED').length
  const required = Object.values(profile.requirements).filter((status) => status === 'REQUIRED').length
  const notRequired = Object.values(profile.requirements).filter((status) => status === 'NOT_REQUIRED').length
  return `사용 ${used} · 미사용 ${notUsed} · 정책 요구 ${required} · 비요구 ${notRequired}`
}

function FrameworkCard({ framework }: { framework: FrameworkSummary }) {
  const assessed = framework.totalControls - framework.notAssessed
  const coverage = framework.totalControls ? Math.round((assessed / framework.totalControls) * 100) : 0
  return (
    <article className="card compliance-framework">
      <div className="compliance-framework-head">
        <div>
          <span className="compliance-framework-code">{framework.shortName}</span>
          <h2>{framework.name}</h2>
        </div>
        <strong>{framework.technicalFail}</strong>
      </div>
      <p className="caption">기술 점검 미준수 통제</p>
      <div className="compliance-progress" aria-label={`점검 근거 확보 ${coverage}%`}>
        <span style={{ width: `${coverage}%` }} />
      </div>
      <div className="compliance-framework-stats">
        <span><b>{assessed}</b> 판단 근거 있음</span>
        <span><b>{framework.needsReview}</b> 확인 필요</span>
        <span><b>{framework.notAssessed}</b> 미점검</span>
      </div>
    </article>
  )
}

export function CompliancePage() {
  const [environment, setEnvironment] = useState<ComplianceEnvironment>('ALL')
  const [importEnvironment, setImportEnvironment] = useState<'prod' | 'dev'>('prod')
  const [reportFramework, setReportFramework] = useState<ComplianceReportFramework>('all')
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null)
  const [selectedResultId, setSelectedResultId] = useState<number | null>(null)
  const [runNavigationRequest, setRunNavigationRequest] = useState(0)
  const [scanOpen, setScanOpen] = useState(false)
  const [scanError, setScanError] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [jobActionError, setJobActionError] = useState<string | null>(null)
  const [selectedTargetKey, setSelectedTargetKey] = useState('reused')
  const fileInput = useRef<HTMLInputElement>(null)
  const resultSection = useRef<HTMLElement>(null)
  const terminalJobRef = useRef<number | null>(null)
  const queryClient = useQueryClient()
  const me = useMe()

  const targets = useQuery({
    queryKey: ['compliance', 'targets'],
    queryFn: fetchComplianceTargets,
    refetchInterval: (query) => query.state.data?.items.some((target) => target.connectionStatus === 'VERIFYING') ? 5000 : false,
  })
  const selectedTarget = targets.data?.items.find((target) => target.targetKey === selectedTargetKey)
  const activeTargetKey = selectedTarget?.targetKey ?? selectedTargetKey

  useEffect(() => {
    const items = targets.data?.items
    if (!items?.length || items.some((target) => target.targetKey === selectedTargetKey)) return
    setSelectedTargetKey(items[0].targetKey)
  }, [selectedTargetKey, targets.data])

  useEffect(() => setSelectedRunId(null), [activeTargetKey])
  useEffect(() => setSelectedResultId(null), [selectedRunId])

  useEffect(() => {
    if (selectedRunId === null || runNavigationRequest === 0) return
    const frame = requestAnimationFrame(() => {
      const section = resultSection.current
      if (!section) return
      section.focus({ preventScroll: true })
      section.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [runNavigationRequest, selectedRunId])

  const overview = useQuery({
    queryKey: ['compliance', 'overview', activeTargetKey, environment],
    queryFn: () => fetchComplianceOverview(activeTargetKey, environment),
  })
  const runs = useQuery({
    queryKey: ['compliance', 'runs', activeTargetKey, environment],
    queryFn: () => fetchComplianceRuns(activeTargetKey, environment),
  })
  const catalog = useQuery({ queryKey: ['compliance', 'catalog'], queryFn: fetchComplianceCatalog, staleTime: Infinity })
  const scopeCatalog = useQuery({ queryKey: ['compliance', 'scope-catalog'], queryFn: fetchComplianceScopeCatalog, staleTime: Infinity })
  const jobs = useQuery({ queryKey: ['compliance', 'jobs', activeTargetKey], queryFn: () => fetchComplianceJobs(activeTargetKey), refetchInterval: 5000 })
  const selectedRun = useQuery({
    queryKey: ['compliance', 'run', activeTargetKey, selectedRunId],
    queryFn: () => fetchComplianceRun(activeTargetKey, selectedRunId as number),
    enabled: selectedRunId !== null,
  })

  const openRun = (runId: number | null) => {
    if (runId === null) return
    setSelectedRunId(runId)
    setRunNavigationRequest((request) => request + 1)
  }

  const importer = useMutation({
    mutationFn: (file: File) => importProwlerResults(activeTargetKey, file, importEnvironment),
    onSuccess: async ({ runId }) => {
      setUploadError(null)
      openRun(runId)
      await queryClient.invalidateQueries({ queryKey: ['compliance'] })
    },
    onError: (error) => setUploadError(error instanceof ApiError ? error.message : '파일을 가져오지 못했어요.'),
  })

  const scanner = useMutation({
    mutationFn: ({ selectedEnvironment, scope }: { selectedEnvironment: 'prod' | 'dev'; scope: { regions: string[]; services: string[]; checks: string[] } }) =>
      createComplianceJob(activeTargetKey, selectedEnvironment, scope),
    onSuccess: async () => {
      setScanError(null)
      setScanOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['compliance', 'jobs'] })
    },
    onError: (error) => setScanError(error instanceof ApiError ? error.message : '점검을 요청하지 못했어요.'),
  })

  const canceller = useMutation({
    mutationFn: (jobId: number) => cancelComplianceJob(activeTargetKey, jobId),
    onSuccess: async () => {
      setJobActionError(null)
      await queryClient.invalidateQueries({ queryKey: ['compliance', 'jobs'] })
    },
    onError: (error) => setJobActionError(error instanceof ApiError ? error.message : '점검을 취소하지 못했어요.'),
  })

  useEffect(() => {
    const terminal = jobs.data?.items.find((job) => ['SUCCEEDED', 'FAILED', 'CANCELLED'].includes(job.status))
    if (!terminal || terminal.jobId === terminalJobRef.current) return
    terminalJobRef.current = terminal.jobId
    if (terminal.jobKind === 'CONNECTION_TEST') {
      void queryClient.invalidateQueries({ queryKey: ['compliance', 'targets'] })
      return
    }
    if (terminal.status === 'SUCCEEDED') {
      void queryClient.invalidateQueries({ queryKey: ['compliance', 'overview'] })
      void queryClient.invalidateQueries({ queryKey: ['compliance', 'runs'] })
    }
  }, [jobs.data, queryClient])

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('점검 결과 JSON 파일은 최대 8MB까지 가져올 수 있어요.')
      return
    }
    setUploadError(null)
    importer.mutate(file)
  }

  const latest = overview.data?.latestRun
  const displayed = selectedRun.data
  const selectedResult = displayed?.results.find((result) => result.resultId === selectedResultId)
  const isAdmin = me.data?.role === 'ADMIN'
  const executionEnabled = scopeCatalog.data?.executionEnabled === true
  const canScan = executionEnabled
    && selectedTarget?.enabled === true
    && selectedTarget.connectionStatus === 'VERIFIED'
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['compliance'] })
  const scopeMeta = overview.isPending
    ? '점검 현황 확인 중'
    : overview.isError
      ? '점검 현황 조회 실패'
      : latest
        ? <>최근 점검 {timeFormat.format(new Date(latest.finishedAt))} · {latest.environment === 'prod' ? '운영' : '개발'}</>
        : '점검 이력 없음'

  return (
    <>
      <PageHeader
        title="컴플라이언스"
        description="한 번의 기술 점검 결과를 ISMS-P, ISO 27001, CSAP 기준으로 함께 확인하세요."
        actions={
          <>
            <button className="btn outline" onClick={refresh}><Icon name="activity" />새로고침</button>
            {latest && <a className="btn outline" href={complianceReportUrl(activeTargetKey, latest.runId, reportFramework)} target="_blank" rel="noreferrer">
              <Icon name="download" />보고서 보기
            </a>}
            {isAdmin && <button className="btn outline" onClick={() => fileInput.current?.click()} disabled={importer.isPending}>
              <Icon name="download" />{importer.isPending ? '가져오는 중' : '결과 가져오기'}
            </button>}
            {isAdmin && <button className="btn primary" disabled={!canScan}
              title={canScan ? undefined : '연결 확인과 대상 활성화를 완료한 뒤 사용할 수 있어요.'}
              onClick={() => { setScanError(null); setScanOpen(true) }}>
              <Icon name="plus" />새 점검
            </button>}
          </>
        }
      />

      <ScanCadence area="compliance" />
      <input ref={fileInput} className="compliance-file" type="file" accept="application/json,.json" aria-label="점검 결과 파일 선택" onChange={onFile} />
      <ComplianceScanDialog open={scanOpen} catalog={scopeCatalog.data} busy={scanner.isPending} error={scanError}
        defaultRegions={selectedTarget?.defaultRegions}
        onClose={() => { if (!scanner.isPending) setScanOpen(false) }}
        onSubmit={(selectedEnvironment, scope) => scanner.mutate({ selectedEnvironment, scope })} />

      <PageScopeBar
        label="기술 점검"
        description="인증 합격 여부가 아니라 자동 수집 가능한 판단 근거를 제공합니다."
        meta={scopeMeta}
      />
      <PageFilterBar title="조회 조건" description="점검 대상과 환경, 보고서 기준을 선택합니다.">
        <>
          <label className="compliance-import-environment">
            <span>점검 대상</span>
            <select className="select" value={activeTargetKey} disabled={targets.isPending || targets.isError}
              onChange={(event) => setSelectedTargetKey(event.target.value)}>
              {targets.isPending
                ? <option value={activeTargetKey}>불러오는 중</option>
                : targets.isError
                  ? <option value={activeTargetKey}>대상 조회 실패</option>
                  : targets.data?.items.length
                ? targets.data.items.map((target) => <option key={target.targetKey} value={target.targetKey}>{target.displayName}</option>)
                : <option value="reused">등록된 대상 없음</option>}
            </select>
          </label>
          {latest && <label className="compliance-import-environment">
            <span>보고서</span>
            <select className="select" value={reportFramework} onChange={(event) => setReportFramework(event.target.value as ComplianceReportFramework)}>
              <option value="all">통합</option>
              <option value="isms">ISMS-P</option>
              <option value="iso">ISO 27001</option>
              <option value="csap">CSAP</option>
            </select>
          </label>}
          {isAdmin && <label className="compliance-import-environment">
            <span>가져올 환경</span>
            <select className="select" value={importEnvironment} onChange={(event) => setImportEnvironment(event.target.value as 'prod' | 'dev')}>
              <option value="prod">운영</option>
              <option value="dev">개발</option>
            </select>
          </label>}
          <select className="select" aria-label="조회 환경" value={environment} onChange={(event) => setEnvironment(event.target.value as ComplianceEnvironment)}>
            <option value="ALL">전체 환경</option>
            <option value="PROD">운영</option>
            <option value="DEV">개발</option>
          </select>
        </>
      </PageFilterBar>

      {uploadError && <p className="notice error compliance-notice" role="alert">{uploadError}</p>}
      {jobActionError && <p className="notice error compliance-notice" role="alert">{jobActionError}</p>}
      {jobs.isError && <p className="notice error compliance-notice" role="alert">자동 점검 상태를 불러오지 못했어요. <button className="btn outline small" type="button" onClick={() => void jobs.refetch()}>다시 시도</button></p>}
      {isAdmin && scopeCatalog.data && !executionEnabled && <p className="notice compliance-notice">
        자동 점검은 AWS 운영 연결을 준비 중이에요. 기존 결과 조회, JSON 가져오기와 보고서 생성은 사용할 수 있어요.
      </p>}

      {targets.isPending ? (
        <PageState compact kind="loading" title="AWS 점검 대상을 불러오는 중이에요" description="등록된 계정과 연결 상태를 확인하고 있습니다." />
      ) : targets.isError ? (
        <PageState compact kind="error" title="AWS 점검 대상을 불러오지 못했어요"
          description="조회 실패를 등록된 대상 없음으로 표시하지 않습니다."
          action={<button className="btn outline" type="button" onClick={() => void targets.refetch()}>다시 시도</button>} />
      ) : (
        <ComplianceTargetPanel isAdmin={isAdmin} targets={targets.data?.items ?? []}
          selected={selectedTarget} selectedKey={activeTargetKey}
          connectionTestsEnabled={scopeCatalog.data?.connectionTestsEnabled === true}
          onSelect={setSelectedTargetKey} />
      )}

      {!!jobs.data?.items.length && <section className="card list-card compliance-job-card">
        <div className="card-head">
          <div><h2>자동 점검</h2><p className="section-intro">요청한 범위와 현재 실행 상태를 확인하세요.</p></div>
          {jobs.data.items.some((job) => job.status === 'QUEUED' || job.status === 'LEASED') && <span className="compliance-live"><i />실행 상태 갱신 중</span>}
        </div>
        <div className="table-scroll"><table>
          <thead><tr><th>작업</th><th>환경</th><th>범위</th><th>상태</th><th>요청 시각</th><th>결과</th></tr></thead>
          <tbody>{jobs.data.items.map((job) => <tr key={job.jobId}>
            <td><strong>#{job.jobId}</strong><span className="asset">{job.jobKind === 'CONNECTION_TEST' ? 'AWS 연결 확인' : 'AWS 기술 점검'}</span></td>
            <td><Badge label={job.environment === 'prod' ? '운영' : '개발'} tone="primary" /></td>
            <td>{job.jobKind === 'CONNECTION_TEST' ? '역할·계정 확인' : scopeLabel(job.scope)}<span className="asset">{job.jobKind === 'CONNECTION_TEST' ? job.targetName : (job.scope.regions.join(', ') || '전체 리전')}</span></td>
            <td><Badge label={jobStatus[job.status].label} tone={jobStatus[job.status].tone} />{job.status === 'LEASED' && <span className="asset">시도 {job.attemptCount}/{job.maxAttempts}</span>}</td>
            <td>{timeFormat.format(new Date(job.createdAt))}</td>
            <td>{job.runId ? <button className="finding-link" aria-controls="compliance-run-detail"
              aria-expanded={selectedRunId === job.runId} onClick={() => openRun(job.runId)}>결과 보기</button>
              : isAdmin && (job.status === 'QUEUED' || job.status === 'LEASED')
                ? <button className="finding-link compliance-cancel-link" disabled={canceller.isPending}
                    onClick={() => { setJobActionError(null); canceller.mutate(job.jobId) }}>취소</button>
                : job.errorCode ? <span className="compliance-job-error">{job.errorCode}</span> : '—'}</td>
          </tr>)}</tbody>
        </table></div>
      </section>}

      <div className="stack">
        {overview.isPending ? (
          <PageState kind="loading" title="컴플라이언스 현황을 불러오는 중이에요" description="최근 기술 점검과 규제별 판단 근거를 집계하고 있습니다." />
        ) : overview.isError ? (
          <PageState kind="error" title="컴플라이언스 현황을 불러오지 못했어요"
            description="조회 실패는 점검 이력이나 미준수 항목이 없다는 의미가 아닙니다."
            action={<button className="btn outline" type="button" onClick={() => void overview.refetch()}>다시 시도</button>} />
        ) : !latest ? (
          <PageState kind="setup"
            title={canScan ? '첫 AWS 점검을 시작할 수 있어요.' : 'AWS 점검 대상을 먼저 연결해 주세요.'}
            description={canScan
              ? '전용 읽기 역할로 AWS 설정을 수집하고 세 규제 기준을 한 번에 평가합니다.'
              : '연결 확인이 끝나기 전에는 AWS 호출이 발생하지 않으며, 기존 점검 결과 JSON은 별도로 가져올 수 있습니다.'}
            action={isAdmin && <button className="btn primary" disabled={!canScan}
              title={canScan ? undefined : '연결 확인과 대상 활성화를 완료한 뒤 사용할 수 있어요.'}
              onClick={() => setScanOpen(true)}><Icon name="plus" />첫 점검 시작</button>}>
          <div className="compliance-catalog-summary">
            {catalog.data?.frameworks.map((framework) => (
              <div key={framework.id}><strong>{framework.controls}</strong><span>{framework.shortName} 통제</span></div>
            ))}
          </div>
          </PageState>
        ) : (
          <>
          <section className="compliance-summary-grid summary-metric-grid">
            <MetricCard tone="critical" label="실패" value={latest?.counts.fail ?? '—'} unit="건" description="즉시 확인할 기술 항목" />
            <MetricCard tone="warning" label="확인 필요" value={latest?.counts.needsReview ?? '—'} unit="건" description="사람의 판단이 필요한 항목" />
            <MetricCard tone="warning" label="수집 오류" value={latest?.counts.error ?? '—'} unit="건" description="근거를 수집하지 못한 항목" />
            <MetricCard tone="success" label="통과" value={latest?.counts.pass ?? '—'} unit="건" description={latest ? `전체 ${latest.counts.total.toLocaleString()}건 기준` : '결과를 불러오는 중'} />
          </section>

          <section className="compliance-framework-grid">
            {overview.data?.frameworks.map((framework) => <FrameworkCard key={framework.id} framework={framework} />)}
          </section>

          <section className="card list-card">
            <div className="card-head">
              <div><h2>점검 이력</h2><p className="section-intro">환경별로 가져온 결과와 평가 시점을 확인하세요.</p></div>
              <span className="caption">최근 20회</span>
            </div>
            {runs.isPending ? (
              <PageState embedded compact kind="loading" title="점검 이력을 불러오는 중이에요" description="최근 완료된 기술 점검을 확인하고 있습니다." />
            ) : runs.isError ? (
              <PageState embedded compact kind="error" title="점검 이력을 불러오지 못했어요"
                description="조회 실패를 이력 없음으로 표시하지 않습니다."
                action={<button className="btn outline" type="button" onClick={() => void runs.refetch()}>다시 시도</button>} />
            ) : runs.data.items.length ? <div className="table-scroll"><table>
              <thead><tr><th>점검</th><th>환경</th><th>결과</th><th>실패</th><th>확인 필요</th><th>완료 시각</th></tr></thead>
              <tbody>{runs.data.items.map((run) => <tr key={run.runId} className={selectedRunId === run.runId ? 'compliance-selected-row' : ''}>
                <td><button className="finding-link" aria-controls="compliance-run-detail"
                  aria-expanded={selectedRunId === run.runId} onClick={() => openRun(run.runId)}>#{run.runId} · AWS 기술 점검</button></td>
                <td><Badge label={run.environment === 'prod' ? '운영' : '개발'} tone="primary" /></td>
                <td>{run.counts.total.toLocaleString()}건</td><td className="compliance-fail-count">{run.counts.fail}</td><td>{run.counts.needsReview}</td>
                <td>{timeFormat.format(new Date(run.finishedAt))}</td>
              </tr>)}</tbody>
            </table></div> : <PageState embedded compact kind="empty" title="점검 이력이 없어요" description="자동 점검을 실행하거나 점검 결과를 가져오면 이곳에 이력이 쌓여요." />}
          </section>

          </>
        )}

        {selectedRunId !== null && <section id="compliance-run-detail" ref={resultSection} tabIndex={-1}
          aria-busy={selectedRun.isLoading} className="card list-card compliance-results">
            <div className="card-head">
              <div><h2>#{selectedRunId} 기술 점검 결과</h2><p className="section-intro">실패와 수집 오류를 먼저 보여줘요.</p></div>
              <button className="icon-btn" aria-label="상세 닫기" onClick={() => setSelectedRunId(null)}><Icon name="close" /></button>
            </div>
            {displayed?.assessmentContext && <div className="compliance-assessment-context">
              <div><span>Run 판정 정책</span><strong>{displayed.assessmentContext.policyVersion === 'legacy'
                ? '레거시 판정 · 프로필 미적용'
                : `정책 ${displayed.assessmentContext.policyVersion}`}</strong></div>
              <div><span>자산으로 확인한 서비스</span><strong>{displayed.assessmentContext.inferredServices.length
                ? displayed.assessmentContext.inferredServices.map((service) => service.toUpperCase()).join(', ')
                : '식별 없음'}</strong></div>
              <div><span>저장된 적용성 프로필</span><strong>{assessmentProfileSummary(displayed.assessmentContext.profile)}</strong></div>
            </div>}
            {selectedRun.isError ? <p className="notice error compliance-notice" role="alert">점검 결과를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
              : selectedRun.isLoading ? <p className="compliance-loading">결과를 불러오는 중이에요.</p> : displayed?.results.length ? <>
              <div className="table-scroll"><table><thead><tr><th>Check</th><th>판정</th><th>Provider</th><th>자산</th><th>Region</th><th>가이드</th></tr></thead>
                <tbody>{displayed.results.map((result) => <tr key={result.resultId}>
                  <td><strong>{result.title}</strong><span className="asset">{result.checkId}</span></td>
                  <td><Badge label={resultLabel[result.result]} tone={resultTone[result.result]} /></td>
                  <td>{result.provider.toUpperCase()}</td><td>{result.asset}</td><td>{result.region}</td>
                  <td><button className="finding-link" onClick={() => setSelectedResultId(
                    selectedResultId === result.resultId ? null : result.resultId
                  )}>{selectedResultId === result.resultId ? '닫기' : '보기'}</button></td>
                </tr>)}</tbody>
              </table></div>
              {selectedResult?.guide && <article className="compliance-guide" aria-live="polite">
                <div className="compliance-guide-head">
                  <div><span>개선 가이드 · 점검 기준</span><h3>{selectedResult.title}</h3></div>
                  <a href={selectedResult.guide.sourceUrl} target="_blank" rel="noreferrer">원문 보기</a>
                </div>
                <div className="compliance-guide-grid">
                  <section><span>목표 상태</span><p>{selectedResult.guide.expectedState}</p></section>
                  <section><span>적용 조건</span><p>{selectedResult.guide.applicability}</p></section>
                  <section><span>변경 영향</span><p>{selectedResult.guide.changeImpact}</p></section>
                  <section><span>검증 방법</span><p>{selectedResult.guide.verification}</p></section>
                  <section className="wide"><span>롤백</span><p>{selectedResult.guide.rollback}</p></section>
                </div>
              </article>}
              {displayed.resultsTruncated && <p className="table-foot">우선순위가 높은 결과 300건만 표시하고 있어요.</p>}
            </> : <EmptyState title="표시할 결과가 없어요" description="이 실행의 정규화 결과를 찾지 못했어요." />}
        </section>}
      </div>
    </>
  )
}
