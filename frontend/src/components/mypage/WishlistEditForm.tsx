import { useState, type FormEvent } from 'react'
import { toApiError } from '../../api/client.ts'
import { updateWishlist, type WishlistItem } from '../../api/wishlistApi.ts'
import WishlistSectorSelect, { WHOLE_PERFORMANCE } from '../wishlist/WishlistSectorSelect.tsx'
import { useWishlistSectors } from '../wishlist/useWishlistSectors.ts'

type WishlistEditFormProps = {
  item: WishlistItem
  // 저장에 성공하면 부모가 목록을 다시 불러오고 폼을 닫는다
  onSaved: () => void
  onCancel: () => void
}

// M34 위시 수정 폼: 마이페이지 위시리스트에서 [수정]을 누르면 열린다. 공연은 바꿀 수 없고 구역만 바꾼다
function WishlistEditForm({ item, onSaved, onCancel }: WishlistEditFormProps) {
  const { wishlistId, performanceId, sectorId: currentSectorId } = item.wishlist
  const { sectors, loadError } = useWishlistSectors(performanceId)
  const [sectorId, setSectorId] = useState(
    currentSectorId === null ? WHOLE_PERFORMANCE : String(currentSectorId),
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    setSubmitting(true)
    setError('')

    try {
      await updateWishlist(
        wishlistId,
        sectorId === WHOLE_PERFORMANCE ? null : Number(sectorId),
      )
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
      <WishlistSectorSelect
        sectors={sectors}
        value={sectorId}
        onChange={setSectorId}
        disabled={submitting}
      />

      {(error || loadError) && <p role="alert">{error || loadError}</p>}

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
