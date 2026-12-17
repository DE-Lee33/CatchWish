import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { toApiError } from '../../api/client.ts'
import { fetchWishlist, type WishlistItem } from '../../api/wishlistApi.ts'
import WishlistSortableList from './WishlistSortableList.tsx'

function WishlistList() {
  const navigate = useNavigate()
  const [items, setItems] = useState<WishlistItem[] | null>(null)
  const [error, setError] = useState('')
  // 값이 바뀌면 아래 useEffect가 다시 돌아 목록을 다시 부른다 (삭제·순서 변경 후 새로고침용)
  const [reloadCount, setReloadCount] = useState(0)

  // state는 응답이 온 뒤에만 바꾼다. effect 안에서 setState하는 함수를 바로 부르면 lint(set-state-in-effect) 경고
  useEffect(() => {
    // 화면을 떠났거나 다시 부르는 중이면 늦게 온 응답은 버린다
    let ignore = false
    fetchWishlist().then(
      (list) => {
        if (ignore) return
        setItems(list)
        setError('')
      },
      (caught: unknown) => {
        if (ignore) return
        const apiError = toApiError(caught)
        if (apiError.code === 'AUTH_REQUIRED') {
          navigate('/login?redirect=/mypage/wishlist')
          return
        }
        setError(apiError.message)
      },
    )
    return () => {
      ignore = true
    }
  }, [navigate, reloadCount])

  if (items === null && !error) return <p>불러오는 중...</p>

  return (
    <div>
      {error && <p role="alert">{error}</p>}
      {items !== null && items.length === 0 && <p>등록된 위시리스트가 없습니다.</p>}
      {items !== null && items.length > 0 && (
        <WishlistSortableList items={items} onChanged={() => setReloadCount((count) => count + 1)} onError={setError} />
      )}
    </div>
  )
}

export default WishlistList
