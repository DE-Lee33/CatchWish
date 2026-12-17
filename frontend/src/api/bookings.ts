import client from './client.ts'

// 서버 model.dto.BookingHoldResponse
export type BookingHold = {
  bookingId: number
  performanceId: number
  seatIds: number[]
  // 선점 만료 시각 (epoch 밀리초)
  holdExpiresAt: number
  remainingSeconds: number
}

// 비로그인 401, 입장 권한 없음·만료 403 ENTRY_REQUIRED, 남이 먼저 선점 409 SEAT_ALREADY_HELD,
// 매수 초과 400 MAX_TICKETS_EXCEEDED (docs/API.md)
export async function holdSeats(performanceId: number, seatIds: number[]): Promise<BookingHold> {
  const response = await client.post<BookingHold>('/bookings/hold', { performanceId, seatIds })
  return response.data
}

// 서버 model.dto.BookingResponse 중 예매 내역 화면이 쓰는 것만
export type MyBooking = {
  bookingId: number
  performanceId: number
  performanceName: string
  // 예매 시각 (epoch 밀리초)
  createdAt: number
  seats: {
    seatId: number
    seatNumber: string
    sectorName: string
    gradeName: string
    // 예매 당시 좌석 가격 (원)
    priceAtBooking: number
  }[]
}

// M7 결제 완료 예매만, 최근 순. 비로그인 401 (docs/API.md)
export async function fetchMyBookings(signal?: AbortSignal): Promise<MyBooking[]> {
  const response = await client.get<MyBooking[]>('/bookings', { signal })
  return response.data
}

// 서버 BookingStatus 코드: W 결제 대기 · C 확정 · X 취소 (상세 화면은 C와 결제 후 취소한 X만 받는다)
export type BookingStatus = 'W' | 'C' | 'X'

// 서버 model.dto.BookingResponse (예매 상세). 내역 화면이 쓰는 MyBooking에 상태·환불 계좌가 더해진다
export type BookingDetailData = MyBooking & {
  bookingStatus: BookingStatus
  // 취소할 때 입력한 환불 계좌. 취소 전에는 null
  refundAccount: string | null
}

// M16 예매 상세. 비로그인 401, 없는 예매·남의 예매·결제 전 예매 404 NOT_FOUND (docs/API.md)
export async function fetchBooking(bookingId: number, signal?: AbortSignal): Promise<BookingDetailData> {
  const response = await client.get<BookingDetailData>(`/bookings/${bookingId}`, { signal })
  return response.data
}

// 서버 BookingManager.MAX_REFUND_ACCOUNT_LENGTH와 같은 값
export const MAX_REFUND_ACCOUNT_LENGTH = 50

// M17 예매 취소. 성공하면 취소된 예매(X)를 돌려준다.
// 비로그인 401, 404 NOT_FOUND, 이미 취소·결제 전 409 BOOKING_NOT_CANCELABLE,
// 취소 기한 지남 400 CANCEL_DEADLINE_PASSED, 환불 계좌 없음·너무 김 400 BAD_REQUEST (docs/API.md)
export async function cancelBooking(bookingId: number, refundAccount: string): Promise<BookingDetailData> {
  const response = await client.post<BookingDetailData>(`/bookings/${bookingId}/cancel`, { refundAccount })
  return response.data
}
