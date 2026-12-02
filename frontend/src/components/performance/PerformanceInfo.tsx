import { genreLabel, type Performance } from '../../api/performances.ts'
import { formatDateTime } from './formatDateTime.ts'
import PerformancePoster from './PerformancePoster.tsx'

type PerformanceInfoProps = {
  performance: Performance
}

// 화면 03의 공연 정보·예매 일정 칸. 관람 연령·주최·문의는 DB 컬럼이 없어 뺐다
function PerformanceInfo({ performance }: PerformanceInfoProps) {
  return (
    <div className="detail-layout">
      <PerformancePoster performance={performance} />
      <div>
        <h1>{performance.performanceName}</h1>
        <p className="tag">{genreLabel(performance.genre)}</p>
        <section className="card">
          <h2>{formatDateTime(performance.showAt)}</h2>
          <p>{performance.venueName} · {performance.runningTime}분</p>
          {performance.venueAddress && <p>{performance.venueAddress}</p>}
          {performance.castInfo && <p>출연 {performance.castInfo}</p>}
          {performance.description && <p>{performance.description}</p>}
        </section>
        <section className="card">
          <p>예매 오픈 {formatDateTime(performance.bookingOpenAt)}</p>
          <p>1인 최대 {performance.maxTicketsPerMember}매</p>
          <p>취소 가능 기한 {formatDateTime(performance.cancelDeadlineAt)}</p>
        </section>
      </div>
    </div>
  )
}

export default PerformanceInfo
