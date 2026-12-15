import { useEffect, useRef } from 'react'
import { CanvasSeatRenderer } from './CanvasSeatRenderer.ts'
import type { SeatMapLayout, SeatStatusMap } from './seatMapTypes.ts'

type SeatCanvasProps = {
  layout: SeatMapLayout
  statuses: SeatStatusMap
  selectedSeatIds: ReadonlySet<number>
  // M33 위시 구역. 없으면 빈 Set
  wishSectorIds: ReadonlySet<number>
  // 멀리서 구역 도형으로 바꿔 그릴지 (측정용으로 끌 수 있음)
  lod: boolean
  // 화면 밖 좌석을 건너뛸지 (측정용으로 끌 수 있음)
  culling: boolean
  onSeatClick: (seatId: number) => void
}

// Canvas 좌석 맵. 렌더러는 한 번만 만들고, React는 데이터·선택·크기 변화만 전달한다
// 배치와 상태를 따로 넘겨 폴링으로 상태만 바뀌면 위치 계산·카메라 맞춤을 다시 하지 않는다
function SeatCanvas({ layout, statuses, selectedSeatIds, wishSectorIds, lod, culling, onSeatClick }: SeatCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<CanvasSeatRenderer | null>(null)
  // 렌더러는 처음 한 번만 만들므로, 클릭 콜백은 ref로 항상 최신 함수를 부르게 한다
  const onSeatClickRef = useRef(onSeatClick)

  useEffect(() => {
    onSeatClickRef.current = onSeatClick
  }, [onSeatClick])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new CanvasSeatRenderer(canvas, (seatId) => onSeatClickRef.current(seatId))
    rendererRef.current = renderer
    const observer = new ResizeObserver(([entry]) => renderer.resize(entry.contentRect.width, entry.contentRect.height))
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      renderer.destroy()
      rendererRef.current = null
    }
  }, [])

  useEffect(() => {
    rendererRef.current?.setLayout(layout)
  }, [layout])

  useEffect(() => {
    rendererRef.current?.setStatuses(statuses)
  }, [statuses])

  useEffect(() => {
    rendererRef.current?.setWishSectors(wishSectorIds)
  }, [wishSectorIds])

  useEffect(() => {
    rendererRef.current?.setSelection(selectedSeatIds)
  }, [selectedSeatIds])

  useEffect(() => {
    rendererRef.current?.setLodEnabled(lod)
  }, [lod])

  useEffect(() => {
    rendererRef.current?.setCullingEnabled(culling)
  }, [culling])

  return (
    <div className="seat-canvas-frame">
      <canvas ref={canvasRef} className="seat-canvas" />
      <button type="button" className="seat-canvas-fit" onClick={() => rendererRef.current?.fitToView()}>
        화면에 맞춤
      </button>
    </div>
  )
}

export default SeatCanvas
