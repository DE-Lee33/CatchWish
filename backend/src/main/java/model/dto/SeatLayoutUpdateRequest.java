package model.dto;

import java.util.List;

import model.dto.PerformanceRegisterRequest.SectorInput;

/** M21 좌석 구조 수정 요청: 구역 목록만 받는다. 각 구역의 gradeId는 이 공연의 기존 등급이어야 한다 */
public class SeatLayoutUpdateRequest {
    private List<SectorInput> sectors;

    public SeatLayoutUpdateRequest() { }

    public List<SectorInput> getSectors() {
        return sectors;
    }

    public void setSectors(List<SectorInput> sectors) {
        this.sectors = sectors;
    }
}