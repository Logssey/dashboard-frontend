import { securitySeverityLabel } from '@/lib/securityLabels'
import { useCallback, useEffect, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Navigate, Link, useNavigate, useSearchParams } from 'react-router-dom'
import { fetchReachFindings, fetchReachSummary, type ReachBasis, type ReachFindingFilter, type ReachSummary } from '@/api/reach'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { PageFilterBar } from '@/components/PageFilterBar'
import { PageScopeBar } from '@/components/PageScopeBar'
import { PageState } from '@/components/PageState'
import { ScanCadence } from '@/components/ScanCadence'

import { ReachFindingTable } from '@/components/ReachFindingTable'
import { ReachRescanButton } from '@/components/ReachRescanButton'
import { ReachStatusBadge } from '@/components/ReachBadges'
import { type ReachSummaryLink, ReachSummaryView } from '@/components/ReachSummaryView'
import { formatKst } from '@/lib/reach'
import {
  reachDeploymentLabel,
  reachDeploymentOrder,
  reachL3Label,
  reachL3Order,
  reachReviewLabel,
  reachReviewOrder,
  reachSeverityOrder,
  reachStatusLabel,
  reachStatusOrder,
} from '@/lib/reachLabels'
import { VULNERABILITY_FINDINGS_PATH, VULNERABILITY_RULES_PATH, VULNERABILITY_SCANS_PATH, VULNERABILITY_WORKLOADS_PATH } from '@/lib/reachRoutes'
import './reach.css'

// 취약점 관리(Reach). 사이드바 하위 메뉴로 요약(/vulnerabilities)과 탐지 결과(/vulnerabilities/findings)를 나눈다.
// 목록의 필터와 열린 Finding은 주소 쿼리에 둔다 (SCR-02-03 "고른 값은 주소 쿼리에 남는다")

const FILTER_KEYS = ['status', 'severity', 'review', 'deployment', 'l3', 'cve', 'scan'] as const
const SUMMARY_QUERY_KEY = ['reach-summary']

type UrlChanges = Record<string, string | null>

function parseList<T extends string>(value: string | null, allowed: readonly T[]): T[] {
  if (!value) return []
  return value.split(',').filter((item): item is T => (allowed as readonly string[]).includes(item))
}

