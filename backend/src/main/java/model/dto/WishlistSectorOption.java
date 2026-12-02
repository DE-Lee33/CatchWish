package model.dto;

// GET /api/wishlist/sectors 응답 항목. 위시 등록 폼의 구역 드롭다운용 (좌석 조회 API는 대기열 입장 권한이 필요해서 따로 둔다)
public record WishlistSectorOption(Long sectorId, String sectorName, String gradeName) {
}
