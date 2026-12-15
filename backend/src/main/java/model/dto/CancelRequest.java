package model.dto;

// M17 예매 취소 요청. memberId·bookingId는 받지 않는다 (세션, 경로에서 꺼낸다)
public record CancelRequest(String refundAccount) { }
