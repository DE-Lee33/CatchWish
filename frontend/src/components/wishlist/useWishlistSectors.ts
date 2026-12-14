import { useEffect, useState } from 'react'
import { toApiError } from '../../api/client.ts'
import {
  fetchWishlistSectors,
  type WishlistSectorOption,
} from '../../api/wishlistApi.ts'

// 위시 등록·수정 폼이 같이 쓰는 구역 목록 조회.
// sectors === null 이면 불러오는 중이다.
export function useWishlistSectors(performanceId: number) {
  const [sectors, setSectors] = useState<WishlistSectorOption[] | null>(null)
  const [loadError, setLoadError] = useState('')

  // state는 응답이 온 뒤에만 바꾼다.
  useEffect(() => {
    // 공연이 바뀌거나 폼을 닫으면 늦게 온 응답은 버린다.
    let ignore = false

    fetchWishlistSectors(performanceId).then(
      (list) => {
        if (!ignore) setSectors(list)
      },
      (caught: unknown) => {
        if (ignore) return
        // 구역 목록을 못 받아도 [공연 전체]로는 고를 수 있게 빈 목록으로 둔다.
        setSectors([])
        setLoadError(toApiError(caught).message)
      },
    )

    return () => {
      ignore = true
    }
  }, [performanceId])

  return { sectors, loadError }
}
