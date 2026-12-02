import type { SectorAvailability } from '../../api/seats.ts'

export type WishSector = {
  sector: SectorAvailability
  priority: number | null
}

type WishSeatPanelProps = {
  // 이 공연의 내 위시 구역, 우선순위 순. 남은 좌석 수는 좌석 폴링으로 갱신된 값
  wishSectors: WishSector[]
}

// M33 내 위시 구역 목록. 좌석 맵에서는 같은 구역 좌석에 테두리가 그려진다
function WishSeatPanel({ wishSectors }: WishSeatPanelProps) {
  // 위시가 없는 사람에게는 빈 상자를 보여 줄 이유가 없다
  if (wishSectors.length === 0) return null
  return (
    <aside aria-label="내 위시 구역" className="card">
      <h2>내 위시 구역</h2>
      <ol>
        {wishSectors.map(({ sector, priority }) => (
          <li key={sector.sectorId}>
            {priority !== null && `${priority}순위 · `}
            {sector.sectorName} 남은 {sector.availableSeats}석
          </li>
        ))}
      </ol>
    </aside>
  )
}

export default WishSeatPanel
