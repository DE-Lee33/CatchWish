import { useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { toApiError } from '../api/client.ts'
import { payBooking } from '../api/payments.ts'

// M23 결제 화면 (최소판): [결제하기] 하나로 결제를 확정한다.
// 좌석·금액 표시, 남은 시간(HoldTimer), 결제 수단 선택은 23-2에서 붙인다
function PaymentPage() {
  const { bookingId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  // 요청 중에는 버튼을 막아 연타해도 결제 요청이 한 번만 간다
  const [paying, setPaying] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  function handlePay() {
    if (paying) return
    setPaying(true)
    setErrorMessage(null)
    payBooking(Number(bookingId), 'CARD').then(
      // 성공 뒤에는 paying을 풀지 않는다. 화면이 바뀌기 전까지 다시 눌리지 않게
      () => navigate(`/bookings/${encodeURIComponent(bookingId)}/complete`, { replace: true }),
      (caught: unknown) => {
        setPaying(false)
        const { code, message } = toApiError(caught)
        setErrorCode(code)
        // 만료·이미 결제 등은 서버 문구 그대로 (HOLD_EXPIRED: "좌석 선점 시간이 만료되었습니다.")
        setErrorMessage(message)
      },
    )
  }

  // 로그인 후 이 결제 화면으로 돌아오게 지금 주소를 redirect에 남긴다
  if (errorCode === 'AUTH_REQUIRED') {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
  }

  return (
    <section>
      <h1>결제</h1>
      <p>예매번호 {bookingId}</p>
      {errorMessage && <p role="alert">{errorMessage}</p>}
      <button type="button" onClick={handlePay} disabled={paying}>
        {paying ? '결제 중...' : '결제하기'}
      </button>
    </section>
  )
}

export default PaymentPage
