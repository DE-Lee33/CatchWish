import { useEffect, useState } from 'react'
import type { PerformanceList } from '../../api/performances.ts'

export type LoadedPerformanceList = PerformanceList & {
  // 카드의 "예매 중/오픈 예정" 기준 시각. 렌더링 중에 Date.now()를 부르면 그릴 때마다 값이 달라져서 응답 받은 시각으로 고정한다
  loadedAt: number
}

// 목록(M4)·검색(M5) 화면이 같이 쓰는 불러오기 상태.
// load가 바뀔 때마다 다시 부르므로, 부르는 쪽은 주소 값이 바뀔 때만 새 함수가 되도록 useCallback으로 고정해서 넘긴다
export function usePerformanceList(load: () => Promise<PerformanceList>) {
  // null = 처음 불러오는 중
  const [loaded, setLoaded] = useState<LoadedPerformanceList | null>(null)
  const [failed, setFailed] = useState(false)
  // 값이 바뀌면 useEffect가 다시 돌아 목록을 다시 부른다 ("다시 시도" 버튼용)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    // 탭을 빠르게 바꾸면 앞 요청의 응답이 늦게 와서 새 목록을 덮을 수 있어, 바뀐 뒤 도착한 응답은 버린다
    let ignore = false
    load().then(
      (list) => {
        if (ignore) return
        setFailed(false)
        setLoaded({ ...list, loadedAt: Date.now() })
      },
      () => {
        if (!ignore) setFailed(true)
      },
    )
    return () => {
      ignore = true
    }
  }, [load, retryCount])

  function retry() {
    setFailed(false)
    setRetryCount((count) => count + 1)
  }

  return { loaded, failed, retry }
}
