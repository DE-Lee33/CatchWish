import { useNavigate } from 'react-router'
import { useEffect, useState } from 'react'
import client from '../../api/client.ts'
import type { Performance } from '../../api/performances.ts'
import PresaleCodeModal from './PresaleCodeModal.tsx'
import { useAuth } from '../auth/AuthContext.ts'
import { formatDateTime } from './formatDateTime.ts'

type BookingButtonProps = {
  performance: Performance
  now: number
}

type PresaleStatus = {
  periods: { startAt: number; endAt: number }[]
  verified: boolean
}

// 화면 03 규칙: 오픈 전·종료면 비활성. 매진은 잔여석(M25)이 생기면 더한다
function BookingButton({ performance, now }: BookingButtonProps) {
  const { member } = useAuth()
  const navigate = useNavigate()
  const detailPath = `/performances/${performance.performanceId}`
  const performanceId = String(performance.performanceId)
  const bookingNotOpen = performance.bookingOpenAt > now
  const showEnded = performance.showAt <= now
  const statusKey = `${performanceId}:${member?.memberId ?? 'guest'}`

  const [result, setResult] = useState<{
      key: string
      status: PresaleStatus | null
    } | null>(null)
    const [openModalKey, setOpenModalKey] = useState<string | null>(null)

    useEffect(() => {
      if (!bookingNotOpen || showEnded) return

      let ignore = false

      client.get<PresaleStatus>(`${detailPath}/presale/status`).then(
        ({ data }) => {
          if (!ignore) setResult({ key: statusKey, status: data })
        },
        () => {
          if (!ignore) setResult({ key: statusKey, status: null })
        },
      )

      return () => {
        ignore = true
      }
    }, [bookingNotOpen, showEnded, detailPath, statusKey])
	function startBooking() {
    // 화면 03: 로그인이 필요하면 지금 주소를 redirect에 남겨 로그인 후 이 상세로 돌아온다
    if (!member) {
      navigate(`/login?redirect=${encodeURIComponent(detailPath)}`)
      return
    }
    // 예매는 대기열(M14)부터 시작한다
    navigate(`${detailPath}/queue`)
  }
  function openPresale() {
      if (!member) {
        navigate(`/login?redirect=${encodeURIComponent(detailPath)}`)
        return
      }

      setOpenModalKey(statusKey)
    }

	if (showEnded) {
	    return <button type="button" disabled>공연 종료</button>
	  }

	  if (!bookingNotOpen) {
	    return <button type="button" className="button-primary" onClick={startBooking}>예매하기</button>
	  }

	  const status = result?.key === statusKey ? result.status : null
	  const presaleActive = status?.periods.some(
	    ({ startAt, endAt }) => startAt <= now && now < endAt,
	  )

	  return (
	    <>
	      {status?.periods.map(({ startAt, endAt }) => (
	        <p key={`${startAt}-${endAt}`}>
	          선예매 기간 {formatDateTime(startAt)} ~ {formatDateTime(endAt)}
	        </p>
	      ))}

	      <button type="button" disabled>
	        {formatDateTime(performance.bookingOpenAt)} 일반 예매 오픈
	      </button>

	      {result?.key === statusKey && result.status === null && (
	        <p role="status">선예매 정보를 불러오지 못했습니다. 새로고침해 주세요.</p>
	      )}

	      {presaleActive && (
	        status?.verified ? (
	          <>
	            <p>선예매 인증 완료</p>
	            <button type="button" className="button-primary" onClick={startBooking}>선예매하기</button>
	          </>
	        ) : (
	          <button type="button" onClick={openPresale}>선예매 코드 입력</button>
	        )
	      )}

	      {member && presaleActive && !status?.verified && openModalKey === statusKey && (
			<PresaleCodeModal
			  key={statusKey}
			  performanceId={performanceId}
			  onClose={() => setOpenModalKey(null)}
			/>
	      )}
	    </>
	)
}

export default BookingButton
