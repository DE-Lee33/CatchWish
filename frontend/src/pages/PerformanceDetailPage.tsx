import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { toApiError } from '../api/client.ts'
import { fetchPerformance, type PerformanceDetail } from '../api/performances.ts'
import PerformanceInfo from '../components/performance/PerformanceInfo.tsx'
import SeatGradePriceTable from '../components/performance/SeatGradePriceTable.tsx'

function PerformanceDetailPage() {
  const { performanceId = '' } = useParams()

  // null = 불러오는 중
  const [detail, setDetail] = useState<PerformanceDetail | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  // 값이 바뀌면 useEffect가 다시 돌아 상세를 다시 부른다 ("다시 시도" 버튼용)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    // 응답이 오기 전에 화면을 떠나면 늦게 온 응답은 버린다
    let ignore = false
    fetchPerformance(performanceId).then(
      (loaded) => {
        if (ignore) return
        setErrorCode(null)
        setDetail(loaded)
      },
      (caught: unknown) => {
        if (!ignore) setErrorCode(toApiError(caught).code)
      },
    )
    return () => {
      ignore = true
    }
  }, [performanceId, retryCount])

  function retry() {
    setErrorCode(null)
    setRetryCount((count) => count + 1)
  }

  // 주소의 id가 숫자가 아니면 400이 오는데, 사용자에게는 없는 공연과 같다
  if (errorCode === 'NOT_FOUND' || errorCode === 'BAD_REQUEST') {
    return (
      <section>
        <p role="alert">공연을 찾을 수 없습니다.</p>
        <Link to="/">공연 목록으로</Link>
      </section>
    )
  }
  if (errorCode) {
    return (
      <section>
        <p role="alert">공연 정보를 불러오지 못했습니다.</p>
        <button type="button" onClick={retry}>다시 시도</button>
      </section>
    )
  }
  if (!detail) return <p>불러오는 중...</p>

  return (
    <section>
      <PerformanceInfo performance={detail.performance} />
      <SeatGradePriceTable gradeList={detail.gradeList} />
    </section>
  )
}

export default PerformanceDetailPage
