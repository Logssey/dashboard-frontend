import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  fetchRuntimeFinding,
  fetchRuntimeFindings,
  fetchRuntimeOverview,
  fetchRuntimeSensors,
  requestRuntimeReport,
  type RuntimeFindingFilter,
  updateRuntimeFinding,
} from '@/api/runtime'
import type {
  RuntimeActionStatus,
  RuntimeDisposition,
  RuntimeFinding,
  RuntimeReviewStatus,
} from '@/api/types'
import { Badge } from '@/components/Badge'
import { Icon } from '@/components/Icon'
import { MetricCard } from '@/components/MetricCard'
import { PageHeader } from '@/components/PageHeader'
import { PageScopeBar } from '@/components/PageScopeBar'
import { PageState } from '@/components/PageState'
import { ScanCadence } from '@/components/ScanCadence'
import {
  runtimeActionLabel,
  runtimeCollectionLabel,
  runtimeDispositionLabel,
  runtimeEvaluationLabel,
  runtimePriorityLabel,
  runtimePriorityTone,
  runtimeReviewLabel,
} from '@/lib/labels'

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function formatTime(value: string | null): string {
  return value ? timeFormat.format(new Date(value)) : '기록 없음'
}

function processLine(finding: RuntimeFinding): string {
  const parent = finding.process.parentExecutable ?? '부모 프로세스 확인 필요'
  const executable = finding.process.executable ?? '실행 파일 미확인'
  return `${parent} → ${executable}`
}

