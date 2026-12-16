import type { Performance } from '../../api/performances.ts'
import { genreLabel } from '../../api/performances.ts'
import { formatDateTime } from '../performance/formatDateTime.ts'

type PendingPerformanceListProps = {
  performances: Performance[]
  selectedId: number | null
  onSelect: (performanceId: number) => void
}

// M30-1 심사 대기 목록. 항목을 누르면 부모가 상세(ReviewDetail)를 연다
function PendingPerformanceList({ performances, selectedId, onSelect }: PendingPerformanceListProps) {
  if (performances.length === 0) return <p>심사 대기 중인 공연이 없습니다.</p>

  return (
    <ul className="list">
      {performances.map((performance) => (
        <li key={performance.performanceId}>
          <button
            type="button"
            onClick={() => onSelect(performance.performanceId)}
            aria-pressed={performance.performanceId === selectedId}
          >
            <strong>{performance.performanceName}</strong>
            <span className="muted">
              {' '}
              · {genreLabel(performance.genre)} · {performance.venueName} · 신청 {formatDateTime(performance.createdAt)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export default PendingPerformanceList
