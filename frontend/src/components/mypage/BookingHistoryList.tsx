import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { fetchMyBookings, type MyBooking } from '../../api/bookings.ts'
import { formatDateTime } from '../performance/formatDateTime.ts'

// 조회 중, 실패, 성공을 구분한다. 빈 목록은 성공이다 (MyPerformanceList와 같은 방식)
type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'success'; bookings: MyBooking[] }

function totalPrice(booking: MyBooking): number {
  return booking.seats.reduce((sum, seat) => sum + seat.priceAtBooking, 0)
}

// M7 예매 내역. 서버가 결제 완료 건만 최근 순으로 준다
function BookingHistoryList() {
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    fetchMyBookings(controller.signal)
      .then((bookings) => {
        if (!controller.signal.aborted) setState({ status: 'success', bookings })
      })
      .catch(() => {
        // 탭을 벗어나 취소된 요청은 실패로 표시하지 않는다
        if (!controller.signal.aborted) setState({ status: 'error' })
      })
    return () => controller.abort()
  }, [])

  return (
    <section aria-labelledby="booking-history-title">
      <h2 id="booking-history-title">예매 내역</h2>

      {state.status === 'loading' && <p role="status">예매 내역을 불러오는 중입니다.</p>}
      {state.status === 'error' && <p role="alert">예매 내역을 불러오지 못했습니다.</p>}

      {state.status === 'success' &&
        (state.bookings.length === 0 ? (
          <p>예매 내역이 없습니다.</p>
        ) : (
          <ul className="card-grid">
            {state.bookings.map((booking) => (
              <li key={booking.bookingId}>
                <article className="card">
                  <h3>
                    <Link to={`/performances/${booking.performanceId}`}>{booking.performanceName}</Link>
                  </h3>
                  <p className="muted">
                    예매번호 {booking.bookingId} · {formatDateTime(booking.createdAt)} 예매
                  </p>
                  <ul>
                    {booking.seats.map((seat) => (
                      <li key={seat.seatId}>
                        {seat.seatNumber} · {seat.sectorName} · {seat.gradeName}{' '}
                        {seat.priceAtBooking.toLocaleString('ko-KR')}원
                      </li>
                    ))}
                  </ul>
                  <p>합계 {totalPrice(booking).toLocaleString('ko-KR')}원</p>
                  <Link to={`/bookings/${booking.bookingId}`} className="button">
                    상세 보기
                  </Link>
                </article>
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}

export default BookingHistoryList
