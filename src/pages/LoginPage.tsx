import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { login } from '@/api/auth'
import { ApiError } from '@/api/client'
import { GitHubLoginButton } from '@/components/GitHubLoginButton'
import { Icon } from '@/components/Icon'
import { OVERVIEW_PATH } from '@/lib/routes'
import { ME_QUERY_KEY, useMe } from '@/layout/useMe'

/** 로그인 (02 기능 설계 1). 회원가입 없음. 소셜 로그인은 GitHub 조직 로그인만(ADR-D010) */
export function LoginPage() {
  const { data: me, isPending } = useMe()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')

  const from = (location.state as { from?: string } | null)?.from ?? OVERVIEW_PATH

  const loginMutation = useMutation({
    mutationFn: () => login(loginId.trim(), password),
    onSuccess: (user) => {
      queryClient.setQueryData(ME_QUERY_KEY, user)
      navigate(from, { replace: true })
    },
  })

  if (isPending) return null
  if (me) return <Navigate to={OVERVIEW_PATH} replace />

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!loginId.trim() || !password) return
    loginMutation.mutate()
  }

  const error = loginMutation.error
  const errorMessage =
    error instanceof ApiError && error.status === 401
      ? error.message
      : error
        ? '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.'
        : null

  return (
    <div className="login-page">
      <section className="login-showcase" aria-label="Logssey 소개">
        <div className="brand login-showcase-brand">
          <Icon name="shield" />
          <span>
            <strong>logssey</strong>
            <small>CLOUD SECURITY</small>
          </span>
        </div>
        <div className="login-showcase-copy">
          <p className="login-kicker">CLOUD SECURITY OPERATIONS</p>
          <h2>흩어진 보안 신호를<br />하나의 판단 흐름으로.</h2>
          <p>탐지 결과만 나열하지 않고, 무엇을 먼저 확인해야 하는지와 그 판단 근거를 함께 보여줍니다.</p>
          <div className="login-capabilities" aria-label="주요 보안 영역">
            <span><Icon name="activity" />실행 위험</span>
            <span><Icon name="cloud" />공격 경로</span>
            <span><Icon name="compliance" />규제 근거</span>
          </div>
        </div>
        <p className="login-showcase-foot">Security decisions, with evidence.</p>
        <span className="login-orbit login-orbit-one" aria-hidden="true" />
        <span className="login-orbit login-orbit-two" aria-hidden="true" />
      </section>
      <div className="login-panel">
        <section className="login-card">
          <div className="brand login-card-brand">
            <Icon name="shield" />
            <span>
              <strong>logssey</strong>
              <small>CLOUD SECURITY</small>
            </span>
          </div>
          <div className="login-heading">
            <p className="login-eyebrow">관리자 워크스페이스</p>
            <h1>다시 만나 반가워요</h1>
            <p className="subtitle">계정 정보를 입력해 보안 운영 화면으로 이동하세요.</p>
          </div>
          <form className="login-form" onSubmit={onSubmit} noValidate>
            <label className="field">
              아이디
              <input
                className="input"
                autoComplete="username"
                value={loginId}
                onChange={(event) => setLoginId(event.target.value)}
                required
              />
            </label>
            <label className="field">
              비밀번호
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            {errorMessage && (
              <p className="notice error" role="alert">
                {errorMessage}
              </p>
            )}
            <button
              className="btn primary"
              type="submit"
              disabled={loginMutation.isPending || !loginId.trim() || !password}
            >
              {loginMutation.isPending ? '로그인 중…' : '로그인'}
            </button>
          </form>
          <GitHubLoginButton />
          <p className="login-help">접근 권한이 없다면 워크스페이스 관리자에게 문의하세요.</p>
        </section>
      </div>
    </div>
  )
}
