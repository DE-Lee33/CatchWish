import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { enterQueue, getQueueStatus } from '../api/queueApi.ts'
import { toApiError } from '../api/client.ts'
import type { QueueStatus } from '../api/queueApi.ts'
import AuthCodeModal from '../components/queue/AuthCodeModal.tsx'
import WaitingQueueScreen from '../components/queue/WaitingQueueScreen.tsx'

const POLLING_MS = 2500

export default function QueuePage() {
  const { performanceId } = useParams()
  const id = Number(performanceId)
  const navigate = useNavigate()
  const [queue, setQueue] = useState<QueueStatus | null>(null)
  const [message, setMessage] = useState('')
  const [blocked, setBlocked] = useState(false) // 대기열에 들어갈 수 없는 상태 → 상세로 돌아가기 버튼 표시

  const goDetail = useCallback(() => navigate(`/performances/${id}`), [navigate, id])
  const goSeats = useCallback(() => navigate(`/performances/${id}/seats`), [navigate, id])

  useEffect(() => {
    if (!Number.isInteger(id)) return
    let cancelled = false
    let timer: number | undefined

    const handleError = (error: unknown) => {
      const code = toApiError(error).code
      if (code === 'AUTH_REQUIRED') {
        navigate(`/login?redirect=${encodeURIComponent(`/performances/${id}/queue`)}`)
      } else if (code === 'BOOKING_NOT_OPEN') {
        setMessage('예매 오픈 전입니다.')
        setBlocked(true)
      } else if (code === 'NOT_FOUND') {
        setMessage('존재하지 않는 공연입니다.')
        setBlocked(true)
      } else if (timer === undefined) {
        // 진입 자체가 실패한 경우: 폴링이 시작되지 않았으므로 자동 재시도가 없다
        setMessage('대기열에 들어가지 못했습니다. 공연 상세에서 다시 시도해 주세요.')
        setBlocked(true)
      } else {
        setMessage('대기열 정보를 불러오지 못했습니다. 잠시 후 다시 시도합니다.')
      }
    }

    const poll = async () => {
      try {
        const status = await getQueueStatus(id)
        if (!cancelled) {
          setQueue(status)
          setMessage('')
        }
      } catch (error) {
        if (!cancelled) handleError(error)
      }
    }

    const start = async () => {
      try {
        const status = await enterQueue(id) // 이미 대기 중이면 기존 순번이 돌아오므로 새로고침해도 안전
        if (cancelled) return
        setQueue(status)
        timer = window.setInterval(poll, POLLING_MS)
      } catch (error) {
        if (!cancelled) handleError(error)
      }
    }

    void start()
    return () => {
      cancelled = true
      if (timer !== undefined) window.clearInterval(timer)
    }
  }, [id, navigate])

  useEffect(() => {
    if (queue?.status === 'EXPIRED') {
      goDetail()
    }
  }, [queue, goDetail])

  // 이미 인증을 마친 입장자는 인증 창 없이 바로 좌석 화면으로
  useEffect(() => {
    if (queue?.status === 'ADMITTED' && queue.verified) {
      goSeats()
    }
  }, [queue, goSeats])

  // ... 렌더링에서
  {queue?.status === 'ADMITTED' && !queue.verified && (
    <AuthCodeModal performanceId={id} onVerified={goSeats} onExpired={goDetail} />
  )}

  return (
    <main>
      <h1>예매 대기열</h1>
      {message && <p role="alert">{message}</p>}
      {blocked && (
        <button type="button" onClick={goDetail}>
          공연 상세로 돌아가기
        </button>
      )}
      {queue && <WaitingQueueScreen queue={queue} />}
      {queue?.status === 'ADMITTED' && (
        <AuthCodeModal performanceId={id} onVerified={goSeats} onExpired={goDetail} />
      )}
    </main>
  )
}