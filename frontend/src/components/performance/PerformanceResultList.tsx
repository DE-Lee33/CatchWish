import { PAGE_SIZE } from '../../api/performances.ts'
import Pagination from './Pagination.tsx'
import PerformanceCard from './PerformanceCard.tsx'
import type { LoadedPerformanceList } from './usePerformanceList.ts'

type PerformanceResultListProps = {
  // usePerformanceList가 돌려준 값을 그대로 받는다
  loaded: LoadedPerformanceList | null
  failed: boolean
  onRetry: () => void
  // 목록과 검색에서 다른 건 문구뿐이라 문구만 받는다
  label: string
  emptyMessage: string
  page: number
  onPageChange: (page: number) => void
}

// 목록(M4)·검색(M5) 화면이 같이 쓰는 결과 영역: 실패·로딩·0건·카드 목록·페이지 버튼
function PerformanceResultList({
  loaded,
  failed,
  onRetry,
  label,
  emptyMessage,
  page,
  onPageChange,
}: PerformanceResultListProps) {
  if (failed) {
    return (
      <>
        <p role="alert">공연 목록을 불러오지 못했습니다.</p>
        <button type="button" onClick={onRetry}>다시 시도</button>
      </>
    )
  }
  if (!loaded) return <p>불러오는 중...</p>
  // 목록이 비어도 공연이 있으면 주소의 page가 마지막 페이지를 넘은 것이라 문구를 나누고 페이지 버튼은 남긴다
  if (loaded.totalCount === 0) return <p>{emptyMessage}</p>
  return (
    <>
      <p>{label} · 총 {loaded.totalCount}개 공연</p>
      {loaded.performanceList.length === 0 ? (
        <p>없는 페이지입니다. 아래 번호를 눌러 이동해주세요.</p>
      ) : (
        <ul className="card-grid">
          {loaded.performanceList.map((performance) => (
            <li key={performance.performanceId}>
              <PerformanceCard performance={performance} now={loaded.loadedAt} />
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} totalPages={Math.ceil(loaded.totalCount / PAGE_SIZE)} onChange={onPageChange} />
    </>
  )
}

export default PerformanceResultList