export function RuntimePage() {
  const [filter, setFilter] = useState<RuntimeFindingFilter>({
    clusterId: 'logssey-prod',
    namespace: 'ALL',
    reviewStatus: 'ALL',
    ruleKey: 'ALL',
  })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const queryClient = useQueryClient()

  const overview = useQuery({
    queryKey: ['runtime', 'overview', filter.clusterId],
    queryFn: () => fetchRuntimeOverview(filter.clusterId),
    refetchInterval: 30_000,
  })
  const findings = useQuery({
    queryKey: ['runtime', 'findings', filter],
    queryFn: () => fetchRuntimeFindings(filter),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  })
  const sensors = useQuery({
    queryKey: ['runtime', 'sensors', filter.clusterId],
    queryFn: () => fetchRuntimeSensors(filter.clusterId),
    refetchInterval: 30_000,
  })
  const selected = useQuery({
    queryKey: ['runtime', 'finding', selectedId],
    queryFn: () => fetchRuntimeFinding(selectedId as number),
    enabled: selectedId !== null,
  })

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['runtime'] })
  const summary = overview.data?.summary
  const collectionState = overview.data?.collectionState ?? sensors.data?.collectionState

  return (
    <>
      <PageHeader
        title="런타임 보안"
        description="실행 중인 워크로드에서 탐지한 행위와 판단 근거를 확인하세요."
        actions={
          <button className="btn outline" onClick={refresh}>
            <Icon name="activity" />
            새로고침
          </button>
        }
      />

      <PageScopeBar
        label="탐지 전용"
        description={<><span>탐지 결과는 자동 차단하지 않고 조사와 판단을 위한 근거로 제공합니다.</span><ScanCadence area="runtime" inline /></>}
        meta={<>{collectionState && <Badge label={runtimeCollectionLabel[collectionState]} tone={collectionState === 'HEALTHY' ? 'success' : 'high'} />}<span>클러스터 {filter.clusterId}</span></>}
      />

      {collectionState === 'NOT_INSTALLED' && (
        <p className="notice runtime-sensor-notice" role="status">
          워커에 Falco와 Tetragon이 아직 연결되지 않았어요. 센서를 설치하면 실제 이벤트가 이 화면에 표시됩니다.
        </p>
      )}

      <div className="stack">
        {overview.isPending ? (
          <PageState compact kind="loading" title="런타임 보안 현황을 불러오는 중이에요" description="최근 24시간 탐지 결과와 워크로드 영향을 집계하고 있습니다." />
        ) : overview.isError ? (
          <PageState compact kind="error" title="런타임 보안 현황을 불러오지 못했어요"
            description="수집 상태를 확인한 뒤 다시 시도해 주세요. 조회 실패는 탐지 결과 0건을 의미하지 않습니다."
            action={<button className="btn outline" type="button" onClick={() => void overview.refetch()}>다시 시도</button>} />
        ) : (
          <section className="runtime-metric-grid summary-metric-grid">
            <MetricCard tone="critical" label="확인 필요" value={summary?.unreviewedFindingCount ?? '—'} unit="건" description="담당자 판단이 필요한 탐지 결과" />
            <MetricCard tone="primary" label="영향 워크로드" value={summary?.affectedWorkloadCount ?? '—'} unit="개" description="최근 24시간 기준" />
            <MetricCard label="런타임 이벤트" value={summary?.runtimeEventCount ?? '—'} unit="건" description="최근 24시간 정규화 이벤트" />
            <MetricCard tone="warning" label="자산 연결 필요" value={summary?.unresolvedAssetEventCount ?? '—'} unit="건" description="Pod 정보 재연결 필요" />
          </section>
        )}

        <section className="card list-card">
          <div className="card-head">
            <div>
              <h2>탐지 결과</h2>
              <p className="section-intro">반복 이벤트는 5분 단위 탐지 결과로 묶어 보여줍니다.</p>
            </div>
            <span className="caption">최근 발생순</span>
          </div>
          <div className="toolbar runtime-toolbar">
            <div className="row">
              <select className="select" aria-label="클러스터" value={filter.clusterId} onChange={(event) => setFilter({ ...filter, clusterId: event.target.value })}>
                <option value="logssey-prod">logssey-prod</option>
              </select>
              <select className="select" aria-label="네임스페이스" value={filter.namespace} onChange={(event) => setFilter({ ...filter, namespace: event.target.value })}>
                <option value="ALL">모든 네임스페이스</option>
                <option value="reused">reused</option>
                <option value="attack-lab">attack-lab</option>
              </select>
              <select className="select" aria-label="확인 상태" value={filter.reviewStatus} onChange={(event) => setFilter({ ...filter, reviewStatus: event.target.value as RuntimeFindingFilter['reviewStatus'] })}>
                <option value="ALL">모든 확인 상태</option>
                <option value="UNREVIEWED">확인 필요</option>
                <option value="REVIEWED">확인 완료</option>
              </select>
              <select className="select" aria-label="규칙" value={filter.ruleKey} onChange={(event) => setFilter({ ...filter, ruleKey: event.target.value })}>
                <option value="ALL">모든 규칙</option>
                <option value="RUN-001">RUN-001 · 컨테이너 셸 실행</option>
              </select>
            </div>
          </div>

          {findings.isPending ? (
            <PageState embedded compact kind="loading" title="런타임 탐지 결과를 불러오는 중이에요" description="선택한 범위의 최근 탐지 결과를 확인하고 있습니다." />
          ) : findings.isError ? (
            <PageState embedded compact kind="error" title="런타임 탐지 결과를 불러오지 못했어요"
              description="조회 실패는 탐지 결과 0건을 의미하지 않습니다."
              action={<button className="btn outline" type="button" onClick={() => void findings.refetch()}>다시 시도</button>} />
          ) : findings.data.items.length ? (
            <FindingTable items={findings.data.items} onSelect={setSelectedId} />
          ) : (
            <PageState embedded compact kind="empty"
              title={collectionState === 'NOT_INSTALLED' ? '연결된 런타임 센서가 없어요' : '조건에 맞는 탐지 결과가 없어요'}
              description={collectionState === 'NOT_INSTALLED' ? '센서 상태에서 설치할 자산을 확인하세요.' : '필터를 바꾸거나 수집 상태를 확인해 보세요.'}
            />
          )}
          {findings.isSuccess && <div className="table-foot" role="status">
            탐지 결과 {findings.data?.totalCount ?? 0}건 · 마지막 갱신 {formatTime(overview.data?.generatedAt ?? null)}
          </div>}
        </section>

        <SensorSection sensors={sensors.data} loading={sensors.isPending} error={sensors.isError} onRetry={() => void sensors.refetch()} />
      </div>

      {selectedId !== null && (
        <FindingDrawer
          key={selectedId}
          finding={selected.data ?? null}
          loading={selected.isPending}
          onClose={() => setSelectedId(null)}
          onUpdated={(finding) => {
            queryClient.setQueryData(['runtime', 'finding', finding.findingId], finding)
            void queryClient.invalidateQueries({ queryKey: ['runtime', 'findings'] })
            void queryClient.invalidateQueries({ queryKey: ['runtime', 'overview'] })
          }}
        />
      )}
    </>
  )
}

