// 취약점 관리(Reach) 화면 글자. 값은 API 그대로 쓰고 보이는 글자만 바꾼다 (Reach 화면 명세 2-3)
import type {
  ReachDeployment,
  ReachL3Level,
  ReachMethod,
  ReachNotAnalyzedReason,
  ReachResetReason,
  ReachReviewState,
  ReachScanMatchStatus,
  ReachScanStatus,
  ReachSeverity,
  ReachStatus,
  ReachTrigger,
} from '@/api/reach'

export const reachStatusOrder: ReachStatus[] = ['REACHABLE', 'UNKNOWN', 'UNREACHABLE', 'NOT_ANALYZED']
export const reachSeverityOrder: ReachSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN']
export const reachReviewOrder: ReachReviewState[] = ['CONFIRMED', 'PROVISIONAL', 'UNREVIEWED']
export const reachDeploymentOrder: ReachDeployment[] = ['RUNNING', 'NOT_RUNNING', 'UNKNOWN']
export const reachNotAnalyzedReasonOrder: ReachNotAnalyzedReason[] = [
  'UNANALYZED_COPY',
  'OS_PACKAGE',
  'NO_VULN_FUNCTION_DATA',
  'UNSUPPORTED_ECOSYSTEM',
  'ANALYSIS_TIMEOUT',
]

/** 모르는 값이 오면 값을 그대로 보인다. 값 추가는 API v2로 내는 게 원칙이지만 화면이 "undefined"를 쓰지 않게 한다 */
export function labelOf(labels: Record<string, string>, value: string): string {
  return labels[value] ?? value
}

/** 취약 조건 미충족의 초록은 "안전"이 아니라 "분석 범위에서 호출 경로나 취약 조건이 성립하지 않는다"는 뜻이다. "안전", "해결됨"이라고 쓰지 않는다 */
export const reachStatusLabel: Record<ReachStatus, string> = {
  REACHABLE: '호출 가능',
  UNKNOWN: '판단 정보 부족',
  UNREACHABLE: '취약 조건 미충족',
  NOT_ANALYZED: '분석 대상 아님',
}

export const reachMethodLabel: Record<ReachMethod, string> = {
  CALLGRAPH: '코드 호출 경로 분석',
  RULE: '점검 규칙',
  MANUAL: '담당자 확인',
}

export const reachReviewLabel: Record<ReachReviewState, string> = {
  UNREVIEWED: '확인 필요',
  PROVISIONAL: '임시 판단',
  CONFIRMED: '확인 완료',
}

export const reachL3Order: ReachL3Level[] = ['REGION', 'FUNCTION', 'NONE', 'NOT_RECORDED']

/**
 * L3(실제 실행)가 닿은 곳. NONE은 시나리오가 그 코드를 안 탔다는 뜻일 뿐 취약 조건 미충족을 뜻하지 않아서 "실행 없음"이라고만 쓴다.
 * NOT_RECORDED는 기록 범위 밖이거나 클래스 파일이 없어 볼 수 없었던 것
 */
export const reachL3Label: Record<ReachL3Level, string> = {
  REGION: '구간 실행',
  FUNCTION: '함수까지 실행',
  NONE: '실행 없음',
  NOT_RECORDED: '기록 안 됨',
}

/** 구간을 확인하지 못한 이유 */
export const reachL3UncheckedLabel: Record<string, string> = {
  OTHER_VERSION: '라이브러리 버전이 구간 데이터와 달라요',
  OUT_OF_SCOPE: '기록 범위 밖이에요',
  NO_CLASS_FILE: '클래스 파일이 없어요',
  NO_METHOD: '리포트에 그 메서드가 없어요',
  NO_LINE_NUMBERS: '줄 번호가 없는 클래스예요',
}

/** 판정 상태의 "미확인"과 헷갈리지 않게 배포 상태 UNKNOWN은 "확인 못 함"으로 쓴다 */
export const reachDeploymentLabel: Record<ReachDeployment, string> = {
  RUNNING: '실행 중',
  NOT_RUNNING: '실행 안 함',
  UNKNOWN: '확인 못 함',
}

export const reachNotAnalyzedReasonLabel: Record<ReachNotAnalyzedReason, string> = {
  UNANALYZED_COPY: '판정하지 않은 사본',
  OS_PACKAGE: 'OS 패키지',
  NO_VULN_FUNCTION_DATA: '취약 함수 데이터 없음',
  UNSUPPORTED_ECOSYSTEM: '지원하지 않는 생태계',
  ANALYSIS_TIMEOUT: '분석 시간 초과',
}

export const reachResetReasonLabel: Record<ReachResetReason, string> = {
  VERDICT_CHANGED: '재확인 필요: 판정 변경',
  EVIDENCE_CHANGED: '재확인 필요: 판단 근거 변경',
}

export const reachMatchedConditionLabel: Record<string, string> = {
  REACHABLE: '호출 가능 조건',
  UNREACHABLE: '취약 조건 미충족 판정',
  UNKNOWN: '미확인 조건',
  DEFAULT: '기본값',
}

