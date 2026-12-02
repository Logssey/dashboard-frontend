// 파트 리포트 API 모양 (dashboard-backend com.logssey.report)

export type ReportPart = 'IAC' | 'SECRET' | 'VULNERABILITY' | 'RUNTIME'
export type ReportSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNASSESSED'

export interface ReportItem {
  label: string
  value: string
}

export interface ReportLink {
  label: string
  url: string
}

export interface ReportFinding {
  id: string
  title: string
  severity: ReportSeverity
  response: string | null
  asset: string | null
  location: string | null
  evidence: string | null
  foundAt: string | null
  dueAt: string | null
  dueDefault: boolean
  assignee: string | null
  action: string | null
  link: string | null
}

/** 공통 조치 하나. findingIds 는 이 조치로 해결되는 취약점. rank 는 해결하는 취약점이 많은 순 */
export interface ReportRemediationAction {
  rank: number
  title: string
  how: string
  impact: string | null
  link: string | null
  findingIds: string[]
}

export interface ReportAdvice {
  status: 'GENERATED' | 'DISABLED' | 'FAILED'
  reason: string | null
  model: string | null
  request: string | null
  /** 핵심 요약 불릿 */
  points: string[]
  items: Array<{ title: string; why: string; steps: string[] }>
  generatedAt: string | null
}

export interface ReportContent {
  name: string
  part: ReportPart
  periodFrom: string
  periodTo: string
  createdAt: string
  createdBy: string
  overview: {
    /** false 면 파트 데이터가 아직 연결되지 않은 리포트 (빈칸은 0건이 아님) */
    connected: boolean
    dataAsOf: string | null
    stale: boolean
    headline: string
    keyMetric: { label: string; value: number } | null
    newInPeriod: number | null
    resolvedInPeriod: number | null
    note: string | null
  }
  vulnerabilities: {
    unit: string
    severityCounts: Partial<Record<ReportSeverity, number>>
    overdue: number
    dueSoon: number
    byDefault: number
    findings: ReportFinding[]
  }
  remediation: { actions: ReportRemediationAction[]; advice: ReportAdvice }
  priorities: Array<{ rank: number; finding: ReportFinding; overdue: boolean }>
  appendix: { scope: ReportItem[]; criteria: string[]; links: ReportLink[] }
  /** 건수로 드러나지 않는 위험 신호. 파트가 주지 않았거나 예전 리포트면 없다 */
  riskSignals?: ReportRiskSignals | null
}

/** 위험 신호 한 줄. found 가 false 면 "없음" (meaning 으로 범위를 함께 읽는다) */
export interface ReportSignal {
  /** KEY_RISK(키가 위험한가) · COVERAGE(검사 결과를 믿을 수 있나). 이전 형식이면 없다 */
  group?: string | null
  label: string
  found: boolean
  count: number
  unit: string
  /** 0이 아닌 출처별 수 (예: "테스트 1"). 없으면 null */
  origins: string | null
  meaning: string
}

/** 먼저 볼 대상. label 은 이름·위치 없이 "키 1 (AWS · 테스트)" 형태다 */
export interface ReportAttention {
  rank: number
  label: string
  reasons: string[]
}

/** 신호를 한 문장으로 읽은 결론. level: DANGER · WARNING · CAUTION · OK */
export interface ReportVerdict {
  level: string
  title: string
  detail: string | null
}

export interface ReportRiskSignals {
  items: ReportSignal[]
  attention: ReportAttention[]
  /** 이전 형식 리포트에는 없다 */
  verdict?: ReportVerdict | null
}

export interface ReportDetail {
  reportId: number
  content: ReportContent
  /** 취약점별로 이미 만든 AI 대응 방법 (finding ID → 대응 방법) */
  findingAdvice: Record<string, ReportAdvice>
  /** 이번에 열면서 최신 값으로 다시 계산했다 (시크릿 리포트). 없거나 false 면 저장된 스냅샷 그대로 */
  live?: boolean
}

export interface ReportListItem {
  reportId: number
  part: ReportPart
  name: string
  periodFrom: string
  periodTo: string
  critical: number | null
  overdue: number
  connected: boolean
  createdAt: string
  createdBy: string
}

export interface ReportOptions {
  connectedParts: ReportPart[]
  aiEnabled: boolean
}

export interface CreateReportRequest {
  name: string | null
  periodFrom: string
  periodTo: string
  parts: ReportPart[]
  aiRequest: string | null
}
