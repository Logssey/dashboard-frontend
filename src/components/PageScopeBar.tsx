import type { ReactNode } from 'react'

type PageScopeBarProps = {
  label: string
  description: ReactNode
  meta?: ReactNode
  controls?: ReactNode
  className?: string
}

/** 기능별 조회 범위와 기준 시각을 같은 위치와 정보 밀도로 보여준다. */
export function PageScopeBar({ label, description, meta, controls, className = '' }: PageScopeBarProps) {
  return (
    <section className={`page-scope-bar ${className}`.trim()} aria-label="현재 조회 범위">
      <div className="page-scope-copy">
        <span className="page-scope-label">{label}</span>
        <div className="page-scope-description">{description}</div>
        {meta && <div className="page-scope-meta">{meta}</div>}
      </div>
      {controls && <div className="page-scope-controls">{controls}</div>}
    </section>
  )
}
