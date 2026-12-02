import { Fragment, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/Badge'
import { Icon } from '@/components/Icon'
import { adviseFinding, deleteReport, fetchReport, fetchReportOptions, reportPrintUrl } from './api'
import {
  SECTIONS, SEVERITIES, adviceReason, dueText, formatDay, formatTime, partLabel, severityLabel, severityTone,
  snapshotBadge, snapshotNote,
} from './labels'
import type { ReportAdvice, ReportContent, ReportDetail, ReportFinding, ReportRiskSignals } from './types'
import './report.css'

/** 리포트 보기. 스냅샷 요약과 네 개의 상세 절을 제공한다. */
export function ReportViewPage() {
  const reportId = Number(useParams().reportId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const report = useQuery({
    queryKey: ['reports', reportId],
    queryFn: () => fetchReport(reportId),
    enabled: Number.isInteger(reportId) && reportId > 0,
  })
  const remove = useMutation({
    mutationFn: () => deleteReport(reportId),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['reports'] }); navigate('/reports') },
  })
  if (report.isPending) return <div className="skeleton" />
  if (report.isError || !report.data) {
    return (
      <div className="stack">
        <p className="notice error" role="alert">리포트를 불러오지 못했어요. 로그인 상태와 네트워크 연결을 확인해 주세요. 리포트가 삭제되었거나 접근 권한이 없을 수도 있어요.</p>
        <Link className="btn outline" to="/reports">목록으로</Link>
      </div>
    )
  }
  const c = report.data.content
  const ai = { reportId, detail: report.data }
  const confirmDelete = () => {
    if (window.confirm(`‘${c.name}’을 삭제할까요?\n목록과 보기에서 사라지고, 삭제 기록만 남아요.`)) remove.mutate()
  }
  return (
    <>
      <section className="page-head">
        <div>
          <h1>{c.name}</h1>
          <p className="subtitle">{c.overview.headline}</p>
          <div className="row report-head-badges">
            <Badge label={partLabel[c.part]} tone="primary" />
            <Badge label={snapshotBadge(report.data.live, c.createdAt)} />
            <span className="caption">RPT-{reportId} · 보고 기간 {c.periodFrom} ~ {c.periodTo} · {c.createdBy} 생성</span>
          </div>
        </div>
        <div className="row">
          <Link className="btn outline" to="/reports">목록</Link>
          <button className="btn outline report-delete" onClick={confirmDelete} disabled={remove.isPending}>삭제</button>
          <a className="btn primary" href={reportPrintUrl(reportId)} target="_blank" rel="noreferrer">
            <Icon name="download" />인쇄·PDF
          </a>
        </div>
      </section>
      {remove.isError && <p className="notice error" role="alert">리포트를 삭제하지 못했어요.</p>}
      <p className="caption report-snapshot-note">{snapshotNote(report.data.live)} 데이터 기준 시각: {c.overview.dataAsOf ? formatTime(c.overview.dataAsOf) : '제공되지 않음'}</p>
      {!c.overview.connected && (
        <p className="notice" role="status">
          이 파트는 아직 리포트 데이터를 연결하지 않았어요. 아래 빈칸은 0건이 아니라 비어 있는 거예요. 현황은 {partLabel[c.part]} 화면에서 확인하세요.
        </p>
      )}
      {c.overview.stale && c.overview.dataAsOf && (
        <p className="notice" role="status">데이터 기준 시각이 24시간보다 오래됐어요 ({formatTime(c.overview.dataAsOf)}).</p>
      )}

      <ReadableSummary content={c} />

      <div className="report-layout">
        <nav className="report-toc card" aria-label="리포트 목차">
          {SECTIONS.map((s, i) => (
            <a key={s.id} href={`#report-${s.id}`}><span className="report-toc-num">{i + 1}</span>{s.title}</a>
          ))}
        </nav>
        <div className="stack report-body">
          <FindingAdviceScope {...ai}>
            {(advice) => (
              <>
                <Priorities content={c} advice={advice} />
                <Vulnerabilities content={c} advice={advice} />
              </>
            )}
          </FindingAdviceScope>
          <Remediation content={c} />
          <Appendix content={c} />
        </div>
      </div>
    </>
  )
}

