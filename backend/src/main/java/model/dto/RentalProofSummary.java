package model.dto;

import java.util.Date;

import model.domain.VenueRentalProof;

/** 심사 상세 응답용 대관 증빙 정보. 서버 저장 경로(filePath)는 담지 않는다. */
public class RentalProofSummary {
    private final String originalFileName;
    private final Date rentalStartAt;
    private final Date rentalEndAt;
    private final Date submittedAt;

    public RentalProofSummary(VenueRentalProof proof) {
        this.originalFileName = proof.getOriginalFileName();
        this.rentalStartAt = proof.getRentalStartAt();
        this.rentalEndAt = proof.getRentalEndAt();
        this.submittedAt = proof.getSubmittedAt();
    }

    public String getOriginalFileName() {
        return originalFileName;
    }

    public Date getRentalStartAt() {
        return rentalStartAt;
    }

    public Date getRentalEndAt() {
        return rentalEndAt;
    }

    public Date getSubmittedAt() {
        return submittedAt;
    }
}