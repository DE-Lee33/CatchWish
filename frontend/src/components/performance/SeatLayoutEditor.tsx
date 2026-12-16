import { Fragment, useRef, useState } from 'react'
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
  const [extraAxes, setExtraAxes] = useState<
    Record<number, { rows: string[]; columns: number[] }>
  >({})

  function updateSector(id: number, changes: Partial<EditableSector>) {
    onChange({
      ...draft,
      sectors: draft.sectors.map((sector) =>
        sector.id === id ? { ...sector, ...changes } : sector,
      ),
    })
  }

  function addRow(sector: EditableSector) {
    const row = window.prompt('추가할 행을 입력해 주세요. 예: I')?.trim().toUpperCase()
    if (row == null) return

    if (!/^[A-Z]$/.test(row)) {
      setError('행은 A~Z 중 한 글자로 입력해 주세요.')
      return
    }

    setExtraAxes((current) => {
      const axes = current[sector.id] ?? { rows: [], columns: [] }
      return {
        ...current,
        [sector.id]: { ...axes, rows: [...new Set([...axes.rows, row])] },
      }
    })
    setError('')
  }

  function addColumn(sector: EditableSector) {
    const input = window.prompt('추가할 열 번호를 입력해 주세요. 예: 6')
    if (input == null) return

    const column = Number(input)
    if (!Number.isSafeInteger(column) || column < 1) {
      setError('열 번호는 1 이상의 정수로 입력해 주세요.')
      return
    }

    setExtraAxes((current) => {
      const axes = current[sector.id] ?? { rows: [], columns: [] }
      return {
        ...current,
        [sector.id]: { ...axes, columns: [...new Set([...axes.columns, column])] },
      }
    })
    setError('')
  }

  function toggleAxisSeats(sector: EditableSector, axis: 'row' | 'column', value: string | number) {
    const positions = sector.seats
      .filter((seat) => axis === 'row' ? seat.rowNum === value : seat.columnNum === value)
      .map((seat) => `${seat.rowNum}-${seat.columnNum}`)

    if (positions.length === 0) return

    const allExcluded = positions.every((position) => sector.excluded.includes(position))

    updateSector(sector.id, {
      excluded: allExcluded
        ? sector.excluded.filter((position) => !positions.includes(position))
        : [...new Set([...sector.excluded, ...positions])],
    })
  }

  function addSeatAt(sector: EditableSector, rowNum: string, columnNum: number) {
    const occupied = draft.sectors.some((item) =>
      item.seats.some((seat) => seat.rowNum === rowNum && seat.columnNum === columnNum),
    )
    const seatNumber = `${rowNum}${columnNum}`

    if (occupied) {
      setError(`${seatNumber} 위치에 이미 좌석이 있어요.`)
      return
    }

    updateSector(sector.id, {
      seats: [...sector.seats, { rowNum, columnNum, seatNumber }],
    })
    setError('')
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
	  
	  if (
	    sector.seats.length > 0 &&
	    !window.confirm(
	      '이 구역의 기존 좌석과 제외 설정이 새 배치로 교체됩니다. 계속할까요?',
	    )
	  ) {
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
	  
	  if (
	    editMode &&
	    draft.sectors.some((sector) => sector.seats.length > 0) &&
	    !window.confirm(
	      '템플릿을 불러오면 현재 편집 중인 구역과 좌석이 교체됩니다. 계속할까요?',
	    )
	  ) {
	    return
	  }
		
      // 템플릿의 구역과 좌석을 가져오고, 등급은 이번 공연에서 다시 지정한다.
      onChange({
        template,
        name: template.seatLayoutName,
        share: false,
    sectors: template.sectors.length > 0
             ? template.sectors.map((sector) => ({
                 ...sector,
                 id: nextId.current++,
                 gradeKey: '',
                 excluded: [],
               }))
             : [{
                 id: nextId.current++,
                 sectorName: 'A구역',
                 gradeKey: '',
                 seats: [],
                 excluded: [],
               }],
      })
    } catch (cause) {
      setError(toApiError(cause).message)
    } finally {
      setLoading(false)
    }
  }

  const previewSeats = draft.sectors.flatMap((sector, index) => {
        const excluded = new Set(sector.excluded)

        return sector.seats
          .filter((seat) => !excluded.has(`${seat.rowNum}-${seat.columnNum}`))
      .map((seat) => ({
        ...seat,
        sectorId: sector.id,
        sectorName: sector.sectorName.trim() || '새 구역',
        gradeName:
          grades.find((grade) => grade.gradeKey === sector.gradeKey)?.gradeName
          || '등급 미지정',
        color: `hsl(${(index * 137) % 360} 60% 55%)`,
      }))
    })

  const previewLegend = [
    ...new Map(
      previewSeats.map((seat) => [seat.sectorId, seat] as const),
    ).values(),
  ]

  const previewRows = [...new Set(previewSeats.map((seat) => seat.rowNum))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  const rowPositions = new Map<string, number>()

  previewRows.forEach((row, index) => {
    const previous = previewRows[index - 1]
    const gap = previous && /^[A-Z]$/.test(previous) && /^[A-Z]$/.test(row)
      ? Math.max(1, row.charCodeAt(0) - previous.charCodeAt(0))
      : 1

    rowPositions.set(row, previous ? (rowPositions.get(previous) ?? 0) + gap : 0)
  })

  const firstColumn = previewSeats.reduce(
    (min, seat) => Math.min(min, seat.columnNum),
    previewSeats[0]?.columnNum ?? 1,
  )
  const lastColumn = previewSeats.reduce(
    (max, seat) => Math.max(max, seat.columnNum),
    firstColumn,
  )
  const previewWidth = (lastColumn - firstColumn + 1) * 14 + 16
  const previewHeight = ((rowPositions.get(previewRows[previewRows.length - 1]) ?? 0) + 1) * 14 + 16

  return (
  <fieldset disabled={loading} style={{ minWidth: 0 }}>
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
		
		const seatByPosition = new Map<string, Seat>(
		  sector.seats.map((seat) => [
		    `${seat.rowNum}-${seat.columnNum}`,
		    seat,
		  ] as const),
		)
		const excludedPositions = new Set(sector.excluded)

    const bulkSeatControls = (
      <>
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
      </>
    )
    const axes = extraAxes[sector.id]
    const rowLabels = [...new Set([...rows.keys(), ...(axes?.rows ?? [])])]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    const columns = [...new Set([
      ...sector.seats.map((seat) => seat.columnNum),
      ...(axes?.columns ?? []),
    ])].sort((a, b) => a - b)

    const columnGaps = columns.map((column, index) => {
      const previousColumn = columns[index - 1]
      const skippedColumns = previousColumn === undefined ? 0 : column - previousColumn - 1

      return skippedColumns > 0
        ? Math.min(skippedColumns, 4) * 8
        : undefined
    })

        return (
      <fieldset
        key={sector.id}
        style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}
      >
            <legend>{sector.sectorName || '새 구역'}</legend>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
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
      <details>
        <summary>좌석 일괄 생성</summary>
        {bulkSeatControls}
      </details>

        <div
          style={{
            width: '100%',
            minWidth: 0,
            maxWidth: '100%',
            maxHeight: 360,
            overflow: 'auto',
            contain: 'inline-size',
          }}
        >
          <table
            aria-label={`${sector.sectorName || '새 구역'} 좌석 배치`}
            style={{ width: 'max-content', minWidth: '100%', whiteSpace: 'nowrap' }}
          >
          <thead>
            <tr>
              <th scope="col">행</th>
          {columns.map((column, index) => (
            <Fragment key={column}>
            {columnGaps[index] && (
              <th aria-hidden="true" style={{ padding: 0, borderInline: '1px solid #d6e0ea' }}>
                <div style={{ minWidth: 24 + (columnGaps[index] ?? 0) }} />
              </th>
            )}

              <th scope="col">
                  <button type="button" onClick={() => toggleAxisSeats(sector, 'column', column)}>
                    {column}열
                  </button>
              </th>
            </Fragment>
          ))}
                <th scope="col">
                  <button type="button" aria-label="열 추가" onClick={() => addColumn(sector)}>
                    ＋
                  </button>
                </th>
            </tr>
          </thead>

          <tbody>
        {rowLabels.map((row, index) => {
          const previousRow = rowLabels[index - 1]
          const skippedRows =
            previousRow && /^[A-Z]$/.test(previousRow) && /^[A-Z]$/.test(row)
              ? row.charCodeAt(0) - previousRow.charCodeAt(0) - 1
              : 0

          return (
            <Fragment key={row}>
              {skippedRows > 0 && (
                <tr aria-hidden="true">
                  <td
                    colSpan={columns.length + columnGaps.filter(Boolean).length + 2}
                    style={{ height: Math.min(skippedRows, 4) * 8, padding: 0 }}
                  />
                </tr>
              )}
              <tr>
          <th scope="row">
              <button type="button" onClick={() => toggleAxisSeats(sector, 'row', row)}>
                {row}행
              </button>
          </th>
                {columns.map((column, index) => {
					const position = `${row}-${column}`
					const seat = seatByPosition.get(position)
					const excluded = excludedPositions.has(position)

                  return (
              <Fragment key={column}>
                {columnGaps[index] && (
                <td
                  aria-hidden="true"
                  style={{ padding: 0, borderInline: '1px solid #d6e0ea' }}
                >
                  <div style={{ minWidth: 24 + (columnGaps[index] ?? 0) }} />
                </td>						  )}
                <td>
                      {seat ? (
                        <button
                          type="button"
                          aria-label={`${seat.seatNumber} ${excluded ? '복원' : '제외'}`}
                          onClick={() =>
                            updateSector(sector.id, {
                              excluded: excluded
                                ? sector.excluded.filter((id) => id !== position)
                                : [...sector.excluded, position],
                            })
                          }
                        >
                          {excluded ? '＋' : seat.seatNumber}
                        </button>
              ) : (
                <button
                  type="button"
                  aria-label={`${row}행 ${column}열 좌석 추가`}
                  onClick={() => addSeatAt(sector, row, column)}
                >
                  ＋
                </button>
              )}
                    </td>
            </Fragment>
            )
            })}
               <td />
              </tr>
        </Fragment>
          )
        })}

              <tr>
                <td colSpan={columns.length + columnGaps.filter(Boolean).length + 2}>
                  <button type="button" aria-label="행 추가" onClick={() => addRow(sector)}>
                    ＋
                  </button>
                </td>
              </tr>
          </tbody>
        </table>
        </div>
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
      <section aria-label="전체 좌석 배치 미리보기">
        <h3>전체 좌석 배치 미리보기</h3>
        <p>총 {previewSeats.length.toLocaleString()}석</p>
      {previewLegend.length > 0 && (
        <ul
          aria-label="구역 및 등급 범례"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px 16px',
            padding: 0,
            listStyle: 'none',
          }}
        >
          {previewLegend.map(({ sectorId, sectorName, gradeName, color }) => (
            <li key={sectorId}>
              <span aria-hidden="true" style={{ color }}>●</span>{' '}
              {sectorName} · {gradeName}
            </li>
          ))}
        </ul>
      )}
        {previewSeats.length > 0 ? (
          <>
            <p style={{ textAlign: 'center' }}>무대</p>
            <svg
              role="img"
              aria-label="구역별 색상으로 표시한 전체 좌석 배치"
              viewBox={`0 0 ${previewWidth} ${previewHeight}`}
              style={{ display: 'block', width: '100%', maxHeight: 480 }}
            >
              {previewSeats.map((seat) => (
                <rect
                  key={`${seat.sectorId}-${seat.rowNum}-${seat.columnNum}`}
                  x={8 + (seat.columnNum - firstColumn) * 14}
                  y={8 + (rowPositions.get(seat.rowNum) ?? 0) * 14}
                  width={10}
                  height={10}
                  rx={2}
                  fill={seat.color}
                >
                  <title>{`${seat.sectorName} (${seat.gradeName}) · ${seat.seatNumber}`}</title>
                </rect>
              ))}
            </svg>
          </>
        ) : (
          <p>표시할 좌석이 없어요.</p>
        )}
      </section>
      {loading && <p role="status">템플릿을 불러오는 중…</p>}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}

export default SeatLayoutEditor