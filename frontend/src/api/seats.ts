import client from './client.ts'

// 서버 model.domain.Seat. rowNum은 문자열이다 (seed는 "1"·"2", 편집기는 "A"·"B")
// seatStatus는 서버 SeatStatus 코드: A 예매 가능, H 선점, B 예매됨, C 취소 대기
export type Seat = {
  seatId: number
  seatLayoutId: number
  sectorId: number
  rowNum: string
  columnNum: number
  seatNumber: string
  seatStatus: 'A' | 'H' | 'B' | 'C'
}

// 서버 model.dto.SectorAvailabilityDTO
export type SectorAvailability = {
  sectorId: number
  sectorName: string
  // 공연 상세 gradeList의 gradeId. 선택 좌석 패널이 등급명·가격을 찾는 데 쓴다
  gradeId: number
  totalSeats: number
  availableSeats: number
}

// 서버 model.dto.PerformanceSeatsResponse. 공연장 전체 좌석이 한 번에 온다
export type PerformanceSeats = {
  sectorList: SectorAvailability[]
  seatList: Seat[]
  // 내가 이 공연에서 이미 확정한 좌석 수. 선점 API 매수 검사와 같은 기준
  myBookedCount: number
}

// 비로그인 401, 대기열 입장 권한 없음·만료 403 ENTRY_REQUIRED, 없는 공연·배치도 없는 공연 404, 숫자 아닌 id 400 (docs/API.md)
export async function fetchPerformanceSeats(performanceId: string): Promise<PerformanceSeats> {
  const response = await client.get<PerformanceSeats>(`/performances/${encodeURIComponent(performanceId)}/seats`)
  return response.data
}

// 공연 등록자가 수정 화면에서 기존 구역과 좌석을 불러온다.
export async function fetchEditableSeatLayout(performanceId: string): Promise<PerformanceSeats>  {
  const { data } = await client.get<PerformanceSeats>(
    `/performances/${encodeURIComponent(performanceId)}/seats/edit`,
  )
  return data
}

// 수정한 구역과 좌석을 기존 공연에 저장한다.
export async function updatePerformanceSeatLayout(
  performanceId: string,
  data: {
    sectors: {
      sectorName: string
      gradeId: number
      seats: {
        rowNum: string
        columnNum: number
        seatNumber: string
      }[]
    }[]
  },
): Promise<void> {
  await client.put(`/performances/${encodeURIComponent(performanceId)}/seats`, data)
}
