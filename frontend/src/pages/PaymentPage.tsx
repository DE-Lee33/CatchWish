import { useCallback, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { toApiError } from '../api/client.ts'
import { PAYMENT_METHOD_LABELS, payBooking, type PaymentMethod } from '../api/payments.ts'
import HoldTimer from '../components/payment/HoldTimer.tsx'
import type { BookingCompleteState } from './BookingCompletePage.tsx'
import { totalPrice, type SelectedSeatRow } from '../components/seat/selectedSeatRows.ts'

// 좌석 화면이 [예매하기] 성공 때 navigate state로 넘기는 데이터 (DECISIONS "결제 화면 데이터")
export type PaymentState = {
  performanceId: number
  performanceName: string
  seats: SelectedSeatRow[]
  // 선점 마감 시각 (이 브라우저 시계 기준 epoch ms)
  holdDeadline: number
}

// M23 결제 화면: 고른 좌석·합계·남은 시간·결제 수단, [결제하기]
// 화면의 금액은 안내용이고 실제 결제 금액은 서버가 예매 좌석 가격으로 다시 계산한다
function PaymentPage() {
  const { bookingId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as PaymentState | null

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CARD')
  // 요청 중에는 버튼을 막아 연타해도 결제 요청이 한 번만 간다
  const [paying, setPaying] = useState(false)
  const [expired, setExpired] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  // HoldTimer의 effect 의존값이라 렌더마다 새 함수가 되지 않게 고정한다
  const expire = useCallback(() => setExpired(true), [])

  // 로그인 후 이 결제 화면으로 돌아오게 지금 주소를 redirect에 남긴다
  if (errorCode === 'AUTH_REQUIRED') {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
  }
  // 새로고침·주소 직접 입력이면 state가 없다. 선점은 서버에 남아 있어도 다시 예매하면 서버가 이전 선점을 푼다
  if (!state) {
    return (
      <section>
        <p role="alert">결제 정보가 없습니다. 좌석을 다시 선택해 주세요.</p>
        <Link to="/">공연 목록으로</Link>
      </section>
    )
  }

  // 아래 handlePay 안에서도 null이 아닌 값으로 쓰려고 확인이 끝난 값을 상수로 잡아 둔다
  const paymentState = state

  function handlePay() {
    if (paying || expired) return
    setPaying(true)
    setErrorMessage(null)
    payBooking(Number(bookingId), paymentMethod).then(
      // 성공 뒤에는 paying을 풀지 않는다. 화면이 바뀌기 전까지 다시 눌리지 않게
      // replace: 완료 화면에서 뒤로 가기로 이미 결제한 결제 화면에 돌아오지 않게
      (payment) => {
        const completeState: BookingCompleteState = {
          performanceId: paymentState.performanceId,
          performanceName: paymentState.performanceName,
          seats: paymentState.seats,
          payment,
        }
        navigate(`/bookings/${encodeURIComponent(bookingId)}/complete`, { replace: true, state: completeState })
      },
      (caught: unknown) => {
        setPaying(false)
        const { code, message } = toApiError(caught)
        if (code === 'HOLD_EXPIRED') {
          // 타이머보다 서버가 먼저 만료를 알 수도 있다 (시계 차이, 스케줄러). 같은 만료 안내로 보여 준다
          setExpired(true)
        } else {
          setErrorCode(code)
          setErrorMessage(message)
        }
      },
    )
  }

  const seatsPath = `/performances/${state.performanceId}/seats`

  return (
    <section className="card narrow">
      <h1>결제</h1>
      <p>
        {state.performanceName} · 예매번호 {bookingId}
      </p>
      {expired ? (
        <p role="alert">
          선점 시간이 만료되었습니다. <Link to={seatsPath}>좌석 다시 선택하기</Link>
        </p>
      ) : (
        <HoldTimer deadline={state.holdDeadline} onExpire={expire} />
      )}
      <ul>
        {state.seats.map((seat) => (
          <li key={seat.seatId}>
            {seat.seatNumber} · {seat.sectorName}
            {seat.gradeName && ` · ${seat.gradeName} ${seat.price.toLocaleString('ko-KR')}원`}
          </li>
        ))}
      </ul>
      <p>합계 {totalPrice(state.seats).toLocaleString('ko-KR')}원</p>
      <fieldset disabled={expired}>
        <legend>결제 수단</legend>
        {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => (
          <label key={method}>
            <input
              type="radio"
              name="paymentMethod"
              value={method}
              checked={paymentMethod === method}
              onChange={() => setPaymentMethod(method)}
            />
            {PAYMENT_METHOD_LABELS[method]}
          </label>
        ))}
      </fieldset>
      {errorMessage && <p role="alert">{errorMessage}</p>}
      <button type="button" className="button-primary" onClick={handlePay} disabled={paying || expired}>
        {paying ? '결제 중...' : '결제하기'}
      </button>
    </section>
  )
}

export default PaymentPage
