// 백엔드 API 응답 모양 그대로 (API 명세). 화면도 이 이름을 그대로 쓴다 (변환 없음)

export type Environment = 'ALL' | 'PROD' | 'DEV'
export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
export type Domain = 'SECRETS' | 'CONFIGURATION' | 'IDENTITIES' | 'RUNTIME' | 'VULNERABILITIES'
export type Provider = 'AWS' | 'KUBERNETES' | 'GITHUB'

export interface LoginResponse {
  userId: number
  displayName: string
  role: string
}

export interface OverviewSummaryResponse {
  unreviewedCriticalCount: number
  totalCount: number
  unreviewedCount: number
  connectedAssetCount: number
  securityScore: number
  scoreRule: string
  lastCollectedAt: string | null
  secretIntegration?: { status: 'AVAILABLE' | 'NOT_AUTHORIZED'; unit: 'ResponseCase'; origin: 'PRODUCTION' | 'ALL'; total: number | null; unassessedCount: number | null; notApplicableCount: number | null; restrictedCoverage: boolean }
  /** 보안 기능별 반영 현황 (같은 원인을 묶은 건수) */
  parts?: OverviewPartSummary[]
}

export interface OverviewPartSummary {
  part: string
  label: string
  status: 'CONNECTED' | 'NO_DATA' | 'NOT_AUTHORIZED' | 'ERROR'
  link: string | null
  critical: number
  high: number
  medium: number
  low: number
  unassessed: number
  total: number
  penalty: number
  dataAsOf: string | null
}

export interface RiskTrendResponse {
  days: Array<{
    date: string
    total: number
    critical: number
    high: number
    medium: number
    low: number
    unassessed?: number
    notApplicable?: number
  }>
}

export interface AssetSummaryResponse {
  totalCount: number
  providers: Array<{
    provider: Provider
    description: string
    count: number
  }>
}

export interface AssetRef {
  assetId: number
  name: string
  provider: Provider
  assetType: string
}

export interface PriorityFinding {
  eventId: number | null
  sourceType?: 'DETECTION_EVENT' | 'SECRET_CASE' | 'PART_FINDING'
  sourceId?: number
  detailPath?: string | null
  displayId: string | null
  severity: Severity | 'UNASSESSED' | null
  assessmentStatus?: string | null
  title: string
  asset: AssetRef | null
  environment: Exclude<Environment, 'ALL'> | 'UNKNOWN' | 'MIXED'
  ownerTeam: string | null
  reviewStatus: 'UNREVIEWED' | 'REVIEWED' | null
  actionStatus: 'OPEN' | 'IN_PROGRESS' | 'REVALIDATION_PENDING' | 'RESOLVED' | 'RISK_ACCEPTED'
  detectedAt: string
  domain: Domain | null
  evidence: string | null
  recommendation: string | null
}

export interface PriorityFindingListResponse {
  items: PriorityFinding[]
  unreviewedCount: number
}

// 런타임 보안
export type RuntimeReviewStatus = 'UNREVIEWED' | 'REVIEWED'
export type RuntimeActionStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'RISK_ACCEPTED'
export type RuntimeDisposition = 'UNDECIDED' | 'EXPECTED' | 'ACTION_REQUIRED'
export type RuntimeEvaluationStatus = 'PENDING_CONTEXT' | 'EVALUATED' | 'INSUFFICIENT_CONTEXT' | 'EVALUATION_FAILED'
export type RuntimeSourcePriority = 'CRITICAL' | 'WARNING' | 'NOTICE' | 'INFORMATIONAL'
export type RuntimeCollectionState = 'NOT_INSTALLED' | 'HEALTHY' | 'DEGRADED' | 'OFFLINE'

