import type { Seat, SectorAvailability } from '../../api/seats.ts'
import type { SeatMapLayout, SeatStatusMap } from './seatMapTypes.ts'

// 편집기는 "A"~"Z", seed는 "1"·"2"로 저장한다. 둘 다 격자 행 번호로 바꿔 구역 사이 빈 행(통로)도 그대로 비워 둔다
// ponytail: 그 밖의 형식은 NaN. 새 형식이 생기면 여기에 추가
export function rowPosition(rowNum: string): number {
  if (/^[A-Z]$/.test(rowNum)) return rowNum.charCodeAt(0) - 64
  return Number(rowNum)
}

// 지금 DB 좌석(배치도 전체 격자의 행·열)을 Canvas 렌더러 배치로 바꾼다
// DB에 구역 위치·회전 컬럼이 아직 없어 회전 0·직선으로 두고, 기준점을 구역 가운데 열·첫 행에 놓아 화면이 DB 격자 모양 그대로 나온다
// 형식을 모르는 행 번호(NaN)는 0행으로 보내 좌석이 사라지지 않게 한다
export function toSeatMapLayout(seatList: Seat[], sectorList: SectorAvailability[]): SeatMapLayout {
  const seats = seatList.map((seat) => ({
    seatId: seat.seatId,
    sectorId: seat.sectorId,
    row: rowPosition(seat.rowNum) || 0,
    column: seat.columnNum,
  }))
  const bounds = new Map<number, { minRow: number; minColumn: number; maxColumn: number }>()
  for (const seat of seats) {
    const bound = bounds.get(seat.sectorId)
    if (!bound) {
      bounds.set(seat.sectorId, { minRow: seat.row, minColumn: seat.column, maxColumn: seat.column })
      continue
    }
    bound.minRow = Math.min(bound.minRow, seat.row)
    bound.minColumn = Math.min(bound.minColumn, seat.column)
    bound.maxColumn = Math.max(bound.maxColumn, seat.column)
  }
  const nameById = new Map(sectorList.map((sector) => [sector.sectorId, sector.sectorName]))
  const sectors = [...bounds].map(([sectorId, bound]) => ({
    sectorId,
    sectorName: nameById.get(sectorId) ?? `구역 ${sectorId}`,
    originX: (bound.minColumn + bound.maxColumn) / 2,
    originY: bound.minRow,
    rotation: 0,
    arcRadius: null,
  }))
  return { sectors, seats }
}

// 좌석 상태만 따로 뽑는다. 폴링 때는 배치는 그대로 두고 이것만 바꾼다
export function toStatusMap(seatList: Seat[]): SeatStatusMap {
  return new Map(seatList.map((seat) => [seat.seatId, seat.seatStatus]))
}
