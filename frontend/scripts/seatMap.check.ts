// 좌석 위치 계산(P2)·생성기(P3)·구역 테두리(P5)·DB 좌석 변환(P7) 완료 조건 체크. 실행: npm run check:seatmap (Node 24가 TS를 바로 실행)
import assert from 'node:assert/strict'
import type { SeatMapLayout, SeatPlacement, SectorShape } from '../src/components/seatmap/seatMapTypes.ts'
import type { Seat } from '../src/api/seats.ts'
import { toSeatMapLayout, toStatusMap } from '../src/components/seatmap/dbSeatLayout.ts'
import { computeSeatPositions, computeSectorOutlines, isInsidePolygon } from '../src/components/seatmap/seatPosition.ts'
import { generateSeatStatus, generateStadiumLayout } from '../src/components/seatmap/stadiumGenerator.ts'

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

// 모든 좌석 쌍 중 가장 가까운 거리. 칸 크기 1 격자에 넣고 이웃 칸끼리만 비교한다 (1보다 가까운 두 점은 이웃 칸에 있다)
function minSeatDistance(positions: Float32Array): number {
  const cells = new Map<string, number[]>()
  let minDistance = Infinity
  for (let i = 0; i < positions.length / 2; i++) {
    const [x, y] = point(positions, i)
    const cellX = Math.floor(x)
    const cellY = Math.floor(y)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of cells.get(`${cellX + dx},${cellY + dy}`) ?? []) {
          const [otherX, otherY] = point(positions, j)
          minDistance = Math.min(minDistance, Math.hypot(otherX - x, otherY - y))
        }
      }
    }
    const key = `${cellX},${cellY}`
    const cell = cells.get(key)
    if (cell) cell.push(i)
    else cells.set(key, [i])
  }
  return minDistance
}

// 6. 경기장 생성기: 목표 좌석 수 정확, 좌석 ID 안 겹침, DB 한도(행 26·열 50), 어떤 두 좌석도 겹치지 않음(구역·층 사이 포함)
for (const seatCount of [10_000, 66_704, 100_000]) {
  const layout = generateStadiumLayout(seatCount)
  assert.equal(layout.seats.length, seatCount, '좌석 수')
  assert.equal(new Set(layout.seats.map((seat) => seat.seatId)).size, seatCount, '좌석 ID 중복')
  assert.ok(layout.seats.every((seat) => seat.row >= 1 && seat.row <= 26 && seat.column >= 1 && seat.column <= 50), 'DB 행·열 한도')
  const minDistance = minSeatDistance(computeSeatPositions(layout))
  assert.ok(minDistance > 0.99, `${seatCount}석 좌석 겹침: 최소 거리 ${minDistance}`)
  const lastSeat = layout.seats[layout.seats.length - 1]
  const tiers = new Set(layout.sectors.map((sector) => sector.sectorName.split(' ')[0])).size
  console.log(`${seatCount}석: ${tiers}개 층, 구역 ${layout.sectors.length}개, 마지막 좌석 ${lastSeat.row}행, 최소 간격 ${minDistance.toFixed(3)}`)
}

// 7. 같은 입력이면 같은 결과, 시드가 다르면 다른 상태, 예매 비율은 요청값 근처
{
  const layout = generateStadiumLayout(66_704)
  assert.deepEqual(generateStadiumLayout(66_704), layout, '같은 좌석 수 → 같은 배치')
  const statuses = generateSeatStatus(layout, 0.3, 42)
  assert.deepEqual(generateSeatStatus(layout, 0.3, 42), statuses, '같은 시드 → 같은 상태')
  assert.notDeepEqual(generateSeatStatus(layout, 0.3, 43), statuses, '다른 시드 → 다른 상태')
  const bookedRatio = [...statuses.values()].filter((status) => status === 'B').length / statuses.size
  assert.ok(Math.abs(bookedRatio - 0.3) < 0.01, `예매 비율 ${bookedRatio}`)
}

