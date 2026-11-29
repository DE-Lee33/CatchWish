import { Link } from 'react-router'
import type { Performance } from '../../api/performances.ts'
import { formatDateTime } from './formatDateTime.ts'

type PerformanceCardProps = {
  performance: Performance
  now: number
}

function PerformanceCard({ performance, now }: PerformanceCardProps) {
  // 목록에는 공연 전인 공연만 오므로 예매 오픈 시각만 보면 상태가 정해진다
  const bookingOpened = performance.bookingOpenAt <= now

  return (
    <article>
      <p>{bookingOpened ? '예매 중' : '오픈 예정'}</p>
      <h2>{performance.performanceName}</h2>
      <p>{formatDateTime(performance.showAt)} · {performance.venueName}</p>
      {!bookingOpened && <p>예매 오픈 {formatDateTime(performance.bookingOpenAt)}</p>}
      <Link to={`/performances/${performance.performanceId}`}>공연 상세</Link>
    </article>
  )
}

export default PerformanceCard
