import { Link } from 'react-router-dom'

type MetricTone = 'neutral' | 'primary' | 'critical' | 'warning' | 'success'

/** 기능 대시보드에서 공통으로 사용하는 요약 지표 카드. */
export function MetricCard({ label, value, unit, description, tone = 'neutral', to, onClick, className = '' }: {
  label: string
  value: number | string
  unit: string
  description: string
  tone?: MetricTone
  to?: string
  onClick?: () => void
  className?: string
}) {
  const content = <>
      <div className="summary-metric-top">
        <p className="summary-metric-label">{label}</p>
        <span className="summary-metric-indicator" aria-hidden="true" />
      </div>
      <p className="metric-number">
        {value}
        <span className="unit">{unit}</span>
      </p>
      <p className="caption">{description}</p>
    </>
  const classes = `card summary-metric ${tone} ${className}`.trim()
  if (to) return <Link className={classes} to={to}>{content}</Link>
  if (onClick) return <button type="button" className={classes} onClick={onClick}>{content}</button>
  return <article className={classes}>{content}</article>
}
