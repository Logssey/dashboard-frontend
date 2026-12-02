import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LOGIN_PATH } from '@/lib/routes'
import { useMe } from './useMe'

/** 로그인이 안 되어 있으면 로그인 화면으로 보낸다 */
export function RequireAuth() {
  const { data: me, isPending, isError } = useMe()
  const location = useLocation()

  if (isPending) return <main id="main" className="page-loading" aria-busy="true"><h1 className="sr-only">대시보드를 불러오는 중이에요</h1><div className="skeleton" aria-hidden="true" /></main>
  if (isError) return <main id="main" className="page-loading"><h1 className="sr-only">대시보드를 열지 못했어요</h1><p className="notice error" role="alert">서버에 연결하지 못했어요. 백엔드가 켜져 있는지 확인해 주세요.</p></main>
  if (!me) return <Navigate to={LOGIN_PATH} replace state={{ from: location.pathname }} />
  return <Outlet />
}
