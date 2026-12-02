import type { ReactNode } from 'react'
import { Icon } from './Icon'

type PageStateKind = 'loading' | 'error' | 'empty' | 'setup'

const iconByKind = { loading: 'activity', error: 'close', empty: 'search', setup: 'shield' } as const

/** 기능별 로딩·오류·빈 상태·초기 설정 안내를 같은 크기와 위계로 보여준다. */
export function PageState({ kind, title, description, action, children, compact = false, embedded = false }: {
  kind: PageStateKind
  title: string
  description?: ReactNode
  action?: ReactNode
  children?: ReactNode
  compact?: boolean
  embedded?: boolean
}) {
  return (
    <section className={`${embedded ? '' : 'card '}page-state ${kind}${compact ? ' compact' : ''}${embedded ? ' embedded' : ''}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="page-state-icon" aria-hidden="true"><Icon name={iconByKind[kind]} /></span>
      <div className="page-state-copy">
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="page-state-content">{children}</div>}
      {action && <div className="page-state-action">{action}</div>}
    </section>
  )
}
