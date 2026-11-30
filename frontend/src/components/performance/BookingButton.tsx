import { useNavigate } from 'react-router'
import type { Performance } from '../../api/performances.ts'
import { useAuth } from '../auth/AuthContext.ts'
import { formatDateTime } from './formatDateTime.ts'

type BookingButtonProps = {
  performance: Performance
  now: number
}

// 화면 03 규칙: 오픈 전·종료면 비활성. 매진은 잔여석(M25)이 생기면 더한다
function BookingButton({ performance, now }: BookingButtonProps) {
  const { member } = useAuth()
  const navigate = useNavigate()
  const detailPath = `/performances/${performance.performanceId}`

  function startBooking() {
    // 화면 03: 로그인이 필요하면 지금 주소를 redirect에 남겨 로그인 후 이 상세로 돌아온다
    if (!member) {
      navigate(`/login?redirect=${encodeURIComponent(detailPath)}`)
      return
    }
    // 예매는 대기열(M14)부터 시작한다
    navigate(`${detailPath}/queue`)
  }

  if (performance.showAt <= now) {
    return <button type="button" disabled>공연 종료</button>
  }
  if (performance.bookingOpenAt > now) {
    return <button type="button" disabled>{formatDateTime(performance.bookingOpenAt)} 예매 오픈</button>
  }
  return <button type="button" onClick={startBooking}>예매하기</button>
}

export default BookingButton
