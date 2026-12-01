import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { toApiError } from '../api/client.ts'
import { fetchPerformanceSeats, type PerformanceSeats } from '../api/seats.ts'
import SeatLayout from '../components/seat/SeatLayout.tsx'

function SeatSelectPage() {
  const { performanceId = '' } = useParams()
  const location = useLocation()

  // null = 불러오는 중
  const [seats, setSeats] = useState<PerformanceSeats | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  // 값이 바뀌면 useEffect가 다시 돌아 좌석을 다시 부른다 ("다시 시도" 버튼용)
  const [retryCount, setRetryCount] = useState(0)
  // 선택은 화면에만 있다. 서버 선점(M22)은 선택 좌석 패널 단위에서 붙인다
  const [selectedSeatIds, setSelectedSeatIds] = useState<ReadonlySet<number>>(new Set())

  useEffect(() => {
    // 응답이 오기 전에 화면을 떠나면 늦게 온 응답은 버린다
    let ignore = false
    fetchPerformanceSeats(performanceId).then(
      (loaded) => {
        if (ignore) return
        setErrorCode(null)
        setSeats(loaded)
      },
      (caught: unknown) => {
        if (!ignore) setErrorCode(toApiError(caught).code)
      },
    )
    return () => {
      ignore = true
    }
  }, [performanceId, retryCount])

  function retry() {
    setErrorCode(null)
    setRetryCount((count) => count + 1)
  }

  function toggleSeat(seatId: number) {
    setSelectedSeatIds((previous) => {
      const next = new Set(previous)
      if (next.has(seatId)) next.delete(seatId)
      else next.add(seatId)
      return next
    })
  }

  // 로그인 후 이 좌석 화면으로 돌아오게 지금 주소를 redirect에 남긴다
  if (errorCode === 'AUTH_REQUIRED') {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
  }
  // 주소의 id가 숫자가 아니면 400이 오는데, 사용자에게는 없는 공연과 같다
  if (errorCode === 'NOT_FOUND' || errorCode === 'BAD_REQUEST') {
    return (
      <section>
        <p role="alert">좌석 배치도를 찾을 수 없습니다.</p>
        <Link to={`/performances/${encodeURIComponent(performanceId)}`}>공연 상세로</Link>
      </section>
    )
  }
  if (errorCode) {
    return (
      <section>
        <p role="alert">좌석 정보를 불러오지 못했습니다.</p>
        <button type="button" onClick={retry}>다시 시도</button>
      </section>
    )
  }
  if (!seats) return <p>불러오는 중...</p>

  return (
    <section>
      <h1>좌석 선택</h1>
      <SeatLayout seatList={seats.seatList} selectedSeatIds={selectedSeatIds} onSelect={toggleSeat} />
    </section>
  )
}

export default SeatSelectPage
