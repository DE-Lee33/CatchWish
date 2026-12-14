package model.dto;

public class SectorAvailabilityDTO {
    private long sectorId;
    private String sectorName;
    // 좌석 화면이 공연 상세의 등급 목록(gradeList)에서 등급명·가격을 찾는 열쇠 (선택 좌석 패널 M22)
    private long gradeId;
    private int totalSeats;
    private int availableSeats;

    public SectorAvailabilityDTO() {
    }

    public SectorAvailabilityDTO(long sectorId, String sectorName,
                              int totalSeats, int availableSeats) {
        this.sectorId = sectorId;
        this.sectorName = sectorName;
        this.totalSeats = totalSeats;
        this.availableSeats = availableSeats;
    }

    public long getSectorId() {
        return sectorId;
    }

    public void setSectorId(long sectorId) {
        this.sectorId = sectorId;
    }

    public String getSectorName() {
        return sectorName;
    }

    public void setSectorName(String sectorName) {
        this.sectorName = sectorName;
    }

    public long getGradeId() {
        return gradeId;
    }

    public void setGradeId(long gradeId) {
        this.gradeId = gradeId;
    }

    public int getTotalSeats() {
        return totalSeats;
    }

    public void setTotalSeats(int totalSeats) {
        this.totalSeats = totalSeats;
    }

    public int getAvailableSeats() {
        return availableSeats;
    }

    public void setAvailableSeats(int availableSeats) {
        this.availableSeats = availableSeats;
    }
}
