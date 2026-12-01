import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { fetchPerformances, genreLabel } from '../api/performances.ts'
import GenreTabs from '../components/performance/GenreTabs.tsx'
import PerformanceResultList from '../components/performance/PerformanceResultList.tsx'
import { usePerformanceList } from '../components/performance/usePerformanceList.ts'

function PerformanceListPage() {
  // 장르·페이지를 state가 아니라 주소에 두어 새로고침·뒤로 가기·링크 공유에도 같은 목록이 나오게 한다
  const [searchParams, setSearchParams] = useSearchParams()
  const genre = searchParams.get('genre') ?? ''
  // 주소창은 누구나 고칠 수 있어서 숫자가 아니거나 1보다 작으면 1페이지로 본다
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '', 10) || 1)

  // 장르·페이지가 그대로면 같은 함수를 넘겨야 usePerformanceList가 다시 부르지 않는다
  const load = useCallback(() => fetchPerformances(genre, page), [genre, page])
  const { loaded, failed, retry } = usePerformanceList(load)

  function moveTo(nextGenre: string, nextPage: number) {
    // 기본값(전체, 1페이지)은 주소에서 빼서 첫 화면 주소가 /로 남게 한다
    const params = new URLSearchParams()
    if (nextGenre) params.set('genre', nextGenre)
    if (nextPage > 1) params.set('page', String(nextPage))
    setSearchParams(params)
  }

  return (
    <section>
      <h1>공연 찾기</h1>
      {/* 장르를 바꾸면 그 장르의 페이지 수가 달라서 1페이지로 돌아간다 */}
      <GenreTabs genre={genre} onChange={(nextGenre) => moveTo(nextGenre, 1)} />
      <PerformanceResultList
        loaded={loaded}
        failed={failed}
        onRetry={retry}
        label={genreLabel(genre)}
        emptyMessage="등록된 공연이 없습니다."
        page={page}
        onPageChange={(nextPage) => moveTo(genre, nextPage)}
      />
    </section>
  )
}

export default PerformanceListPage
