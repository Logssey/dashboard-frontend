import { Fragment } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge'
import { Icon } from '@/components/Icon'
import { MetricCard } from '@/components/MetricCard'
import { PageHeader } from '@/components/PageHeader'
import { PageScopeBar } from '@/components/PageScopeBar'
import { PageState } from '@/components/PageState'
import { fetchIacPaths, fetchIacPullRequests, fetchIacSummary, triggerIacJob } from './api'
import { GateSection } from './GateSection'
import { JobSection } from './JobSection'
import { RemediationSection } from './RemediationSection'
import { StateSection } from './StateSection'
import {
  IAC_POLICY_URL, formatDateTime, hopLabel, pullRequestBadge, pullRequestChanges, ruleTitle, severityLabel, severityTone, shortSha, tierLabel,
} from './labels'
import type { IacPath, IacPullRequestSummary, IacSeverity } from './types'
import './iac.css'

const severities: IacSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']

/** 아직 계산하지 않는 지표는 0 이 아니라 — 로 둔다 */
function metricValue(value: number | null | undefined) {
  return value === null || value === undefined ? '—' : value
}


/** IaC 보안 탭 (S-01, security-solution-docs iac-security dashboard-flow). 계산은 백엔드가 하고 화면은 보여주기만 한다 */
export const iacPages = [
  { path: '/iac', title: '현황', icon: 'cloud' }, { path: '/iac/prs', title: 'PR 점검', icon: 'code' },
  { path: '/iac/paths', title: '현재 공격 경로', icon: 'plug' }, { path: '/iac/changes', title: '변경 감시', icon: 'activity' },
  { path: '/iac/actions', title: '조치 관리', icon: 'task' },
  { path: '/iac/checks', title: '점검 이력', icon: 'clock' },
] as const
export function IacPage() {
  const location = useLocation(), navigate = useNavigate()
  const view = location.pathname.split('/')[2] || 'overview'
  const openDetail = (kind: string, id: number) => navigate(`/iac/${kind}/${id}`, { state: { from: location.pathname + location.search } })

  const summary = useQuery({ queryKey: ['iac', 'summary'], queryFn: fetchIacSummary })
  const paths = useInfiniteQuery({
    queryKey: ['iac', 'paths', 'OPEN'],
    queryFn: ({ pageParam }) => fetchIacPaths({ status: 'OPEN', cursor: pageParam }),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.nextCursor,
  })
  const openPaths = paths.data?.pages.flatMap((page) => page.items) ?? []

  const pullRequests = useQuery({ queryKey: ['iac', 'prs'], queryFn: fetchIacPullRequests })

  const queryClient = useQueryClient()
  // 수집(COLLECT_GRAPH)은 배포된 클러스터에서만 돌릴 수 있어, 지금 있는 그래프로 경로와 State 를 다시 계산한다
  const checkNow = useMutation({
    mutationFn: () => Promise.all([triggerIacJob('enrich-graph'), triggerIacJob('check-state')]),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['iac', 'jobs'] }),
  })

  return (
    <>
      <PageHeader
        title={view === 'overview' ? 'IaC 보안' : iacPages.find((page) => page.path === location.pathname)?.title ?? 'IaC 보안'}
        description="인프라 코드 변경이 만드는 공격 경로와 상태 파일의 접근 권한을 확인하세요."
        actions={<>
          <a className="btn outline" href={IAC_POLICY_URL} target="_blank" rel="noopener noreferrer">점검 기준</a>
          <Link className="btn outline" to="/reports?new=1&part=IAC">보고서 만들기</Link>
          <button className="btn primary" onClick={() => checkNow.mutate()} disabled={checkNow.isPending}>{checkNow.isPending ? '등록 중…' : '지금 점검'}</button>
        </>}
      />

      <PageScopeBar
        label="자동 점검"
        description="매일 03:00 수집 · PR마다 변경 경로 점검"
        meta={<>최근 전체 점검 {formatDateTime(summary.data?.lastFullCheckAt ?? null)} · 판단 기준 {formatDateTime(summary.data?.graphAsOf ?? null)}</>}
      />
      {checkNow.isSuccess && (
        <p className="notice page-notice" role="status">점검을 등록했어요. 점검 이력에서 진행 상태를 확인하세요.</p>
      )}
      {checkNow.isError && <p className="notice error page-notice" role="alert">점검을 등록하지 못했어요.</p>}
      {summary.data?.graphStale && (
        <p className="notice page-notice" role="status">
          자산 그래프가 24시간보다 오래됐어요. 아래 경로는 기준 시각의 상태예요.
        </p>
      )}
      {summary.isError && <p className="notice error page-notice" role="alert">IaC 현황을 불러오지 못했어요.</p>}

      <div className="stack">
        {/* B 지표 4개 */}
        {view === 'overview' && <section aria-label="IaC 지표">
          <div className="iac-metrics summary-metric-grid">
            <MetricCard className="iac-metric" tone="critical" to="/iac/paths" label="1등급까지 열린 경로"
              value={summary.isPending ? '—' : metricValue(summary.data?.metrics.tier1OpenPaths)} unit="개"
              description={`전체 열린 경로 ${metricValue(summary.data?.metrics.openPaths)}개`} />
            <MetricCard className="iac-metric" tone="warning" to="/iac/changes" label="코드 밖 설정 변경"
              value={metricValue(summary.data?.metrics.drifts)} unit="건" description="코드 밖에서 바뀐 리소스 (노이즈 제외)" />
            <MetricCard className="iac-metric" tone="critical" to="/iac/changes" label="상태 파일에 포함된 시크릿"
              value={metricValue(summary.data?.metrics.stateSecrets)} unit="건" description="tfstate에 평문으로 남은 값" />
            <MetricCard className="iac-metric" tone="primary" to="/iac/checks" label="Plan 전 점검 위반"
              value={metricValue(summary.data?.metrics.gateViolations)} unit="건" description="main 기준으로 확인된 규칙" />
          </div>
          {summary.data && (
            <div className="iac-severity-row" aria-label="열린 발견 건 위험도별 건수">
              {severities.map((severity) => (
                <Badge key={severity} label={`${severityLabel[severity]} ${summary.data.severityCounts[severity] ?? 0}`}
                  tone={severityTone[severity]} />
              ))}
            </div>
          )}
        </section>

        }
        {/* C 지금 열린 공격 경로 */}
        {view === 'paths' && <section className="card list-card" aria-labelledby="iac-paths-title">
          <div className="card-head">
            <h2 id="iac-paths-title" tabIndex={-1}>지금 열린 공격 경로</h2>
            <span className="caption">인터넷에서 등급이 매겨진 데이터까지 · 6단계 이내</span>
          </div>
          {paths.isPending ? (
            <PageState embedded compact kind="loading" title="공격 경로를 불러오는 중이에요" description="현재 열린 경로와 영향을 받는 자산을 확인하고 있습니다." />
          ) : paths.isError ? (
            <PageState embedded compact kind="error" title="열린 경로를 불러오지 못했어요"
              description="조회 실패는 열린 경로가 없다는 의미가 아닙니다."
              action={<button className="btn outline" type="button" onClick={() => void paths.refetch()}>다시 시도</button>} />
          ) : openPaths.length === 0 ? (
            <PageState embedded compact kind="empty" title="1등급 데이터까지 열린 경로 없음"
              description={`마지막 계산 ${formatDateTime(summary.data?.lastFullCheckAt ?? null)}`} />
          ) : (
            <PathTable items={openPaths} onSelect={(id) => openDetail('paths', id)} />
          )}
          {paths.hasNextPage && (
            <div className="table-foot">
              <button className="btn outline" onClick={() => paths.fetchNextPage()} disabled={paths.isFetchingNextPage}>
                더 보기 <Icon name="chevron" />
              </button>
            </div>
          )}
        </section>

        }
        {/* D PR 경로 미리보기 */}
        {(view === 'prs' || view === 'overview') && <section className="card list-card" aria-labelledby="iac-prs-title">
          <div className="card-head">
            <h2 id="iac-prs-title">PR 점검 결과</h2>
            <span className="caption">PR 마다 최신 커밋 기준 · 최근 50개</span>
          </div>
          {pullRequests.isPending ? (
            <PageState embedded compact kind="loading" title="PR 점검 결과를 불러오는 중이에요" description="최근 커밋의 변경 경로와 정책 판정을 확인하고 있습니다." />
          ) : pullRequests.isError ? (
            <PageState embedded compact kind="error" title="PR 점검 결과를 불러오지 못했어요"
              description="조회 실패는 점검한 PR이 없다는 의미가 아닙니다."
              action={<button className="btn outline" type="button" onClick={() => void pullRequests.refetch()}>다시 시도</button>} />
          ) : pullRequests.data.length === 0 ? (
            <PageState embedded compact kind="empty" title="점검한 PR이 없어요" description="인프라 저장소에 PR이 올라오면 여기에 판정이 표시돼요." />
          ) : (
            <PullRequestTable items={pullRequests.data} onSelect={(id) => openDetail('prs', id)} />
          )}
        </section>

        }
        {/* E plan 전 점검 */}
        {view === 'checks' && <GateSection />}

        {/* F 상태 파일과 설정 변경 */}
        {view === 'changes' && <StateSection />}

        {/* G 할 수 있는 조치 */}
        {view === 'paths' && <RemediationSection />}

        {/* H 점검 주기와 상태 */}
        {view === 'checks' && <JobSection />}
      </div>
    </>
  )
}

