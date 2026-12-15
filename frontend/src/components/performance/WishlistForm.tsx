import { useState, type FormEvent } from 'react'
import { toApiError } from '../../api/client.ts'
import { addWishlist } from '../../api/wishlistApi.ts'
import WishlistSectorSelect, { WHOLE_PERFORMANCE } from '../wishlist/WishlistSectorSelect.tsx'
import { useWishlistSectors } from '../wishlist/useWishlistSectors.ts'

type WishlistFormProps = {
  performanceId: number
  onRegistered: () => void
}

function WishlistForm({ performanceId, onRegistered }: WishlistFormProps) {
  const { sectors, loadError } = useWishlistSectors(performanceId)
  const [sectorId, setSectorId] = useState(WHOLE_PERFORMANCE)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      // 우선순위는 비워 보낸다. 순서는 마이페이지 위시리스트에서 바꾼다
      await addWishlist(
        performanceId,
        sectorId === WHOLE_PERFORMANCE ? null : Number(sectorId),
        null,
      )
      onRegistered()
    } catch (caught) {
      setError(toApiError(caught).message)
    } finally {
      setSubmitting(false)
    }
  }

  if (sectors === null) return <p>구역 정보를 불러오는 중...</p>

  return (
    <form onSubmit={handleSubmit}>
      <WishlistSectorSelect
        sectors={sectors}
        value={sectorId}
        onChange={setSectorId}
      />

      {(error || loadError) && <p role="alert">{error || loadError}</p>}

      <button type="submit" disabled={submitting}>
        {submitting ? '등록 중...' : '위시 등록'}
      </button>
    </form>
  )
}

export default WishlistForm
