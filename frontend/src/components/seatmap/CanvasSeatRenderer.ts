import type { SeatMapLayout, SeatStatusMap, SectorOutline } from './seatMapTypes.ts'
import { computeSeatPositions, computeSectorOutlines, isInsidePolygon } from './seatPosition.ts'

// 좌석 사각형 한 변(좌석 간격 1 기준). 호 구역에서 비스듬히 이웃한 좌석(대각 거리 √0.5 ≈ 0.707)과도 안 겹치게 0.7
const SEAT_SIZE = 0.7
// 화면에 맞출 때 좌석 전체가 차지하는 비율
const FIT_MARGIN = 0.95
// 휠 한 칸(deltaY 100)에 약 16% 확대·축소
const ZOOM_SPEED = 0.0015
// 가장 크게 확대했을 때 좌석 한 칸의 화면 크기(px), 가장 작게는 화면에 맞춘 크기의 절반까지
const MAX_SCALE = 60
const MIN_ZOOM_RATIO = 0.5
// 누른 뒤 이만큼(px) 안 움직이고 떼면 드래그가 아니라 클릭
const CLICK_SLOP = 5
// 클릭 지점에서 이 거리(좌석 칸) 안의 가장 가까운 좌석을 고른다. 좌석 간격이 1 이상이라 한 좌석만 걸린다
const CLICK_RADIUS = 0.5
// LOD 전환: 좌석 한 칸이 화면에서 이 크기(px)보다 작으면 좌석 대신 구역 도형을 그린다 (DECISIONS "구역 표시 방식")
const LOD_SCALE = 6
// 구역 이름 글자 크기(px)와 줄 사이 간격
const LABEL_FONT_SIZE = 11
const LABEL_LINE_GAP = 12
// 이름 자리가 화면 밖으로 이만큼(px) 넘게 나가면 쓰지 않는다
const LABEL_MARGIN = 60
// 남은 좌석이 적은 구역도 보이도록 하는 구역 색 최소 진하기
const MIN_SECTOR_ALPHA = 0.3
// 위시 구역 테두리 굵기(px)
const WISH_LINE_WIDTH = 2

// 공간 격자 칸 (cellX, cellY)를 숫자 키 하나로 만든다. 좌표가 ±32768칸 안이라고 본다
function cellKey(cellX: number, cellY: number): number {
  return (cellX + 32768) * 65536 + (cellY + 32768)
}

