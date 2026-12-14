import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { cancelBooking, MAX_REFUND_ACCOUNT_LENGTH, type BookingDetailData } from '../../api/bookings.ts'
import { toApiError } from '../../api/client.ts'

type CancelFormProps = {
  bookingId: number
  // 취소가 끝나면 서버가 돌려준 취소된 예매를 화면에 넘긴다
  onCancelled: (booking: BookingDetailData) => void
  onClose: () => void
}

// M17 예매 취소 폼. BookingDetail의 [예매 취소]를 누르면 열린다 (별도 요청 없음)
function CancelForm({ bookingId, onCancelled, onClose }: CancelFormProps) {
  const location = useLocation()
  const [refundAccount, setRefundAccount] = useState('')
  // 요청 중에는 버튼을 막아 연타해도 취소 요청이 한 번만 간다
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  // 로그인 후 이 예매 화면으로 돌아오게 지금 주소를 redirect에 남긴다
  if (errorCode === 'AUTH_REQUIRED') {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const account = refundAccount.trim()
    if (!account) {
      setErrorMessage('환불 계좌를 입력해 주세요.')
      return
    }
    setSubmitting(true)
    setErrorMessage('')
    cancelBooking(bookingId, account).then(
      // 성공 뒤에는 submitting을 풀지 않는다. 폼이 닫히기 전까지 다시 눌리지 않게
      onCancelled,
      (caught: unknown) => {
        setSubmitting(false)
        const { code, message } = toApiError(caught)
        setErrorCode(code)
        // 기한 지남·이미 취소됨은 서버 message가 그대로 안내 문구다
        setErrorMessage(message)
      },
    )
  }

  return (
    <form onSubmit={handleSubmit} aria-label="예매 취소">
      <p className="notice">취소하면 되돌릴 수 없습니다. 환불은 입력한 계좌로 진행됩니다.</p>
      <label>
        환불 계좌
        <input
          value={refundAccount}
          onChange={(event) => setRefundAccount(event.target.value)}
          placeholder="예) 국민 111-222-333444"
          maxLength={MAX_REFUND_ACCOUNT_LENGTH}
          disabled={submitting}
          required
        />
      </label>
      {errorMessage && <p role="alert">{errorMessage}</p>}
      <p className="actions">
        <button type="submit" className="button-primary" disabled={submitting}>
          {submitting ? '취소하는 중...' : '예매 취소하기'}
        </button>
        <button type="button" onClick={onClose} disabled={submitting}>
          닫기
        </button>
      </p>
    </form>
  )
}

export default CancelForm
