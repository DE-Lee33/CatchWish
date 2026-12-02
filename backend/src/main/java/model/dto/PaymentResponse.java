package model.dto;

// M23 결제 완료 응답. 예매 완료 화면이 예매 번호와 실제 결제된 금액을 보여 준다
public record PaymentResponse(long bookingId, long paymentAmount, String paymentMethod) { }
