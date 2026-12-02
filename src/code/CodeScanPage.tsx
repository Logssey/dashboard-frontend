import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Badge } from '@/components/Badge'
import { EmptyState } from '@/components/EmptyState'
import { Icon } from '@/components/Icon'
import { PageHeader } from '@/components/PageHeader'
import { PageScopeBar } from '@/components/PageScopeBar'
import { PageState } from '@/components/PageState'
import { ScanCadence } from '@/components/ScanCadence'
import { formatTime } from '@/report/labels'
import { CODE_REPORT_URL, fetchCodeOverview } from './api'
import { SEVERITIES, commitUrl, location, repoName, ruleName, severityLabel, severityTone, sourceUrl, toolLabel } from './labels'
import type { CodeFinding, CodeScan, CodeSeverity } from './types'
import './code.css'

/** 코드 취약점(SAST). 서비스 레포 CI 가 올린 마지막 점검 결과를 보여 주기만 한다 (조치·상태 관리 없음) */
export function CodeScanPage() {
  const overview = useQuery({ queryKey: ['code', 'findings'], queryFn: fetchCodeOverview })
  const latestScan = overview.data?.scans.reduce<CodeScan | null>((latest, scan) => !latest || scan.scannedAt > latest.scannedAt ? scan : latest, null)

  return (
    <>
      <PageHeader
        title="코드 보안"
        description="서비스 코드를 정적 분석해 취약한 코드와 판단 근거를 확인하세요."
        actions={overview.data && overview.data.scans.length > 0 && (
          <a className="btn outline" href={CODE_REPORT_URL} target="_blank" rel="noreferrer"><Icon name="download" />보고서 보기</a>
        )}
      />
      <PageScopeBar
        label="자동 점검"
        description={<ScanCadence area="code" inline />}
        meta={latestScan ? <>최근 점검 {formatTime(latestScan.scannedAt)}</> : '점검 이력 없음'}
      />
      <div className="stack">
        {overview.isPending ? (
          <PageState compact kind="loading" title="코드 보안 결과를 불러오는 중이에요" description="최근 정적 분석 결과와 탐지 항목을 확인하고 있습니다." />
        ) : overview.isError ? (
          <PageState compact kind="error" title="코드 보안 결과를 불러오지 못했어요"
            description="CI 결과 연결 상태를 확인한 뒤 다시 시도해 주세요."
            action={<button className="btn outline" type="button" onClick={() => void overview.refetch()}>다시 시도</button>} />
        ) : overview.data.scans.length === 0 ? (
          <PageState kind="empty" title="아직 점검 결과가 없어요"
            description="서비스 저장소의 코드 점검이 완료되면 여기에 표시돼요." />
        ) : (
          <>
            <ScanTable scans={overview.data.scans} />
            <FindingSection scans={overview.data.scans} findings={overview.data.findings} />
          </>
        )}
      </div>
    </>
  )
}

function ScanTable({ scans }: { scans: CodeScan[] }) {
  return (
    <section className="card list-card" aria-labelledby="code-scan-title">
      <div className="card-head">
        <h2 id="code-scan-title">저장소별 최근 점검</h2>
        <span className="caption">저장소와 도구별 최근 결과</span>
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="저장소별 최근 점검 표. 좁은 화면에서는 가로로 스크롤하세요.">
        <table>
          <thead>
            <tr>
              <th scope="col">저장소</th>
              <th scope="col">도구</th>
              <th scope="col">커밋</th>
              <th scope="col">점검 시각</th>
              {SEVERITIES.map((s) => <th key={s} scope="col" className="code-num">{severityLabel[s]}</th>)}
            </tr>
          </thead>
          <tbody>
            {scans.map((scan) => (
              <tr key={`${scan.repository}:${scan.tool}`}>
                <td>{repoName(scan.repository)}</td>
                <td>{toolLabel(scan.tool)}</td>
                <td>
                  <a className="finding-link code-mono" href={commitUrl(scan.repository, scan.commit)} target="_blank" rel="noreferrer">
                    {scan.commit.slice(0, 7)}
                  </a>
                </td>
                <td>{formatTime(scan.scannedAt)}</td>
                <td className="code-num">{scan.high}</td>
                <td className="code-num">{scan.medium}</td>
                <td className="code-num">{scan.low}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {scans.some((scan) => scan.total > scan.high + scan.medium + scan.low) && (
        <p className="caption code-card-body">탐지 결과가 1,000건을 넘으면 앞의 1,000건만 표시합니다.</p>
      )}
    </section>
  )
}

function FindingSection({ scans, findings }: { scans: CodeScan[]; findings: CodeFinding[] }) {
  const [repo, setRepo] = useState('')
  const [severity, setSeverity] = useState<CodeSeverity | ''>('')
  const [tool, setTool] = useState('')
  const repos = useMemo(() => [...new Set(scans.map((s) => s.repository))], [scans])
  const tools = useMemo(() => [...new Set(scans.map((s) => s.tool))], [scans])
  const shown = findings.filter((f) => (!repo || f.repository === repo) && (!severity || f.severity === severity) && (!tool || f.tool === tool))

  return (
    <section className="card list-card" aria-labelledby="code-finding-title">
      <div className="card-head">
        <h2 id="code-finding-title">탐지 결과</h2>
        <span className="caption">{shown.length}건</span>
      </div>
      <div className="toolbar">
        <div className="code-filters">
          <label className="field">저장소
            <select className="select" value={repo} onChange={(e) => setRepo(e.target.value)}>
              <option value="">전체</option>
              {repos.map((r) => <option key={r} value={r}>{repoName(r)}</option>)}
            </select>
          </label>
          <label className="field">심각도
            <select className="select" value={severity} onChange={(e) => setSeverity(e.target.value as CodeSeverity | '')}>
              <option value="">전체</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{severityLabel[s]}</option>)}
            </select>
          </label>
          <label className="field">도구
            <select className="select" value={tool} onChange={(e) => setTool(e.target.value)}>
              <option value="">전체</option>
              {tools.map((t) => <option key={t} value={t}>{toolLabel(t)}</option>)}
            </select>
          </label>
        </div>
      </div>
      {shown.length === 0 ? (
        <EmptyState title="조건에 맞는 탐지 결과가 없어요" description="필터를 변경해 보세요." />
      ) : (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="코드 보안 탐지 결과 표. 좁은 화면에서는 가로로 스크롤하세요.">
          <table>
            <thead>
              <tr>
                <th scope="col">심각도</th>
                <th scope="col">규칙</th>
                <th scope="col">위치</th>
                <th scope="col">설명</th>
                <th scope="col">도구</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((f, i) => (
                <tr key={`${f.repository}:${f.tool}:${i}`}>
                  <td><Badge label={severityLabel[f.severity]} tone={severityTone[f.severity]} /></td>
                  <td>
                    {f.helpUri
                      ? <a className="finding-link" href={f.helpUri} target="_blank" rel="noreferrer" title={f.ruleId}>{ruleName(f.ruleId)}</a>
                      : <span title={f.ruleId}>{ruleName(f.ruleId)}</span>}
                    {f.cwe && <div className="caption">{f.cwe}</div>}
                  </td>
                  <td>
                    <a className="finding-link code-mono code-path" href={sourceUrl(f)} target="_blank" rel="noreferrer">{location(f)}</a>
                    <div className="caption">{repoName(f.repository)}</div>
                  </td>
                  <td className="code-message">{f.message}</td>
                  <td>{toolLabel(f.tool)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