function parseId(value: string | null): number | null {
  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

/** 기본 범위의 기준. 주소 쿼리 basis=latest면 최신 빌드, 없으면 운영 중(실행 중 이미지) */
function readBasis(params: URLSearchParams): ReachBasis {
  return params.get('basis') === 'latest' ? 'LATEST' : 'RUNNING'
}

function readFilter(params: URLSearchParams): ReachFindingFilter {
  const scan = parseId(params.get('scan'))
  const basis = readBasis(params)
  return {
    status: parseList(params.get('status'), reachStatusOrder),
    severity: parseList(params.get('severity'), reachSeverityOrder),
    reviewState: parseList(params.get('review'), reachReviewOrder),
    deployment: parseList(params.get('deployment'), reachDeploymentOrder),
    cveContains: params.get('cve') ?? '',
    // 고른 때만 넣는다. 늘 넣으면 기존 목록의 캐시 키가 바뀐다
    ...(parseList(params.get('l3'), reachL3Order).length ? { l3: parseList(params.get('l3'), reachL3Order) } : {}),
    ...(scan ? { scanId: scan } : {}),
    ...(basis === 'LATEST' ? { basis } : {}),
  }
}

function hasFilter(filter: ReachFindingFilter): boolean {
  return Boolean(
    filter.status.length || filter.severity.length || filter.reviewState.length || filter.deployment.length || filter.cveContains.trim() ||
      filter.l3?.length || filter.scanId,
  )
}

/** 백엔드는 API를 하나씩 붙인다. 지금 화면에서 예시 값으로 그린 부분만 알린다 */
function SampleNotice({ parts }: { parts: Array<string | null> }) {
  const shown = parts.filter((part): part is string => Boolean(part))
  if (!shown.length) return null
  return (
    <p className="notice page-notice" role="status">
      백엔드에 아직 없는 Reach API가 있어 일부를 API 명세의 예시 값(PoC 결과 23행)으로 보여주고 있어요:{' '}
      <strong>{shown.join(', ')}</strong>. 실제 판정 결과가 아니에요.
    </p>
  )
}

function ScopeLine({ summary }: { summary: ReachSummary | undefined }) {
  if (!summary) return null
  const basis = summary.basis
  const text = summary.scope.scanId
    ? `기준 점검 #${summary.scope.scanId}`
    : basis?.applied === 'RUNNING'
      ? '기준: 앱마다 운영에서 실행 중인 이미지의 점검(없으면 최근 완료 점검, PR 점검 제외)'
      : '기준: 앱마다 최근 완료 점검(PR 점검 제외)'
  return (
    <p className="caption reach-scope">
      {/* 대상을 고르지 않으면 앱·대상 종류마다 기준 점검이 있어 하나가 아니다 (API 명세 3-9 scope, basis) */}
      {text} · 집계 {formatKst(summary.generatedAt)}
    </p>
  )
}

/** 운영 중(실행 중 이미지 먼저) / 최신 빌드 기준 고르기. 주소 쿼리 basis에 남긴다 */
function BasisToggle({ basis, onChange }: { basis: ReachBasis; onChange: (basis: ReachBasis) => void }) {
  return (
    <div className="reach-basis-toggle" role="group" aria-label="집계 기준">
      {(['RUNNING', 'LATEST'] as const).map((value) => (
        <button
          key={value}
          type="button"
          className={`btn small ${basis === value ? 'primary' : 'outline'}`}
          aria-pressed={basis === value}
          onClick={() => onChange(value)}
        >
          {value === 'RUNNING' ? '운영 중 이미지 기준' : '최신 빌드 기준'}
        </button>
      ))}
    </div>
  )
}

/** 운영 중 기준을 고를 수 없을 때, 실행 중인데 점검되지 않은 이미지가 있을 때 알린다 */
function BasisNotice({ summary, onOpenWorkloads }: { summary: ReachSummary | undefined; onOpenWorkloads: () => void }) {
  const basis = summary?.basis
  if (!basis || basis.requested !== 'RUNNING') return null
  if (basis.applied === 'LATEST') {
    return (
      <p className="notice" role="status">
        실행 중인 이미지를 아직 몰라서(클러스터 수집이 없거나 48시간이 지남) 최신 빌드 기준으로 보여요.
      </p>
    )
  }
  if (!basis.unscannedRunning.length) return null
  return (
    <div className="notice reach-unscanned" role="status">
      <p>
        운영에서 실행 중이지만 점검되지 않은 이미지가 {basis.unscannedRunning.length}개 있어요. 해당 앱은 최근 빌드의 점검 결과로 집계했어요.
      </p>
      <details className="security-more"><summary>점검되지 않은 이미지 보기</summary><ul>
        {basis.unscannedRunning.map((w) => (
          <li key={`${w.namespace}/${w.name}/${w.container}/${w.imageDigest}`}>
            <strong>{w.app ?? '앱 모름'}</strong> {w.namespace}/{w.name} · {w.imageRepository} @ <code>{w.imageDigest.slice(7, 19)}</code>
          </li>
        ))}
      </ul>
      <button type="button" className="btn outline small" onClick={onOpenWorkloads}>
        워크로드에서 점검 요청
      </button></details>
    </div>
  )
}

function Loading() {
  return (
    <div className="reach-loading" role="status" aria-live="polite">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="skeleton" />
      ))}
      <span className="reach-sr-only">불러오는 중</span>
    </div>
  )
}

