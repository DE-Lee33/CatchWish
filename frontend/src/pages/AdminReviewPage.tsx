import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { fetchPendingPerformances, type Performance } from '../api/performances.ts'
import { toApiError } from '../api/client.ts'
import { useAuth } from '../components/auth/AuthContext.ts'
import PendingPerformanceList from '../components/admin/PendingPerformanceList.tsx'
import ReviewDetail from '../components/admin/ReviewDetail.tsx'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; performances: Performance[] }

// M30 관리자 공연 심사. 서버가 관리자만 허용하고, 화면도 관리자가 아니면 들어오지 못하게 한다
function AdminReviewPage() {
  const { member } = useAuth()
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  // 목록을 다시 불러오라는 신호. 승인·반려가 끝날 때마다 올린다
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchPendingPerformances(controller.signal).then(
      (performances) => {
        if (!controller.signal.aborted) setState({ status: 'success', performances })
      },
      (caught: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', message: toApiError(caught).message })
      },
    )
    return () => controller.abort()
  }, [reloadCount])

  const handleReviewed = useCallback(() => {
    setSelectedId(null)
    setNotice('')
    setReloadCount((count) => count + 1)
  }, [])

  // undefined = 로그인 확인 중, null = 비로그인. 확정되기 전에는 돌려보내지 않는다
  if (member === undefined) return <p>불러오는 중...</p>
  if (member === null) return <Navigate to="/login" replace />
  if (!member.admin) return <Navigate to="/" replace />

  return (
    <section>
      <h1>공연 심사</h1>
      {notice && <p role="alert">{notice}</p>}
      {state.status === 'loading' && <p>불러오는 중...</p>}
      {state.status === 'error' && <p role="alert">{state.message}</p>}
      {state.status === 'success' && (
        <PendingPerformanceList performances={state.performances} selectedId={selectedId} onSelect={setSelectedId} />
      )}
      {selectedId !== null && (
        <ReviewDetail key={selectedId} performanceId={selectedId} onReviewed={handleReviewed} onError={setNotice} />
      )}
    </section>
  )
}

export default AdminReviewPage
