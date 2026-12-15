import { useRef, useState } from 'react'
import { toApiError } from '../../api/client.ts'
import { fetchVenueTemplate, fetchVenueTemplates } from '../../api/performanceRegistration.ts'
import type { Grade, Seat, VenueTemplate } from '../../api/performanceRegistration.ts'

export type EditableSector = {
  id: number
  sectorName: string
  gradeKey: string
  seats: Seat[]
  excluded: string[]
}

export type SeatLayoutDraft = {
  template: VenueTemplate | null
  name: string
  share: boolean
  sectors: EditableSector[]
}

type Props = {
  draft: SeatLayoutDraft
  grades: Grade[]
  onChange: (draft: SeatLayoutDraft) => void
  editMode?: boolean
}

function SeatLayoutEditor({ draft, grades, onChange, editMode = false }: Props) {
  const nextId = useRef(1)
  const [templates, setTemplates] = useState<VenueTemplate[] | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function updateSector(id: number, changes: Partial<EditableSector>) {
    onChange({
      ...draft,
      sectors: draft.sectors.map((sector) =>
        sector.id === id ? { ...sector, ...changes } : sector,
      ),
    })
  }

  function generateSeats(button: HTMLButtonElement, sector: EditableSector) {
    if (!button.form) return

    const form = new FormData(button.form)
    const start = String(form.get(`start-${sector.id}`) ?? '').trim().toUpperCase()
    const rows = Number(form.get(`rows-${sector.id}`))
    const columns = Number(form.get(`columns-${sector.id}`))
	const startColumn = Number(form.get(`start-column-${sector.id}`))

    if (
      !/^[A-Z]$/.test(start) ||
      !Number.isInteger(rows) ||
      rows < 1 ||
      start.charCodeAt(0) + rows - 1 > 90 ||
      !Number.isInteger(columns) ||
      columns < 1 ||
      columns > 50
    ) {
      setError('첫 행은 A~Z, 열 수는 1~50으로 입력하고 마지막 행은 Z 이내로 지정해 주세요.')
      return
    }
	if (
	   !Number.isSafeInteger(startColumn) ||
	   startColumn < 1 ||
	   !Number.isSafeInteger(startColumn + (columns - 1))
	 ) {
	   setError('시작 열에 유효한 양의 정수를 입력해 주세요.')
	   return
	 }

    // 첫 행이 B이고 행이 2개라면 B행과 C행을 만든다.
    const seats = Array.from({ length: rows }, (_, row) => {
      const rowNum = String.fromCharCode(start.charCodeAt(0) + row)

      return Array.from({ length: columns }, (_, column) => {
	        const columnNum = startColumn + column

	        return {
	          rowNum,
	          columnNum,
	          seatNumber: `${rowNum}${columnNum}`,
	        }
	      })
	    }).flat()

		// 현재 구역은 재생성할 수 있도록 비교에서 제외한다.
		  const occupiedPositions = new Set(
		    draft.sectors
		      .filter((otherSector) => otherSector.id !== sector.id)
		      .flatMap((otherSector) =>
		        otherSector.seats.map((seat) => `${seat.rowNum}-${seat.columnNum}`),
		      ),
		  )

		  const overlappingSeat = seats.find((seat) =>
		    occupiedPositions.has(`${seat.rowNum}-${seat.columnNum}`),
		  )

		  if (overlappingSeat) {
		    setError(`다른 구역에 ${overlappingSeat.seatNumber} 좌석이 이미 있습니다. 시작 열을 조정해 주세요.`)
		    return
		  }

		  updateSector(sector.id, { seats, excluded: [] })
		  setError('')
  }

  async function loadTemplates() {
    setLoading(true)
    setError('')

    try {
      setTemplates(await fetchVenueTemplates())
    } catch (cause) {
      setError(toApiError(cause).message)
    } finally {
      setLoading(false)
    }
  }

  async function loadTemplate() {
    if (!selectedId) return

    setLoading(true)
    setError('')

    try {
      const template = await fetchVenueTemplate(Number(selectedId))

      // 템플릿의 구역과 좌석을 가져오고, 등급은 이번 공연에서 다시 지정한다.
      onChange({
        template,
        name: template.seatLayoutName,
        share: false,
        sectors: template.sectors.map((sector) => ({
          ...sector,
          id: nextId.current++,
          gradeKey: '',
          excluded: [],
        })),
      })
    } catch (cause) {
      setError(toApiError(cause).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <fieldset disabled={loading}>
      <legend>좌석 배치</legend>

      <button type="button" onClick={loadTemplates}>
        템플릿 목록 불러오기
      </button>

      {templates?.length === 0 && <p>등록된 템플릿이 없어요.</p>}

      {!!templates?.length && (
        <div>
          <label>
            공연장 템플릿{' '}
            <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              <option value="">선택</option>
              {templates.map((item) => (
                <option key={item.seatLayoutId} value={item.seatLayoutId}>
                  {item.venueName} · {item.seatLayoutName}
                </option>
              ))}
            </select>
          </label>{' '}
          <button type="button" disabled={!selectedId} onClick={loadTemplate}>
            배치 불러오기
          </button>
        </div>
      )}

      {draft.template && (
        <p>
          선택한 공연장 {draft.template.venueName}{' '}
          <button type="button" onClick={() => onChange({ ...draft, template: null })}>
            직접 등록으로 변경
          </button>
        </p>
      )}

	  {!editMode && (
	    <>
      <div>
        <label>
          배치도 이름{' '}
          <input
            value={draft.name}
            maxLength={50}
            required
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
          />
        </label>
      </div>

      <label>
        <input
          type="checkbox"
          checked={draft.share}
          onChange={(event) => onChange({ ...draft, share: event.target.checked })}
        />
        템플릿으로 공유
      </label>
	   </>
	  )}

      {draft.sectors.map((sector) => {
        const rows = new Map<string, Seat[]>()

        for (const seat of sector.seats) {
          const row = rows.get(seat.rowNum)
          if (row) row.push(seat)
          else rows.set(seat.rowNum, [seat])
        }

        return (
          <fieldset key={sector.id}>
            <legend>{sector.sectorName || '새 구역'}</legend>

            <div>
              <label>
                구역명{' '}
                <input
                  value={sector.sectorName}
                  maxLength={50}
                  required
                  onChange={(event) =>
                    updateSector(sector.id, { sectorName: event.target.value })
                  }
                />
              </label>{' '}
              <label>
                등급{' '}
                <select
                  required
                  value={sector.gradeKey}
                  onChange={(event) =>
                    updateSector(sector.id, { gradeKey: event.target.value })
                  }
                >
                  <option value="">선택</option>
                  {grades.map((grade) => (
                    <option key={grade.gradeKey} value={grade.gradeKey}>
                      {grade.gradeName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>첫 행 <input name={`start-${sector.id}`} defaultValue="A" maxLength={1} /></label>{' '}
            <label>행 수 <input name={`rows-${sector.id}`} type="number" defaultValue="2" /></label>{' '}
			<label>
			  시작 열{' '}
			  <input
			    name={`start-column-${sector.id}`}
			    type="number"
			    min={1}
			    step={1}
			    defaultValue="1"
			  />
			</label>{' '}
			<label>
			  열 수{' '}
			  <input
			    name={`columns-${sector.id}`}
			    type="number"
			    min={1}
			    max={50}
			    step={1}
			    defaultValue="4"
			  />
			</label>{' '}
            <button type="button" onClick={(event) => generateSeats(event.currentTarget, sector)}>
              좌석 생성
            </button>{' '}
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...draft,
                  sectors: draft.sectors.filter((item) => item.id !== sector.id),
                })
              }
            >
              구역 삭제
            </button>

            {rows.size > 0 && (
              <table aria-label={`${sector.sectorName || '새 구역'} 좌석 배치`}>
                <tbody>
                  {[...rows].map(([row, seats]) => (
                    <tr key={row}>
                      <th scope="row">{row}행</th>
                      {seats.map((seat) => {
                        const position = `${seat.rowNum}-${seat.columnNum}`
                        const excluded = sector.excluded.includes(position)

                        return (
                          <td key={seat.columnNum}>
                            <button
                              type="button"
                              aria-pressed={!excluded}
                              onClick={() =>
                                updateSector(sector.id, {
                                  excluded: excluded
                                    ? sector.excluded.filter((id) => id !== position)
                                    : [...sector.excluded, position],
                                })
                              }
                            >
                              {seat.seatNumber}{excluded ? ' (제외)' : ''}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </fieldset>
        )
      })}

      <button
        type="button"
        onClick={() =>
          onChange({
            ...draft,
            sectors: [
              ...draft.sectors,
              {
                id: nextId.current++,
                sectorName: '',
                gradeKey: grades[0]?.gradeKey ?? '',
                seats: [],
                excluded: [],
              },
            ],
          })
        }
      >
        구역 추가
      </button>

      {loading && <p role="status">템플릿을 불러오는 중…</p>}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}

export default SeatLayoutEditor