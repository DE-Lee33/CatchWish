import axios from 'axios'
import { useEffect, useState, type ReactNode } from 'react'
import { fetchMe } from '../../api/auth.ts'
import client from '../../api/client.ts'
import { AuthContext, type AuthState } from './AuthContext.ts'

type AuthProviderProps = {
  children: ReactNode
}

function AuthProvider({ children }: AuthProviderProps) {
  const [member, setMember] = useState<AuthState>(undefined)

  // 세션은 서버에서 조용히 만료되므로, 어떤 API든 401이 오면 화면의 로그인 상태도 비운다 (헤더가 계속 로그인으로 보이지 않게)
  // 오류는 그대로 다시 던진다. 로그인 화면으로 보낼지는 부른 컴포넌트가 AUTH_REQUIRED를 보고 정한다
  useEffect(() => {
    const interceptorId = client.interceptors.response.use(undefined, (error: unknown) => {
      if (axios.isAxiosError(error) && error.response?.status === 401) setMember(null)
      return Promise.reject(error)
    })
    // StrictMode는 effect를 두 번 돌리므로 떼지 않으면 인터셉터가 겹쳐 쌓인다
    return () => client.interceptors.response.eject(interceptorId)
  }, [])

  // 새로고침하면 React 상태는 사라지지만 세션 쿠키는 남아 있으므로, 켜질 때 서버에 한 번 물어 복원한다
  // 401뿐 아니라 서버가 꺼져 있어도 비로그인으로 둔다. 화면이 "확인 중"에 멈추지 않게
  useEffect(() => {
    fetchMe().then(setMember, () => setMember(null))
  }, [])

  return <AuthContext value={{ member, setMember }}>{children}</AuthContext>
}

export default AuthProvider
