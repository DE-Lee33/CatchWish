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
