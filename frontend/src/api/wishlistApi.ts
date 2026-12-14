import client from './client.ts'

// 서버 WishlistResponseDTO와 같은 모양 (wishlist 안에 위시 본체가 중첩)
export type WishlistItem = {
  wishlist: {
    wishlistId: number
    memberId: number
    performanceId: number
    sectorId: number | null
    priority: number | null
    createdAt: number | string
  }
  performanceTitle: string
  performanceDate: number | string | null
  sectorName: string | null
}

export async function fetchWishlist(): Promise<WishlistItem[]> {
  const response = await client.get<WishlistItem[]>('/wishlist')
  return response.data
}

// 서버 WishlistSectorOption. 위시 등록 폼의 구역 드롭다운용
export type WishlistSectorOption = {
  sectorId: number
  sectorName: string
  gradeName: string
}

// 로그인 필요. 승인된 공연의 구역만 오고, 없거나 미승인 공연이면 빈 배열
export async function fetchWishlistSectors(performanceId: number): Promise<WishlistSectorOption[]> {
  const response = await client.get<WishlistSectorOption[]>('/wishlist/sectors', { params: { performanceId } })
  return response.data
}

export async function addWishlist(
  performanceId: number,
  sectorId: number | null,
  priority: number | null,
): Promise<WishlistItem> {
  const response = await client.post<WishlistItem>('/wishlist', { performanceId, sectorId, priority })
  return response.data
}

export async function deleteWishlist(wishlistId: number): Promise<void> {
  await client.delete(`/wishlist/${wishlistId}`)
}

// 위시 공연의 구역을 바꾼다 (null = 공연 전체, 공연은 바꿀 수 없다). 바뀐 내 위시 목록 전체를 돌려준다.
// 없는 항목·남의 항목·없는 구역 404 NOT_FOUND, 같은 공연·구역 위시가 이미 있으면 409 CONFLICT (docs/API.md)
export async function updateWishlist(wishlistId: number, sectorId: number | null): Promise<WishlistItem[]> {
  const response = await client.put<WishlistItem[]>(`/wishlist/${wishlistId}`, { sectorId })
  return response.data
}

export async function updateWishlistPriority(wishlistId: number, priority: number): Promise<WishlistItem[]> {
  const response = await client.put<WishlistItem[]>(`/wishlist/${wishlistId}/priority`, { priority })
  return response.data
}

// 화면에 보이는 순서대로 위시리스트 ID 전체를 보내면 서버가 한 번에 1, 2, 3... 으로 다시 매긴다
export async function reorderWishlist(wishlistIds: number[]): Promise<WishlistItem[]> {
  const response = await client.put<WishlistItem[]>('/wishlist/order', { wishlistIds })
  return response.data
}
