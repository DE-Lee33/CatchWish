import { useMemo, useState } from 'react'
import SeatCanvas from '../components/seatmap/SeatCanvas.tsx'
import { generateSeatStatus, generateStadiumLayout } from '../components/seatmap/stadiumGenerator.ts'

// 66,704 = 서울월드컵경기장 총 관람석. 같은 경기장 모양으로 규모만 바꿔 비교한다
const SEAT_COUNTS = [10_000, 66_704, 100_000]
const BOOKED_RATIO = 0.3
const STATUS_SEED = 42

// 개발용 좌석 맵 측정 페이지 (/lab/seat-map, 메뉴 링크 없음). 생성한 경기장 데이터를 Canvas 렌더러로 그린다
function SeatMapLabPage() {
  const [seatCount, setSeatCount] = useState(66_704)
  const [selectedSeatIds, setSelectedSeatIds] = useState<ReadonlySet<number>>(new Set())
  const [lod, setLod] = useState(true)
  const layout = useMemo(() => generateStadiumLayout(seatCount), [seatCount])
  const statuses = useMemo(() => generateSeatStatus(layout, BOOKED_RATIO, STATUS_SEED), [layout])

  function changeSeatCount(count: number) {
    setSeatCount(count)
    setSelectedSeatIds(new Set())
  }

  // 예매 가능한 좌석만 선택·해제한다. 예매된 좌석 클릭은 무시
  function toggleSeat(seatId: number) {
    if (statuses.get(seatId) !== 'A') return
    setSelectedSeatIds((previous) => {
      const next = new Set(previous)
      if (next.has(seatId)) next.delete(seatId)
      else next.add(seatId)
      return next
    })
  }

  return (
    <section className="seat-lab">
      <h1>좌석 맵 측정 (개발용)</h1>
      <p>휠: 확대·축소 · 드래그: 이동 · 클릭: 선택 (멀리서는 구역, 확대하면 좌석) — 선택 {selectedSeatIds.size}석</p>
      <div className="tab-track">
        {SEAT_COUNTS.map((count) => (
          <button key={count} type="button" aria-pressed={count === seatCount} disabled={count === seatCount} onClick={() => changeSeatCount(count)}>
            {count.toLocaleString()}석
          </button>
        ))}
      </div>
      <label>
        <input type="checkbox" checked={lod} onChange={(event) => setLod(event.target.checked)} /> LOD (끄면 항상 좌석 전체를 그림)
      </label>
      <SeatCanvas layout={layout} statuses={statuses} selectedSeatIds={selectedSeatIds} lod={lod} onSeatClick={toggleSeat} />
    </section>
  )
}

export default SeatMapLabPage
