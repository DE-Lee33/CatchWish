import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router'
import client, { toApiError } from '../../api/client.ts'

type Props = {
  performanceId: string
  onClose: () => void
}

export default function PresaleCodeModal({ performanceId, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const [codeValue, setCodeValue] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // 컴포넌트가 화면에 추가되면 브라우저 기본 모달을 연다.
  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    if (!codeValue.trim()) {
      setError('선예매 코드를 입력해 주세요.')
      return
    }

    setError('')
    setSubmitting(true)

    try {
      await client.post(`/performances/${performanceId}/presale/verify`, {
        codeValue,
      })
      onClose()
      navigate(`/performances/${performanceId}/queue`)
    } catch (requestError) {
      setError(toApiError(requestError).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="presale-title"
      onClose={onClose}
      onCancel={(event) => {
        if (submitting) event.preventDefault()
      }}
    >
      <h2 id="presale-title">선예매 코드 인증</h2>

      <form onSubmit={handleSubmit}>
        <label htmlFor="presale-code">선예매 코드</label>
        <input
          id="presale-code"
          value={codeValue}
          onChange={(event) => {
            setCodeValue(event.target.value)
            setError('')
          }}
          disabled={submitting}
        />

        {error && <p role="alert">{error}</p>}

        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          disabled={submitting}
        >
          닫기
        </button>
        <button type="submit" className="button-primary" disabled={submitting}>
          {submitting ? '인증 중…' : '인증하기'}
        </button>
      </form>
    </dialog>
  )
}