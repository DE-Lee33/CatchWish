package model.dto;

import java.util.List;

import model.domain.Seat;

// GET /api/performances/{id}/seats 응답. 화면이 공연장 전체를 한 번에 그리도록 좌석을 전부 내려준다
// myBookedCount: 이 회원이 이 공연에서 이미 확정한 좌석 수. 화면이 "최대 매수 - 이것"만큼만 고르게 한다
public record PerformanceSeatsResponse(List<SectorAvailabilityDTO> sectorList, List<Seat> seatList, int myBookedCount) {
}
