import { Link, useLocation } from 'react-router'
import { PAYMENT_METHOD_LABELS, type PaymentResult } from '../api/payments.ts'
import type { SelectedSeatRow } from '../components/seat/selectedSeatRows.ts'

// 결제 화면이 결제 성공 때 navigate state로 넘기는 데이터. 금액은 서버 결제 응답(실제 결제 금액)을 쓴다
export type BookingCompleteState = {
  performanceId: number
  performanceName: string
  seats: SelectedSeatRow[]
  payment: PaymentResult
}

// M23 예매 완료 화면: 예매번호·공연·좌석·결제 금액
function BookingCompletePage() {
  const state = useLocation().state as BookingCompleteState | null

  // 새로고침·주소 직접 입력이면 state가 없다. 예매는 이미 확정됐으니 완료 문구와 이동 링크만 보여 준다
  if (!state) {
    return (
      <section className="card narrow">
        <h1>예매 완료</h1>
        <p>예매 내역은 마이페이지에서 확인할 수 있습니다.</p>
        <p className="actions">
          <Link to="/mypage/bookings" className="button">예매 내역 보기</Link>
          <Link to="/" className="button">공연 목록으로</Link>
        </p>
      </section>
    )
  }

  const { payment } = state
  return (
    <section className="card narrow">
      <h1>예매가 완료되었습니다</h1>
      <dl>
        <dt>예매번호</dt>
        <dd>{payment.bookingId}</dd>
        <dt>공연</dt>
        <dd>
          <Link to={`/performances/${state.performanceId}`}>{state.performanceName}</Link>
        </dd>
        <dt>좌석</dt>
        <dd>
          <ul>
            {state.seats.map((seat) => (
              <li key={seat.seatId}>
                {seat.seatNumber} · {seat.sectorName}
                {seat.gradeName && ` · ${seat.gradeName}`}
              </li>
            ))}
          </ul>
        </dd>
        <dt>결제 금액</dt>
        <dd>
          {payment.paymentAmount.toLocaleString('ko-KR')}원 ({PAYMENT_METHOD_LABELS[payment.paymentMethod]})
        </dd>
      </dl>
      <p className="actions">
        <Link to="/mypage/bookings" className="button">예매 내역 보기</Link>
        <Link to="/" className="button">공연 목록으로</Link>
      </p>
    </section>
  )
}

export default BookingCompletePage
