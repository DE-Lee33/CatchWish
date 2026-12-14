import type { SeatMapLayout, SeatStatusMap } from './seatMapTypes.ts'
import { computeSeatPositions } from './seatPosition.ts'

// 좌석 사각형 한 변(좌석 간격 1 기준). 호 구역에서 비스듬히 이웃한 좌석(대각 거리 √0.5 ≈ 0.707)과도 안 겹치게 0.7
const SEAT_SIZE = 0.7
// 화면에 맞출 때 좌석 전체가 차지하는 비율
const FIT_MARGIN = 0.95

// Canvas 2D 좌석 맵 렌더러. React 밖에서 카메라와 그리기를 맡고, 바뀐 게 있을 때만 다음 프레임에 한 번 그린다
export class CanvasSeatRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D
  private readonly colors: { available: string; unavailable: string }
  private layout: SeatMapLayout = { sectors: [], seats: [] }
  private statuses: SeatStatusMap = new Map()
  private positions: Float32Array = new Float32Array(0)
  // 캔버스가 화면에서 차지하는 크기(CSS px)
  private width = 0
  private height = 0
  // 카메라: 화면 좌표 = 월드 좌표 × scale + offset
  private scale = 1
  private offsetX = 0
  private offsetY = 0
  private needsFit = false
  private frameId = 0

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('이 브라우저에서는 Canvas 2D를 쓸 수 없습니다')
    this.canvas = canvas
    this.context = context
    // 좌석 색은 기존 좌석 화면과 같은 CSS 변수에서 읽는다
    const style = getComputedStyle(canvas)
    this.colors = {
      available: style.getPropertyValue('--seat-available').trim(),
      unavailable: style.getPropertyValue('--seat-unavailable').trim(),
    }
  }

  // 배치·상태를 바꾸고, 다음 그리기 때 좌석 전체가 화면에 들어오게 맞춘다
  setData(layout: SeatMapLayout, statuses: SeatStatusMap) {
    this.layout = layout
    this.statuses = statuses
    this.positions = computeSeatPositions(layout)
    this.needsFit = true
    this.requestDraw()
  }

  // 캔버스 영역 크기가 바뀌면 부른다. 실제 픽셀 수는 devicePixelRatio를 곱해 레티나 화면에서도 선명하게 한다
  resize(width: number, height: number) {
    this.width = width
    this.height = height
    this.canvas.width = Math.round(width * devicePixelRatio)
    this.canvas.height = Math.round(height * devicePixelRatio)
    this.requestDraw()
  }

  // 예약된 그리기를 취소한다. 컴포넌트가 사라질 때 부른다
  destroy() {
    cancelAnimationFrame(this.frameId)
  }

  // 같은 프레임 안에 여러 번 불려도 그리기는 다음 프레임에 한 번만 한다
  private requestDraw() {
    if (this.frameId) return
    this.frameId = requestAnimationFrame(() => {
      this.frameId = 0
      this.draw()
    })
  }

  // 좌석 전체를 감싸는 상자가 화면 가운데에 꽉 차게 카메라를 맞춘다
  private fit() {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < this.positions.length; i += 2) {
      minX = Math.min(minX, this.positions[i])
      maxX = Math.max(maxX, this.positions[i])
      minY = Math.min(minY, this.positions[i + 1])
      maxY = Math.max(maxY, this.positions[i + 1])
    }
    if (minX === Infinity) return
    this.scale = Math.min(this.width / (maxX - minX + 1), this.height / (maxY - minY + 1)) * FIT_MARGIN
    this.offsetX = this.width / 2 - ((minX + maxX) / 2) * this.scale
    this.offsetY = this.height / 2 - ((minY + maxY) / 2) * this.scale
  }

  // 좌석 전체를 그린다. 최적화 없이 매번 전부 그리는 기준 판 (컬링·LOD는 P7)
  private draw() {
    if (this.width === 0 || this.height === 0) return
    if (this.needsFit) {
      this.fit()
      this.needsFit = false
    }
    const context = this.context
    const ratio = devicePixelRatio
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    context.setTransform(ratio * this.scale, 0, 0, ratio * this.scale, ratio * this.offsetX, ratio * this.offsetY)

    // 색마다 Path2D 하나에 모아 fill을 색 수만큼만 부른다. 좌석마다 fillStyle을 바꾸며 그리면 호출 수가 좌석 수만큼 늘어난다
    const available = new Path2D()
    const unavailable = new Path2D()
    const half = SEAT_SIZE / 2
    this.layout.seats.forEach((seat, index) => {
      const path = this.statuses.get(seat.seatId) === 'A' ? available : unavailable
      path.rect(this.positions[index * 2] - half, this.positions[index * 2 + 1] - half, SEAT_SIZE, SEAT_SIZE)
    })
    context.fillStyle = this.colors.unavailable
    context.fill(unavailable)
    context.fillStyle = this.colors.available
    context.fill(available)
  }
}
