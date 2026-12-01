import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { holdSeats } from '../api/bookings.ts'
import { toApiError } from '../api/client.ts'
import { fetchPerformance, type SeatGrade } from '../api/performances.ts'
import { fetchPerformanceSeats, type PerformanceSeats, type Seat } from '../api/seats.ts'
import { fetchWishlist, type WishlistItem } from '../api/wishlistApi.ts'
import SeatLayout from '../components/seat/SeatLayout.tsx'
import SelectedSeatPanel from '../components/seat/SelectedSeatPanel.tsx'
import { toSelectedSeatRows, type SelectedSeatRow } from '../components/seat/selectedSeatRows.ts'
import WishSeatPanel, { type WishSector } from '../components/seat/WishSeatPanel.tsx'
import type { PaymentState } from './PaymentPage.tsx'

type Loaded = PerformanceSeats & {
  maxTicketsPerMember: number
  // 선택 좌석 패널의 등급명·가격. 공연 상세에서 한 번만 받고 폴링 때는 그대로 둔다
  gradeList: SeatGrade[]
  // 결제·완료 화면에 보여 줄 공연 이름
  performanceName: string
}

// M25 다른 사람이 선점·예매한 좌석이 회색으로 바뀌는 주기. 서버 처리 약 0.25초라 3초면 부담이 작다
// ponytail: 매번 좌석 전체를 받는다. 동시 접속이 많아지면 바뀐 좌석만 주는 API로 바꾼다 (DECISIONS "갱신 방식")
const POLL_INTERVAL_MS = 3000

// 선택해 둔 좌석이라도 지금 예매 가능(A)한 것만 선택으로 본다. 그사이 남이 선점한 좌석은 여기서 빠진다
function availableSelection(seatList: Seat[], selectedSeatIds: ReadonlySet<number>): Set<number> {
  const availableIds = new Set(seatList.filter((seat) => seat.seatStatus === 'A').map((seat) => seat.seatId))
  return new Set([...selectedSeatIds].filter((seatId) => availableIds.has(seatId)))
}

// 공연 최대 매수에서 이미 확정한 매수를 뺀 것. 관리자가 최대 매수를 줄였을 수도 있어 0 아래로는 안 내려가게
function remainingTickets(loaded: Loaded): number {
  return Math.max(0, loaded.maxTicketsPerMember - loaded.myBookedCount)
}

// 선택한 좌석을 등급·가격까지 찾은 목록. 패널 표시와 결제 화면으로 넘길 데이터가 같은 값을 쓴다
function selectedRows(loaded: Loaded, selection: ReadonlySet<number>): SelectedSeatRow[] {
  const seats = loaded.seatList.filter((seat) => selection.has(seat.seatId))
  return toSelectedSeatRows(seats, loaded.sectorList, loaded.gradeList)
}

// M33 이 공연의 내 위시 구역만, 우선순위 순(순위 없는 위시는 뒤). 구역 없이 공연만 찜한 위시는 표시할 구역이 없어 뺀다
function wishSectorsOf(wishlist: WishlistItem[], performanceId: number, sectorList: PerformanceSeats['sectorList']): WishSector[] {
  const sectorById = new Map(sectorList.map((sector) => [sector.sectorId, sector]))
  return wishlist
    .map((item) => item.wishlist)
    .filter((wish) => wish.performanceId === performanceId)
    .sort((a, b) => (a.priority ?? Infinity) - (b.priority ?? Infinity))
    .flatMap((wish) => {
      const sector = wish.sectorId === null ? undefined : sectorById.get(wish.sectorId)
      return sector ? [{ sector, priority: wish.priority }] : []
    })
}