function FindingTable({ items, onSelect }: { items: RuntimeFinding[]; onSelect: (id: number) => void }) {
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="런타임 탐지 결과 목록">
      <table>
        <thead>
          <tr>
            <th scope="col">탐지 결과</th>
            <th scope="col">발생 위치</th>
            <th scope="col">프로세스</th>
            <th scope="col">센서 등급</th>
            <th scope="col">판정</th>
            <th scope="col">최근 발생</th>
          </tr>
        </thead>
        <tbody>
          {items.map((finding) => (
            <tr key={finding.findingId}>
              <td>
                <button className="finding-link" onClick={() => onSelect(finding.findingId)}>
                  {finding.rule.title}
                </button>
                <span className="asset">{finding.displayId} · {finding.rule.key} · {finding.occurrenceCount}회</span>
              </td>
              <td>
                {finding.asset?.workloadName ?? finding.asset?.podName ?? '자산 연결 대기'}
                <span className="asset">{finding.asset ? `${finding.asset.namespace} / ${finding.asset.containerName ?? '컨테이너 확인 필요'}` : '자산 정보 재연결 중'}</span>
              </td>
              <td>
                {finding.process.executable ?? '미확인'}
                <span className="asset">부모 {finding.process.parentExecutable ?? '미확인'} · UID {finding.process.userId ?? '미확인'}</span>
              </td>
              <td><Badge label={runtimePriorityLabel[finding.sourcePriority]} tone={runtimePriorityTone[finding.sourcePriority]} /></td>
              <td>
                <Badge label={runtimeReviewLabel[finding.reviewStatus]} tone={finding.reviewStatus === 'UNREVIEWED' ? 'primary' : 'success'} />
                <span className="asset">{runtimeDispositionLabel[finding.disposition]}</span>
              </td>
              <td>{formatTime(finding.lastSeenAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SensorSection({ sensors, loading, error, onRetry }: {
  sensors: Awaited<ReturnType<typeof fetchRuntimeSensors>> | undefined
  loading: boolean
  error: boolean
  onRetry: () => void
}) {
  return (
    <section className="card list-card">
      <div className="card-head">
        <div><h2>센서 상태</h2><p className="section-intro">워커별 Falco·Tetragon 연결 상태입니다.</p></div>
        {sensors && <Badge label={runtimeCollectionLabel[sensors.collectionState]} tone={sensors.collectionState === 'HEALTHY' ? 'success' : 'high'} />}
      </div>
      {loading ? (
        <PageState embedded compact kind="loading" title="센서 상태를 불러오는 중이에요" description="워커별 연결 상태와 마지막 이벤트를 확인하고 있습니다." />
      ) : error ? (
        <PageState embedded compact kind="error" title="센서 상태를 불러오지 못했어요"
          description="조회 실패를 센서 미등록으로 표시하지 않습니다."
          action={<button className="btn outline" type="button" onClick={onRetry}>다시 시도</button>} />
      ) : sensors?.items.length ? (
        <div className="table-scroll">
          <table>
            <thead><tr><th>노드</th><th>센서</th><th>상태</th><th>버전</th><th>마지막 연결</th><th>마지막 이벤트</th></tr></thead>
            <tbody>
              {sensors.items.map((sensor) => (
                <tr key={sensor.sensorId}>
                  <td>{sensor.nodeName}</td><td>{sensor.type}</td><td><span className={`status ${sensor.status === 'HEALTHY' ? 'done' : ''}`}>{sensor.status}</span></td>
                  <td>{sensor.version ?? '미확인'}</td><td>{formatTime(sensor.lastHeartbeatAt)}</td><td>{formatTime(sensor.lastEventAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <PageState embedded compact kind="empty" title="등록된 센서가 없어요" description="워커에 Falco를 설치하면 수집 상태를 확인할 수 있어요." />
      )}
    </section>
  )
}

function FindingDrawer({ finding, loading, onClose, onUpdated }: {
  finding: RuntimeFinding | null
  loading: boolean
  onClose: () => void
  onUpdated: (finding: RuntimeFinding) => void
}) {
  const navigate = useNavigate()
  const [reviewStatus, setReviewStatus] = useState<RuntimeReviewStatus>(finding?.reviewStatus ?? 'UNREVIEWED')
  const [actionStatus, setActionStatus] = useState<RuntimeActionStatus>(finding?.actionStatus ?? 'OPEN')
  const [disposition, setDisposition] = useState<RuntimeDisposition>(finding?.disposition ?? 'UNDECIDED')
  const [note, setNote] = useState(finding?.note ?? '')

  useEffect(() => {
    if (!finding) return
    setReviewStatus(finding.reviewStatus)
    setActionStatus(finding.actionStatus)
    setDisposition(finding.disposition)
    setNote(finding.note ?? '')
  }, [finding])

  const mutation = useMutation({
    mutationFn: () => updateRuntimeFinding(finding!.findingId, {
      version: finding!.version,
      reviewStatus,
      actionStatus,
      disposition,
      assigneeUserId: finding!.assigneeUserId,
      note,
    }),
    onSuccess: onUpdated,
  })
  const reportMutation = useMutation({
    mutationFn: () => requestRuntimeReport(finding!.findingId),
    onSuccess: (report) => navigate(`/runtime/reports/${report.reportId}`),
  })

  return (
    <dialog className="drawer runtime-drawer" open aria-label="런타임 탐지 결과 상세">
      <div className="drawer-head">
        <div><span className="caption">{finding?.displayId ?? '탐지 결과 불러오는 중'}</span><h2>{finding?.rule.title ?? '런타임 탐지 결과'}</h2></div>
        <button className="icon-btn" aria-label="상세 닫기" onClick={onClose}><Icon name="close" /></button>
      </div>
      {loading || !finding ? (
        <div className="drawer-body"><div className="skeleton" /><div className="skeleton" /></div>
      ) : (
        <>
          <div className="drawer-body runtime-drawer-body">
            <div className="runtime-detail-lead">
              <div className="row">
                <Badge label={runtimePriorityLabel[finding.sourcePriority]} tone={runtimePriorityTone[finding.sourcePriority]} />
                <Badge label={runtimeEvaluationLabel[finding.evaluationStatus]} />
                {finding.sensors.map((sensor) => <Badge key={sensor} label={sensor} tone="primary" />)}
              </div>
              <p className="runtime-process-line">{processLine(finding)}</p>
              <p className="caption">UID {finding.process.userId ?? '미확인'} · {finding.occurrenceCount}회 · 마지막 {formatTime(finding.lastSeenAt)}</p>
            </div>

            <section><h3>발생 위치</h3><dl className="facts runtime-facts">
              <dt>클러스터</dt><dd>{finding.asset?.clusterId ?? '연결 대기'}</dd>
              <dt>워크로드</dt><dd>{finding.asset ? `${finding.asset.namespace} / ${finding.asset.workloadName ?? finding.asset.podName}` : '연결 대기'}</dd>
              <dt>Pod</dt><dd>{finding.asset?.podName ?? '연결 대기'}</dd>
              <dt>Container</dt><dd>{finding.asset?.containerName ?? '연결 대기'}</dd>
              <dt>이미지</dt><dd>{finding.asset?.image ?? '확인 필요'}<span className="asset">{finding.asset?.imageDigest ?? 'Digest 확인 필요'}</span></dd>
              <dt>노드</dt><dd>{finding.asset?.nodeName ?? '확인 필요'}</dd>
              <dt>서비스 계정</dt><dd>{finding.asset?.serviceAccountName ?? '확인 필요'}</dd>
            </dl></section>

            <section className="runtime-investigation"><h3>조사 정보</h3>
              <label className="field">확인 상태<select className="select" value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value as RuntimeReviewStatus)}><option value="UNREVIEWED">확인 필요</option><option value="REVIEWED">확인 완료</option></select></label>
              <label className="field">조치 상태<select className="select" value={actionStatus} onChange={(event) => setActionStatus(event.target.value as RuntimeActionStatus)}>{Object.entries(runtimeActionLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="field">판정<select className="select" value={disposition} onChange={(event) => setDisposition(event.target.value as RuntimeDisposition)}>{Object.entries(runtimeDispositionLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="field">메모<textarea className="input runtime-note" maxLength={4000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="확인한 근거와 다음 조치를 기록하세요." /></label>
              {mutation.isError && <p className="notice error">변경 내용을 저장하지 못했어요. 최신 내용을 다시 열어 주세요.</p>}
              {reportMutation.isError && <p className="notice error">조사 보고서 생성을 요청하지 못했어요. Claude API 설정과 서버 상태를 확인해 주세요.</p>}
            </section>
          </div>
          <div className="drawer-foot">
            <button className="btn outline" onClick={onClose}>닫기</button>
            <button className="btn outline" disabled={reportMutation.isPending} onClick={() => reportMutation.mutate()}>
              <Icon name="activity" />
              {reportMutation.isPending ? '보고서 요청 중…' : 'AI 조사 보고서'}
            </button>
            <button className="btn primary" disabled={mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? '저장 중…' : '조사 내용 저장'}</button>
          </div>
        </>
      )}
    </dialog>
  )
}
