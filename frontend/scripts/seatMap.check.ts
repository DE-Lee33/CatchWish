// 좌석 위치 계산(P2) 완료 조건 체크. 실행: npm run check:seatmap (Node 24가 TS를 바로 실행)
import assert from 'node:assert/strict'
import type { SeatMapLayout, SeatPlacement, SectorShape } from '../src/components/seatmap/seatMapTypes.ts'
import { computeSeatPositions } from '../src/components/seatmap/seatPosition.ts'

// Float32Array라 소수점 아래 오차가 생긴다
const TOLERANCE = 1e-4

// 행 firstRow부터 rows개, 열 firstColumn부터 columns개인 직사각형 좌석 묶음
function rectangleSeats(sectorId: number, firstRow: number, rows: number, firstColumn: number, columns: number): SeatPlacement[] {
  const seats: SeatPlacement[] = []
  for (let row = firstRow; row < firstRow + rows; row++) {
    for (let column = firstColumn; column < firstColumn + columns; column++) {
      seats.push({ seatId: seats.length + 1, sectorId, row, column })
    }
  }
  return seats
}

function sector(shape: Partial<SectorShape>): SectorShape {
  return { sectorId: 1, sectorName: 'A구역', originX: 0, originY: 0, rotation: 0, arcRadius: null, ...shape }
}

function point(positions: Float32Array, index: number): [number, number] {
  return [positions[index * 2], positions[index * 2 + 1]]
}

function assertClose(actual: number, expected: number, message: string) {
  assert.ok(Math.abs(actual - expected) < TOLERANCE, `${message}: ${actual} != ${expected}`)
}

// 1. 기준점을 구역 가운데 열·첫 행에 두고 회전 0·직선이면 DB 격자 위치(열, 행)와 같다
{
  const seats = rectangleSeats(1, 3, 2, 1, 4)
  const positions = computeSeatPositions({ sectors: [sector({ originX: 2.5, originY: 3 })], seats })
  seats.forEach((seat, index) => {
    const [x, y] = point(positions, index)
    assertClose(x, seat.column, `격자 x (좌석 ${seat.seatId})`)
    assertClose(y, seat.row, `격자 y (좌석 ${seat.seatId})`)
  })
}

// 2. 90° 돌리면 구역 안 위치 (x, y)가 (-y, x)로 바뀐다
{
  const seats = rectangleSeats(1, 1, 3, 1, 3)
  const straight = computeSeatPositions({ sectors: [sector({})], seats })
  const rotated = computeSeatPositions({ sectors: [sector({ rotation: 90 })], seats })
  seats.forEach((_, index) => {
    const [x, y] = point(straight, index)
    const [rotatedX, rotatedY] = point(rotated, index)
    assertClose(rotatedX, -y, `90° 회전 x (좌석 ${index + 1})`)
    assertClose(rotatedY, x, `90° 회전 y (좌석 ${index + 1})`)
  })
}

// 3. 호로 휘어도 같은 구역 안 좌석끼리 한 칸 가까이 떨어져 있다 (첫 행 간격 = 2R·sin(1/2R) ≈ 0.9996)
{
  const layout: SeatMapLayout = { sectors: [sector({ arcRadius: 10 })], seats: rectangleSeats(1, 1, 5, 1, 20) }
  const positions = computeSeatPositions(layout)
  let minDistance = Infinity
  for (let i = 0; i < layout.seats.length; i++) {
    for (let j = i + 1; j < layout.seats.length; j++) {
      const [x1, y1] = point(positions, i)
      const [x2, y2] = point(positions, j)
      minDistance = Math.min(minDistance, Math.hypot(x2 - x1, y2 - y1))
    }
  }
  assert.ok(minDistance > 0.99, `호 구역 좌석이 겹침: 최소 거리 ${minDistance}`)
}

// 4. 반지름이 아주 크면 직선과 거의 같다
{
  const seats = rectangleSeats(1, 1, 3, 1, 5)
  const straight = computeSeatPositions({ sectors: [sector({})], seats })
  const nearlyStraight = computeSeatPositions({ sectors: [sector({ arcRadius: 1e6 })], seats })
  straight.forEach((value, index) => assertClose(nearlyStraight[index], value, `큰 반지름 (값 ${index})`))
}

// 5. 배치에 없는 구역의 좌석은 조용히 넘어가지 않고 오류
assert.throws(() => computeSeatPositions({ sectors: [], seats: rectangleSeats(9, 1, 1, 1, 1) }))

console.log('seatMap check OK')
