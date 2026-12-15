import type { WishlistSectorOption } from '../../api/wishlistApi.ts'

// 구역을 고르지 않으면 공연 단위 위시다
export const WHOLE_PERFORMANCE = ''

type WishlistSectorSelectProps = {
  sectors: WishlistSectorOption[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

// 위시 등록(WishlistForm)·수정(WishlistEditForm)이 같이 쓰는 위시 대상 드롭다운
function WishlistSectorSelect({
  sectors,
  value,
  onChange,
  disabled,
}: WishlistSectorSelectProps) {
  return (
    <label>
      위시 대상
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        <option value={WHOLE_PERFORMANCE}>공연 전체</option>
        {sectors.map((sector) => (
          <option key={sector.sectorId} value={sector.sectorId}>
            {sector.sectorName} ({sector.gradeName})
          </option>
        ))}
      </select>
    </label>
  )
}

export default WishlistSectorSelect
