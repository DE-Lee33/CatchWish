import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getAuthCode, verifyAuthCode } from '../../api/queueApi.ts'
import { toApiError } from '../../api/client.ts'

interface Props {
  performanceId: number
  onVerified: () => void
  onExpired: () => void
}

export default function AuthCodeModal({ performanceId, onVerified, onExpired }: Props) {
  const [image, setImage] = useState('')
  const [input, setInput] = useState('')
  const [message, setMessage] = useState('')

  const loadCode = useCallback(async () => {
    try {
      const result = await getAuthCode(performanceId)
      setImage(result.authCodeImage)
      setInput('')
    } catch (error) {
      if (toApiError(error).code === 'ENTRY_REQUIRED') {
        onExpired()
      } else {
        setMessage('인증번호를 불러오지 못했습니다. 새로고침을 눌러 주세요.')
      }
    }
  }, [performanceId, onExpired])

  useEffect(() => {
    void loadCode()
  }, [loadCode])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      const result = await verifyAuthCode(performanceId, input)
      if (result.verified) {
        onVerified()
        return
      }
      setMessage('인증번호가 일치하지 않습니다. 새 인증번호를 입력해 주세요.')
      await loadCode()
    } catch (error) {
      if (toApiError(error).code === 'ENTRY_REQUIRED') {
        onExpired()
      } else {
        setMessage('인증에 실패했습니다. 다시 시도해 주세요.')
      }
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{ background: '#fff', color: '#111', padding: 24, borderRadius: 8, minWidth: 280 }}
      >
        <h2>보안 문자 인증</h2>
        {image && <img src={image} alt="인증번호" width={160} height={56} />}
        <div>
          <button type="button" onClick={() => void loadCode()}>
            새로고침
          </button>
        </div>
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="이미지의 문자를 입력"
          maxLength={6}
          autoFocus
        />
        <button type="submit" disabled={input.trim() === ''}>
          확인
        </button>
        {message && <p role="alert">{message}</p>}
      </form>
    </div>
  )
}
