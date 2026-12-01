import client from './client.ts'

// 서버 PaymentManager.PAYMENT_METHODS와 같은 목록
export type PaymentMethod = 'CARD' | 'BANK_TRANSFER'

// 결제 화면 선택지와 완료 화면 표시가 같이 쓴다
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CARD: '카드',
  BANK_TRANSFER: '계좌이체',
}

// 서버 model.dto.PaymentResponse
export type PaymentResult = {
  bookingId: number
  // 서버가 좌석 가격 합으로 계산한 실제 결제 금액
  paymentAmount: number
  paymentMethod: PaymentMethod
}

// 비로그인 401, 만료·이미 결제·남의 예매 409 HOLD_EXPIRED, 입력 이상 400 (docs/API.md)
export async function payBooking(bookingId: number, paymentMethod: PaymentMethod): Promise<PaymentResult> {
  const response = await client.post<PaymentResult>('/payments', { bookingId, paymentMethod })
  return response.data
}
