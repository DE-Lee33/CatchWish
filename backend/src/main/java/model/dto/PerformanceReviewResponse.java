package model.dto;

import model.domain.Performance;
import model.domain.VenueRentalProof;

/**
 * M30-1 심사 상세 응답: 공연 정보 + 대관 증빙.
 * 증빙은 등록할 때 반드시 함께 저장되지만, 없는 공연이 있어도 화면이 깨지지 않게 null을 허용한다.
 */
public class PerformanceReviewResponse {
    private Performance performance;
    private RentalProofSummary rentalProof;

    public PerformanceReviewResponse() {
    }

    public PerformanceReviewResponse(Performance performance, VenueRentalProof rentalProof) {
        this.performance = performance;
        this.rentalProof = rentalProof == null ? null : new RentalProofSummary(rentalProof);
    }

    public Performance getPerformance() {
        return performance;
    }

    public void setPerformance(Performance performance) {
        this.performance = performance;
    }

    public RentalProofSummary getRentalProof() {
        return rentalProof;
    }

    public void setRentalProof(RentalProofSummary rentalProof) {
        this.rentalProof = rentalProof;
    }
}
