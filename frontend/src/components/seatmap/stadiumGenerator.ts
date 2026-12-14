import type { SeatMapLayout, SeatPlacement, SeatStatusMap, SectorShape } from './seatMapTypes.ts'

// 측정용 임시 좌석 데이터 생성기. 실제 도면이 아니라 서울월드컵경기장처럼 "필드를 둘러싼 층별 스탠드" 느낌만 맞춘다
// 필드는 둥근 직사각형: 네 모서리 원의 중심이 (±FIELD_HALF_LENGTH, ±FIELD_HALF_WIDTH), 원점은 필드 가운데

const FIELD_HALF_LENGTH = 200
const FIELD_HALF_WIDTH = 115
// 모서리 원 중심에서 1층 첫 행까지 거리
const FIRST_ROW_RADIUS = 15
// 층 하나의 행 수(DB 행 A~Z 한도), 층 사이 통로 폭
const TIER_ROWS = 26
const TIER_GAP = 4
// 구역 하나의 최대 열 수(DB 한도), 구역 사이 통로 폭
const MAX_SECTOR_COLUMNS = 50
const AISLE = 2
const SIDE_NAMES = ['북', '동', '남', '서']
const CORNER_NAMES = ['북동', '남동', '남서', '북서']

// 구역 하나가 변(또는 호)의 어디에 몇 열로 놓이는지. centerOffset은 변 시작점에서 구역 가운데까지 거리
type SectorSlot = {
  centerOffset: number
  columns: number
}

type TierSector = {
  shape: SectorShape
  columns: number
}

// 각도(도) 방향의 단위 벡터
function direction(degrees: number): [number, number] {
  const radians = (degrees * Math.PI) / 180
  return [Math.cos(radians), Math.sin(radians)]
}

// 길이 length인 변을 최대 열 수 이하의 같은 폭 구역들로 나누고, 사이에 통로를 둬 가운데 정렬한다
function splitIntoSectors(length: number): SectorSlot[] {
  const count = Math.ceil((length + AISLE) / (MAX_SECTOR_COLUMNS + AISLE))
  const columns = Math.floor((length - (count - 1) * AISLE) / count)
  const margin = (length - count * columns - (count - 1) * AISLE) / 2
  return Array.from({ length: count }, (_, index) => ({
    centerOffset: margin + columns / 2 + index * (columns + AISLE),
    columns,
  }))
}

// 층 하나를 한 바퀴 도는 구역들: 북 직선 → 북동 모서리 → 동 직선 → … 순서. 행은 필드 바깥쪽으로 쌓인다
function tierSectors(tier: number, firstSectorId: number): TierSector[] {
  const radius = FIRST_ROW_RADIUS + tier * (TIER_ROWS + TIER_GAP)
  const sectors: TierSector[] = []
  const add = (sectorName: string, originX: number, originY: number, outward: number, arcRadius: number | null, columns: number) => {
    const shape = { sectorId: firstSectorId + sectors.length, sectorName, originX, originY, rotation: outward - 90, arcRadius }
    sectors.push({ shape, columns })
  }

  for (let side = 0; side < 4; side++) {
    // 이 변에서 행이 쌓이는 방향(필드 바깥쪽)과 변을 따라가는 방향
    const outward = -90 + side * 90
    const [normalX, normalY] = direction(outward)
    const [alongX, alongY] = direction(outward + 90)
    const halfLength = side % 2 === 0 ? FIELD_HALF_LENGTH : FIELD_HALF_WIDTH
    const halfDepth = side % 2 === 0 ? FIELD_HALF_WIDTH : FIELD_HALF_LENGTH

    splitIntoSectors(halfLength * 2).forEach((slot, index) => {
      const along = slot.centerOffset - halfLength
      const originX = normalX * (halfDepth + radius) + alongX * along
      const originY = normalY * (halfDepth + radius) + alongY * along
      add(`${tier + 1}층 ${SIDE_NAMES[side]}${index + 1}`, originX, originY, outward, null, slot.columns)
    })

    // 모서리: 필드 모서리 원 중심에서 radius만큼 떨어진 호. 다음 변 방향까지 90° 돈다
    const cornerX = normalX * halfDepth + alongX * halfLength
    const cornerY = normalY * halfDepth + alongY * halfLength
    splitIntoSectors((radius * Math.PI) / 2).forEach((slot, index) => {
      const angle = outward + (slot.centerOffset / radius) * (180 / Math.PI)
      const [x, y] = direction(angle)
      add(`${tier + 1}층 ${CORNER_NAMES[side]}${index + 1}`, cornerX + x * radius, cornerY + y * radius, angle, radius, slot.columns)
    })
  }
  return sectors
}

// 좌석이 seatCount개가 될 때까지 1층부터 한 층씩 채운 경기장 배치. 같은 seatCount면 항상 같은 결과
export function generateStadiumLayout(seatCount: number): SeatMapLayout {
  if (!Number.isInteger(seatCount) || seatCount <= 0) throw new Error(`좌석 수는 양의 정수여야 합니다: ${seatCount}`)
  const sectors: SectorShape[] = []
  const seats: SeatPlacement[] = []

  for (let tier = 0; seats.length < seatCount; tier++) {
    const tierList = tierSectors(tier, sectors.length + 1)
    sectors.push(...tierList.map((sector) => sector.shape))
    // 층 전체를 한 행씩 돌며 채운다. 좌석이 모자라면 마지막 층의 뒤쪽 행만 덜 차서 한 구역만 텅 비지 않는다
    for (let row = 1; row <= TIER_ROWS && seats.length < seatCount; row++) {
      for (const sector of tierList) {
        for (let column = 1; column <= sector.columns && seats.length < seatCount; column++) {
          seats.push({ seatId: seats.length + 1, sectorId: sector.shape.sectorId, row, column })
        }
      }
    }
  }
  return { sectors, seats }
}

// 시드가 같으면 같은 수열을 내는 난수(mulberry32). 측정을 다시 해도 같은 좌석이 예매된 상태가 되게 한다
function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

// 좌석마다 bookedRatio 확률로 예매됨(B), 나머지는 예매 가능(A)
export function generateSeatStatus(layout: SeatMapLayout, bookedRatio: number, seed: number): SeatStatusMap {
  const random = seededRandom(seed)
  const statuses: SeatStatusMap = new Map()
  for (const seat of layout.seats) statuses.set(seat.seatId, random() < bookedRatio ? 'B' : 'A')
  return statuses
}
