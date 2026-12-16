import { useEffect, useState } from 'react'
import { fetchPerformanceReview, genreLabel, type PerformanceReview } from '../../api/performances.ts'
import { toApiError } from '../../api/client.ts'
import { formatDateTime } from '../performance/formatDateTime.ts'
import ApproveButton from './ApproveButton.tsx'
import ProofFileViewer from './ProofFileViewer.tsx'
import RejectForm from './RejectForm.tsx'

type ReviewDetailProps = {
  performanceId: number
  // 승인·반려가 끝나면 부모가 대기 목록을 다시 불러오고 상세를 닫는다
  onReviewed: () => void
  onError: (message: string) => void
}

// 조회 중, 실패, 성공을 구분한다
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; review: PerformanceReview }

// M30-1 심사 상세: 공연 정보 + 대관 증빙 + 승인·반려
function ReviewDetail({ performanceId, onReviewed, onError }: ReviewDetailProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  // 부모가 key={performanceId}로 다시 만들어 주므로 공연이 바뀌면 loading부터 시작한다
  useEffect(() => {
    const controller = new AbortController()
    fetchPerformanceReview(performanceId, controller.signal).then(
      (review) => {
        if (!controller.signal.aborted) setState({ status: 'success', review })
      },
      (caught: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', message: toApiError(caught).message })
      },
    )
    return () => controller.abort()
  }, [performanceId])

  if (state.status === 'loading') return <p>불러오는 중...</p>
  if (state.status === 'error') return <p role="alert">{state.message}</p>

  const { performance, rentalProof } = state.review
  // 심사는 심사 중(P) 공연만 가능하다. 목록 밖에서 이미 처리된 공연이면 버튼을 막는다
  const reviewable = performance.approvalStatus === 'P'
  // 공연 일시가 대관 기간 밖이면 반려 사유로 눈에 띄게 알려 준다 (심사자가 직접 판단)
  const outOfRental =
    rentalProof !== null && (performance.showAt < rentalProof.rentalStartAt || performance.showAt > rentalProof.rentalEndAt)

  return (
    <article>
      <h2>{performance.performanceName}</h2>
      <p className="muted">
        {genreLabel(performance.genre)} · {performance.venueName} ({performance.venueAddress})
      </p>
      <p>
        공연 일시 {formatDateTime(performance.showAt)} · 예매 오픈 {formatDateTime(performance.bookingOpenAt)}
      </p>
      <p>출연진 {performance.castInfo}</p>
      <p>{performance.description}</p>

      <h3>대관 증빙</h3>
      <ProofFileViewer performanceId={performance.performanceId} proof={rentalProof} />
      {outOfRental && <p role="alert">공연 일시가 대관 기간 밖입니다.</p>}

      {!reviewable && <p role="status">이미 심사가 끝난 공연입니다.</p>}
      <p className="actions">
        <ApproveButton
          performanceId={performance.performanceId}
          disabled={!reviewable}
          onDone={onReviewed}
          onError={onError}
        />
      </p>
      <RejectForm
        performanceId={performance.performanceId}
        disabled={!reviewable}
        onDone={onReviewed}
        onError={onError}
      />
    </article>
  )
}

export default ReviewDetail