/** API가 제공한 근거만 사용해 결론과 다음 조치를 먼저 보여준다. */
export function ReadableSummary({ content }: { content: ReportContent }) {
  const { overview, remediation, appendix } = content
  const actions = [...remediation.actions].sort((a, b) => a.rank - b.rank).slice(0, 3)
  // 같은 근거가 여러 경로에 반복될 수 있으므로 요약에서는 한 번만 표시한다.
  const evidenceKeys = new Set<string>()
  const evidence = content.priorities.map(({ finding }) => finding).filter((finding) => {
    const text = finding.evidence?.trim()
    if (!text || evidenceKeys.has(text)) return false
    evidenceKeys.add(text)
    return true
  }).slice(0, 3)
  const verdict = overview.connected ? content.riskSignals?.verdict ?? null : null
  const actionList = (
    <>
      <div className="report-readable-heading"><h3>먼저 할 일</h3><a href="#report-remediation">전체 조치 보기</a></div>
      {actions.length ? (
        <ol className="report-readable-actions">
          {actions.map((action) => (
            <li key={`${action.rank}-${action.title}`}>
              <span className="report-readable-rank">{action.rank}</span>
              <div><h4>{action.title}</h4><p>{action.how}</p>
                {action.impact && <p className="report-readable-impact"><b>{action.findingIds.length ? '리포트가 제시한 영향:' : '대상:'}</b> {action.impact}</p>}
                <p className="report-readable-meta">
                  {action.findingIds.length > 0 && `관련 항목 ${action.findingIds.length}건 · `}적용 후 다시 확인하세요.
                  {action.link?.startsWith('/') && <> · <a href={action.link}>바로 가기</a></>}
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="notice">리포트에 제시된 공통 조치가 없습니다. 아래 상세 내용을 확인하세요.</p>}
    </>
  )
  return (
    <section className={verdict ? `report-readable verdict-${verdictLevel(verdict.level)}` : 'report-readable'} aria-labelledby="report-readable-title">
      <div className="report-readable-head">
        <div>
          <span className="report-readable-label">{verdict ? '결론' : '먼저 읽는 요약'}</span>
          <h2 id="report-readable-title">{!overview.connected ? '아직 판단할 데이터가 없어요' : verdict ? verdict.title : '지금 확인할 내용'}</h2>
          {verdict?.detail && <p className="report-readable-verdict-detail">{verdict.detail}</p>}
          <p className={verdict ? 'report-readable-subline' : undefined}>{overview.connected ? overview.headline : '리포트 데이터가 연결되지 않았습니다. 발견 건수를 0건으로 해석하지 마세요.'}</p>
        </div>
        {overview.connected && overview.keyMetric && (
          <div className={verdict ? 'report-readable-metric muted' : 'report-readable-metric'}><span>{overview.keyMetric.label}</span><strong>{overview.keyMetric.value}</strong></div>
        )}
      </div>
      {verdict && actionList}
      {overview.connected && <RiskSignals signals={content.riskSignals} />}
      {overview.connected && content.part === 'IAC' && (
        <div className="report-readable-note"><p>경로는 설정을 바탕으로 분석한 위험입니다. 외부 요청이 서버에 닿는 것만으로 자격 증명을 얻는다는 뜻은 아니며, 서버의 취약점 등이 별도로 악용돼야 할 수 있습니다. 실제 침해나 유출 여부는 이 경로만으로 알 수 없습니다.</p><p>예를 들어 AWS의 <b>임시 자격 증명</b>은 일정 시간 작업을 허용하는 정보이고, <b>역할</b>은 가능한 작업의 범위를 정합니다. EC2의 <b>IMDS</b>는 인스턴스가 설정 정보와 자격 증명 등을 얻는 서비스입니다.</p></div>
      )}
      {overview.connected && content.part === 'VULNERABILITY' && (
        <p className="report-readable-note">심각도는 문제가 얼마나 심각한지, 도달 가능성은 서비스의 실행 경로에서 그 부분에 닿을 수 있는지를 뜻합니다. ‘판정 전’은 아직 판단하지 않은 상태이고, ‘확인 못 함’은 추가 확인이 필요한 상태입니다. 이 값들은 단순히 더할 수 없습니다.</p>
      )}
      {overview.connected && content.part === 'SECRET' && (
        <p className="report-readable-note">노출 의심은 실제 유출이 확인됐다는 뜻이 아닙니다. 미평가 항목은 안전하다고 판단하지 말고 추가 근거를 확인하세요. 이 리포트에서 개별 대상이나 판정 이유가 제공되지 않으면 권한이 있는 담당자가 시크릿 화면에서 확인해야 합니다.</p>
      )}
      {overview.connected && !overview.dataAsOf && (
        <p className="report-readable-note">데이터 기준 시각이 제공되지 않아 검사 완료 여부를 확인할 수 없습니다. 표시된 0건은 리포트 집계이며 전체가 안전하다는 뜻은 아닙니다.</p>
      )}
      {overview.connected && overview.note && <p className="report-readable-note"><b>확인할 한계:</b> {overview.note}</p>}
      {overview.connected && (
        <>
          <div className="report-readable-heading"><h3>리포트에 잡힌 위험도</h3><a href="#report-vulnerabilities">전체 집계 보기</a></div>
          <p className="report-readable-unit">집계 범위: {content.vulnerabilities.unit || '리포트의 점검 범위'}</p>
          <div className="report-readable-counts">
            {SEVERITIES.map((severity) => (
              <div key={severity}><span>{severityLabel[severity]}</span><strong>{content.vulnerabilities.severityCounts[severity] ?? '—'}</strong><small>{content.vulnerabilities.severityCounts[severity] == null ? '값이 제공되지 않았어요' : '리포트 집계'}</small></div>
            ))}
          </div>
          {/* 결론이 이미 이유를 말할 때는 빈 근거 안내를 반복하지 않는다 */}
          {(evidence.length > 0 || !verdict) && (
            <>
              <div className="report-readable-heading"><h3>왜 확인해야 하나요?</h3><a href="#report-priorities">우선순위 상세 보기</a></div>
              {evidence.length ? (
                <div className="report-readable-evidence">
                  {evidence.map((finding) => (
                    <article key={finding.id}>
                      <div className="report-readable-evidence-title"><SeverityBadge severity={finding.severity} /><strong>{finding.title}</strong></div>
                      <p><b>리포트가 제공한 정보:</b> {finding.evidence}</p>
                      {finding.asset && <p><b>영향 대상:</b> {finding.asset}</p>}
                      {finding.location && <p><b>위치:</b> {finding.location}</p>}
                    </article>
                  ))}
                </div>
              ) : <p className="report-readable-note">요약에 표시할 개별 근거가 없습니다. 아래 상세 목록과 점검 범위를 확인하세요.</p>}
            </>
          )}
          {!verdict && actionList}
          <p className="report-readable-note"><b>완료 확인:</b> 담당자가 변경 영향과 호환성을 먼저 검토하고, 적용 후 다시 점검해 결과를 확인하세요.</p>
          {appendix.scope.length > 0 && (
            <details className="report-readable-scope"><summary>판단에 사용한 점검 범위 보기</summary>
              <dl>{appendix.scope.map((item, i) => <div key={`${item.label}-${i}`}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
            </details>
          )}
        </>
      )}
    </section>
  )
}

const VERDICT_LEVELS = ['danger', 'warning', 'caution', 'ok']
function verdictLevel(level: string | null | undefined) {
  const value = (level ?? '').toLowerCase()
  return VERDICT_LEVELS.includes(value) ? value : 'caution'
}

const SIGNAL_GROUPS: Record<string, string> = { KEY_RISK: '키가 위험한가', COVERAGE: '검사 결과를 믿을 수 있나' }

/** 위험 신호를 묶음별로 보여 준다. 있음만 자세히, 없음은 한 줄로. 신호가 없는 파트나 예전 리포트면 그리지 않는다 */
export function RiskSignals({ signals }: { signals?: ReportRiskSignals | null }) {
  if (!signals || (signals.items.length === 0 && signals.attention.length === 0)) return null
  // 묶음을 모르는 이전 형식은 한 묶음으로 보여 준다
  const groups = new Map<string, ReportRiskSignals['items']>()
  for (const s of signals.items) {
    const key = s.group ?? ''
    groups.set(key, [...(groups.get(key) ?? []), s])
  }
  return (
    <div className="report-signals">
      {[...groups.entries()].map(([group, items]) => {
        const found = items.filter((s) => s.found)
        const none = items.filter((s) => !s.found).map((s) => s.label)
        return (
          <div key={group || 'all'} className="report-signals-group">
            <div className="report-readable-heading">
              <h3>{SIGNAL_GROUPS[group] ?? '위험 신호'}</h3>
              <span className={found.length ? 'report-signals-count found' : 'report-signals-count'}>{found.length ? `${found.length}개 신호` : '신호 없음'}</span>
            </div>
            {found.length > 0 && (
              <ul className="report-signals-list">
                {found.map((s) => (
                  <li key={s.label} className="found">
                    <div className="report-signals-row">
                      <strong>{s.label}</strong>
                      <span className="report-signals-result">{s.count}{s.unit}{s.origins && <small> · {s.origins}</small>}</span>
                    </div>
                    <p>{s.meaning}</p>
                  </li>
                ))}
              </ul>
            )}
            {none.length > 0 && <p className="report-signals-none">없음: {none.join(' · ')}</p>}
          </div>
        )
      })}
      {signals.attention.length > 0 && (
        <>
          <div className="report-readable-heading"><h3>먼저 볼 키</h3><span className="report-signals-count">이름·위치는 싣지 않았어요</span></div>
          <ol className="report-signals-attention">
            {signals.attention.map((a) => (
              <li key={a.rank}><strong>{a.label}</strong><span>{a.reasons.join(' · ')}</span></li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}

/** 데이터 연결 전 리포트의 빈칸은 '없음'이 아니라 '비어 있음'으로 쓴다 */
function emptyText(content: ReportContent, whenConnected: string) {
  return content.overview.connected ? whenConnected : '데이터 연결 전이라 비어 있어요.'
}

function SeverityBadge({ severity }: { severity: ReportFinding['severity'] }) {
  return <Badge label={severityLabel[severity]} tone={severityTone[severity]} />
}

function SectionHead({ index, sub }: { index: number; sub?: string | null }) {
  const section = SECTIONS[index]
  return (
    <div className="card-head">
      <h2 id={`report-${section.id}-title`}><span className="report-section-num">{index + 1}</span>{section.title}</h2>
      {sub && <span className="caption">{sub}</span>}
    </div>
  )
}

type FindingAdvice = ReturnType<typeof useFindingAdvice>

/** 건별 AI 대응 방법 상태. 우선순위 카드와 취약점 표가 같은 저장 결과를 함께 쓴다 */
function useFindingAdvice({ reportId, detail }: { reportId: number; detail: ReportDetail }) {
  const options = useQuery({ queryKey: ['reports', 'options'], queryFn: fetchReportOptions })
  const aiEnabled = options.data?.aiEnabled === true
  const queryClient = useQueryClient()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [failed, setFailed] = useState<Record<string, ReportAdvice>>({})
  const advise = useMutation({
    mutationFn: (findingId: string) => adviseFinding(reportId, findingId),
    onSuccess: (advice, findingId) => {
      if (advice.status === 'GENERATED') {
        queryClient.setQueryData<ReportDetail>(['reports', reportId], (current) => current
          && { ...current, findingAdvice: { ...current.findingAdvice, [findingId]: advice } })
      } else setFailed((current) => ({ ...current, [findingId]: advice }))
      setOpen((current) => ({ ...current, [findingId]: true }))
    },
  })
  return {
    aiEnabled,
    saved: (id: string) => detail.findingAdvice[id],
    shown: (id: string) => (open[id] ? detail.findingAdvice[id] ?? failed[id] : undefined),
    busy: (id: string) => advise.isPending && advise.variables === id,
    anyBusy: advise.isPending,
    toggle: (id: string) => {
      if (detail.findingAdvice[id]) setOpen((current) => ({ ...current, [id]: !current[id] }))
      else if (aiEnabled && !advise.isPending && window.confirm('AI 추천을 만들면 파트와 위험도 등 보안 정보가 Anthropic에 전달됩니다. 서버의 마스킹이 적용되지 않았다면 자산·위치·근거 등도 전달될 수 있습니다. 계속할까요?')) advise.mutate(id)
    },
  }
}

function FindingAdviceScope({ reportId, detail, children }: {
  reportId: number
  detail: ReportDetail
  children: (advice: FindingAdvice) => React.ReactNode
}) {
  return <>{children(useFindingAdvice({ reportId, detail }))}</>
}

/** 'AI 대응 생성'(아직 없음) · 'AI 대응 보기'(이미 만들어 저장됨) · '접기' */
function AdviceButton({ id, advice }: { id: string; advice: FindingAdvice }) {
  const saved = advice.saved(id)
  const open = !!advice.shown(id)
  const blocked = !saved && (!advice.aiEnabled || advice.anyBusy)
  return (
    <button className={`btn ${saved ? 'outline' : 'soft'} report-ai-btn`} onClick={() => advice.toggle(id)}
      disabled={advice.busy(id) || blocked} aria-expanded={open}
      title={saved ? '이미 만든 대응 방법을 봅니다' : !advice.aiEnabled ? 'AI 추천이 꺼져 있어요' : '이 항목의 AI 대응 방법을 만듭니다'}>
      {advice.busy(id) ? '생성 중…' : open ? '접기' : saved ? 'AI 대응 보기' : 'AI 대응 생성'}
    </button>
  )
}

function AdviceResult({ id, advice }: { id: string; advice: FindingAdvice }) {
  const shown = advice.shown(id)
  if (!shown) return null
  return shown.status === 'GENERATED' ? <AdviceBody advice={shown} />
    : <p className="notice">{adviceReason(shown)}. 잠시 뒤 다시 눌러 보세요.</p>
}

export function Vulnerabilities({ content, advice }: { content: ReportContent; advice: FindingAdvice }) {
  const v = content.vulnerabilities
  const missingDue = v.findings.filter((finding) => !finding.dueAt).length
  return (
    <section className="card" id="report-vulnerabilities" aria-labelledby="report-vulnerabilities-title">
      <SectionHead index={1} sub={v.unit} />
      <div className="report-strip">
        {SEVERITIES.map((s) => (
          <div key={s} className={`report-strip-cell ${severityTone[s]}`.trim()}>
            <span className="caption">{severityLabel[s]}</span>
            <strong>{content.overview.connected ? v.severityCounts[s] ?? '—' : '—'}</strong>
          </div>
        ))}
      </div>
      {content.overview.connected && <p className="caption report-footnote">
        {v.findings.length > 0 && missingDue === v.findings.length ? (
          <>기한 정보가 없어 기한 초과 여부를 집계할 수 없습니다. 미지정 {missingDue}건</>
        ) : (
          <>기한 초과 <strong className={v.overdue ? 'report-danger' : ''}>{v.overdue}</strong>건 · 7일 안 {v.dueSoon}건 ·
          기본 기한으로 계산 {v.byDefault}건 (Critical 15일 · High 30일 · Medium 90일 · Low 180일)
          {missingDue > 0 && <> · 기한 미지정 {missingDue}건은 초과 여부를 알 수 없습니다.</>}</>
        )}
      </p>}
      {v.findings.length === 0 ? <p className="notice">{emptyText(content, '상세 항목이 제공되지 않았어요. 위 집계와 점검 범위를 함께 확인하세요.')}</p> : (
        <div className="table-scroll report-table" tabIndex={0} role="region" aria-label="발견된 취약점 표">
          <table>
            <thead>
              <tr>
                <th scope="col">위험도</th>
                <th scope="col">취약점</th>
                <th scope="col">위치</th>
                <th scope="col">발견일</th>
                <th scope="col">기한</th>
                <th scope="col">AI 대응 방법</th>
              </tr>
            </thead>
            <tbody>
              {v.findings.map((f) => (
                <Fragment key={f.id}>
                  <tr id={`finding-${f.id}`}>
                    <td><SeverityBadge severity={f.severity} /></td>
                    <td><strong>{f.title}</strong><div className="caption">{f.id} · {f.evidence}</div></td>
                    <td>{f.location}</td>
                    <td>{formatDay(f.foundAt)}</td>
                    <td>{dueText(f)}</td>
                    <td><AdviceButton id={f.id} advice={advice} /></td>
                  </tr>
                  {advice.shown(f.id) && (
                    <tr className="report-advice-row">
                      <td colSpan={6}><AdviceResult id={f.id} advice={advice} /></td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** AI 대응 방법: 요약 불릿 → 순위가 붙은 추천(제목 · 이유 한 줄, 단계) */
function AdviceBody({ advice }: { advice: ReportAdvice }) {
  return (
    <div className="report-advice">
      <ul className="report-points">{advice.points.map((p) => <li key={p}>{p}</li>)}</ul>
      {advice.items.map((item, i) => (
        <div key={item.title} className="report-advice-item">
          <p>
            <span className="report-rank-label">{i + 1}순위</span>
            <strong>{item.title}</strong> <span className="caption">· {item.why}</span>
          </p>
          <ol className="report-criteria">{item.steps.map((step) => <li key={step}>{step}</li>)}</ol>
        </div>
      ))}
      <p className="caption">{advice.model} · {formatTime(advice.generatedAt)} · AI 추천은 참고용이에요. 적용 전에 담당자가 확인하세요.</p>
    </div>
  )
}

export function Remediation({ content }: { content: ReportContent }) {
  const { actions, advice } = content.remediation
  return (
    <section className="card" id="report-remediation" aria-labelledby="report-remediation-title">
      <SectionHead index={2} sub="공통 조치는 관련 항목 수 순서 · 예상 영향은 적용 후 확인" />
      {actions.length === 0 ? <p className="notice">{emptyText(content, '공통 조치가 없어요.')}</p> : (
        <div className="report-cards">
          {actions.map((a) => (
            <article key={a.title} className="report-finding">
              <div className="row">
                <span className="report-rank">{a.rank}</span>
                <strong>{a.title}</strong>
                {a.link && <Link className="report-finding-link" to={a.link}>파트 화면에서 보기</Link>}
              </div>
              <p className="report-text">{a.how}</p>
              <div className="report-covers">
                {/* 위험 신호에서 나온 조치는 관련 항목이 없으므로 "관련 항목 0건" 대신 대상만 적는다 */}
                {a.findingIds.length > 0
                  ? <span className="caption">관련 항목 <strong>{a.findingIds.length}건</strong>{a.impact ? ` · 리포트가 제시한 영향: ${a.impact}` : ''}</span>
                  : a.impact && <span className="caption">대상: {a.impact}</span>}
                <div className="report-part-chips">
                  {a.findingIds.slice(0, 12).map((id) => <a key={id} className="badge" href={`#finding-${id}`}>{id}</a>)}
                  {a.findingIds.length > 12 && <span className="caption">외 {a.findingIds.length - 12}건</span>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <h3 className="report-h3">AI 전체 조치 계획</h3>
      <p className="caption">공통 조치는 관련 항목 수를 기준으로 정렬하고, AI 제안은 다른 기준을 사용할 수 있어 순서가 다를 수 있습니다.</p>
      {advice.request && <p className="caption">요청 내용: {advice.request}</p>}
      {advice.status !== 'GENERATED' ? (
        <p className="notice">{adviceReason(advice)}. 위 공통 조치를 참고하세요.</p>
      ) : (
        <div className="report-finding"><AdviceBody advice={advice} /></div>
      )}
    </section>
  )
}

/** 순위 순서를 바꾸지 않고 연속된 동일 조치만 묶는다. */
export function groupPriorities(priorities: ReportContent['priorities']) {
  const groups: Array<{ action: string | null; items: ReportContent['priorities'] }> = []
  priorities.forEach((item) => {
    const action = item.finding.action?.trim() || null
    const last = groups.at(-1)
    if (action && last?.action === action) last.items.push(item)
    else groups.push({ action, items: [item] })
  })
  return groups
}

export function Priorities({ content, advice }: { content: ReportContent; advice: FindingAdvice }) {
  const groups = groupPriorities(content.priorities)
  const renderItem = ({ rank, finding: f, overdue }: ReportContent['priorities'][number]) => (
    <li key={f.id} className="report-finding">
      <div className="row">
        <span className="report-rank">{rank}</span>
        <SeverityBadge severity={f.severity} />
        <strong>{f.title}</strong>
        {overdue && <Badge label="기한 초과" tone="critical" />}
        <span className="caption">{f.id}</span>
        <span className="report-row-end"><AdviceButton id={f.id} advice={advice} /></span>
      </div>
      <dl className="report-facts">
        {([['대상 자산', f.asset], ['위치', f.location], ['근거', f.evidence], ['대응', f.response],
          ['발견일', formatDay(f.foundAt)], ['기한', dueText(f)], ['담당', f.assignee], ['조치', f.action]] as const)
          .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
      </dl>
      {advice.shown(f.id) && <div className="report-advice-box"><AdviceResult id={f.id} advice={advice} /></div>}
    </li>
  )
  return (
    <section className="card" id="report-priorities" aria-labelledby="report-priorities-title">
      <SectionHead index={0} sub="기한 초과 → 위험도 → 오래된 순, 급한 것부터 5건" />
      {content.priorities.length === 0 ? <p className="notice">{emptyText(content, '우선순위 목록이 제공되지 않았어요. 발견 항목과 미평가 상태도 확인하세요.')}</p> : (
        <div className="report-priority-groups">
          {groups.map((group) => group.items.length > 1 ? (
            <details key={group.items[0].finding.id} className="report-priority-group">
              <summary><strong>{group.action}</strong><span>우선순위 항목 {group.items.length}건에 같은 조치가 제시됐어요. 개별 항목과 근거 보기</span></summary>
              <ol className="report-priorities">{group.items.map(renderItem)}</ol>
            </details>
          ) : <ol key={group.items[0].finding.id} className="report-priorities">{group.items.map(renderItem)}</ol>)}
        </div>
      )}
    </section>
  )
}

function Appendix({ content }: { content: ReportContent }) {
  const { scope, criteria, links } = content.appendix
  const o = content.overview
  return (
    <section className="card" id="report-appendix" aria-labelledby="report-appendix-title">
      <SectionHead index={3} sub="점검 범위 · 판단 기준 · 참고 링크" />
      <h3 className="report-h3">점검 범위</h3>
      <dl className="report-facts">
        {scope.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
        <div><dt>데이터 기준 시각</dt><dd>{formatTime(o.dataAsOf)}</dd></div>
        {o.newInPeriod !== null && <div><dt>보고 기간 신규</dt><dd>{o.newInPeriod}건</dd></div>}
        {o.resolvedInPeriod !== null && <div><dt>보고 기간 해결</dt><dd>{o.resolvedInPeriod}건</dd></div>}
      </dl>
      <h3 className="report-h3">판단 기준</h3>
      <ol className="report-criteria">{criteria.map((line) => <li key={line}>{line}</li>)}</ol>
      <h3 className="report-h3">참고 링크</h3>
      <ul className="report-criteria">
        {links.map((link) => (
          <li key={link.url}>
            {link.url.startsWith('/') ? <Link to={link.url}>{link.label}</Link>
              : <a href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>}
          </li>
        ))}
      </ul>
      {o.note && <p className="notice">{o.note}</p>}
      <p className="caption report-footnote">
        이 리포트는 생성 시각의 스냅샷이에요. 미평가는 위험이 낮다는 뜻이 아니라 근거가 모자라 등급을 정하지 못했다는 뜻이에요.
        공유하기 전에 민감 정보가 포함되어 있는지 확인하세요.
      </p>
    </section>
  )
}