// Canvas 2D 좌석 맵 렌더러. React 밖에서 카메라와 그리기를 맡고, 바뀐 게 있을 때만 다음 프레임에 한 번 그린다
export class CanvasSeatRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D
  private readonly colors: { available: string; unavailable: string; selected: string; wish: string; border: string; text: string; surface: string }
  private readonly labelFont: string
  private readonly onSeatClick: (seatId: number) => void
  private layout: SeatMapLayout = { sectors: [], seats: [] }
  private statuses: SeatStatusMap = new Map()
  private positions: Float32Array = new Float32Array(0)
  private selectedSeatIds: ReadonlySet<number> = new Set()
  // M33 내 위시 구역. 이 구역의 예매 가능 좌석(구역 모드면 구역 테두리)에 위시 색 테두리를 겹쳐 그린다
  private wishSectorIds: ReadonlySet<number> = new Set()
  // 구역 테두리와 그 Path2D(월드 좌표, 배치가 바뀔 때 한 번 만듦), 구역별 남은 좌석 수(예매 가능 A)
  private outlines: SectorOutline[] = []
  private sectorPaths: Path2D[] = []
  // 구역 테두리를 감싸는 상자(월드 좌표). 이름 줄 수와 구역 클릭 확대에 쓴다
  private sectorBoxes: { minX: number; maxX: number; minY: number; maxY: number }[] = []
  private sectorCounts = new Map<number, { available: number; total: number }>()
  // 좌석 모드 구역 이름 자리(월드 좌표). 보통 첫 행 앞 통로, 통로가 없어 다른 구역 안이면 그 구역 가운데
  private seatLabelPoints: [number, number][] = []
  // false면 확대 정도와 상관없이 좌석을 전부 그린다 (P6 측정에서 최적화 전 기준선)
  private lodEnabled = true
  // false면 화면 밖 좌석도 그린다 (P8 측정에서 컬링 전 기준선)
  private cullingEnabled = true
  // 공간 격자: 칸 크기 1(좌석 한 칸)마다 그 칸에 중심이 있는 좌석의 인덱스. 클릭한 좌석을 찾을 때 주변 칸만 본다
  private grid = new Map<number, number[]>()
  // 캔버스가 화면에서 차지하는 크기(CSS px)
  private width = 0
  private height = 0
  // 카메라: 화면 좌표 = 월드 좌표 × scale + offset
  private scale = 1
  private offsetX = 0
  private offsetY = 0
  // 화면에 맞췄을 때의 scale. 축소 한계의 기준
  private fitScale = 1
  private needsFit = false
  private frameId = 0
  // 드래그 중인 포인터와 직전 위치. 드래그 중이 아니면 null
  private drag: { pointerId: number; lastX: number; lastY: number; moved: number } | null = null

  constructor(canvas: HTMLCanvasElement, onSeatClick: (seatId: number) => void) {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('이 브라우저에서는 Canvas 2D를 쓸 수 없습니다')
    this.canvas = canvas
    this.context = context
    this.onSeatClick = onSeatClick
    // 좌석 색은 기존 좌석 화면과 같은 CSS 변수에서 읽는다
    const style = getComputedStyle(canvas)
    this.colors = {
      available: style.getPropertyValue('--seat-available').trim(),
      unavailable: style.getPropertyValue('--seat-unavailable').trim(),
      selected: style.getPropertyValue('--seat-selected').trim(),
      wish: style.getPropertyValue('--seat-wish').trim(),
      border: style.getPropertyValue('--seat-border').trim(),
      text: style.getPropertyValue('--color-text').trim(),
      surface: style.getPropertyValue('--color-surface').trim(),
    }
    this.labelFont = `${LABEL_FONT_SIZE}px ${style.fontFamily}`
    // 휠 기본 동작(페이지 스크롤)을 막아야 해서 passive: false
    canvas.addEventListener('wheel', this.handleWheel, { passive: false })
    canvas.addEventListener('pointerdown', this.handlePointerDown)
    canvas.addEventListener('pointermove', this.handlePointerMove)
    canvas.addEventListener('pointerup', this.handlePointerUp)
    canvas.addEventListener('pointercancel', this.handlePointerUp)
  }

  // 배치를 바꾸고, 다음 그리기 때 좌석 전체가 화면에 들어오게 맞춘다. 위치·클릭 격자·구역 테두리를 여기서 한 번만 계산한다
  setLayout(layout: SeatMapLayout) {
    this.layout = layout
    this.positions = computeSeatPositions(layout)
    this.buildGrid()
    this.outlines = computeSectorOutlines(layout)
    this.sectorPaths = this.outlines.map(({ points }) => {
      const path = new Path2D()
      for (let i = 0; i < points.length; i += 2) path.lineTo(points[i], points[i + 1])
      path.closePath()
      return path
    })
    this.sectorBoxes = this.outlines.map(({ points }) => {
      const xs = points.filter((_, index) => index % 2 === 0)
      const ys = points.filter((_, index) => index % 2 === 1)
      return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
    })
    // DB 격자처럼 구역이 통로 없이 붙어 있으면 앞 통로 자리가 앞 구역 좌석 위라 이름이 엉뚱한 구역에 붙어 보인다
    this.seatLabelPoints = this.outlines.map((outline) => {
      const blocked = this.outlines.some((other) => other !== outline && isInsidePolygon(other.points, outline.frontX, outline.frontY))
      return blocked ? [outline.centerX, outline.centerY] : [outline.frontX, outline.frontY]
    })
    this.countSectors()
    this.needsFit = true
    this.requestDraw()
  }

  // 좌석 상태만 바꾼다(폴링). 카메라는 그대로 두고 남은 좌석 수만 다시 센 뒤 다음 프레임에 다시 그린다
  setStatuses(statuses: SeatStatusMap) {
    this.statuses = statuses
    this.countSectors()
    this.requestDraw()
  }

  // 위시 구역을 바꾼다
  setWishSectors(wishSectorIds: ReadonlySet<number>) {
    this.wishSectorIds = wishSectorIds
    this.requestDraw()
  }

  // 선택된 좌석을 바꾼다. 어떤 좌석을 고를 수 있는지는 부르는 쪽이 정한다
  setSelection(selectedSeatIds: ReadonlySet<number>) {
    this.selectedSeatIds = selectedSeatIds
    this.requestDraw()
  }

  // LOD를 켜고 끈다. 측정 페이지의 토글이 부른다
  setLodEnabled(enabled: boolean) {
    this.lodEnabled = enabled
    this.requestDraw()
  }

  // 컬링을 켜고 끈다. 측정 페이지의 토글이 부른다
  setCullingEnabled(enabled: boolean) {
    this.cullingEnabled = enabled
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

  // 좌석 전체가 화면에 들어오게 카메라를 되돌린다. [화면에 맞춤] 버튼이 부른다
  fitToView() {
    this.needsFit = true
    this.requestDraw()
  }

  // 예약된 그리기를 취소하고 이벤트 연결을 끊는다. 컴포넌트가 사라질 때 부른다
  destroy() {
    cancelAnimationFrame(this.frameId)
    this.canvas.removeEventListener('wheel', this.handleWheel)
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown)
    this.canvas.removeEventListener('pointermove', this.handlePointerMove)
    this.canvas.removeEventListener('pointerup', this.handlePointerUp)
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp)
  }

  // 휠: 커서 아래 지점을 기준으로 확대·축소. 줄 단위로 오는 브라우저(Firefox)는 픽셀로 바꾼다
  private readonly handleWheel = (event: WheelEvent) => {
    event.preventDefault()
    const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY
    const rect = this.canvas.getBoundingClientRect()
    this.zoomAt(event.clientX - rect.left, event.clientY - rect.top, Math.exp(-delta * ZOOM_SPEED))
  }

  // 화면 점 (screenX, screenY) 아래에 있던 월드 지점이 확대 후에도 그 자리에 남도록 offset을 다시 계산한다
  private zoomAt(screenX: number, screenY: number, factor: number) {
    const nextScale = Math.min(Math.max(this.scale * factor, this.fitScale * MIN_ZOOM_RATIO), MAX_SCALE)
    const worldX = (screenX - this.offsetX) / this.scale
    const worldY = (screenY - this.offsetY) / this.scale
    this.scale = nextScale
    this.offsetX = screenX - worldX * nextScale
    this.offsetY = screenY - worldY * nextScale
    this.requestDraw()
  }

  // 드래그 시작. 포인터를 캔버스에 붙잡아 캔버스 밖으로 나가도 이동이 이어지게 한다
  private readonly handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    this.canvas.setPointerCapture(event.pointerId)
    this.drag = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY, moved: 0 }
  }

  // 드래그 중이면 움직인 만큼 카메라를 옮긴다
  private readonly handlePointerMove = (event: PointerEvent) => {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return
    const dx = event.clientX - this.drag.lastX
    const dy = event.clientY - this.drag.lastY
    this.drag.moved += Math.abs(dx) + Math.abs(dy)
    this.offsetX += dx
    this.offsetY += dy
    this.drag.lastX = event.clientX
    this.drag.lastY = event.clientY
    this.requestDraw()
  }

  // 드래그 끝. 거의 안 움직였으면 클릭으로 보고 그 자리 좌석을 알린다
  private readonly handlePointerUp = (event: PointerEvent) => {
    if (this.drag?.pointerId !== event.pointerId) return
    const clicked = event.type === 'pointerup' && this.drag.moved < CLICK_SLOP
    this.drag = null
    if (!clicked) return
    const rect = this.canvas.getBoundingClientRect()
    const screenX = event.clientX - rect.left
    const screenY = event.clientY - rect.top
    // 구역 모드에서는 좌석이 너무 작아 좌석 대신 구역을 골라 그 구역으로 확대한다
    if (this.showsSectors()) {
      const sectorIndex = this.sectorAt(screenX, screenY)
      if (sectorIndex !== null) this.zoomToSector(sectorIndex)
      return
    }
    const seatId = this.seatAt(screenX, screenY)
    if (seatId !== null) this.onSeatClick(seatId)
  }

  // 구역별 전체 좌석 수와 예매 가능(A) 좌석 수
  private countSectors() {
    this.sectorCounts = new Map()
    for (const seat of this.layout.seats) {
      const count = this.sectorCounts.get(seat.sectorId) ?? { available: 0, total: 0 }
      count.total++
      if (this.statuses.get(seat.seatId) === 'A') count.available++
      this.sectorCounts.set(seat.sectorId, count)
    }
  }

  // 좌석마다 중심이 들어 있는 격자 칸에 인덱스를 넣는다. 배치가 바뀔 때 한 번만 만든다
  private buildGrid() {
    this.grid = new Map()
    for (let index = 0; index < this.layout.seats.length; index++) {
      const key = cellKey(Math.floor(this.positions[index * 2]), Math.floor(this.positions[index * 2 + 1]))
      const cell = this.grid.get(key)
      if (cell) cell.push(index)
      else this.grid.set(key, [index])
    }
  }

  // 화면 점 아래 좌석의 seatId. 그 점이 든 칸과 이웃 8칸의 좌석만 보고 가장 가까운 것을 고른다 (전체 좌석을 훑지 않음)
  private seatAt(screenX: number, screenY: number): number | null {
    const worldX = (screenX - this.offsetX) / this.scale
    const worldY = (screenY - this.offsetY) / this.scale
    const cellX = Math.floor(worldX)
    const cellY = Math.floor(worldY)
    let nearestIndex = -1
    let nearestDistance = CLICK_RADIUS
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const index of this.grid.get(cellKey(cellX + dx, cellY + dy)) ?? []) {
          const distance = Math.hypot(this.positions[index * 2] - worldX, this.positions[index * 2 + 1] - worldY)
          if (distance <= nearestDistance) {
            nearestIndex = index
            nearestDistance = distance
          }
        }
      }
    }
    return nearestIndex < 0 ? null : this.layout.seats[nearestIndex].seatId
  }

  // 화면 점이 든 구역의 인덱스. 구역은 백 개 안팎이라 전부 다각형 검사한다
  private sectorAt(screenX: number, screenY: number): number | null {
    const worldX = (screenX - this.offsetX) / this.scale
    const worldY = (screenY - this.offsetY) / this.scale
    const index = this.outlines.findIndex(({ points }) => isInsidePolygon(points, worldX, worldY))
    return index < 0 ? null : index
  }

  // 구역 하나가 화면에 꽉 차게 카메라를 옮긴다. 좌석이 보이도록 최소 LOD 전환 배율까지는 확대한다
  private zoomToSector(sectorIndex: number) {
    const box = this.sectorBoxes[sectorIndex]
    const fitted = Math.min(this.width / (box.maxX - box.minX), this.height / (box.maxY - box.minY)) * FIT_MARGIN
    this.scale = Math.min(Math.max(fitted, LOD_SCALE), MAX_SCALE)
    this.offsetX = this.width / 2 - ((box.minX + box.maxX) / 2) * this.scale
    this.offsetY = this.height / 2 - ((box.minY + box.maxY) / 2) * this.scale
    this.requestDraw()
  }

  // 같은 프레임 안에 여러 번 불려도 그리기는 다음 프레임에 한 번만 한다
  private requestDraw() {
    if (this.frameId) return
    this.frameId = requestAnimationFrame(() => {
      this.frameId = 0
      this.draw()
    })
  }

  // 지금 확대 정도에서 좌석 대신 구역 도형을 그리는지
  private showsSectors(): boolean {
    return this.lodEnabled && this.scale < LOD_SCALE
  }

  // 좌석 전체와 좌석 모드 구역 이름 자리를 감싸는 상자가 화면 가운데에 꽉 차게 카메라를 맞춘다
  private fit() {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    const include = (x: number, y: number) => {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
    for (let i = 0; i < this.positions.length; i += 2) include(this.positions[i], this.positions[i + 1])
    for (const [x, y] of this.seatLabelPoints) include(x, y)
    if (minX === Infinity) return
    this.scale = Math.min(this.width / (maxX - minX + 1), this.height / (maxY - minY + 1)) * FIT_MARGIN
    this.offsetX = this.width / 2 - ((minX + maxX) / 2) * this.scale
    this.offsetY = this.height / 2 - ((minY + maxY) / 2) * this.scale
    this.fitScale = this.scale
  }

  // 멀리서는 구역 도형과 이름·남은 좌석 수, 확대하면 좌석과 구역 이름을 그린다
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

    const showsSectors = this.showsSectors()
    if (showsSectors) this.drawSectors()
    else this.drawSeats()

    // 글자는 확대와 상관없이 같은 크기로 보이게 화면 좌표(CSS px)로 쓴다
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.drawLabels(showsSectors)
  }

  // 구역마다 도형 하나. 남은 좌석 비율이 높을수록 진하고, 매진이면 예매 불가 색
  private drawSectors() {
    const context = this.context
    context.lineWidth = 1 / this.scale
    context.strokeStyle = this.colors.border
    this.outlines.forEach((outline, index) => {
      const count = this.sectorCounts.get(outline.sectorId)!
      const remaining = count.available / count.total
      context.globalAlpha = remaining === 0 ? 1 : MIN_SECTOR_ALPHA + (1 - MIN_SECTOR_ALPHA) * remaining
      context.fillStyle = remaining === 0 ? this.colors.unavailable : this.colors.available
      context.fill(this.sectorPaths[index])
      context.globalAlpha = 1
      context.stroke(this.sectorPaths[index])
    })
    context.lineWidth = WISH_LINE_WIDTH / this.scale
    context.strokeStyle = this.colors.wish
    this.outlines.forEach((outline, index) => {
      if (this.wishSectorIds.has(outline.sectorId)) context.stroke(this.sectorPaths[index])
    })
  }

  // 화면에 보이는 좌석. 색마다 Path2D 하나에 모아 fill을 색 수만큼만 부른다. 좌석마다 fillStyle을 바꾸며 그리면 호출 수가 좌석 수만큼 늘어난다
  // 컬링: 화면 사각형을 월드 좌표로 바꿔 그 밖의 좌석은 상태 조회·경로 추가 전에 건너뛴다. 좌석 반 칸만큼 넓혀 가장자리 좌석이 잘리지 않게 한다
  private drawSeats() {
    const context = this.context
    const available = new Path2D()
    const unavailable = new Path2D()
    const selected = new Path2D()
    const wished = new Path2D()
    const half = SEAT_SIZE / 2
    const left = -this.offsetX / this.scale - half
    const top = -this.offsetY / this.scale - half
    const right = (this.width - this.offsetX) / this.scale + half
    const bottom = (this.height - this.offsetY) / this.scale + half
    this.layout.seats.forEach((seat, index) => {
      const x = this.positions[index * 2]
      const y = this.positions[index * 2 + 1]
      if (this.cullingEnabled && (x < left || x > right || y < top || y > bottom)) return
      const isAvailable = this.statuses.get(seat.seatId) === 'A'
      let path = isAvailable ? available : unavailable
      if (this.selectedSeatIds.has(seat.seatId)) path = selected
      path.rect(x - half, y - half, SEAT_SIZE, SEAT_SIZE)
      // 이미 나간 좌석은 위시여도 의미가 없어 테두리를 빼 회색으로 구분되게 한다 (기존 DOM 좌석 맵과 같은 규칙)
      if (isAvailable && this.wishSectorIds.has(seat.sectorId)) wished.rect(x - half, y - half, SEAT_SIZE, SEAT_SIZE)
    })
    context.fillStyle = this.colors.unavailable
    context.fill(unavailable)
    context.fillStyle = this.colors.available
    context.fill(available)
    context.fillStyle = this.colors.selected
    context.fill(selected)
    // 테두리는 좌석 칸의 1/4 넘게 굵어지지 않게 해 상태 색이 보이게 한다
    context.lineWidth = Math.min(WISH_LINE_WIDTH / this.scale, SEAT_SIZE / 4)
    context.strokeStyle = this.colors.wish
    context.stroke(wished)
  }

  // 구역 이름. 구역 모드는 가운데에 이름·남은 좌석 수(구역 모양 따라 두세 줄), 좌석 모드는 좌석을 가리지 않게 첫 행 앞 통로(통로가 없으면 가운데)에 이름만
  private drawLabels(showsSectors: boolean) {
    const context = this.context
    context.font = this.labelFont
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.lineWidth = 3
    context.lineJoin = 'round'
    context.strokeStyle = this.colors.surface
    context.fillStyle = this.colors.text
    const sectorById = new Map(this.layout.sectors.map((sector) => [sector.sectorId, sector]))
    this.outlines.forEach((outline, outlineIndex) => {
      const [worldX, worldY] = showsSectors ? [outline.centerX, outline.centerY] : this.seatLabelPoints[outlineIndex]
      const x = worldX * this.scale + this.offsetX
      const y = worldY * this.scale + this.offsetY
      if (x < -LABEL_MARGIN || x > this.width + LABEL_MARGIN || y < -LABEL_MARGIN || y > this.height + LABEL_MARGIN) return
      const name = sectorById.get(outline.sectorId)!.sectorName
      const available = `${this.sectorCounts.get(outline.sectorId)!.available}석`
      // 구역 모드: 가로로 넓은 구역은 "1층 북3 / 312석", 좁은 구역은 "1층 / 북3 / 312석"
      let lines = [name]
      const box = this.sectorBoxes[outlineIndex]
      const wide = box.maxX - box.minX >= box.maxY - box.minY
      if (showsSectors) lines = wide ? [name, available] : [...name.split(' '), available]
      lines.forEach((line, index) => {
        const lineY = y + (index - (lines.length - 1) / 2) * LABEL_LINE_GAP
        context.strokeText(line, x, lineY)
        context.fillText(line, x, lineY)
      })
    })
  }
}
