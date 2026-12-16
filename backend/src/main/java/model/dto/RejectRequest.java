package model.dto;

/** M30-3 공연 반려 요청 본문 */
public class RejectRequest {
    private String rejectReason;

    public RejectRequest() {
    }

    public String getRejectReason() {
        return rejectReason;
    }

    public void setRejectReason(String rejectReason) {
        this.rejectReason = rejectReason;
    }
}
