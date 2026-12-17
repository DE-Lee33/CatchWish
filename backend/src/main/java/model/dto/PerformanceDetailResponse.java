package model.dto;

import java.util.List;

import model.domain.Performance;
import model.domain.SeatGrade;

// GET /api/performances/{id} 응답.
public record PerformanceDetailResponse(Performance performance, List<SeatGrade> gradeList, RentalPeriod rental) {
    
    // 기존에 공연 정보와 등급만 넘기는 호출도 그대로 동작한다.
    public PerformanceDetailResponse(Performance performance, List<SeatGrade> gradeList) {
        this(performance, gradeList, null);
    }

    // 대관 시작·종료 시각을 epoch 밀리초로 전달한다.
    public record RentalPeriod(long rentalStartAt, long rentalEndAt) {}
}
