package model.dto;

/** 템플릿 목록 한 줄: 공연장 정보 + 선택 가능한 템플릿 배치도 */
public class VenueTemplateSummaryDTO {
    private long venueId;
    private String venueName;
    private String venueAddress;
    private int venueCapacity;
    private long seatLayoutId;
    private String seatLayoutName;

    public VenueTemplateSummaryDTO() {
    }

    public long getVenueId() { return venueId; }
    public void setVenueId(long venueId) { this.venueId = venueId; }
    public String getVenueName() { return venueName; }
    public void setVenueName(String venueName) { this.venueName = venueName; }
    public String getVenueAddress() { return venueAddress; }
    public void setVenueAddress(String venueAddress) { this.venueAddress = venueAddress; }
    public int getVenueCapacity() { return venueCapacity; }
    public void setVenueCapacity(int venueCapacity) { this.venueCapacity = venueCapacity; }
    public long getSeatLayoutId() { return seatLayoutId; }
    public void setSeatLayoutId(long seatLayoutId) { this.seatLayoutId = seatLayoutId; }
    public String getSeatLayoutName() { return seatLayoutName; }
    public void setSeatLayoutName(String seatLayoutName) { this.seatLayoutName = seatLayoutName; }

    @Override
    public String toString() {
        return "VenueTemplateSummaryDTO [venueId=" + venueId + ", venueName=" + venueName
                + ", venueAddress=" + venueAddress + ", venueCapacity=" + venueCapacity
                + ", seatLayoutId=" + seatLayoutId + ", seatLayoutName=" + seatLayoutName + "]";
    }
}