function SeatSelectPage() {
  const { performanceId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()

  // null = 불러오는 중
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  // 값이 바뀌면 useEffect가 다시 돌아 좌석을 다시 부른다 ("다시 시도" 버튼용)
  const [retryCount, setRetryCount] = useState(0)
  // 선택은 [예매하기]를 누르기 전까지 화면에만 있다
  const [selectedSeatIds, setSelectedSeatIds] = useState<ReadonlySet<number>>(new Set())
  const [limitReached, setLimitReached] = useState(false)
  // 선점 요청 중에는 버튼을 막아 연타해도 요청이 한 번만 간다
  const [holding, setHolding] = useState(false)
  const [holdError, setHoldError] = useState<string | null>(null)
  // M33 내 위시 목록. 위시는 덧붙이는 표시라 못 불러와도 좌석 선택은 그대로 되게 따로 받는다
  const [wishlist, setWishlist] = useState<WishlistItem[]>([])

  useEffect(() => {
    // 응답이 오기 전에 화면을 떠나면 늦게 온 응답은 버린다
    let ignore = false
    // 1인 최대 매수는 좌석 응답에 없어서 공연 상세에서 가져온다 (DECISIONS "화면 매수 제한")
    Promise.all([fetchPerformanceSeats(performanceId), fetchPerformance(performanceId)]).then(
      ([seats, detail]) => {
        if (ignore) return
        setErrorCode(null)
        setLoaded({
          ...seats,
          maxTicketsPerMember: detail.performance.maxTicketsPerMember,
          gradeList: detail.gradeList,
          performanceName: detail.performance.performanceName,
        })
      },
      (caught: unknown) => {
        if (!ignore) setErrorCode(toApiError(caught).code)
      },
    )
    return () => {
      ignore = true
    }
  }, [performanceId, retryCount])

  useEffect(() => {
    let ignore = false
    fetchWishlist().then(
      (items) => {
        if (!ignore) setWishlist(items)
      },
      // 실패하면 위시 표시만 없는 화면이 된다. 좌석 선택에 필요한 정보가 아니라 오류로 막지 않는다
      () => {},
    )
    return () => {
      ignore = true
    }
  }, [])

  // 좌석 상태만 다시 받아 기존 데이터에 합친다. 공연 상세(최대 매수·등급)는 바뀌지 않아 다시 안 받는다
  // 폴링과 선점 실패(409) 둘 다 쓴다. isCurrent가 false면 그사이 다른 공연으로 옮겼거나 화면을 떠난 것이라 응답을 버린다
  const refreshSeats = useCallback(
    (isCurrent: () => boolean) =>
      fetchPerformanceSeats(performanceId).then(
        (seats) => {
          if (isCurrent()) setLoaded((previous) => previous && { ...previous, ...seats })
        },
        (caught: unknown) => {
          const code = toApiError(caught).code
          // 머무는 동안 입장 권한 15분이 지났거나 세션이 끊기면 아래 분기가 대기열·로그인으로 보낸다
          // 그 밖의 오류(일시적인 연결 실패 등)는 화면을 그대로 두고 다음 폴링 차례에 다시 묻는다
          if (isCurrent() && (code === 'ENTRY_REQUIRED' || code === 'AUTH_REQUIRED')) setErrorCode(code)
        },
      ),
    [performanceId],
  )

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
      refreshSeats(() => !stopped).finally(() => {
        inFlight = false
      })
    }, POLL_INTERVAL_MS)
    // 화면을 떠나면 타이머를 멈추고, 이미 보낸 요청의 응답은 버린다
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [refreshSeats, ready])

  function retry() {
    setErrorCode(null)
    setRetryCount((count) => count + 1)
  }

  // 이미 확정한 매수를 뺀 만큼만 고르게 한다. 그사이 다른 탭에서 결제한 것까지 포함한 최종 검사는 서버 선점 API가 한다
  function toggleSeat(seatId: number) {
    if (!loaded) return
    // 선점당해 빠진 좌석은 다음 클릭 때 선택 목록에서도 정리된다
    const next = availableSelection(loaded.seatList, selectedSeatIds)
    if (next.has(seatId)) {
      next.delete(seatId)
    } else if (next.size >= remainingTickets(loaded)) {
      setLimitReached(true)
      return
    } else {
      next.add(seatId)
    }
    setLimitReached(false)
    setHoldError(null)
    setSelectedSeatIds(next)
  }

  // M22 선점: 성공하면 결제 화면으로 간다. 최종 판단(남이 먼저 잡았나, 이미 예매한 매수까지 넘나)은 서버가 한다
  function handleHold() {
    if (!loaded || holding) return
    const rows = selectedRows(loaded, availableSelection(loaded.seatList, selectedSeatIds))
    setHolding(true)
    setHoldError(null)
    holdSeats(
      Number(performanceId),
      rows.map((row) => row.seatId),
    ).then(
      // 성공 뒤에는 holding을 풀지 않는다. 화면이 바뀌기 전까지 버튼이 다시 눌리지 않게
      (hold) => {
        // 결제 화면은 이 데이터로 그린다 (서버 조회 API 없음, DECISIONS "결제 화면 데이터")
        const paymentState: PaymentState = {
          performanceId: Number(performanceId),
          performanceName: loaded.performanceName,
          seats: rows,
          // 서버 시계와 브라우저 시계가 달라도 남은 시간이 맞게, 만료 시각 대신 남은 초로 이 브라우저 기준 마감을 만든다
          holdDeadline: Date.now() + hold.remainingSeconds * 1000,
        }
        navigate(`/bookings/${hold.bookingId}/payment`, { state: paymentState })
      },
      (caught: unknown) => {
        setHolding(false)
        const { code, message } = toApiError(caught)
        if (code === 'ENTRY_REQUIRED' || code === 'AUTH_REQUIRED') {
          setErrorCode(code)
        } else if (code === 'SEAT_ALREADY_HELD') {
          // 3초 폴링을 기다리지 않고 바로 다시 받는다. 남이 잡은 좌석은 선택에서 빠지고 "n석이 선점되어" 안내가 뜬다
          void refreshSeats(() => true)
        } else {
          // 매수 초과는 서버 문구에 최대 매수가 들어 있다. 연결 실패 등도 toApiError가 문구를 채운다
          setHoldError(message)
        }
      },
    )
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
  const remaining = remainingTickets(loaded)
  const wishSectors = wishSectorsOf(wishlist, Number(performanceId), loaded.sectorList)
  const lostCount = selectedSeatIds.size - selection.size

  return (
    <section>
      <h1>좌석 선택</h1>
      <p>
        {loaded.myBookedCount > 0 && `이미 ${loaded.myBookedCount}석 예매 · `}선택 {selection.size} / 남은 {remaining}석
      </p>
      {remaining === 0 && <p role="alert">이미 1인 최대 매수({loaded.maxTicketsPerMember}석)를 예매했습니다.</p>}
      {limitReached && remaining > 0 && (
        <p role="alert">
          1인당 최대 {loaded.maxTicketsPerMember}석까지 예매할 수 있어 {remaining}석만 더 선택할 수 있습니다.
        </p>
      )}
      {lostCount > 0 && <p role="alert">선택한 좌석 중 {lostCount}석이 다른 사람이 먼저 예매해 선택에서 뺐습니다.</p>}
      {holdError && <p role="alert">{holdError}</p>}
      {/* 좌석 맵은 남은 너비를 다 쓰고(화면에 맞춤 계산 기준), 패널은 오른쪽에 고정 너비로 둔다 */}
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <SeatLayout
            seatList={loaded.seatList}
            selectedSeatIds={selection}
            onSelect={toggleSeat}
            wishSectorIds={new Set(wishSectors.map(({ sector }) => sector.sectorId))}
          />
        </div>
        <div style={{ width: 260, flexShrink: 0 }}>
          <SelectedSeatPanel
            rows={selectedRows(loaded, selection)}
            onRemove={toggleSeat}
            onHold={handleHold}
            holding={holding}
          />
          <WishSeatPanel wishSectors={wishSectors} />
        </div>
      </div>
    </section>
  )
}

export default SeatSelectPage
