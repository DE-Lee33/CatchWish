import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { fetchBooking, type BookingDetailData } from '../api/bookings.ts'
import { toApiError } from '../api/client.ts'
import BookingDetail from '../components/booking/BookingDetail.tsx'

// 조회 중, 실패, 성공을 구분한다 (BookingHistoryList와 같은 방식). code는 화면 분기용 서버 오류 코드
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'success'; booking: BookingDetailData }

function BookingDetailLoader({ bookingId }: { bookingId: number }) {
  const location = useLocation()
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    fetchBooking(bookingId, controller.signal)
      .then((booking) => {
        if (!controller.signal.aborted) setState({ status: 'success', booking })
      })
      .catch((caught: unknown) => {
        // 화면을 벗어나 취소된 요청은 실패로 표시하지 않는다
        if (!controller.signal.aborted) setState({ status: 'error', code: toApiError(caught).code })
      })
    return () => controller.abort()
  }, [bookingId])

  if (state.status === 'loading') return <p role="status">예매 정보를 불러오는 중입니다.</p>

  if (state.status === 'error') {
    // 로그인 후 이 예매 화면으로 돌아오게 지금 주소를 redirect에 남긴다
    if (state.code === 'AUTH_REQUIRED') {
      return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
    }
    return (
      <section>
        <p role="alert">
          {state.code === 'NOT_FOUND' ? '예매 내역을 찾을 수 없습니다.' : '예매 정보를 불러오지 못했습니다.'}
        </p>
        <Link to="/mypage/bookings">예매 내역으로</Link>
      </section>
    )
  }

  return (
    <BookingDetail
      booking={state.booking}
      onCancelled={(booking) => setState({ status: 'success', booking })}
    />
  )
}

// M16 예매 상세·M17 예매 취소 화면
function BookingDetailPage() {
  const { bookingId = '' } = useParams()
  const id = Number(bookingId)

  if (!Number.isInteger(id) || id < 1) {
    return (
      <section>
        <p role="alert">잘못된 주소입니다.</p>
        <Link to="/mypage/bookings">예매 내역으로</Link>
      </section>
    )
  }
  // key: 같은 화면에서 예매 번호만 바뀌어도 이전 예매 데이터가 남지 않게 새로 시작한다
  return <BookingDetailLoader key={id} bookingId={id} />
}

export default BookingDetailPage
