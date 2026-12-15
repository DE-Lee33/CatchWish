import { useMemo, useRef, useState } from 'react'
import SeatCanvas from '../components/seatmap/SeatCanvas.tsx'
import { measureSeatMap, type FrameStats, type TimeSummary } from '../components/seatmap/seatMapMeasure.ts'
import { generateSeatStatus, generateStadiumLayout } from '../components/seatmap/stadiumGenerator.ts'

// 66,704 = 서울월드컵경기장 총 관람석. 같은 경기장 모양으로 규모만 바꿔 비교한다
const SEAT_COUNTS = [10_000, 66_704, 100_000]
const BOOKED_RATIO = 0.3
const STATUS_SEED = 42

// 측정 결과 표 한 줄. 어떤 조건에서 쟀는지와 결과
type MeasureResult = FrameStats & { seatCount: number; lod: boolean }

// 측정 결과 ms를 소수 첫째 자리까지
function formatMs(value: number): string {
  return value.toFixed(1)
}

// 평균·p95·최악을 한 칸에
function formatSummary(summary: TimeSummary): string {
  return [summary.average, summary.p95, summary.worst].map(formatMs).join(' · ')
}

// 개발용 좌석 맵 측정 페이지 (/lab/seat-map, 메뉴 링크 없음). 생성한 경기장 데이터를 Canvas 렌더러로 그린다
function SeatMapLabPage() {
  const [seatCount, setSeatCount] = useState(66_704)
  const [selectedSeatIds, setSelectedSeatIds] = useState<ReadonlySet<number>>(new Set())
  const [lod, setLod] = useState(true)
  // 바꾸면 SeatCanvas를 새로 만든다. 첫 렌더 시간을 잴 때 쓴다
  const [renderKey, setRenderKey] = useState(0)
  const [measuring, setMeasuring] = useState(false)
  const [results, setResults] = useState<MeasureResult[]>([])
  const mapRef = useRef<HTMLDivElement>(null)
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

  // 좌석 맵을 새로 만들어 첫 렌더 시간을 재고, 이어서 자동 줌·패닝 중 프레임 시간을 잰다
  async function measure() {
    setMeasuring(true)
    try {
      const stats = await measureSeatMap(
        () => setRenderKey((key) => key + 1),
        () => mapRef.current?.querySelector('canvas') ?? null,
      )
      setResults((previous) => [...previous, { ...stats, seatCount, lod }])
    } finally {
      setMeasuring(false)
    }
  }

  return (
    <section className="seat-lab">
      <h1>좌석 맵 측정 (개발용)</h1>
      <p>휠: 확대·축소 · 드래그: 이동 · 클릭: 구역이면 그 구역 확대, 좌석이면 선택 — 선택 {selectedSeatIds.size}석</p>
      <div className="tab-track">
        {SEAT_COUNTS.map((count) => (
          <button key={count} type="button" aria-pressed={count === seatCount} disabled={measuring || count === seatCount} onClick={() => changeSeatCount(count)}>
            {count.toLocaleString()}석
          </button>
        ))}
      </div>
      <label>
        <input type="checkbox" checked={lod} disabled={measuring} onChange={(event) => setLod(event.target.checked)} /> LOD (끄면 항상 좌석 전체를 그림)
      </label>{' '}
      <button type="button" disabled={measuring} onClick={measure}>
        {measuring ? '측정 중… (화면을 건드리지 마세요)' : '측정'}
      </button>
      {results.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>좌석</th>
              <th>LOD</th>
              <th>첫 렌더(ms)</th>
              <th>프레임 수</th>
              <th>프레임 간격 평균·p95·최악(ms)</th>
              <th>메인 스레드 평균·p95·최악(ms)</th>
            </tr>
          </thead>
          <tbody>
            {results.map((result, index) => (
              <tr key={index}>
                <td>{result.seatCount.toLocaleString()}</td>
                <td>{result.lod ? '켬' : '끔'}</td>
                <td>{formatMs(result.firstRender)}</td>
                <td>{result.frameCount}</td>
                <td>{formatSummary(result.interval)}</td>
                <td>{formatSummary(result.work)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div ref={mapRef}>
        <SeatCanvas key={renderKey} layout={layout} statuses={statuses} selectedSeatIds={selectedSeatIds} lod={lod} onSeatClick={toggleSeat} />
      </div>
    </section>
  )
}

export default SeatMapLabPage
