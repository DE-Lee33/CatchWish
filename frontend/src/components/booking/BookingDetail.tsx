import { useState } from 'react'
import { Link } from 'react-router'
import type { BookingDetailData } from '../../api/bookings.ts'
import { formatDateTime } from '../performance/formatDateTime.ts'
import CancelForm from './CancelForm.tsx'

type BookingDetailProps = {
  booking: BookingDetailData
  // 취소가 끝나면 부모가 새 예매 데이터로 갈아 끼운다
  onCancelled: (booking: BookingDetailData) => void
}

function totalPrice(booking: BookingDetailData): number {
  return booking.seats.reduce((sum, seat) => sum + seat.priceAtBooking, 0)
}

// M16 예매 상세: 공연·예매 시각·좌석·합계, 결제 완료 예매는 [예매 취소]로 CancelForm을 연다
function BookingDetail({ booking, onCancelled }: BookingDetailProps) {
  const [cancelling, setCancelling] = useState(false)
  const canceled = booking.bookingStatus === 'X'

  function handleCancelled(updated: BookingDetailData) {
    setCancelling(false)
    onCancelled(updated)
  }

  return (
    <section className="card narrow" aria-labelledby="booking-detail-title">
      <h1 id="booking-detail-title">예매 상세</h1>
      <p>
        <Link to={`/performances/${booking.performanceId}`}>{booking.performanceName}</Link>
      </p>
      <p>{canceled ? <strong>취소된 예매</strong> : <strong>예매 완료</strong>}</p>
      <dl>
        <dt>예매번호</dt>
        <dd>{booking.bookingId}</dd>
        <dt>예매 일시</dt>
        <dd>{formatDateTime(booking.createdAt)}</dd>
        <dt>좌석</dt>
        <dd>
          <ul>
            {booking.seats.map((seat) => (
              <li key={seat.seatId}>
                {seat.seatNumber} · {seat.sectorName} · {seat.gradeName}{' '}
                {seat.priceAtBooking.toLocaleString('ko-KR')}원
              </li>
            ))}
          </ul>
        </dd>
        <dt>합계</dt>
        <dd>{totalPrice(booking).toLocaleString('ko-KR')}원</dd>
        {canceled && (
          <>
            <dt>환불 계좌</dt>
            <dd>{booking.refundAccount}</dd>
          </>
        )}
      </dl>

      {canceled ? (
        <p role="status">예매가 취소되었습니다.</p>
      ) : cancelling ? (
        <CancelForm bookingId={booking.bookingId} onCancelled={handleCancelled} onClose={() => setCancelling(false)} />
      ) : (
        <p className="actions">
          <button type="button" onClick={() => setCancelling(true)}>
            예매 취소
          </button>
        </p>
      )}

      <p className="actions">
        <Link to="/mypage/bookings" className="button">예매 내역 보기</Link>
        <Link to="/" className="button">공연 목록으로</Link>
      </p>
    </section>
  )
}

export default BookingDetail
