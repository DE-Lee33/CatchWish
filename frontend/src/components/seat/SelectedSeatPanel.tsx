import type { SeatGrade } from '../../api/performances.ts'
import type { Seat, SectorAvailability } from '../../api/seats.ts'

type SelectedSeatPanelProps = {
  // 지금 예매 가능한 좌석만 넘어온다 (선점당한 좌석은 페이지에서 이미 빠짐)
  selectedSeats: Seat[]
  sectorList: SectorAvailability[]
  gradeList: SeatGrade[]
  onRemove: (seatId: number) => void
  // 선점 API 호출·결과 처리는 페이지가 한다. 패널은 버튼만 그린다
  onHold: () => void
  holding: boolean
}

// M22 선택 좌석 패널: 고른 좌석의 번호·구역·등급·가격과 합계, [예매하기]
// 좌석 → 구역(sectorId) → 등급(gradeId) → 가격 순으로 찾아간다
function SelectedSeatPanel({ selectedSeats, sectorList, gradeList, onRemove, onHold, holding }: SelectedSeatPanelProps) {
  const sectorById = new Map(sectorList.map((sector) => [sector.sectorId, sector]))
  const gradeById = new Map(gradeList.map((grade) => [grade.gradeId, grade]))

  const rows = selectedSeats.map((seat) => {
    const sector = sectorById.get(seat.sectorId)
    const grade = sector ? gradeById.get(sector.gradeId) : undefined
    return { seat, sectorName: sector?.sectorName ?? '', grade }
  })
  const total = rows.reduce((sum, row) => sum + (row.grade?.price ?? 0), 0)

  return (
    <aside aria-label="선택한 좌석">
      <h2>선택한 좌석</h2>
      {rows.length === 0 ? (
        <p>좌석 맵에서 좌석을 선택해주세요.</p>
      ) : (
        <ul>
          {rows.map(({ seat, sectorName, grade }) => (
            <li key={seat.seatId}>
              {seat.seatNumber} · {sectorName}
              {/* 등급을 못 찾으면(데이터 불일치) 가격 없이 좌석만 보여 준다 */}
              {grade && ` · ${grade.gradeName} ${grade.price.toLocaleString('ko-KR')}원`}{' '}
              <button type="button" aria-label={`${seat.seatNumber} 선택 취소`} onClick={() => onRemove(seat.seatId)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <p>합계 {total.toLocaleString('ko-KR')}원</p>
      <button type="button" onClick={onHold} disabled={rows.length === 0 || holding}>
        {holding ? '예매 중...' : '예매하기'}
      </button>
    </aside>
  )
}

export default SelectedSeatPanel
