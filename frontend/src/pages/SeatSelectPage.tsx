import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { toApiError } from '../api/client.ts'
import { fetchPerformance } from '../api/performances.ts'
import { fetchPerformanceSeats, type PerformanceSeats } from '../api/seats.ts'
import SeatLayout from '../components/seat/SeatLayout.tsx'

type Loaded = PerformanceSeats & {
  maxTicketsPerMember: number
}

function SeatSelectPage() {
  const { performanceId = '' } = useParams()
  const location = useLocation()

  // null = 불러오는 중
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  // 값이 바뀌면 useEffect가 다시 돌아 좌석을 다시 부른다 ("다시 시도" 버튼용)
  const [retryCount, setRetryCount] = useState(0)
  // 선택은 화면에만 있다. 서버 선점(M22)은 선택 좌석 패널 단위에서 붙인다
  const [selectedSeatIds, setSelectedSeatIds] = useState<ReadonlySet<number>>(new Set())
  const [limitReached, setLimitReached] = useState(false)

  useEffect(() => {
    // 응답이 오기 전에 화면을 떠나면 늦게 온 응답은 버린다
    let ignore = false
    // 1인 최대 매수는 좌석 응답에 없어서 공연 상세에서 가져온다 (DECISIONS "화면 매수 제한")
    Promise.all([fetchPerformanceSeats(performanceId), fetchPerformance(performanceId)]).then(
      ([seats, detail]) => {
        if (ignore) return
        setErrorCode(null)
        setLoaded({ ...seats, maxTicketsPerMember: detail.performance.maxTicketsPerMember })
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

  // 이미 예매한 매수는 화면이 모른다. 그것까지 더한 최종 검사는 서버 선점 API(#39)가 한다
  function toggleSeat(seatId: number) {
    if (!loaded) return
    const next = new Set(selectedSeatIds)
    if (next.has(seatId)) {
      next.delete(seatId)
    } else if (next.size >= loaded.maxTicketsPerMember) {
      setLimitReached(true)
      return
    } else {
      next.add(seatId)
    }
    setLimitReached(false)
    setSelectedSeatIds(next)
  }

  // 주소를 직접 쳤거나 입장 권한 15분이 지났으면 정상 흐름인 대기열로 보낸다.
  // replace라서 뒤로 가기를 눌러도 이 좌석 화면으로 되돌아오지 않는다 (DECISIONS "좌석 화면 입장 권한")
  if (errorCode === 'ENTRY_REQUIRED') {
    return <Navigate to={`/performances/${encodeURIComponent(performanceId)}/queue`} replace />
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
  if (!loaded) return <p>불러오는 중...</p>

  return (
    <section>
      <h1>좌석 선택</h1>
      <p>
        선택 {selectedSeatIds.size} / 최대 {loaded.maxTicketsPerMember}석
      </p>
      {limitReached && <p role="alert">1인당 최대 {loaded.maxTicketsPerMember}석까지 선택할 수 있습니다.</p>}
      <SeatLayout seatList={loaded.seatList} selectedSeatIds={selectedSeatIds} onSelect={toggleSeat} />
    </section>
  )
}

export default SeatSelectPage
