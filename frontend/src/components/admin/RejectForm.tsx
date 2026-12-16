import { useState, type FormEvent } from 'react'
import { rejectPerformance } from '../../api/performances.ts'
import { toApiError } from '../../api/client.ts'

type RejectFormProps = {
  performanceId: number
  disabled?: boolean
  onDone: () => void
  onError: (message: string) => void
}

// M30-3 반려. 사유가 없으면 서버가 400으로 막는다. 화면에서도 먼저 막는다
function RejectForm({ performanceId, disabled, onDone, onError }: RejectFormProps) {
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (reason.trim() === '') {
      setFormError('반려 사유를 입력하세요.')
      return
    }
    setFormError('')
    setSubmitting(true)
    try {
      await rejectPerformance(performanceId, reason.trim())
      onDone()
    } catch (caught) {
      const apiError = toApiError(caught)
      // 사유 오류(400)는 폼 안에, 이미 처리됨(409) 같은 오류는 페이지 쪽에 보여 준다
      if (apiError.code === 'BAD_REQUEST') setFormError(apiError.message)
      else onError(apiError.message)
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} aria-label="공연 반려">
      <label>
        반려 사유
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          disabled={disabled || submitting}
        />
      </label>
      {formError && <p role="alert">{formError}</p>}
      <button type="submit" disabled={disabled || submitting}>
        {submitting ? '반려 중...' : '반려'}
      </button>
    </form>
  )
}

export default RejectForm