export interface RuntimeFinding {
  findingId: number
  displayId: string
  rule: { key: string; title: string; version: string }
  reviewStatus: RuntimeReviewStatus
  actionStatus: RuntimeActionStatus
  disposition: RuntimeDisposition
  sourcePriority: RuntimeSourcePriority
  evaluationStatus: RuntimeEvaluationStatus
  finalSeverity: Severity | null
  firstSeenAt: string
  lastSeenAt: string
  occurrenceCount: number
  sensors: Array<'FALCO' | 'TETRAGON'>
  asset: {
    clusterId: string
    namespace: string
    workloadKind: string | null
    workloadName: string | null
    podUid: string | null
    podName: string
    containerName: string | null
    image: string | null
    imageDigest: string | null
    nodeName: string | null
    serviceAccountName: string | null
    deleted: boolean
  } | null
  process: {
    executable: string | null
    parentExecutable: string | null
    userId: string | null
  }
  assigneeUserId: number | null
  assigneeDisplayName: string | null
  note: string | null
  version: number
}

export interface RuntimeFindingListResponse {
  items: RuntimeFinding[]
  totalCount: number
}

export interface RuntimeFindingUpdate {
  version: number
  reviewStatus: RuntimeReviewStatus
  actionStatus: RuntimeActionStatus
  disposition: RuntimeDisposition
  assigneeUserId: number | null
  note: string
}

export type RuntimeReportStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'

export interface RuntimeReportOutput {
  executiveSummary: string
  findingSummary: string
  timeline: Array<{ occurredAt: string; description: string; evidenceIds: string[] }>
  observations: Array<{ description: string; evidenceIds: string[] }>
  hypotheses: Array<{
    title: string
    confidence: string
    description: string
    evidenceIds: string[]
    limitations: string[]
  }>
  recommendedChecks: string[]
  limitations: string[]
}

export interface RuntimeReportEvidenceSnapshot {
  schemaVersion: string
  totalEvidenceCount: number
  evidenceTruncated: boolean
  finding: {
    findingId: number
    displayId: string
    rule: { key: string; title: string; version: string }
    sourcePriority: RuntimeSourcePriority
    reviewStatus: RuntimeReviewStatus
    actionStatus: RuntimeActionStatus
    disposition: RuntimeDisposition
    firstSeenAt: string
    lastSeenAt: string
    occurrenceCount: number
    asset: RuntimeFinding['asset']
  }
  evidence: Array<{
    evidenceId: string
    runtimeEventId: number
    source: 'FALCO' | 'TETRAGON'
    eventType: string
    occurredAt: string
    process: {
      processId: number | null
      parentProcessId: number | null
      executable: string | null
      arguments: string[]
      parentExecutable: string | null
      userId: string | null
    }
    target: { type: string; name: string | null; operation: string }
    normalizationStatus: string
    missingFields: string[]
    assetResolutionStatus: string
    handlingStatus: string
  }>
}

export interface RuntimeReport {
  reportId: number
  findingId: number
  status: RuntimeReportStatus
  sourceHash: string
  sourceSnapshot: RuntimeReportEvidenceSnapshot
  promptVersion: string
  provider: string
  modelId: string | null
  output: RuntimeReportOutput | null
  renderedMarkdown: string | null
  editedMarkdown: string | null
  requestedAt: string
  startedAt: string | null
  completedAt: string | null
  inputTokens: number | null
  outputTokens: number | null
  latencyMs: number | null
  errorCode: string | null
  errorMessage: string | null
  version: number
}

export interface RuntimeReportListResponse {
  items: RuntimeReport[]
}

export interface RuntimeOverviewResponse {
  period: { from: string; to: string }
  summary: {
    runtimeEventCount: number
    unreviewedFindingCount: number
    affectedWorkloadCount: number
    unresolvedAssetEventCount: number
  }
  findingsByRule: Array<{ ruleKey: string; title: string; count: number }>
  sensorSummary: { healthy: number; degraded: number; offline: number; unknown: number }
  collectionState: RuntimeCollectionState
  generatedAt: string
}

export interface RuntimeSensorListResponse {
  items: Array<{
    sensorId: number
    clusterId: string
    nodeName: string
    type: 'FALCO' | 'TETRAGON'
    version: string | null
    driver: string | null
    status: 'HEALTHY' | 'DEGRADED' | 'OFFLINE' | 'UNKNOWN'
    lastHeartbeatAt: string | null
    lastEventAt: string | null
    ruleSetVersion: string | null
    queueDepth: number | null
    error: string | null
  }>
  collectionState: RuntimeCollectionState
}
