import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { toApiError } from '../api/client.ts'
import { fetchPerformance, type SeatGrade } from '../api/performances.ts'
import { fetchPerformanceSeats, type PerformanceSeats, type Seat } from '../api/seats.ts'
import SeatLayout from '../components/seat/SeatLayout.tsx'
import SelectedSeatPanel from '../components/seat/SelectedSeatPanel.tsx'

type Loaded = PerformanceSeats & {
  maxTicketsPerMember: number
  // 선택 좌석 패널의 등급명·가격. 공연 상세에서 한 번만 받고 폴링 때는 그대로 둔다
  gradeList: SeatGrade[]
}

// M25 다른 사람이 선점·예매한 좌석이 회색으로 바뀌는 주기. 서버 처리 약 0.25초라 3초면 부담이 작다
// ponytail: 매번 좌석 전체를 받는다. 동시 접속이 많아지면 바뀐 좌석만 주는 API로 바꾼다 (DECISIONS "갱신 방식")
const POLL_INTERVAL_MS = 3000

// 선택해 둔 좌석이라도 지금 예매 가능(A)한 것만 선택으로 본다. 그사이 남이 선점한 좌석은 여기서 빠진다
function availableSelection(seatList: Seat[], selectedSeatIds: ReadonlySet<number>): Set<number> {
  const availableIds = new Set(seatList.filter((seat) => seat.seatStatus === 'A').map((seat) => seat.seatId))
  return new Set([...selectedSeatIds].filter((seatId) => availableIds.has(seatId)))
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
        setLoaded({ ...seats, maxTicketsPerMember: detail.performance.maxTicketsPerMember, gradeList: detail.gradeList })
      },
      (caught: unknown) => {
        if (!ignore) setErrorCode(toApiError(caught).code)
      },
    )
    return () => {
      ignore = true
    }
  }, [performanceId, retryCount])

  // 처음 불러오기가 끝난 뒤부터 주기적으로 좌석 상태만 다시 받는다. 받는 동안에도 화면은 이전 좌석을 그대로 보여 준다
  const ready = loaded !== null
  useEffect(() => {
    if (!ready) return
    let stopped = false
    // 서버가 느려 앞 요청이 아직 안 끝났으면 요청이 쌓이지 않게 이번 차례는 건너뛴다
    let inFlight = false
    const timer = window.setInterval(() => {
      // 다른 탭을 보고 있으면 아무도 안 보는 화면이라 서버에 묻지 않는다
      if (inFlight || document.hidden) return
      inFlight = true
      fetchPerformanceSeats(performanceId)
        .then(
          (seats) => {
            if (!stopped) setLoaded((previous) => previous && { ...previous, ...seats })
          },
          (caught: unknown) => {
            const code = toApiError(caught).code
            // 머무는 동안 입장 권한 15분이 지났거나 세션이 끊기면 위의 분기가 대기열·로그인으로 보낸다
            // 그 밖의 오류(일시적인 연결 실패 등)는 화면을 그대로 두고 다음 차례에 다시 묻는다
            if (!stopped && (code === 'ENTRY_REQUIRED' || code === 'AUTH_REQUIRED')) setErrorCode(code)
          },
        )
        .finally(() => {
          inFlight = false
        })
    }, POLL_INTERVAL_MS)
    // 화면을 떠나면 타이머를 멈추고, 이미 보낸 요청의 응답은 버린다
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [performanceId, ready])

  function retry() {
    setErrorCode(null)
    setRetryCount((count) => count + 1)
  }

  // 이미 예매한 매수는 화면이 모른다. 그것까지 더한 최종 검사는 서버 선점 API(#39)가 한다
  function toggleSeat(seatId: number) {
    if (!loaded) return
    // 선점당해 빠진 좌석은 다음 클릭 때 선택 목록에서도 정리된다
    const next = availableSelection(loaded.seatList, selectedSeatIds)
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

  const selection = availableSelection(loaded.seatList, selectedSeatIds)
  const lostCount = selectedSeatIds.size - selection.size

  return (
    <section>
      <h1>좌석 선택</h1>
      <p>
        선택 {selection.size} / 최대 {loaded.maxTicketsPerMember}석
      </p>
      {limitReached && <p role="alert">1인당 최대 {loaded.maxTicketsPerMember}석까지 선택할 수 있습니다.</p>}
      {lostCount > 0 && <p role="alert">선택한 좌석 중 {lostCount}석이 다른 사람에게 선점되어 선택에서 뺐습니다.</p>}
      {/* 좌석 맵은 남은 너비를 다 쓰고(화면에 맞춤 계산 기준), 패널은 오른쪽에 고정 너비로 둔다 */}
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <SeatLayout seatList={loaded.seatList} selectedSeatIds={selection} onSelect={toggleSeat} />
        </div>
        <div style={{ width: 260, flexShrink: 0 }}>
          <SelectedSeatPanel
            selectedSeats={loaded.seatList.filter((seat) => selection.has(seat.seatId))}
            sectorList={loaded.sectorList}
            gradeList={loaded.gradeList}
            onRemove={toggleSeat}
          />
        </div>
      </div>
    </section>
  )
}

export default SeatSelectPage
