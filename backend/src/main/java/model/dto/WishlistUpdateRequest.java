package model.dto;

// PUT /api/wishlist/{id} 요청 본문. 바꿀 구역. null이거나 생략하면 공연 전체로 바꾼다 (공연은 바꿀 수 없다)
public record WishlistUpdateRequest(Long sectorId) {
}
