import { useEffect, useRef } from 'react'
import { CanvasSeatRenderer } from './CanvasSeatRenderer.ts'
import type { SeatMapLayout, SeatStatusMap } from './seatMapTypes.ts'

type SeatCanvasProps = {
  layout: SeatMapLayout
  statuses: SeatStatusMap
}

// Canvas 좌석 맵. 렌더러는 한 번만 만들고, React는 데이터와 크기 변화만 전달한다
function SeatCanvas({ layout, statuses }: SeatCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<CanvasSeatRenderer | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new CanvasSeatRenderer(canvas)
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
    rendererRef.current?.setData(layout, statuses)
  }, [layout, statuses])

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
