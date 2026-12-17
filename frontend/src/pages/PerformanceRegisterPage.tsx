import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { toApiError } from '../api/client.ts'
import { GENRES } from '../api/performances.ts'
import { registerPerformance } from '../api/performanceRegistration.ts'
import type { Grade, PerformanceRegisterRequest } from '../api/performanceRegistration.ts'
import SeatLayoutEditor from '../components/performance/SeatLayoutEditor.tsx'
import type { SeatLayoutDraft } from '../components/performance/SeatLayoutEditor.tsx'

const STEPS = ['공연 정보', '일정', '대관', '등급', '좌석 배치']
const MB = 1024 * 1024

function PerformanceRegisterPage() {
  const nextGrade = useRef(2)
  const sending = useRef(false)
  const [step, setStep] = useState(0)
  const [grades, setGrades] = useState<Grade[]>([
    { gradeKey: 'G1', gradeName: '', price: 0 },
  ])
  const [layout, setLayout] = useState<SeatLayoutDraft>({
    name: '',
    template: null,
    share: false,
    sectors: [],
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [performanceId, setPerformanceId] = useState<number | null>(null)
  const [presaleEnabled, setPresaleEnabled] = useState(false)

  function updateGrade(key: string, changes: Partial<Grade>) {
    setGrades((current) => current.map((grade) =>
      grade.gradeKey === key ? { ...grade, ...changes } : grade,
    ))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (sending.current || performanceId !== null) return

    const form = event.currentTarget
    const currentStep = form.querySelector(`[data-step="${step}"]`)
    const fields = currentStep?.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('input, select, textarea')

    setError('')
    if (currentStep?.querySelector('fieldset:disabled')) return

    // 이전 단계의 입력 요소는 유지하고 현재 단계의 입력만 검사한다.
    if (fields && Array.from(fields).some((field) => !field.reportValidity())) return

    const values = new FormData(form)
    const text = (name: string) => String(values.get(name) ?? '').trim()
	const presale = presaleEnabled
	  ? {
	      codeValue: text('presaleCodeValue'),
		  seatLimit: Number(text('presaleSeatLimit')),
	      startAt: Date.parse(`${text('presaleStartAt')}+09:00`),
	      endAt: Date.parse(`${text('presaleEndAt')}+09:00`),
	    }
	  : undefined
    const proof = values.get('proof')
    const posterField = values.get('poster')
    const poster = posterField instanceof File && posterField.name ? posterField : undefined

    if (
      step === 0 &&
      poster &&
      (!/\.(jpe?g|png|webp)$/i.test(poster.name) || poster.size > 5 * MB)
    ) {
      setError('포스터는 JPG, PNG, WEBP 형식의 5MB 이하 파일을 선택해 주세요.')
      return
    }

    if (
      step === 1 &&
      (text('bookingOpenAt') >= text('showAt') ||
        text('cancelDeadlineAt') > text('showAt'))
    ) {
      setError('예매 시작은 공연 일시보다 앞서야 하고, 취소 마감은 공연 일시를 넘을 수 없어요.')
      return
    }
	
	if (step === 1 && presale) {
	  const bookingOpenAt = Date.parse(`${text('bookingOpenAt')}+09:00`)
	  
	  const maxTicketsPerMember = Number(text('maxTicketsPerMember'))

	  if (
	    !Number.isInteger(presale.seatLimit) ||
	    presale.seatLimit < 1 ||
	    presale.seatLimit > maxTicketsPerMember
	  ) {
	    setError(`선예매 1인 최대 매수는 1매부터 ${maxTicketsPerMember}매까지 입력해 주세요.`)
	    return
	  }

	  if (!presale.codeValue) {
	    setError('선예매 코드를 입력해 주세요.')
	    return
	  }
	  if (new TextEncoder().encode(presale.codeValue).length > 50) {
		setError('선예매 코드가 너무 길어요. 길이를 줄여 주세요. (영문·숫자만 최대 50자, 한글만 최대 16자)')	    
		return
	  }

	  if (
	    !Number.isFinite(presale.startAt) ||
	    !Number.isFinite(presale.endAt) ||
	    presale.startAt >= presale.endAt ||
	    presale.endAt > bookingOpenAt
	  ) {
	    setError('선예매 시작은 종료보다 앞서야 하고, 종료는 일반 예매 오픈을 넘을 수 없어요.')
	    return
	  }
	}

    if (step === 2) {
      if (
        text('rentalStartAt') >= text('rentalEndAt') ||
        text('rentalStartAt') > text('showAt') ||
        text('rentalEndAt') < text('showAt')
      ) {
        setError('공연 일시가 대관 시작과 종료 사이에 있어야 해요.')
        return
      }

      if (
        !(proof instanceof File) ||
        !proof.name ||
        !/\.(pdf|jpe?g|png)$/i.test(proof.name) ||
        proof.size > 10 * MB
      ) {
        setError('대관 증빙은 PDF, JPG, PNG 형식의 10MB 이하 파일을 선택해 주세요.')
        return
      }
    }

    if (step === 3 && grades.some((grade) => !grade.gradeName.trim())) {
      setError('모든 등급의 이름을 입력해 주세요.')
      return
    }

    // 마지막 단계에 도달하기 전에는 입력값을 유지하고 화면만 이동한다.
    if (step < STEPS.length - 1) {
      setStep(step + 1)
      return
    }

    if (!layout.template && (!text('venueName') || !text('venueAddress'))) {
      setStep(2)
      setError('직접 등록하려면 공연장 이름과 주소를 입력해 주세요.')
      return
    }

    if (!(proof instanceof File) || !proof.name) {
      setStep(2)
      setError('대관 증빙 파일을 첨부해 주세요.')
      return
    }

    const gradeKeys = new Set(grades.map((grade) => grade.gradeKey))
    const sectors = layout.sectors.map((sector) => ({
      sectorName: sector.sectorName.trim(),
      gradeKey: sector.gradeKey,
      seats: sector.seats.filter(
        (seat) => !sector.excluded.includes(`${seat.rowNum}-${seat.columnNum}`),
      ),
    }))

    if (
      !layout.name.trim() ||
      !sectors.length ||
      sectors.some((sector) =>
        !sector.sectorName || !sector.seats.length || !gradeKeys.has(sector.gradeKey),
      )
    ) {
      setError('배치도 이름을 입력하고, 각 구역에 등급과 등록할 좌석을 지정해 주세요.')
      return
    }

    // 행과 열의 조합은 모든 구역을 합쳐서 한 번만 사용할 수 있다.
    const positions = new Set<string>()

    for (const sector of sectors) {
      for (const seat of sector.seats) {
        const position = `${seat.rowNum}-${seat.columnNum}`

        if (positions.has(position)) {
          setError(`${seat.rowNum}행 ${seat.columnNum}열이 중복돼요. 좌석 위치를 확인해 주세요.`)
          return
        }

        positions.add(position)
      }
    }

    const data: PerformanceRegisterRequest = {
      venueTemplateId: layout.template?.venueId ?? null,
      performanceName: text('performanceName'),
      genre: text('genre'),
      castInfo: text('castInfo'),
      description: text('description'),
      runningTime: Number(text('runningTime')),
      maxTicketsPerMember: Number(text('maxTicketsPerMember')),
      showAt: text('showAt'),
      bookingOpenAt: text('bookingOpenAt'),
      cancelDeadlineAt: text('cancelDeadlineAt'),
      venueName: layout.template?.venueName ?? text('venueName'),
      venueAddress: layout.template?.venueAddress ?? text('venueAddress'),
      grades: grades.map((grade) => ({ ...grade, gradeName: grade.gradeName.trim() })),
      rental: {
        rentalStartAt: text('rentalStartAt'),
        rentalEndAt: text('rentalEndAt'),
      },
      layout: {
        seatLayoutName: layout.name.trim(),
        sourceLayoutId: layout.template?.seatLayoutId ?? null,
        shareAsTemplate: layout.share,
        sectors,
      },
	  ...(presale ? { presale } : {}),
    }

    sending.current = true
    setSubmitting(true)

    try {
      setPerformanceId(await registerPerformance(data, proof, poster))
    } catch (cause) {
      setError(toApiError(cause).message)
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  if (performanceId !== null) {
    return (
      <section>
        <h1>공연 등록 완료</h1>
        <p role="status">공연 ID: {performanceId}</p>
      </section>
    )
  }

  return (
    <section>
      <h1>공연 등록</h1>
      <p aria-live="polite">{step + 1} / {STEPS.length} · {STEPS[step]}</p>

	  <form
	    noValidate
	    onSubmit={handleSubmit}
	    onKeyDown={(event) => {
	      if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) {
	        event.preventDefault()
	      }
	    }}
	  >
        <fieldset data-step="0" hidden={step !== 0}>
          <legend>공연 정보</legend>
          <div><label>공연명 <input name="performanceName" required /></label></div>

          <div>
            <label>
              장르{' '}
              <select name="genre" defaultValue="" required>
                <option value="">선택</option>
                {GENRES.filter(({ code }) => code).map(({ code, label }) => (
                  <option key={code} value={code}>{label}</option>
                ))}
              </select>
            </label>
          </div>

          <div><label>출연진 <input name="castInfo" required /></label></div>
          <div><label>공연 소개 <textarea name="description" required /></label></div>
          <div><label>공연 시간(분) <input name="runningTime" type="number" min="1" required /></label></div>
          <div><label>1인 최대 예매 매수 <input name="maxTicketsPerMember" type="number" min="1" required /></label></div>
          <div><label>포스터 (선택) <input name="poster" type="file" accept=".jpg,.jpeg,.png,.webp" /></label></div>
        </fieldset>

        <fieldset data-step="1" hidden={step !== 1}>
          <legend>일정</legend>
          <div><label>공연 일시 <input name="showAt" type="datetime-local" required /></label></div>
          <div><label>예매 시작 <input name="bookingOpenAt" type="datetime-local" required /></label></div>
          <div><label>취소 마감 <input name="cancelDeadlineAt" type="datetime-local" required /></label></div>
		  <div>
		    <label>
		      <input
		        type="checkbox"
		        checked={presaleEnabled}
		        onChange={(event) => setPresaleEnabled(event.target.checked)}
		      />
		      선예매 사용
		    </label>
		  </div>
		  
		  {/* 등록 폼은 단계가 바뀌어도 입력값을 유지한다. */}
		  <div hidden={!presaleEnabled}>
		    <div>
		      <label>
		        선예매 코드
		        <input name="presaleCodeValue" required disabled={!presaleEnabled} />
		      </label>
		    </div>
			<label>
			  선예매 1인 최대 매수
			  <input
			    name="presaleSeatLimit"
			    type="number"
			    min={1}
			    max={99}
			    step={1}
			    required={presaleEnabled}
			    disabled={!presaleEnabled}
			  />
			</label>
		    <div>
		      <label>
		        선예매 시작 (한국 시간)
		        <input
		          name="presaleStartAt"
		          type="datetime-local"
		          required
		          disabled={!presaleEnabled}
		        />
		      </label>
		    </div>
		    <div>
		      <label>
		        선예매 종료 (한국 시간)
		        <input
		          name="presaleEndAt"
		          type="datetime-local"
		          required
		          disabled={!presaleEnabled}
		        />
		      </label>
		    </div>
		  </div>
		  </fieldset>

        <fieldset data-step="2" hidden={step !== 2}>
          <legend>대관</legend>
          <p>공연장을 직접 등록할 경우 이름과 주소를 입력해 주세요.</p>
          <div><label>공연장 이름 <input name="venueName" /></label></div>
          <div><label>공연장 주소 <input name="venueAddress" /></label></div>
          <div><label>대관 시작 <input name="rentalStartAt" type="datetime-local" required /></label></div>
          <div><label>대관 종료 <input name="rentalEndAt" type="datetime-local" required /></label></div>
          <div><label>대관 증빙 <input name="proof" type="file" accept=".pdf,.jpg,.jpeg,.png" required /></label></div>
        </fieldset>

        <fieldset data-step="3" hidden={step !== 3}>
          <legend>등급</legend>

          {grades.map((grade) => (
            <div key={grade.gradeKey}>
              <label>
                등급명{' '}
                <input
                  value={grade.gradeName}
                  required
                  onChange={(event) =>
                    updateGrade(grade.gradeKey, { gradeName: event.target.value })
                  }
                />
              </label>{' '}
              <label>
                가격{' '}
                <input
                  type="number"
                  min="0"
                  value={Number.isNaN(grade.price) ? '' : grade.price}
                  required
                  onChange={(event) =>
                    updateGrade(grade.gradeKey, { price: event.target.valueAsNumber })
                  }
                />
              </label>{' '}
              <button
                type="button"
                disabled={grades.length === 1}
                onClick={() => setGrades(grades.filter((item) => item.gradeKey !== grade.gradeKey))}
              >
                등급 삭제
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={() => {
              const gradeKey = `G${nextGrade.current++}`
              setGrades([...grades, { gradeKey, gradeName: '', price: 0 }])
            }}
          >
            등급 추가
          </button>
        </fieldset>

        <fieldset data-step="4" hidden={step !== 4} disabled={submitting}>
          <SeatLayoutEditor draft={layout} grades={grades} onChange={setLayout} />
        </fieldset>

        {error && <p role="alert">{error}</p>}

        {step > 0 && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setError('')
              setStep(step - 1)
            }}
          >
            이전
          </button>
        )}{' '}

        <button type="submit" disabled={submitting}>
          {step < STEPS.length - 1 ? '다음' : submitting ? '제출 중…' : '제출'}
        </button>
      </form>
    </section>
  )
}

export default PerformanceRegisterPage