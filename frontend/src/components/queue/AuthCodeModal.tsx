import { useEffect, useState } from 'react'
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
  // 값이 바뀌면 아래 useEffect가 새 인증번호를 받는다 (새로고침 버튼·틀렸을 때)
  const [codeRequestCount, setCodeRequestCount] = useState(0)

  // state는 응답이 온 뒤에만 바꾼다. effect 안에서 setState하는 함수를 바로 부르면 lint(set-state-in-effect) 경고
  useEffect(() => {
    // 서버는 부를 때마다 새 코드를 발급하고 이전 코드는 무효라, 늦게 온 예전 응답의 이미지는 버린다
    let ignore = false
    getAuthCode(performanceId).then(
      (result) => {
        if (ignore) return
        setImage(result.authCodeImage)
        setInput('')
      },
      (error: unknown) => {
        if (ignore) return
        if (toApiError(error).code === 'ENTRY_REQUIRED') {
          onExpired()
        } else {
          setMessage('인증번호를 불러오지 못했습니다. 새로고침을 눌러 주세요.')
        }
      },
    )
    return () => {
      ignore = true
    }
  }, [performanceId, onExpired, codeRequestCount])

  const loadCode = () => setCodeRequestCount((count) => count + 1)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      const result = await verifyAuthCode(performanceId, input)
      if (result.verified) {
        onVerified()
        return
      }
      setMessage('인증번호가 일치하지 않습니다. 새 인증번호를 입력해 주세요.')
      loadCode()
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
          <button type="button" onClick={loadCode}>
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
        <button type="submit" className="button-primary" disabled={input.trim() === ''}>
          확인
        </button>
        {message && <p role="alert">{message}</p>}
      </form>
    </div>
  )
}
