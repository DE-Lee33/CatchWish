package model.dto;

// M23 결제 요청. 금액은 받지 않는다 (서버가 BOOKING_SEAT 가격 합으로 계산)
public record PayRequest(Long bookingId, String paymentMethod) { }
