import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { fetchRuntimeReport } from '@/api/runtime'
import type { RuntimeReport, RuntimeReportOutput } from '@/api/types'
import { Badge } from '@/components/Badge'
import { Icon } from '@/components/Icon'
import { PageHeader } from '@/components/PageHeader'

const dateTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function formatTime(value: string | null): string {
  return value ? dateTime.format(new Date(value)) : '기록 없음'
}

function statusLabel(report: RuntimeReport): string {
  return {
    QUEUED: '생성 대기',
    RUNNING: 'Claude 분석 중',
    SUCCEEDED: '초안 생성 완료',
    FAILED: '생성 실패',
  }[report.status]
}

function EvidenceRefs({ ids }: { ids: string[] }) {
  return <span className="runtime-report-refs">{ids.map((id) => <code key={id}>{id}</code>)}</span>
}

function ReportBody({ output }: { output: RuntimeReportOutput }) {
  return (
    <div className="runtime-report-body">
      <section><h2>핵심 요약</h2><p className="runtime-report-summary">{output.executiveSummary}</p></section>
      <section><h2>탐지 개요</h2><p>{output.findingSummary}</p></section>
      <section>
        <h2>이벤트 타임라인</h2>
        <ol className="runtime-report-timeline">
          {output.timeline.map((item, index) => (
            <li key={`${item.occurredAt}-${index}`}>
              <time>{formatTime(item.occurredAt)}</time>
              <p>{item.description}</p>
              <EvidenceRefs ids={item.evidenceIds} />
            </li>
          ))}
        </ol>
      </section>
      <section><h2>관찰된 사실</h2><ul>{output.observations.map((item, index) => <li key={index}>{item.description} <EvidenceRefs ids={item.evidenceIds} /></li>)}</ul></section>
      <section><h2>가능한 시나리오</h2>{output.hypotheses.length ? <ul>{output.hypotheses.map((item, index) => <li key={index}><strong>{item.title}</strong> · 신뢰도 {item.confidence}<p>{item.description}</p><EvidenceRefs ids={item.evidenceIds} />{item.limitations.length > 0 && <p className="caption">판단 한계: {item.limitations.join(' · ')}</p>}</li>)}</ul> : <p className="caption">현재 근거만으로 제시할 시나리오가 없습니다.</p>}</section>
      <section><h2>추가 확인 항목</h2><ul>{output.recommendedChecks.map((item, index) => <li key={index}>{item}</li>)}</ul></section>
      <section><h2>제한 사항</h2><ul>{output.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></section>
    </div>
  )
}

export function RuntimeReportPage() {
  const navigate = useNavigate()
  const rawReportId = useParams().reportId
  const reportId = Number(rawReportId)
  const validReportId = Number.isSafeInteger(reportId) && reportId > 0
  const report = useQuery({
    queryKey: ['runtime', 'report', reportId],
    queryFn: () => fetchRuntimeReport(reportId),
    enabled: validReportId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      return status === 'QUEUED' || status === 'RUNNING' ? 2_000 : false
    },
  })

  const download = () => {
    if (!report.data?.renderedMarkdown) return
    const file = new Blob([report.data.editedMarkdown ?? report.data.renderedMarkdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${report.data.sourceSnapshot.finding.displayId}-runtime-report.md`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <PageHeader
        title="런타임 조사 보고서"
        description="수집된 이벤트 근거와 Claude 분석을 함께 확인하세요."
        actions={<>
          <button className="btn outline" onClick={() => navigate('/runtime')}>런타임으로</button>
          <button className="btn primary" disabled={!report.data?.renderedMarkdown} onClick={download}><Icon name="download" />Markdown 다운로드</button>
        </>}
      />
      {!validReportId ? (
        <p className="notice error">올바르지 않은 조사 보고서 번호예요.</p>
      ) : report.isPending ? (
        <div className="card runtime-report-state"><div className="skeleton" /><div className="skeleton" /></div>
      ) : report.isError || !report.data ? (
        <p className="notice error">조사 보고서를 불러오지 못했어요.</p>
      ) : (
        <div className="runtime-report-layout">
          <main className="card runtime-report-document">
            <div className="runtime-report-meta">
              <div>
                <span className="caption">{report.data.sourceSnapshot.finding.displayId} · {report.data.sourceSnapshot.finding.rule.key}</span>
                <h1>{report.data.sourceSnapshot.finding.rule.title}</h1>
              </div>
              <Badge label={statusLabel(report.data)} tone={report.data.status === 'SUCCEEDED' ? 'success' : report.data.status === 'FAILED' ? 'high' : 'primary'} />
            </div>
            {(report.data.status === 'QUEUED' || report.data.status === 'RUNNING') && <div className="runtime-report-generating"><span className="spinner" />수집된 근거를 Claude가 정리하고 있습니다.</div>}
            {report.data.status === 'FAILED' && <p className="notice error">{report.data.errorMessage ?? '보고서를 생성하지 못했어요.'}</p>}
            {report.data.output && <ReportBody output={report.data.output} />}
          </main>
          <aside className="card runtime-report-evidence">
            <div className="card-head"><div><h2>증거 Snapshot</h2><p className="section-intro">보고서 생성 시점에 고정된 입력입니다.</p></div></div>
            <dl className="facts">
              <dt>Provider</dt><dd>{report.data.provider}</dd>
              <dt>Model</dt><dd>{report.data.modelId ?? '개발용 Generator'}</dd>
              <dt>요청 시각</dt><dd>{formatTime(report.data.requestedAt)}</dd>
              <dt>이벤트</dt><dd>{report.data.sourceSnapshot.totalEvidenceCount}건{report.data.sourceSnapshot.evidenceTruncated ? ' · 일부만 포함' : ''}</dd>
              <dt>Prompt</dt><dd>{report.data.promptVersion}</dd>
            </dl>
            <div className="runtime-evidence-list">
              {report.data.sourceSnapshot.evidence.map((item) => (
                <article key={item.evidenceId}>
                  <div className="row"><code>{item.evidenceId}</code><Badge label={item.source} tone="primary" /></div>
                  <strong>{item.process.executable ?? '실행 파일 미확인'}</strong>
                  <p>{item.target.operation} · {item.target.name ?? '대상 미확인'}</p>
                  {item.process.arguments.length > 0 && <code className="runtime-evidence-command">{item.process.arguments.join(' ')}</code>}
                  <time>{formatTime(item.occurredAt)}</time>
                </article>
              ))}
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
