import { useEffect, useState } from 'react'
import { deletePerformance, getMyPerformances } from '../../api/performances.ts'
import type { MyPerformanceSummary } from '../../api/performances.ts'
import type { FormEvent } from 'react'
import {getCanceledTicketSchedules, registerCanceledTicketSchedule,} from '../../api/canceledTicketSchedules.ts'
import type { CanceledTicketScheduleSummary } from '../../api/canceledTicketSchedules.ts'
import { Link } from 'react-router'
import { toApiError } from '../../api/client.ts'
import { isAxiosError } from 'axios'

// 서버의 심사 상태 코드를 화면에 표시할 문구로 바꾼다.
const APPROVAL_LABELS = {
  P: '심사 중',
  A: '승인',
  R: '반려',
} satisfies Record<MyPerformanceSummary['performance']['approvalStatus'], string>

// 조회 중, 조회 실패, 조회 성공을 구분한다. 빈 목록은 조회 성공에 해당한다.
type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'success'; performances: MyPerformanceSummary[] }

  function CanceledTicketScheduleForm({ performanceId }: { performanceId: number }) {
    const [openAt, setOpenAt] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [feedback, setFeedback] = useState<{
      kind: 'success' | 'error'
      message: string
    } | null>(null)

    const [isOpen, setIsOpen] = useState(false)
    const [refreshCount, setRefreshCount] = useState(0)
    const [scheduleList, setScheduleList] = useState<
      | { status: 'loading' }
      | { status: 'error' }
      | { status: 'loaded'; schedules: CanceledTicketScheduleSummary[] }
    >({ status: 'loading' })
	const [checkedAt, setCheckedAt] = useState(0)

    // 폼을 열거나 새 일정을 등록하면 서버에서 목록을 다시 가져온다.
    useEffect(() => {
      if (!isOpen) return

      const controller = new AbortController()

      getCanceledTicketSchedules(performanceId, controller.signal)
	  .then((schedules) => {
	    if (!controller.signal.aborted) {
	      setCheckedAt(Date.now())
	      setScheduleList({ status: 'loaded', schedules })
	    }
	  })
      .catch(() => {
          if (!controller.signal.aborted) {
            setScheduleList({ status: 'error' })
          }
        })

      return () => controller.abort()
    }, [isOpen, performanceId, refreshCount])

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault()
      if (!openAt || isSubmitting) return

      setIsSubmitting(true)
      setFeedback(null)

      try {
        await registerCanceledTicketSchedule(performanceId, openAt)
        setOpenAt('')
        setFeedback({ kind: 'success', message: '취소표 일정이 등록되었습니다.' })
        setScheduleList({ status: 'loading' })
        setRefreshCount((count) => count + 1)
      } catch {
        setFeedback({ kind: 'error', message: '취소표 일정을 등록하지 못했습니다.' })
      } finally {
        setIsSubmitting(false)
      }
    }

    return (
      <details
        onToggle={(event) => {
          const open = event.currentTarget.open
          if (open) setScheduleList({ status: 'loading' })
          setIsOpen(open)
        }}
      >
        <summary>취소표 일정 등록</summary>

        <form onSubmit={handleSubmit}>
          <label>
            재오픈 일시 (한국 시간)
            <input
              type="datetime-local"
              value={openAt}
              onChange={(event) => {
                setOpenAt(event.target.value)
                setFeedback(null)
              }}
              required
              disabled={isSubmitting}
            />
          </label>

          <button type="submit" disabled={!openAt || isSubmitting}>
            {isSubmitting ? '등록 중…' : '일정 등록'}
          </button>

          {feedback && (
            <p role={feedback.kind === 'error' ? 'alert' : 'status'}>
              {feedback.message}
            </p>
          )}
        </form>

        {isOpen && scheduleList.status === 'loading' && (
          <p role="status">등록된 일정을 불러오는 중입니다.</p>
        )}

        {isOpen && scheduleList.status === 'error' && (
          <p role="alert">등록된 일정을 불러오지 못했습니다.</p>
        )}

        {isOpen && scheduleList.status === 'loaded' &&
          (scheduleList.schedules.length === 0 ? (
            <p>등록된 취소표 일정이 없습니다.</p>
          ) : (
            <ul aria-label="등록된 취소표 일정">
              {scheduleList.schedules.map(({ scheduleId, openAt: scheduledOpenAt }) => (
                <li key={scheduleId}>
                  {new Date(scheduledOpenAt).toLocaleString('ko-KR', {
                    timeZone: 'Asia/Seoul',
                  })}
                  {' · '}
					{scheduledOpenAt <= checkedAt ? '지난 일정' : '재오픈 예정'}
					</li>
              ))}
            </ul>
          ))}
      </details>
    )
  }
function MyPerformanceList() {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [deleteError, setDeleteError] = useState('')

    useEffect(() => {
    const controller = new AbortController()

    getMyPerformances(controller.signal)
      .then((performances) => {
        if (!controller.signal.aborted) {
          setState({ status: 'success', performances })
        }
      })
      .catch(() => {
        // 탭을 벗어나 취소된 요청은 조회 실패로 표시하지 않는다.
        if (!controller.signal.aborted) {
          setState({ status: 'error' })
        }
      })

    // 내 공연 탭이 닫히면 진행 중인 조회를 취소한다.
    return () => controller.abort()
  }, [])

  // M11 삭제에 성공한 공연만 내 공연 목록에서 제거한다.
  async function handleDelete(performanceId: number, performanceName: string) {
    if (deletingId !== null) return
    if (!window.confirm(`‘${performanceName}’ 공연을 삭제하시겠어요?`)) return

    setDeletingId(performanceId)
    setDeleteError('')

    try {
      await deletePerformance(performanceId)
	  } catch (error) {
	      const alreadyDeleted =
	        isAxiosError(error) && error.response?.status === 404

	      if (!alreadyDeleted) {
	        setDeleteError(toApiError(error).message || '공연을 삭제하지 못했습니다.')
	        return
	      }
	    } finally {
	      setDeletingId(null)
	    }
	  
      setState((current) => {
        if (current.status !== 'success') return current

        return {
          status: 'success',
          performances: current.performances.filter(
            ({ performance }) => performance.performanceId !== performanceId,
          ),
        }
      })
   	} 

  return (
    <section aria-labelledby="my-performances-title">
      <h2 id="my-performances-title">내 공연</h2>

	  {deleteError && <p role="alert">{deleteError}</p>}

	  {state.status === 'loading' && <p role="status">공연을 불러오는 중입니다.</p>}
      {state.status === 'error' && <p role="alert">내 공연을 불러오지 못했습니다.</p>}

	  {state.status === 'success' &&
        (state.performances.length === 0 ? (
          <p>등록한 공연이 없습니다.</p>
        ) : (
          <ul>
            {state.performances.map(({ performance, totalSeats, availableSeats }) => (
              <li key={performance.performanceId}>
                <h3>{performance.performanceName}</h3>
                <p>심사 상태 · {APPROVAL_LABELS[performance.approvalStatus]}</p>
                <p>잔여 좌석 · {availableSeats}석 / 전체 {totalSeats}석</p>
				<Link
				  className="button-primary"
				  to={`/performances/${performance.performanceId}/edit`}
				>
				  공연 수정
				</Link>
				<button
				  type="button"
				  disabled={deletingId !== null}
				  onClick={() => void handleDelete(performance.performanceId, performance.performanceName)}
				>
				  {deletingId === performance.performanceId ? '삭제 중…' : '공연 삭제'}
				</button>
                <CanceledTicketScheduleForm performanceId={performance.performanceId} />
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}

export default MyPerformanceList