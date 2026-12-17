import { useRef, useState } from 'react'
import client from '../../api/client.ts'
import { Link, useNavigate } from 'react-router'

type NotificationItem = {
  notificationId: number
  notificationType: string
  performanceId: number | null
  performanceName: string | null
  sendAt: number | null
  read: boolean

}

// 서버에서 받은 발송 시각을 한국 시간으로 표시한다.
const notificationDateFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

type NotificationState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: NotificationItem[] }

export default function NotificationPopover() {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<NotificationState>({ status: 'loading' })
  const navigate = useNavigate()
  const reading = useRef(false)
  const [readError, setReadError] = useState('')
  
  // 읽지 않은 알림은 서버에 먼저 저장하고, 공연이 연결돼 있으면 상세로 이동한다.
  async function openNotification(item: NotificationItem) {
    if (reading.current) return

    reading.current = true
    setReadError('')

    try {
      if (!item.read) {
        await client.patch(`/notifications/${item.notificationId}/read`)

        setState((current) => {
          if (current.status !== 'ready') return current

          return {
            status: 'ready',
            items: current.items.map((notification) =>
              notification.notificationId === item.notificationId
                ? { ...notification, read: true }
                : notification,
            ),
          }
        })
      }

      if (item.performanceId != null) {
        setOpen(false)
        navigate(`/performances/${item.performanceId}`)
      }
    } catch {
      setReadError('읽음 상태를 저장하지 못했어요. 다시 눌러 주세요.')
    } finally {
      reading.current = false
    }
  }

  // M32-1: 알림 목록을 열 때 로그인한 회원의 최신 알림을 조회한다.
  async function toggleNotifications() {
    if (open) {
      setOpen(false)
      return
    }

    setState({ status: 'loading' })
    setOpen(true)

    try {
      // client의 기본 경로가 /api이므로 GET /api/notifications로 요청한다.
      const { data } = await client.get<NotificationItem[]>('/notifications')
      setState({ status: 'ready', items: data })
    } catch {
      setState({ status: 'error' })
    }
  }

  return (
    <div
      className="notification"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          buttonRef.current?.focus()
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label="알림 목록"
        aria-expanded={open}
        onClick={toggleNotifications}
      >
        <span aria-hidden="true">🔔</span>
      </button>

      {open && (
        <section aria-label="알림" className="card notification-panel">
          <h2>알림</h2>
		  {readError && <p role="alert">{readError}</p>}

          {state.status === 'loading' && (
            <p role="status">알림을 불러오는 중이에요.</p>
          )}

          {state.status === 'error' && (
            <p role="alert">알림을 불러오지 못했어요.</p>
          )}

          {state.status === 'ready' && state.items.length === 0 && (
            <p>아직 알림이 없어요.</p>
          )}

          {state.status === 'ready' && state.items.length > 0 && (
            <ul>
			{state.items.map((item) => {
			  const isBookingOpen = item.notificationType === 'BOOKING_OPEN'
			  const isCancel = item.notificationType === 'CANCEL'

			  const isPresaleOpen = item.notificationType === 'PRESALE_OPEN'

			  const title = isPresaleOpen
			    ? '선예매 오픈 안내'
			    : isBookingOpen
			      ? '예매 오픈 안내'
			      : isCancel
			        ? '취소표 재오픈 안내'
			        : '공연 알림'

			  // 공연명이 있으면 알림 유형에 맞는 본문을 표시한다.
			  const description = item.performanceName && (
				isPresaleOpen
				    ? `${item.performanceName}의 선예매가 열렸어요.`
				    : isBookingOpen
				      ? `${item.performanceName}의 일반 예매가 열렸어요.`
				      : isCancel
				        ? `${item.performanceName}의 취소표가 곧 열려요.`
				        : item.performanceName
			  )

			  const content = (
			    <>
			      <strong>{title}</strong>
				  <span> · {item.read ? '읽음' : '새 알림'}</span>
			      {description && <div>{description}</div>}
			      {item.sendAt != null && (
			        <time dateTime={new Date(item.sendAt).toISOString()}>
			          {notificationDateFormat.format(item.sendAt)}
			        </time>
			      )}
			    </>
			  )

			  // 공연 번호가 있는 알림은 클릭하면 알림창을 닫고 공연 상세로 이동한다.
			  return (
			    <li key={item.notificationId}>
			      {item.performanceId != null ? (
			        <Link
			          to={`/performances/${item.performanceId}`}
					  onClick={(event) => {
					            event.preventDefault()
					            void openNotification(item)
					          }}
			        >
			          {content}
			        </Link>
			      ) : (
					<>
						{content}
					  	{!item.read && (
								<button type="button" onClick={() => void openNotification(item)}>
					   				읽음 처리
					     		</button>
					  		)}
						</>
					)}
			    </li>
			  )
			})}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}