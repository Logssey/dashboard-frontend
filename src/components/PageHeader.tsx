import type { ReactNode, Ref } from 'react'

export function PageHeader({ title, description, actions, headingRef, headingTabIndex }: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  headingRef?: Ref<HTMLHeadingElement>
  headingTabIndex?: number
}) {
  return (
    <section className="page-head">
      <div>
        <h1 ref={headingRef} tabIndex={headingTabIndex}>{title}</h1>
        {description && <p className="subtitle">{description}</p>}
      </div>
      {actions && <div className="row page-actions" aria-label="페이지 작업">{actions}</div>}
    </section>
  )
}