/** 드롭다운 하나는 값 하나를 고른다. 요약에서 여러 값으로 넘어오면 "n개 선택"으로 보인다 */
function FilterSelect<T extends string>({ label, values, options, optionLabel, onChange }: {
  label: string
  values: T[]
  options: readonly T[]
  optionLabel: (value: T) => string
  onChange: (value: T | null) => void
}) {
  const current = values.length === 1 ? values[0] : values.length > 1 ? '__multi' : ''
  return (
    <select
      className="select"
      aria-label={label}
      value={current}
      onChange={(event) => onChange(event.target.value ? (event.target.value as T) : null)}
    >
      <option value="">{`모든 ${label}`}</option>
      {values.length > 1 && (
        <option value="__multi" disabled>
          {`${label} ${values.length}개 선택`}
        </option>
      )}
      {options.map((option) => (
        <option key={option} value={option}>
          {optionLabel(option)}
        </option>
      ))}
    </select>
  )
}

/** SCR-01 요약 (/vulnerabilities). 카드·표 칸을 누르면 그 조건으로 탐지 결과를 연다 */
export function VulnerabilitySummaryPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const basis = readBasis(searchParams)
  const summary = useQuery({ queryKey: [...SUMMARY_QUERY_KEY, basis], queryFn: () => fetchReachSummary(basis) })
  const summaryData = summary.data?.data
  const setBasis = (next: ReachBasis) =>
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous)
      if (next === 'LATEST') params.set('basis', 'latest')
      else params.delete('basis')
      return params
    })

  const openFindings = (link: ReachSummaryLink) => {
    const params = new URLSearchParams()
    if (basis === 'LATEST') params.set('basis', 'latest')
    if (link.status?.length) params.set('status', link.status.join(','))
    if (link.severity?.length) params.set('severity', link.severity.join(','))
    if (link.reviewState?.length) params.set('review', link.reviewState.join(','))
    if (link.deployment?.length) params.set('deployment', link.deployment.join(','))
    const query = params.toString()
    navigate(query ? `${VULNERABILITY_FINDINGS_PATH}?${query}` : VULNERABILITY_FINDINGS_PATH)
  }

  return (
    <>
      <PageHeader
        title="이미지 보안"
        description="발견한 취약점의 호출 가능 여부와 실행 기록을 확인하세요."
        actions={<Link className="btn outline" to="/reports?new=1&part=VULNERABILITY">보고서 만들기</Link>}
      />
      <ScanCadence area="image" />
      <SampleNotice parts={[summary.data?.sample ? '현황' : null]} />
      <PageScopeBar
        label="판단 기준"
        description={summaryData ? <ScopeLine summary={summaryData} /> : '점검 결과의 집계 기준을 불러오는 중입니다.'}
      />
      <PageFilterBar title="집계 기준" description="어떤 이미지 점검을 기준으로 현황을 계산할지 선택합니다.">
        <BasisToggle basis={basis} onChange={setBasis} />
      </PageFilterBar>
      <BasisNotice summary={summaryData} onOpenWorkloads={() => navigate(VULNERABILITY_WORKLOADS_PATH)} />
      {summary.isPending && <PageState compact kind="loading" title="이미지 보안 현황을 불러오는 중이에요" description="최신 점검 결과와 실행 중인 이미지를 확인하고 있습니다." />}
      {summary.isError && (
        <PageState compact kind="error" title="이미지 보안 현황을 불러오지 못했어요"
          description="연결 상태를 확인한 뒤 다시 시도해 주세요."
          action={<button type="button" className="btn outline" onClick={() => void summary.refetch()}>다시 시도</button>} />
      )}
      {summaryData && (
        <ReachSummaryView
          summary={summaryData}
          onOpen={openFindings}
          onNavigate={navigate}
          scanAction={(scanId) => (
            // 요청한 뒤에는 새 점검의 상세로 옮긴다. 거기서 진행 상태가 10초마다 갱신된다
            <ReachRescanButton key={scanId} scanId={scanId} onCreated={(scan) => navigate(`${VULNERABILITY_SCANS_PATH}?scan=${scan.id}`)} />
          )}
        />
      )}
    </>
  )
}

