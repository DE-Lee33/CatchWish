package model.dto;

import java.util.List;

import model.domain.Performance;
import model.domain.SeatGrade;

// GET /api/performances/{id} 응답. performance는 목록과 같은 모양이라 화면이 같은 타입을 쓴다
public record PerformanceDetailResponse(Performance performance, List<SeatGrade> gradeList) {
}
