import { useEffect, useState, type FormEvent } from 'react'
import { toApiError } from '../../api/client.ts'
import { addWishlist, fetchWishlistSectors, type WishlistSectorOption } from '../../api/wishlistApi.ts'

type WishlistFormProps = {
  performanceId: number
  onRegistered: () => void
}

// 구역을 고르지 않으면 공연 단위 위시다
const WHOLE_PERFORMANCE = ''

function WishlistForm({ performanceId, onRegistered }: WishlistFormProps) {
  // null = 구역 목록을 불러오는 중
  const [sectors, setSectors] = useState<WishlistSectorOption[] | null>(null)
  const [sectorId, setSectorId] = useState(WHOLE_PERFORMANCE)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // state는 응답이 온 뒤에만 바꾼다 (effect 안에서 바로 setState하면 lint set-state-in-effect 경고)
  useEffect(() => {
    // 공연이 바뀌거나 화면을 떠나면 늦게 온 응답은 버린다
    let ignore = false
    fetchWishlistSectors(performanceId).then(
      (list) => {
        if (!ignore) setSectors(list)
      },
      (caught: unknown) => {
        if (ignore) return
        // 구역 목록을 못 받아도 공연 단위 등록은 할 수 있게 빈 목록으로 둔다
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
    setSubmitting(true)
    setError('')
    try {
      // 우선순위는 비워 보낸다. 순서는 마이페이지 위시리스트에서 바꾼다
      await addWishlist(performanceId, sectorId === WHOLE_PERFORMANCE ? null : Number(sectorId), null)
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
      <label>
        위시 대상
        <select value={sectorId} onChange={(event) => setSectorId(event.target.value)}>
          <option value={WHOLE_PERFORMANCE}>공연 전체</option>
          {sectors.map((sector) => (
            <option key={sector.sectorId} value={sector.sectorId}>
              {sector.sectorName} ({sector.gradeName})
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={submitting}>
        {submitting ? '등록 중...' : '위시 등록'}
      </button>
    </form>
  )
}

export default WishlistForm