function PathTable({ items, onSelect }: { items: IacPath[]; onSelect: (pathId: number) => void }) {
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="열린 공격 경로 표. 좁은 화면에서는 가로로 스크롤하세요.">
      <table>
        <thead>
          <tr>
            <th scope="col">위험도</th>
            <th scope="col">경로</th>
            <th scope="col">대상</th>
            <th scope="col">마지막 확인</th>
            <th scope="col" aria-label="상세" />
          </tr>
        </thead>
        <tbody>
          {items.map((path) => (
            <tr key={path.pathId}>
              <td>
                <Badge label={severityLabel[path.severity]} tone={severityTone[path.severity]} />
              </td>
              <td>
                <div className="iac-hops">
                  {path.hops.map((hop, index) => {
                    const label = hopLabel(hop)
                    return (
                      <Fragment key={`${hop.id}-${index}`}>
                        {index > 0 && <span className="iac-hop-arrow" aria-hidden="true">→</span>}
                        <span className="iac-hop" title={hop.id}>
                          <b>{label.kind}</b>
                          {label.name && <span>{label.name}</span>}
                        </span>
                      </Fragment>
                    )
                  })}
                </div>
              </td>
              <td>
                <Badge label={tierLabel(path.tier)} tone={path.tier === 1 ? 'critical' : 'high'} />
                <span className="asset">{path.target.kind}</span>
              </td>
              <td className="muted">{formatDateTime(path.lastSeenAt)}</td>
              <td>
                <button className="btn outline iac-nowrap" onClick={() => onSelect(path.pathId)} aria-label={`경로 #${path.pathId} 수정할 지점 보기`}>
                  수정할 지점
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PullRequestTable({ items, onSelect }: { items: IacPullRequestSummary[]; onSelect: (number: number) => void }) {
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="PR 점검 결과 표. 좁은 화면에서는 가로로 스크롤하세요.">
      <table>
        <thead>
          <tr>
            <th scope="col">판정</th>
            <th scope="col">PR</th>
            <th scope="col">변화</th>
            <th scope="col">사유</th>
            <th scope="col">점검 시각</th>
            <th scope="col" aria-label="상세" />
          </tr>
        </thead>
        <tbody>
          {items.map((pr) => {
            const changes = pullRequestChanges(pr)
            return (
              <tr key={pr.number}>
                <td>
                  <div className="row">
                    <Badge {...pullRequestBadge(pr)} />
                    {pr.highestSeverity && <Badge label={severityLabel[pr.highestSeverity]} tone={severityTone[pr.highestSeverity]} />}
                  </div>
                </td>
                <td>
                  <strong>#{pr.number}</strong> <span className="caption"><code>{shortSha(pr.headSha)}</code></span>
                  {pr.title && <span className="iac-pr-title" title={pr.title}>{pr.title}</span>}
                </td>
                <td>{changes.length > 0 ? changes.join(' · ') : <span className="muted">변화 없음</span>}</td>
                <td>{pr.reason ? ruleTitle[pr.reason] ?? pr.reason : <span className="muted">—</span>}</td>
                <td className="muted">{formatDateTime(pr.checkedAt)}</td>
                <td>
                  <button className="btn outline iac-nowrap" onClick={() => onSelect(pr.number)} aria-label={`PR #${pr.number} 점검 결과 보기`}>
                    상세
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
