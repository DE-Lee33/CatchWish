import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { toApiError } from '../api/client.ts'
import { fetchPerformance, type PerformanceDetail } from '../api/performances.ts'
import ApprovalStatusBanner from '../components/performance/ApprovalStatusBanner.tsx'
import BookingButton from '../components/performance/BookingButton.tsx'
import PerformanceInfo from '../components/performance/PerformanceInfo.tsx'
import PerformancePoster from '../components/performance/PerformancePoster.tsx'
import SeatGradePriceTable from '../components/performance/SeatGradePriceTable.tsx'
import WishlistButton from '../components/performance/WishlistButton.tsx'

type Loaded = PerformanceDetail & {
  // 예매 버튼 상태 기준 시각. 렌더링 중 Date.now()는 그릴 때마다 달라져 응답 받은 시각으로 고정한다 (목록과 같은 방식)
  loadedAt: number
}

function PerformanceDetailPage() {
  const { performanceId = '' } = useParams()

  // null = 불러오는 중
  const [detail, setDetail] = useState<Loaded | null>(null)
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
        setDetail({ ...loaded, loadedAt: Date.now() })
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
      {/* 미승인 공연은 예매할 수 없으니 버튼 대신 심사 상태를 보여 준다 */}
      {!detail.performance.approved && <ApprovalStatusBanner performance={detail.performance} />}
      {/* 포스터는 왼쪽, 공연 정보·가격·예매 버튼은 오른쪽 한 열로 읽히게 둔다 */}
      <div className="detail-layout">
        <PerformancePoster performance={detail.performance} />
        <div>
          <PerformanceInfo performance={detail.performance} />
          <div className="card">
            <SeatGradePriceTable gradeList={detail.gradeList} />
          </div>
          {detail.performance.approved && (
            <div className="booking-actions">
              <BookingButton performance={detail.performance} now={detail.loadedAt} />
              {/* 위시(M12)도 예매할 수 있는 공연에만 의미가 있어 같은 조건 안에 둔다 */}
              <WishlistButton performanceId={detail.performance.performanceId} />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export default PerformanceDetailPage
