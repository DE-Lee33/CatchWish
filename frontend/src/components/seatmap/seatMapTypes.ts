import type { Seat } from '../../api/seats.ts'

// 좌석 맵 렌더러들이 같이 쓰는 공통 규격 (DECISIONS "구역 형태를 어떻게 담을지")
// 월드 좌표: 단위 = 좌석 한 칸, 원점 = 무대 앞 가운데, x는 오른쪽, y는 무대에서 멀어지는 쪽(화면 아래)
// 지금 DB 격자를 옮길 때는 원점이 격자 (0, 0)이 되고 무대는 첫 행 위쪽이다

// 구역 하나의 놓인 위치와 모양. 필드는 나중에 SECTOR 컬럼(POS_X, POS_Y, ROTATION, ARC_RADIUS)으로 옮긴다
export type SectorShape = {
  sectorId: number
  sectorName: string
  // 구역 기준점(첫 행의 가운데)이 놓이는 월드 좌표
  originX: number
  originY: number
  // 도(deg). 0이면 행이 무대에서 멀어지는 쪽(+y)으로 쌓이고, 양수면 화면에서 시계 방향으로 돈다
  rotation: number
  // 무대 쪽 호의 중심에서 첫 행까지 거리. null이면 직선 구역
  arcRadius: number | null
}

// 좌석 하나의 구역 안 자리. row·column은 DB 행·열 번호 그대로이고 구역 안에서만 의미가 있다
export type SeatPlacement = {
  seatId: number
  sectorId: number
  row: number
  column: number
}

// 공연장 배치. 공연 중에는 바뀌지 않는다
export type SeatMapLayout = {
  sectors: SectorShape[]
  seats: SeatPlacement[]
}

// 좌석 상태. 배치와 따로 두어 폴링 때는 이것만 바꾼다
export type SeatStatusMap = Map<number, Seat['seatStatus']>
