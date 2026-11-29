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
        setMessage('아직 예매가 오픈되지 않았습니다.')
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

  return (
    <main>
      <h1>예매 대기열</h1>
      {message && <p role="alert">{message}</p>}
      {queue && <WaitingQueueScreen queue={queue} />}
      {queue?.status === 'ADMITTED' && (
        <AuthCodeModal performanceId={id} onVerified={goSeats} onExpired={goDetail} />
      )}
    </main>
  )
}
