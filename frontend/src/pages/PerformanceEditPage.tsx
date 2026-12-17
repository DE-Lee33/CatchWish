import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { toApiError } from '../api/client.ts'
import { GENRES, fetchPerformance } from '../api/performances.ts'
import type { PerformanceDetail } from '../api/performances.ts'
import { updatePerformance } from '../api/performanceRegistration.ts'
import type { PerformanceUpdateRequest } from '../api/performanceRegistration.ts'
import { fetchEditableSeatLayout, updatePerformanceSeatLayout } from '../api/seats.ts'
import type { PerformanceSeats } from '../api/seats.ts'
import SeatLayoutEditor from '../components/performance/SeatLayoutEditor.tsx'
import type { SeatLayoutDraft } from '../components/performance/SeatLayoutEditor.tsx'

const STEPS = ['공연 정보', '일정', '대관', '등급', '좌석 배치']
const LAST_STEP = STEPS.length - 1

type Rental = NonNullable<PerformanceDetail['rental']>

function localTime(timestamp: number) {
  return new Date(timestamp + 9 * 60 * 60 * 1000).toISOString().slice(0, 16)
}

function selectedFile(values: FormData, name: string) {
  const value = values.get(name)
  return value instanceof File && value.name ? value : undefined
}

function readPerformance(
  values: FormData,
  { performance, gradeList }: PerformanceDetail,
  rental: Rental,
): PerformanceUpdateRequest {
  const text = (name: string) => String(values.get(name) ?? '').trim()

  // 일시를 그대로 둔 경우, 기존 값의 초와 밀리초까지 보존한다.
  const date = (name: string, original: number) => {
    const value = text(name)
    return !value || value === localTime(original)
      ? new Date(original).toISOString()
      : new Date(`${value}+09:00`).toISOString()
  }

  return {
    performanceName: text('performanceName'),
    genre: text('genre'),
    castInfo: text('castInfo'),
    description: text('description'),
    runningTime: Number(text('runningTime')),
    maxTicketsPerMember: Number(text('maxTicketsPerMember')),
    venueTemplateId: performance.venueTemplateId,
    venueName: text('venueName'),
    venueAddress: text('venueAddress') || null,
    showAt: date('showAt', performance.showAt),
    bookingOpenAt: date('bookingOpenAt', performance.bookingOpenAt),
    cancelDeadlineAt: date('cancelDeadlineAt', performance.cancelDeadlineAt),
    rental: {
      rentalStartAt: date('rentalStartAt', rental.rentalStartAt),
      rentalEndAt: date('rentalEndAt', rental.rentalEndAt),
    },
    grades: gradeList.map(({ gradeId, gradeName, price }) => {
			const nameField = `gradeName-${gradeId}`
			const priceField = `gradePrice-${gradeId}`

			return {
		    	gradeId,
		    	gradeName: values.has(nameField) ? text(nameField) : gradeName,
		    	price: values.has(priceField) ? Number(text(priceField)) : price,
			  }
		}),
	}
}

function toDraft(layout: PerformanceSeats): SeatLayoutDraft {
  return {
    template: null,
    name: '',
    share: false,
    sectors: layout.sectorList.map((sector, index) => ({
      // 새로 추가하는 구역의 양수 ID와 겹치지 않게 한다.
      id: -(index + 1),
      sectorName: sector.sectorName,
      gradeKey: String(sector.gradeId),
      excluded: [],
      seats: layout.seatList
        .filter((seat) => seat.sectorId === sector.sectorId)
        .map(({ rowNum, columnNum, seatNumber }) => ({ rowNum, columnNum, seatNumber })),
    })),
  }
}

function seatRequest(draft: SeatLayoutDraft) {
  return {
    sectors: draft.sectors.map((sector) => ({
      sectorName: sector.sectorName.trim(),
      gradeId: Number(sector.gradeKey),
      seats: sector.seats.filter(
        (seat) => !sector.excluded.includes(`${seat.rowNum}-${seat.columnNum}`),
      ),
    })),
  }
}