// 8. 구역 테두리: 직선 구역은 좌석 칸을 덮는 직사각형, 가운데·앞 이름 자리
{
  const [outline] = computeSectorOutlines({ sectors: [sector({})], seats: rectangleSeats(1, 1, 2, 1, 4) })
  const expected = [-2, -0.5, 2, -0.5, 2, 1.5, -2, 1.5]
  outline.points.forEach((value, index) => assertClose(value, expected[index], `직사각형 꼭짓점 (값 ${index})`))
  assertClose(outline.centerX, 0, '가운데 x')
  assertClose(outline.centerY, 0.5, '가운데 y')
  assertClose(outline.frontX, 0, '앞 이름 자리 x')
  assertClose(outline.frontY, -1.5, '앞 이름 자리 y')
}

// 9. 경기장: 구역마다 테두리 하나, 좌석은 자기 구역 테두리 안·다른 구역 테두리 밖, 가운데는 자기 구역 안, 앞 이름 자리는 어느 구역에도 안 걸림(통로)
for (const seatCount of [10_000, 66_704, 100_000]) {
  const layout = generateStadiumLayout(seatCount)
  const positions = computeSeatPositions(layout)
  const outlines = computeSectorOutlines(layout)
  assert.equal(outlines.length, layout.sectors.length, `${seatCount}석 테두리 수`)
  // 다른 구역 검사는 테두리를 감싼 상자에 든 구역만 다각형 검사한다
  const boxes = outlines.map(({ points }) => {
    const xs = points.filter((_, index) => index % 2 === 0)
    const ys = points.filter((_, index) => index % 2 === 1)
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
  })
  const outlineIndex = new Map(outlines.map((outline, index) => [outline.sectorId, index]))
  layout.seats.forEach((seat, seatIndex) => {
    const [x, y] = point(positions, seatIndex)
    outlines.forEach((outline, index) => {
      const box = boxes[index]
      if (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY) {
        assert.notEqual(index, outlineIndex.get(seat.sectorId), `좌석 ${seat.seatId}이 자기 구역 상자 밖`)
        return
      }
      const inside = isInsidePolygon(outline.points, x, y)
      if (outline.sectorId === seat.sectorId) assert.ok(inside, `좌석 ${seat.seatId}이 자기 구역 테두리 밖`)
      else assert.ok(!inside, `좌석 ${seat.seatId}이 구역 ${outline.sectorId} 테두리 안`)
    })
  })
  outlines.forEach((outline) => {
    assert.ok(isInsidePolygon(outline.points, outline.centerX, outline.centerY), `구역 ${outline.sectorId} 가운데`)
    const blocked = outlines.find((other) => isInsidePolygon(other.points, outline.frontX, outline.frontY))
    assert.equal(blocked, undefined, `구역 ${outline.sectorId} 앞 이름 자리가 구역 ${blocked?.sectorId} 안`)
  })
}

// 10. DB 좌석(편집기 "A"·seed "1" 행, 구역마다 열 범위가 다름)을 바꾸면 화면 위치가 DB 격자 (열, 행) 그대로다
{
  const dbSeat = (seatId: number, sectorId: number, rowNum: string, columnNum: number): Seat => ({
    seatId,
    seatLayoutId: 1,
    sectorId,
    rowNum,
    columnNum,
    seatNumber: `${rowNum}-${columnNum}`,
    seatStatus: seatId % 2 === 0 ? 'B' : 'A',
  })
  const seatList = [dbSeat(1, 10, 'A', 1), dbSeat(2, 10, 'B', 3), dbSeat(3, 20, '4', 6), dbSeat(4, 20, '5', 9), dbSeat(5, 20, '?', 7)]
  const layout = toSeatMapLayout(seatList, [{ sectorId: 10, sectorName: 'VIP석', gradeId: 1, totalSeats: 2, availableSeats: 1 }])
  const positions = computeSeatPositions(layout)
  const expected = [[1, 1], [3, 2], [6, 4], [9, 5], [7, 0]]
  expected.forEach(([column, row], index) => {
    const [x, y] = point(positions, index)
    assertClose(x, column, `DB 좌석 ${index + 1} x`)
    assertClose(y, row, `DB 좌석 ${index + 1} y`)
  })
  assert.deepEqual(layout.sectors.map((shape) => shape.sectorName), ['VIP석', '구역 20'])
  assert.equal(toStatusMap(seatList).get(2), 'B')
}

console.log('seatMap check OK')