/** SCR-02 탐지 결과 (/vulnerabilities/findings). 행을 누르면 오른쪽 상세 패널(SCR-03)을 연다 */
export function VulnerabilityFindingsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const findingId = parseId(searchParams.get('finding'))
  const filter = readFilter(searchParams)
  const filtered = hasFilter(filter)
  const basis = readBasis(searchParams)

  const summary = useQuery({ queryKey: [...SUMMARY_QUERY_KEY, basis], queryFn: () => fetchReachSummary(basis) })
  const findings = useInfiniteQuery({
    queryKey: ['reach-findings', filter],
    queryFn: ({ pageParam }) => fetchReachFindings(filter, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.data.hasNext ? last.data.nextCursor : undefined),
  })
  const summaryData = summary.data?.data
  const items = findings.data?.pages.flatMap((page) => page.data.items) ?? []
  const total = findings.data?.pages[0]?.data.totalCount

  const update = useCallback(
    (changes: UrlChanges, options?: { replace?: boolean }) =>
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      }, options),
    [setSearchParams],
  )
  const setOne = (key: string) => (value: string | null) => update({ [key]: value })
  const resetFilters = () => update(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])))

  // CVE 검색은 입력이 멈추고 0.3초 뒤에 건다 (SCR-02-04)
  const [cveInput, setCveInput] = useState(filter.cveContains)
  useEffect(() => setCveInput(filter.cveContains), [filter.cveContains])
  useEffect(() => {
    if (cveInput === filter.cveContains) return
    // 공백은 요청할 때만 지운다. 여기서 지우면 입력 중인 글자가 바뀐다. 글자마다 방문 기록을 남기지 않는다
    const timer = window.setTimeout(() => update({ cve: cveInput || null }, { replace: true }), 300)
    return () => window.clearTimeout(timer)
  }, [cveInput, filter.cveContains, update])

  if (findingId) {
    const back = new URLSearchParams(searchParams); back.delete('finding')
    return <Navigate replace to={`/vulnerabilities/findings/${findingId}`} state={{ from: `/vulnerabilities/findings?${back}` }} />
  }
  return (
    <>
      <PageHeader title="탐지 결과" description="이미지 취약점의 판정 상태와 판단 근거를 확인하세요." />
      <SampleNotice
        parts={[
          summary.data?.sample ? '상태별 개수' : null,
          findings.data?.pages.some((page) => page.sample) ? '탐지 결과' : null,
        ]}
      />
      <PageScopeBar
        label={filter.scanId ? `점검 #${filter.scanId}` : '판단 기준'}
        description={summaryData ? <ScopeLine summary={summaryData} /> : '점검 결과의 집계 기준을 불러오는 중입니다.'}
      />
      {!filter.scanId && <PageFilterBar title="집계 기준" description="탐지 결과에 적용할 이미지 기준을 선택합니다.">
        <BasisToggle basis={basis} onChange={(next) => update({ basis: next === 'LATEST' ? 'latest' : null })} />
      </PageFilterBar>}
      {!filter.scanId && <BasisNotice summary={summaryData} onOpenWorkloads={() => navigate(VULNERABILITY_WORKLOADS_PATH)} />}
      {filter.scanId && (
        <p className="notice reach-scan-scope" role="status">
          점검 #{filter.scanId}의 결과만 보고 있어요. 위 상태별 개수는 기본 범위 기준이에요.{' '}
          <button type="button" className="btn outline small" onClick={() => update({ scan: null })}>
            기본 범위로
          </button>
        </p>
      )}

      <div className="stack">
        {summaryData && (
          <div className="reach-chips" role="group" aria-label="판정 상태별 개수 (대상 전체 기준)">
            {reachStatusOrder.map((status) => {
              const active = filter.status.length === 1 && filter.status[0] === status
              return (
                <button
                  key={status}
                  type="button"
                  className={`reach-chip ${active ? 'active' : ''}`.trim()}
                  aria-pressed={active}
                  onClick={() => update({ status: active ? null : status })}
                >
                  <ReachStatusBadge status={status} />
                  <strong>{summaryData.byStatus[status]}</strong>
                </button>
              )
            })}
          </div>
        )}

        <section className="card list-card">
          <div className="toolbar reach-filters">
            <div className="row reach-filter-row">
              <details className="security-filters" open={filtered || undefined}><summary>필터{filtered ? ' · 적용 중' : ''}</summary><div className="row">              <FilterSelect label="상태" values={filter.status} options={reachStatusOrder} optionLabel={(v) => reachStatusLabel[v]} onChange={setOne('status')} />
              <FilterSelect label="위험도" values={filter.severity} options={reachSeverityOrder} optionLabel={(v) => securitySeverityLabel[v] ?? v} onChange={setOne('severity')} />
              <FilterSelect label="검토 상태" values={filter.reviewState} options={reachReviewOrder} optionLabel={(v) => reachReviewLabel[v]} onChange={setOne('review')} />
              <FilterSelect label="배포 상태" values={filter.deployment} options={reachDeploymentOrder} optionLabel={(v) => reachDeploymentLabel[v]} onChange={setOne('deployment')} />
              <FilterSelect label="실제 실행 기록" values={filter.l3 ?? []} options={reachL3Order} optionLabel={(v) => reachL3Label[v]} onChange={setOne('l3')} />
</div></details>
              <input
                className="input reach-cve-input"
                type="search"
                placeholder="CVE 검색 (예: 89407)"
                aria-label="CVE 검색"
                value={cveInput}
                onChange={(event) => setCveInput(event.target.value)}
              />
            </div>
            <button type="button" className="btn outline small" onClick={resetFilters} disabled={!filtered}>
              필터 초기화
            </button>
          </div>

          {findings.isError && (
            <PageState embedded compact kind="error" title="탐지 결과를 불러오지 못했어요"
              description="조회 실패는 탐지 결과 0건을 의미하지 않습니다."
              action={<button type="button" className="btn outline" onClick={() => void findings.refetch()}>다시 시도</button>} />
          )}

          {findings.isPending && <PageState embedded compact kind="loading" title="이미지 탐지 결과를 불러오는 중이에요" description="선택한 범위와 필터에 맞는 결과를 확인하고 있습니다." />}

          {findings.isSuccess && items.length === 0 && (
            filtered ? (
              <PageState embedded compact kind="empty" title="조건에 맞는 취약점이 없어요" description="필터를 바꾸거나 초기화해 보세요." />
            ) : (
              <PageState embedded compact kind="empty" title="이 자산에서 찾은 취약점이 없어요" description="점검 결과가 들어오면 여기에 표시돼요." />
            )
          )}

          {items.length > 0 && (
            <p className="caption reach-sort-note">
              운영에서 실행 중인 이미지의 취약점부터 보여 줘요(실행 중 → 확인 못 함 → 실행 안 함). 같은 배포 상태 안에서는
              호출 가능 → 판단 정보 부족 → 취약 조건 미충족 → 분석 대상 아님, 그다음 위험도·CVE 순입니다.
            </p>
          )}

          {items.length > 0 && (
            <ReachFindingTable items={items} onSelect={(id) => navigate(`/vulnerabilities/findings/${id}`, { state: { from: `/vulnerabilities/findings?${searchParams}` } })} />
          )}

          {items.length > 0 && (
            <div className="table-foot reach-table-foot">
              <span>{total !== undefined ? `${total}건 중 ${items.length}건 표시` : `${items.length}건 표시`}</span>
              {findings.hasNextPage && (
                <button
                  type="button"
                  className="btn outline small"
                  onClick={() => void findings.fetchNextPage()}
                  disabled={findings.isFetchingNextPage}
                >
                  {findings.isFetchingNextPage ? '불러오는 중…' : '더 보기'}
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* 상세 패널은 열고 닫을 때 방문 기록을 남기지 않는다 (뒤로 가기가 패널을 다시 열지 않게) */}

    </>
  )
}