function EditForm({ performanceId, detail, rental }: {
  performanceId: string
  detail: PerformanceDetail
  rental: Rental
}) {
  const navigate = useNavigate()
  const formRef = useRef<HTMLFormElement>(null)
  const savedInfo = useRef('')
  const savedSeats = useRef('')
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<SeatLayoutDraft | null>(null)
  const [seatLoading, setSeatLoading] = useState(false)
  const [seatError, setSeatError] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { performance, gradeList } = detail
  const [bookingHasOpened, setBookingHasOpened] = useState(
    () => Date.now() >= performance.bookingOpenAt,
  )

  const genres = GENRES.filter(({ code }) => code !== '')
  const editorGrades = gradeList.map(({ gradeId, gradeName, price }) => ({
    gradeKey: String(gradeId),
    gradeName,
    price,
  }))

  useEffect(() => {
    if (formRef.current) {
      savedInfo.current = JSON.stringify(
        readPerformance(new FormData(formRef.current), detail, rental),
      )
    }
  }, [detail, rental])

  useEffect(() => {
    if (bookingHasOpened) return

    const timer = window.setInterval(() => {
      if (Date.now() >= performance.bookingOpenAt) setBookingHasOpened(true)
    }, 1000)

    return () => window.clearInterval(timer)
  }, [bookingHasOpened, performance.bookingOpenAt])

  async function loadSeats() {
    if (draft || seatLoading || Date.now() >= performance.bookingOpenAt) return

    setSeatError('')
    setSeatLoading(true)
    try {
      const original = toDraft(await fetchEditableSeatLayout(performanceId))
      savedSeats.current = JSON.stringify(seatRequest(original))
      setDraft(original)
    } catch (cause) {
      setSeatError(toApiError(cause).message)
    } finally {
      setSeatLoading(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || seatLoading) return

    const form = event.currentTarget
    const fields = form.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >(`[data-step="${step}"] input, [data-step="${step}"] select, [data-step="${step}"] textarea`)

    setError('')
    if (Array.from(fields).some((field) => !field.reportValidity())) return

    if (step < LAST_STEP) {
      setStep(step + 1)
      if (step + 1 === LAST_STEP) void loadSeats()
      return
    }

    const values = new FormData(form)
    const data = readPerformance(values, detail, rental)
    const proof = selectedFile(values, 'proof')
    const poster = selectedFile(values, 'poster')
    const infoSnapshot = JSON.stringify(data)
    const infoChanged = infoSnapshot !== savedInfo.current || !!proof || !!poster
    const seats = draft ? seatRequest(draft) : null
    const seatSnapshot = seats ? JSON.stringify(seats) : ''
    const seatsChanged = seats !== null && seatSnapshot !== savedSeats.current
	
	if (seatsChanged && seats) {
	  const validGradeIds = new Set(
	    editorGrades.map((grade) => Number(grade.gradeKey)),
	  )

	  if (
	    seats.sectors.some(
	      ({ gradeId }) => gradeId <= 0 || !validGradeIds.has(gradeId),
	    )
	  ) {
	    setError('각 구역에 이 공연의 좌석 등급을 지정해 주세요.')
	    return
	  }
	}

    if (seatsChanged && Date.now() >= performance.bookingOpenAt) {
      setError('예매가 시작되어 좌석 배치 변경을 저장할 수 없어요.')
      return
    }

    setSaving(true)
    let seatsSaved = false
    try {
      // 좌석 저장이 거절되면 공연 정보 저장도 시작하지 않는다.
      if (seats && seatsChanged) {
        await updatePerformanceSeatLayout(performanceId, seats)
        savedSeats.current = seatSnapshot
        seatsSaved = true
      }

      if (infoChanged) {
        await updatePerformance(performanceId, data, proof, poster)
        savedInfo.current = infoSnapshot
      }

      navigate('/mypage/performances')
    } catch (cause) {
      const message = toApiError(cause).message
      setError(seatsSaved ? `좌석 배치는 저장했어요. 공연 정보 저장 실패: ${message}` : message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit}>
      <p aria-live="polite">{step + 1} / {STEPS.length} · {STEPS[step]}</p>

      <fieldset data-step="0" hidden={step !== 0} disabled={saving}>
        <legend>공연 정보</legend>
        <div><label>공연명 <input name="performanceName" defaultValue={performance.performanceName} maxLength={200} required /></label></div>
        <div>
          <label>장르{' '}
            <select name="genre" defaultValue={performance.genre} required>
              {!genres.some(({ code }) => code === performance.genre) && (
                <option value={performance.genre}>{performance.genre}</option>
              )}
              {genres.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
        </div>
        <div><label>출연진 <input name="castInfo" defaultValue={performance.castInfo} /></label></div>
        <div><label>공연 소개 <textarea name="description" defaultValue={performance.description} /></label></div>
        <div><label>공연 시간(분) <input name="runningTime" type="number" min={1} max={9999} defaultValue={performance.runningTime} required /></label></div>
        <div><label>1인 최대 예매 매수 <input name="maxTicketsPerMember" type="number" min={1} max={99} defaultValue={performance.maxTicketsPerMember} required /></label></div>
        <div><label>포스터 교체 <input name="poster" type="file" accept=".jpg,.jpeg,.png,.webp" /></label></div>
      </fieldset>

      <fieldset data-step="1" hidden={step !== 1} disabled={saving || bookingHasOpened}>
        <legend>일정 (한국 시간)</legend>
        <div><label>공연 일시 <input name="showAt" type="datetime-local" defaultValue={localTime(performance.showAt)} required /></label></div>
        <div><label>예매 시작 <input name="bookingOpenAt" type="datetime-local" defaultValue={localTime(performance.bookingOpenAt)} required /></label></div>
        <div><label>취소 마감 <input name="cancelDeadlineAt" type="datetime-local" defaultValue={localTime(performance.cancelDeadlineAt)} required /></label></div>
        {bookingHasOpened && <p>예매가 시작되어 일정을 변경할 수 없어요.</p>}
      </fieldset>

      <fieldset data-step="2" hidden={step !== 2} disabled={saving}>
        <legend>대관</legend>
        <div><label>공연장 이름 <input name="venueName" defaultValue={performance.venueName} maxLength={100} required /></label></div>
        <div><label>공연장 주소 <input name="venueAddress" defaultValue={performance.venueAddress ?? ''} maxLength={255} /></label></div>
        <div><label>대관 시작 (한국 시간) <input name="rentalStartAt" type="datetime-local" defaultValue={localTime(rental.rentalStartAt)} required /></label></div>
        <div><label>대관 종료 (한국 시간) <input name="rentalEndAt" type="datetime-local" defaultValue={localTime(rental.rentalEndAt)} required /></label></div>
        <div><label>대관 증빙 교체 <input name="proof" type="file" accept=".pdf,.jpg,.jpeg,.png" /></label></div>
        <p>새 파일을 선택하지 않으면 기존 증빙을 유지해요.</p>
      </fieldset>

      <fieldset data-step="3" hidden={step !== 3} disabled={saving}>
        <legend>기존 좌석 등급</legend>
        {gradeList.map(({ gradeId, gradeName, price }) => (
          <div key={gradeId}>
            <label>등급명 <input name={`gradeName-${gradeId}`} defaultValue={gradeName} maxLength={20} required /></label>{' '}
            <label>가격 <input name={`gradePrice-${gradeId}`} type="number" min={0} max={99999999} defaultValue={price} required /></label>
          </div>
        ))}
      </fieldset>

      <fieldset data-step="4" hidden={step !== LAST_STEP} disabled={saving}>
        {bookingHasOpened ? (
          <p>예매가 시작되어 좌석 배치를 변경할 수 없어요.</p>
        ) : draft ? (
			<>
			  <SeatLayoutEditor draft={draft} grades={editorGrades} onChange={setDraft} editMode />
			</>
        ) : seatLoading ? (
          <p role="status">기존 좌석을 불러오는 중이에요.</p>
        ) : seatError ? (
          <>
            <p role="alert">{seatError}</p>
            <button type="button" onClick={() => void loadSeats()}>좌석 다시 불러오기</button>
          </>
        ) : null}
      </fieldset>

      {error && <p role="alert">{error}</p>}
      {step > 0 && (
        <button type="button" disabled={saving || seatLoading} onClick={() => setStep(step - 1)}>
          이전
        </button>
      )}{' '}
      <button type="submit" className="button-primary" disabled={saving || seatLoading}>
        {saving ? '저장 중…' : step === LAST_STEP ? '수정 저장' : '다음'}
      </button>
    </form>
  )
}

function EditContent({ performanceId }: { performanceId: string }) {
  const [detail, setDetail] = useState<PerformanceDetail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchPerformance(performanceId)
      .then((result) => { if (active) setDetail(result) })
      .catch((cause) => { if (active) setError(toApiError(cause).message) })
    return () => { active = false }
  }, [performanceId])

  if (error) return <p role="alert">{error}</p>
  if (!detail) return <p role="status">공연 정보를 불러오는 중이에요.</p>
  if (!detail.rental) return <p role="alert">기존 대관 기간을 불러올 수 없어요.</p>

  return <EditForm performanceId={performanceId} detail={detail} rental={detail.rental} />
}

export default function PerformanceEditPage() {
  const { performanceId } = useParams<{ performanceId: string }>()

  return (
    <section>
      <h1>공연 수정</h1>
      <Link to="/mypage/performances">내 공연으로 돌아가기</Link>
      {performanceId
        ? <EditContent key={performanceId} performanceId={performanceId} />
        : <p role="alert">공연 번호를 확인할 수 없어요.</p>}
    </section>
  )
}
