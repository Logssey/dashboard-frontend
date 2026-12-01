import { Badge } from './Badge'
import './scan-cadence.css'

// Configuration defaults, not live scheduler health. Keep sources in docs/scan-cadence.md.
const cadences = {
  secret: {
    label: '기본 6시간마다 수집 · 필요 시 직접 검사',
    detail: '자동 수집이 켜진 연결에 적용돼요. 다음 검사 시각은 연결 관리에서 확인하세요.',
  },
  iac: {
    label: '매일 03:00 수집 · PR마다 분석',
    detail: '한국 시간(KST) 기준 설정이에요. 수집 타이머와 PR 검사가 켜져 있어야 실행돼요.',
  },
  image: {
    label: '기본 매일 04:30 재검사 · CI 실행 시 검사',
    detail: '한국 시간(KST) 기준이에요. 운영 이미지 목록은 6시간마다 수집하며, 자동 재검사는 실행 중인 이미지가 대상이에요. CI 연결이 필요해요.',
  },
  code: {
    label: 'PR·코드 반영 시 검사 · develop 결과 수집',
    detail: 'main·develop 대상 code-scan이 켜져 있을 때 검사해요. 이 화면에는 develop 반영 후 결과를 표시해요.',
  },
  runtime: {
    label: '상시 감지 · 이벤트 발생 시 수집',
    detail: 'Falco·Tetragon 센서가 연결된 환경에서 수집해요.',
  },
  compliance: {
    label: '점검 요청 시 실행',
    detail: '자동 예약 없이 ‘새 점검’에서 대상과 범위를 선택해 실행해요.',
  },
} as const

export function ScanCadence({ area, inline = false }: { area: keyof typeof cadences; inline?: boolean }) {
  const cadence = cadences[area]
  return (
    <div className={`scan-cadence${inline ? ' scan-cadence-inline' : ''}`} aria-label="검사 주기 안내">
      <Badge label={cadence.label} tone="primary" />
      <span className="caption scan-cadence-detail">{cadence.detail}</span>
    </div>
  )
}
