import { Link } from 'react-router'
import type { Performance } from '../../api/performances.ts'
import { formatDateTime } from './formatDateTime.ts'
import PerformancePoster from './PerformancePoster.tsx'

type PerformanceCardProps = {
  performance: Performance
  now: number
}

// 카드는 좁아서 앞 2명만 보이고 나머지는 "외 N명"으로 줄인다 (상세 화면은 전체).
// 출연진은 등록 때 자유 입력이라 쉼표로만 나누고, 쉼표가 없으면 통째로 한 명으로 본다
function shortCast(castInfo: string): string {
  const names = castInfo.split(',').map((name) => name.trim()).filter((name) => name !== '')
  if (names.length <= 2) return names.join(', ')
  return `${names.slice(0, 2).join(', ')} 외 ${names.length - 2}명`
}

function PerformanceCard({ performance, now }: PerformanceCardProps) {
  // 목록에는 공연 전인 공연만 오므로 예매 오픈 시각만 보면 상태가 정해진다
  const bookingOpened = performance.bookingOpenAt <= now
  const cast = shortCast(performance.castInfo ?? '')

  return (
    <article className="card">
      <PerformancePoster performance={performance} />
      <p className={bookingOpened ? 'tag' : 'tag tag-muted'}>{bookingOpened ? '예매 중' : '오픈 예정'}</p>
      <h2>{performance.performanceName}</h2>
      {cast && <p>출연 {cast}</p>}
      <p className="muted">{formatDateTime(performance.showAt)} · {performance.venueName}</p>
      {!bookingOpened && <p>예매 오픈 {formatDateTime(performance.bookingOpenAt)}</p>}
      <Link to={`/performances/${performance.performanceId}`} className="button">공연 상세</Link>
    </article>
  )
}

export default PerformanceCard
