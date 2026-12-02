import { useQuery } from '@tanstack/react-query'
import { Badge } from '@/components/Badge'
import { PageState } from '@/components/PageState'
import { fetchIacJobs } from './api'
import { formatDateTime, jobLabel, jobStatusBadge } from './labels'

/** 점검 주기와 상태 (S-01 H). 기다리는 작업이 있으면 5초마다 다시 읽는다 */
export function JobSection() {
  const jobs = useQuery({
    queryKey: ['iac', 'jobs'],
    queryFn: fetchIacJobs,
    refetchInterval: (query) => (query.state.data?.some((job) => job.pending > 0) ? 5000 : false),
  })

  return (
    <section className="card list-card" aria-labelledby="iac-jobs-title">
      <div className="card-head">
        <h2 id="iac-jobs-title">점검 주기와 상태</h2>
        <span className="caption">주기는 대시보드 호스트 타이머·CI 워크플로에서 바꿔요</span>
      </div>
      {jobs.isPending ? (
        <PageState embedded compact kind="loading" title="점검 작업 상태를 불러오는 중이에요" description="정기 작업과 최근 실행 결과를 확인하고 있습니다." />
      ) : jobs.isError ? (
        <PageState embedded compact kind="error" title="작업 상태를 불러오지 못했어요"
          description="조회 실패는 실행 중인 작업이 없다는 의미가 아닙니다."
          action={<button className="btn outline" type="button" onClick={() => void jobs.refetch()}>다시 시도</button>} />
      ) : jobs.data.length === 0 ? (
        <PageState embedded compact kind="empty" title="등록된 점검 작업이 없어요" description="점검 작업이 등록되면 주기와 최근 실행 상태를 표시합니다." />
      ) : (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="점검 작업 표. 좁은 화면에서는 가로로 스크롤하세요.">
          <table>
            <thead>
              <tr>
                <th scope="col">작업</th>
                <th scope="col">주기</th>
                <th scope="col">입력</th>
                <th scope="col">마지막 실행</th>
                <th scope="col">상태</th>
              </tr>
            </thead>
            <tbody>
              {jobs.data.map((job) => (
                <tr key={job.job}>
                  <td><strong>{jobLabel[job.job] ?? job.job}</strong></td>
                  <td>{job.schedule}</td>
                  <td className="muted">{job.input}</td>
                  <td className="muted">{formatDateTime(job.lastFinishedAt)}</td>
                  <td>
                    <div className="row">
                      <Badge {...jobStatusBadge(job)} />
                      {job.lastStatus === 'FAILED' && job.lastErrorCode && <code className="iac-address">{job.lastErrorCode}</code>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
