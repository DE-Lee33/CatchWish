import type { SeatGrade } from '../../api/performances.ts'
import type { Seat, SectorAvailability } from '../../api/seats.ts'

// 화면에 보여 줄 선택 좌석 한 줄. 결제 화면으로 navigate state에 담아 넘기므로 값만 둔다
export type SelectedSeatRow = {
  seatId: number
  seatNumber: string
  sectorName: string
  // 등급을 못 찾으면(데이터 불일치) 빈 문자열·0원
  gradeName: string
  price: number
}

// 좌석 → 구역(sectorId) → 등급(gradeId) → 가격 순으로 찾아간다. 선택 좌석 패널과 결제 화면 데이터가 같은 계산을 쓴다
export function toSelectedSeatRows(
  seats: Seat[],
  sectorList: SectorAvailability[],
  gradeList: SeatGrade[],
): SelectedSeatRow[] {
  const sectorById = new Map(sectorList.map((sector) => [sector.sectorId, sector]))
  const gradeById = new Map(gradeList.map((grade) => [grade.gradeId, grade]))
  return seats.map((seat) => {
    const sector = sectorById.get(seat.sectorId)
    const grade = sector ? gradeById.get(sector.gradeId) : undefined
    return {
      seatId: seat.seatId,
      seatNumber: seat.seatNumber,
      sectorName: sector?.sectorName ?? '',
      gradeName: grade?.gradeName ?? '',
      price: grade?.price ?? 0,
    }
  })
}

export function totalPrice(rows: SelectedSeatRow[]): number {
  return rows.reduce((sum, row) => sum + row.price, 0)
}