/** reach.css 클래스 이름 */
export const reachStatusTone: Record<ReachStatus, string> = {
  REACHABLE: 'reachable',
  UNKNOWN: 'unknown',
  UNREACHABLE: 'unreachable',
  NOT_ANALYZED: 'not-analyzed',
}

// ---- 워크로드 (SCR-04) ----

/** 화면 기본 순서: 불일치 → 점검 없음 → 일치 (SCR-04-06). 손볼 것이 위로 온다 */
export const reachScanMatchOrder: ReachScanMatchStatus[] = ['MISMATCH', 'NO_SCAN', 'MATCH']

export const reachScanMatchLabel: Record<ReachScanMatchStatus, string> = {
  MATCH: '일치',
  MISMATCH: '불일치',
  NO_SCAN: '점검 없음',
}

export const reachSourceLabel: Record<string, string> = {
  MANUAL: '수동',
  CLUSTER_READER: '자동',
}

// ---- 점검 (SCR-05) ----

export const reachScanStatusOrder: ReachScanStatus[] = ['QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED']
export const reachTriggerOrder: ReachTrigger[] = ['MANUAL', 'PR', 'IMAGE_BUILD', 'SCHEDULE']

export const reachScanStatusLabel: Record<ReachScanStatus, string> = {
  QUEUED: '대기',
  RUNNING: '진행 중',
  SUCCEEDED: '완료',
  FAILED: '실패',
}

export const reachTriggerLabel: Record<ReachTrigger, string> = {
  MANUAL: '수동',
  PR: 'PR',
  IMAGE_BUILD: '이미지 빌드',
  SCHEDULE: '일정',
}

/** API의 다섯 단계 (SCR-05-06). L3(FR-14)는 단계가 아니라 Finding의 근거로 따로 온다 */
export const reachStageLabel: Record<string, string> = {
  SBOM: 'SBOM 생성',
  MATCH: 'CVE 대조',
  L1: 'L1 배포 확인',
  L2: 'L2 판정',
  REPORT: '보고서',
}

export const reachStageStatusLabel: Record<string, string> = {
  QUEUED: '대기',
  RUNNING: '진행 중',
  SUCCEEDED: '완료',
  FAILED: '실패',
  SKIPPED: '건너뜀',
}

/** 도구·DB 버전 줄 이름 (SCR-05-07). 값이 없는 도구는 줄을 뺀다 */
export const reachToolLabel: Record<string, string> = {
  scanner: '스캐너',
  trivy: 'Trivy',
  trivyDbUpdatedAt: 'Trivy DB 갱신',
  grype: 'Grype',
  cdxgen: 'cdxgen',
  reach: 'Reach',
  rulesVersion: '규칙 데이터',
  vulnFunctionsVersion: '취약 함수 데이터',
  reachRef: '판정 데이터·분석기 커밋',
  sbomSource: 'SBOM',
}

/** 판정 데이터·분석기·CI 스크립트가 있는 저장소 (tools.reachRef가 이 저장소의 커밋이다) */
export const REACH_CODE_REPO_URL = 'https://github.com/Logssey/dashboard-backend'

/**
 * tools.reachRef(40자 커밋, 로컬 실행에서 판정 데이터·분석기를 고친 채 돌렸으면 끝에 -dirty)를 화면 글자와 커밋 링크로.
 * 커밋 모양이 아니면 받은 값을 그대로, 링크 없이
 */
export function reachRefLink(value: string): { text: string; href: string | null } {
  const match = /^([0-9a-f]{40})(-dirty)?$/.exec(value)
  if (!match) return { text: value, href: null }
  return {
    text: match[1].slice(0, 12) + (match[2] ? ' (로컬에서 고친 채 실행)' : ''),
    href: `${REACH_CODE_REPO_URL}/commit/${match[1]}`,
  }
}

/** 검토 이력의 바뀐 까닭 (SCR-03-14) */
export const reachHistoryKindLabel: Record<string, string> = {
  HUMAN: '사람',
  CARRIED: '이어받음',
  RESET: '되돌림',
}

// ---- CI 점검 (SCR-05-10) ----

export const reachCiPolicyLabel: Record<string, string> = {
  REPORT_ONLY: '리포트 전용',
  GATE: '게이트',
}

export const reachGateResultLabel: Record<string, string> = {
  PASS: '통과',
  WARN: '경고',
  FAIL: '실패',
}

/** 게이트 조건 (API 명세 6-2) */
export const reachGateConditionLabel: Record<string, string> = {
  REACHABLE_CRITICAL_HIGH: '호출 가능 · CRITICAL·HIGH',
  REACHABLE_OTHER: '호출 가능 · 그 밖의 위험도',
  UNKNOWN_ANY: '미확인',
  NOT_ANALYZED_CRITICAL_HIGH: '분석 대상 아님 · CRITICAL·HIGH',
}
