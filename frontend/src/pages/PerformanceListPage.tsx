import { useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { fetchPerformances, genreLabel } from '../api/performances.ts'
import GenreTabs from '../components/performance/GenreTabs.tsx'
import PerformanceResultList from '../components/performance/PerformanceResultList.tsx'
import SearchBar from '../components/performance/SearchBar.tsx'
import { readPage, toQuery } from '../components/performance/performanceQuery.ts'
import { usePerformanceList } from '../components/performance/usePerformanceList.ts'

function PerformanceListPage() {
  // 장르·페이지를 state가 아니라 주소에 두어 새로고침·뒤로 가기·링크 공유에도 같은 목록이 나오게 한다
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const genre = searchParams.get('genre') ?? ''
  const page = readPage(searchParams)

  // 장르·페이지가 그대로면 같은 함수를 넘겨야 usePerformanceList가 다시 부르지 않는다
  const load = useCallback(() => fetchPerformances(genre, page), [genre, page])
  const { loaded, failed, retry } = usePerformanceList(load)

  function moveTo(nextGenre: string, nextPage: number) {
    setSearchParams(toQuery('', nextGenre, nextPage))
  }

  return (
    <section>
      <h1>공연 찾기</h1>
      {/* 검색 결과는 검색 화면(M5)이 그린다. 홈은 입구만 두고 검색어를 주소에 실어 넘긴다 */}
      <SearchBar keyword="" onSearch={(keyword) => navigate(`/search?${toQuery(keyword, '', 1)}`)} />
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
