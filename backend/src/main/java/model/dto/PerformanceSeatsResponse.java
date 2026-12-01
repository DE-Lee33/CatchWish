package model.dto;

import java.util.List;

import model.domain.Seat;

// GET /api/performances/{id}/seats 응답. 화면이 공연장 전체를 한 번에 그리도록 좌석을 전부 내려준다
public record PerformanceSeatsResponse(List<SectorAvailabilityDTO> sectorList, List<Seat> seatList) {
}
