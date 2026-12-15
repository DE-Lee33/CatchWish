import type { SeatMapLayout, SectorOutline, SectorShape } from './seatMapTypes.ts'

// 좌석 중심에서 좌석 칸 가장자리까지 거리 (좌석 한 칸 = 1)
const HALF_CELL = 0.5
// 호 구역 테두리를 몇 칸마다 끊어 꺾은선으로 근사할지
const OUTLINE_STEP = 2
// 좌석이 보일 때 구역 이름을 쓰는 자리: 첫 행 중심에서 무대 쪽으로 이만큼 (층 사이 통로 4칸 안)
const FRONT_LABEL_GAP = 1.5

// 구역 안 좌석들이 차지하는 행·열 범위
type SectorBounds = {
  minColumn: number
  maxColumn: number
  minRow: number
  maxRow: number
}

// 구역마다 좌석들의 행·열 범위를 한 번 훑어 구한다
function sectorBounds(layout: SeatMapLayout): Map<number, SectorBounds> {
  const bounds = new Map<number, SectorBounds>()
  for (const seat of layout.seats) {
    const bound = bounds.get(seat.sectorId)
    if (!bound) {
      bounds.set(seat.sectorId, { minColumn: seat.column, maxColumn: seat.column, minRow: seat.row, maxRow: seat.row })
      continue
    }
    bound.minColumn = Math.min(bound.minColumn, seat.column)
    bound.maxColumn = Math.max(bound.maxColumn, seat.column)
    bound.minRow = Math.min(bound.minRow, seat.row)
    bound.maxRow = Math.max(bound.maxRow, seat.row)
  }
  return bounds
}

// 구역 안 위치(로컬 좌표: 가로 0 = 가운데 열, 세로 0 = 첫 행)를 월드 좌표로 바꾼다. 호 구역이면 먼저 휘고, 그다음 회전·이동
function localToWorld(sector: SectorShape, localX: number, localY: number): [number, number] {
  let x = localX
  let y = localY
  // 호의 중심은 첫 행에서 무대 쪽으로 arcRadius만큼 떨어진 점. 첫 행에서 좌석 간격이 그대로 유지되도록 호 길이로 각도를 정한다
  if (sector.arcRadius !== null) {
    const radius = sector.arcRadius + localY
    const angle = localX / sector.arcRadius
    x = radius * Math.sin(angle)
    y = radius * Math.cos(angle) - sector.arcRadius
  }
  const radians = (sector.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return [sector.originX + x * cos - y * sin, sector.originY + x * sin + y * cos]
}

// 구역 ID로 모양을 찾는다. 없으면 조용히 넘어가지 않고 오류
function shapeOf(sectorById: Map<number, SectorShape>, sectorId: number): SectorShape {
  const sector = sectorById.get(sectorId)
  if (!sector) throw new Error(`구역 ${sectorId}이 배치에 없습니다`)
  return sector
}

// 모든 좌석의 월드 좌표를 [x0, y0, x1, y1, ...]로 돌려준다. 순서는 layout.seats와 같다
// 좌석 수만큼 객체를 만들지 않으려고 배열 하나에 담는다 (WebGL 버퍼에도 그대로 쓴다)
export function computeSeatPositions(layout: SeatMapLayout): Float32Array {
  const sectorById = new Map(layout.sectors.map((sector) => [sector.sectorId, sector]))
  const bounds = sectorBounds(layout)
  const positions = new Float32Array(layout.seats.length * 2)

  layout.seats.forEach((seat, index) => {
    const sector = shapeOf(sectorById, seat.sectorId)
    const bound = bounds.get(seat.sectorId)!
    const centerColumn = (bound.minColumn + bound.maxColumn) / 2
    const [x, y] = localToWorld(sector, seat.column - centerColumn, seat.row - bound.minRow)
    positions[index * 2] = x
    positions[index * 2 + 1] = y
  })
  return positions
}

// 좌석이 있는 구역마다 테두리를 구한다. 로컬 좌표에서 좌석 칸을 다 덮는 직사각형을 잡고, 그 앞·뒤 변을 좌석과 같은 변환으로 옮긴다
// 직선 구역은 꼭짓점 4개, 호 구역은 앞·뒤 변을 OUTLINE_STEP칸마다 끊은 꺾은선
export function computeSectorOutlines(layout: SeatMapLayout): SectorOutline[] {
  const sectorById = new Map(layout.sectors.map((sector) => [sector.sectorId, sector]))
  const outlines: SectorOutline[] = []

  for (const [sectorId, bound] of sectorBounds(layout)) {
    const sector = shapeOf(sectorById, sectorId)
    const halfWidth = (bound.maxColumn - bound.minColumn) / 2 + HALF_CELL
    const front = -HALF_CELL
    const back = bound.maxRow - bound.minRow + HALF_CELL
    const steps = sector.arcRadius === null ? 1 : Math.ceil((halfWidth * 2) / OUTLINE_STEP)
    const edgeX = (step: number) => -halfWidth + (halfWidth * 2 * step) / steps

    const points: number[] = []
    for (let step = 0; step <= steps; step++) points.push(...localToWorld(sector, edgeX(step), front))
    for (let step = steps; step >= 0; step--) points.push(...localToWorld(sector, edgeX(step), back))
    const [centerX, centerY] = localToWorld(sector, 0, (front + back) / 2)
    const [frontX, frontY] = localToWorld(sector, 0, -FRONT_LABEL_GAP)
    outlines.push({ sectorId, points, centerX, centerY, frontX, frontY })
  }
  return outlines
}

// 점 (x, y)가 다각형 points [x0, y0, ...] 안에 있는지. 점에서 오른쪽으로 반직선을 그어 변과 만난 횟수가 홀수면 안
export function isInsidePolygon(points: number[], x: number, y: number): boolean {
  let inside = false
  const count = points.length / 2
  for (let i = 0, j = count - 1; i < count; j = i++) {
    const xi = points[i * 2]
    const yi = points[i * 2 + 1]
    const xj = points[j * 2]
    const yj = points[j * 2 + 1]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
