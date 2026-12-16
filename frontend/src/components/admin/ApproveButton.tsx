import { useState } from 'react'
import { approvePerformance } from '../../api/performances.ts'
import { toApiError } from '../../api/client.ts'

type ApproveButtonProps = {
  performanceId: number
  disabled?: boolean
  onDone: () => void
  onError: (message: string) => void
}

// M30-2 승인. 승인하면 공연이 공개되므로 한 번 확인한다
function ApproveButton({ performanceId, disabled, onDone, onError }: ApproveButtonProps) {
  const [submitting, setSubmitting] = useState(false)

  async function handleClick() {
    if (submitting || !window.confirm('이 공연을 승인하고 공개할까요?')) return
    setSubmitting(true)
    try {
      await approvePerformance(performanceId)
      onDone()
    } catch (caught) {
      // 이미 심사가 끝난 공연(409)이면 서버 message를 그대로 보여 준다
      onError(toApiError(caught).message)
      setSubmitting(false)
    }
  }

  return (
    <button type="button" className="button-primary" onClick={handleClick} disabled={disabled || submitting}>
      {submitting ? '승인 중...' : '승인'}
    </button>
  )
}

export default ApproveButton
