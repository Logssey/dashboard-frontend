type MetricTone = 'neutral' | 'primary' | 'critical' | 'warning' | 'success'

/** 기능 대시보드에서 공통으로 사용하는 요약 지표 카드. */
export function MetricCard({ label, value, unit, description, tone = 'neutral' }: {
  label: string
  value: number | string
  unit: string
  description: string
  tone?: MetricTone
}) {
  return (
    <article className={`card summary-metric ${tone}`}>
      <p className="summary-metric-label">{label}</p>
      <p className="metric-number">
        {value}
        <span className="unit">{unit}</span>
      </p>
      <p className="caption">{description}</p>
    </article>
  )
}
