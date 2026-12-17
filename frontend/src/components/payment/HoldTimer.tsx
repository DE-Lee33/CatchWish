import { useEffect, useState } from 'react'

type HoldTimerProps = {
  // 선점 마감 시각 (이 브라우저 시계 기준 epoch ms)
  deadline: number
  // 0초가 되면 한 번 부른다. 렌더마다 새 함수를 넘기면 타이머가 다시 걸리므로 부모가 useCallback으로 고정한다
  onExpire: () => void
}

// M23 남은 선점 시간 표시. 만료 판정의 최종 기준은 서버(HOLD_EXPIRES_AT > SYSDATE)라 이 숫자는 안내용이다
function HoldTimer({ deadline, onExpire }: HoldTimerProps) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= deadline) {
        window.clearInterval(timer)
        onExpire()
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [deadline, onExpire])

  const remainingSeconds = Math.max(0, Math.ceil((deadline - now) / 1000))
  const minutes = Math.floor(remainingSeconds / 60)
  const seconds = String(remainingSeconds % 60).padStart(2, '0')

  return (
    <p role="timer" aria-live="off">
      남은 시간 {minutes}:{seconds}
    </p>
  )
}

export default HoldTimer
