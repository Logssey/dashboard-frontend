import type { ReactNode } from 'react'

/** 조회 조건은 점검 범위 설명과 분리해 모든 기능에서 같은 위치에 둔다. */
export function PageFilterBar({ title = '조회 조건', description, children }: {
  title?: string
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="page-filter-bar" aria-label={title}>
      <div className="page-filter-copy">
        <strong>{title}</strong>
        {description && <span>{description}</span>}
      </div>
      <div className="page-filter-controls">{children}</div>
    </section>
  )
}
