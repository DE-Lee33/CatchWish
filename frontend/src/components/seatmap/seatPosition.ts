import type { SeatMapLayout } from './seatMapTypes.ts'

// 구역 안 위치(로컬 좌표)의 기준. 가로는 구역 가운데 열, 세로는 구역 첫 행이 0이 된다
type SectorAnchor = {
  centerColumn: number
  firstRow: number
}

// 구역마다 좌석들의 열 범위·첫 행을 한 번 훑어 기준을 구한다
function sectorAnchors(layout: SeatMapLayout): Map<number, SectorAnchor> {
  const bounds = new Map<number, { minColumn: number; maxColumn: number; minRow: number }>()
  for (const seat of layout.seats) {
    const bound = bounds.get(seat.sectorId)
    if (!bound) {
      bounds.set(seat.sectorId, { minColumn: seat.column, maxColumn: seat.column, minRow: seat.row })
      continue
    }
    bound.minColumn = Math.min(bound.minColumn, seat.column)
    bound.maxColumn = Math.max(bound.maxColumn, seat.column)
    bound.minRow = Math.min(bound.minRow, seat.row)
  }
  const anchors = new Map<number, SectorAnchor>()
  for (const [sectorId, bound] of bounds) {
    anchors.set(sectorId, { centerColumn: (bound.minColumn + bound.maxColumn) / 2, firstRow: bound.minRow })
  }
  return anchors
}

// 모든 좌석의 월드 좌표를 [x0, y0, x1, y1, ...]로 돌려준다. 순서는 layout.seats와 같다
// 좌석 수만큼 객체를 만들지 않으려고 배열 하나에 담는다 (WebGL 버퍼에도 그대로 쓴다)
export function computeSeatPositions(layout: SeatMapLayout): Float32Array {
  const sectorById = new Map(layout.sectors.map((sector) => [sector.sectorId, sector]))
  const anchors = sectorAnchors(layout)
  const positions = new Float32Array(layout.seats.length * 2)

  layout.seats.forEach((seat, index) => {
    const sector = sectorById.get(seat.sectorId)
    const anchor = anchors.get(seat.sectorId)
    if (!sector || !anchor) throw new Error(`좌석 ${seat.seatId}의 구역 ${seat.sectorId}이 배치에 없습니다`)

    let localX = seat.column - anchor.centerColumn
    let localY = seat.row - anchor.firstRow
    // 호의 중심은 첫 행에서 무대 쪽으로 arcRadius만큼 떨어진 점. 첫 행에서 좌석 간격이 그대로 유지되도록 호 길이로 각도를 정한다
    if (sector.arcRadius !== null) {
      const radius = sector.arcRadius + localY
      const angle = localX / sector.arcRadius
      localX = radius * Math.sin(angle)
      localY = radius * Math.cos(angle) - sector.arcRadius
    }
    const radians = (sector.rotation * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    positions[index * 2] = sector.originX + localX * cos - localY * sin
    positions[index * 2 + 1] = sector.originY + localX * sin + localY * cos
  })
  return positions
}
