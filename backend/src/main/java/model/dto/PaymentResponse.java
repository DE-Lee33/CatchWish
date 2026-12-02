package model.dto;

// M23 결제 완료 응답. 예매 완료 화면이 예매 번호와 실제 결제된 금액을 보여 준다
// performanceId는 결제 후 그 공연의 대기열 자리·입장 권한을 거둘 때 컨트롤러가 쓴다
public record PaymentResponse(long bookingId, long performanceId, long paymentAmount, String paymentMethod) { }
