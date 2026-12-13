import { useEffect, useState, type FormEvent } from 'react'
import { toApiError } from '../../api/client.ts'
import {
  fetchWishlistSectors,
  updateWishlist,
  type WishlistItem,
  type WishlistSectorOption,
} from '../../api/wishlistApi.ts'

type WishlistEditFormProps = {
  item: WishlistItem
  // 저장에 성공하면 부모가 목록을 다시 불러오고 폼을 닫는다
  onSaved: () => void
  onCancel: () => void
}

// 구역을 고르지 않으면 공연 단위 위시다 (WishlistForm과 같은 값)
const WHOLE_PERFORMANCE = ''

// M34 위시 수정 폼: 마이페이지 위시리스트에서 [수정]을 누르면 열린다. 공연은 바꿀 수 없고 구역만 바꾼다
function WishlistEditForm({ item, onSaved, onCancel }: WishlistEditFormProps) {
  const { wishlistId, performanceId, sectorId: currentSectorId } = item.wishlist
  // null = 구역 목록을 불러오는 중
  const [sectors, setSectors] = useState<WishlistSectorOption[] | null>(null)
  const [sectorId, setSectorId] = useState(currentSectorId === null ? WHOLE_PERFORMANCE : String(currentSectorId))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // state는 응답이 온 뒤에만 바꾼다 (effect 안에서 바로 setState하면 lint set-state-in-effect 경고)
  useEffect(() => {
    // 폼을 닫거나 공연이 바뀌면 늦게 온 응답은 버린다
    let ignore = false
    fetchWishlistSectors(performanceId).then(
      (list) => {
        if (!ignore) setSectors(list)
      },
      (caught: unknown) => {
        if (ignore) return
        // 구역 목록을 못 받아도 [공연 전체]로는 바꿀 수 있게 빈 목록으로 둔다
        setSectors([])
        setError(toApiError(caught).message)
      },
    )
    return () => {
      ignore = true
    }
  }, [performanceId])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      await updateWishlist(wishlistId, sectorId === WHOLE_PERFORMANCE ? null : Number(sectorId))
      onSaved()
    } catch (caught) {
      // 같은 구역 위시가 이미 있거나(409) 없는 구역(404)이면 서버 message를 그대로 보여 준다
      setError(toApiError(caught).message)
      setSubmitting(false)
    }
  }

  if (sectors === null) return <p>구역 정보를 불러오는 중...</p>

  return (
    <form onSubmit={handleSubmit} aria-label="위시 수정">
      <label>
        위시 대상
        <select value={sectorId} onChange={(event) => setSectorId(event.target.value)} disabled={submitting}>
          <option value={WHOLE_PERFORMANCE}>공연 전체</option>
          {sectors.map((sector) => (
            <option key={sector.sectorId} value={sector.sectorId}>
              {sector.sectorName} ({sector.gradeName})
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <p className="actions">
        <button type="submit" className="button-primary" disabled={submitting}>
          {submitting ? '저장 중...' : '저장'}
        </button>
        <button type="button" onClick={onCancel} disabled={submitting}>
          취소
        </button>
      </p>
    </form>
  )
}

export default WishlistEditForm
