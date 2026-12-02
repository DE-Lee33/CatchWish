import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { genreLabel, searchPerformances } from '../api/performances.ts'
import GenreTabs from '../components/performance/GenreTabs.tsx'
import PerformanceResultList from '../components/performance/PerformanceResultList.tsx'
import SearchBar from '../components/performance/SearchBar.tsx'
import { readPage, toQuery } from '../components/performance/performanceQuery.ts'
import { usePerformanceList } from '../components/performance/usePerformanceList.ts'

function SearchResultPage() {
  // 목록 화면처럼 검색어·장르·페이지를 주소에 두어 새로고침·뒤로 가기·링크 공유에도 같은 결과가 나오게 한다
  const [searchParams, setSearchParams] = useSearchParams()
  const keyword = searchParams.get('keyword') ?? ''
  const genre = searchParams.get('genre') ?? ''
  const page = readPage(searchParams)

  // 검색어·장르·페이지가 그대로면 같은 함수를 넘겨야 usePerformanceList가 다시 부르지 않는다
  const load = useCallback(() => searchPerformances(keyword, genre, page), [keyword, genre, page])
  const { loaded, failed, retry } = usePerformanceList(load)

  function moveTo(nextKeyword: string, nextGenre: string, nextPage: number) {
    setSearchParams(toQuery(nextKeyword, nextGenre, nextPage))
  }

  // 검색어가 비면 서버가 전체를 주므로 문구도 목록 화면과 같게 둔다 (DECISIONS "빈 검색 화면 처리")
  const label = keyword ? `'${keyword}' · ${genreLabel(genre)}` : genreLabel(genre)
  const emptyMessage = keyword ? `'${keyword}' 검색 결과가 없습니다.` : '등록된 공연이 없습니다.'

  return (
    <section>
      <h1>공연 검색</h1>
      {/* 뒤로 가기로 주소의 검색어가 바뀌면 입력창도 그 값으로 다시 만들려고 key를 검색어로 둔다 */}
      <SearchBar key={keyword} keyword={keyword} onSearch={(nextKeyword) => moveTo(nextKeyword, genre, 1)} />
      {/* 검색어·장르를 바꾸면 결과 수가 달라져서 1페이지로 돌아간다 */}
      <GenreTabs genre={genre} onChange={(nextGenre) => moveTo(keyword, nextGenre, 1)} />
      <PerformanceResultList
        loaded={loaded}
        failed={failed}
        onRetry={retry}
        label={label}
        emptyMessage={emptyMessage}
        page={page}
        onPageChange={(nextPage) => moveTo(keyword, genre, nextPage)}
      />
    </section>
  )
}

export default SearchResultPage
