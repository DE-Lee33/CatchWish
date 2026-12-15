import type { Seat } from '../../api/seats.ts'
import type { SeatMapLayout, SeatStatusMap } from './seatMapTypes.ts'
import { computeSeatPositions } from './seatPosition.ts'

// 좌석 맵 측정 도구 (P6). 렌더러 코드를 고치지 않고 화면 밖에서 시간을 잰다

// 프레임마다 모은 시간의 요약 (ms)
export type TimeSummary = { average: number; p95: number; worst: number }

// 측정 한 번의 결과. interval = 프레임 시작 사이 간격(사용자가 보는 끊김), work = 그 프레임에 메인 스레드가 쓴 시간(우리 코드 비용)
export type FrameStats = {
  firstRender: number
  frameCount: number
  interval: TimeSummary
  work: TimeSummary
}

// 시나리오 한 구간: 프레임마다 보낼 휠 deltaY 또는 드래그 이동량
type ScenarioPart = { frames: number; wheelDeltaY?: number; dragX?: number }

// 화면에 맞춘 상태에서 이동 → 확대 → 확대한 채 이동 → 축소. 휠 -40을 60번이면 약 36배 확대라 좌석 모드까지 들어간다
const SCENARIO: ScenarioPart[] = [
  { frames: 60, dragX: 4 },
  { frames: 60, wheelDeltaY: -40 },
  { frames: 60, dragX: -10 },
  { frames: 60, wheelDeltaY: 40 },
]
const MOUSE_POINTER_ID = 1

// 렌더러마다 다른 조작 방법. 시나리오는 이것만 부른다
export type SeatMapDriver = {
  startPan(): void
  pan(dx: number): void
  endPan(): void
  zoom(wheelDeltaY: number): void
}

// Canvas 렌더러: 캔버스 가운데에 실제 휠·포인터 이벤트를 보낸다 (사용자 입력과 같은 경로)
export function canvasDriver(canvas: HTMLCanvasElement): SeatMapDriver {
  const rect = canvas.getBoundingClientRect()
  const centerX = rect.left + rect.width / 2
  const centerY = rect.top + rect.height / 2
  const pointer = { pointerId: MOUSE_POINTER_ID, button: 0, clientY: centerY, bubbles: true }
  let pointerX = centerX
  return {
    startPan() {
      pointerX = centerX
      canvas.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, clientX: pointerX }))
    },
    pan(dx) {
      pointerX += dx
      canvas.dispatchEvent(new PointerEvent('pointermove', { ...pointer, clientX: pointerX }))
    },
    endPan() {
      canvas.dispatchEvent(new PointerEvent('pointerup', { ...pointer, clientX: pointerX }))
    },
    zoom(wheelDeltaY) {
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: wheelDeltaY, clientX: centerX, clientY: centerY, cancelable: true }))
    },
  }
}

// 기존 DOM 좌석 맵(SeatLayout): 이동은 스크롤 영역 scrollLeft, 확대·축소는 [확대 +]·[축소 −] 버튼 클릭
// SeatLayout은 4~32px 사이를 25%씩만 바꿔 약 10번 누르면 끝이라, 남은 프레임은 버튼이 비활성이라 아무 일도 없다
export function domDriver(root: HTMLElement): SeatMapDriver {
  const scroller = [...root.querySelectorAll('div')].find((element) => getComputedStyle(element).overflow === 'auto')
  const buttons = [...root.querySelectorAll('button')]
  const zoomIn = buttons.find((button) => button.textContent?.startsWith('확대'))
  const zoomOut = buttons.find((button) => button.textContent?.startsWith('축소'))
  if (!scroller || !zoomIn || !zoomOut) throw new Error('SeatLayout 스크롤 영역·확대 버튼을 찾지 못했습니다')
  return {
    startPan() {},
    pan(dx) {
      scroller.scrollLeft += dx
    },
    endPan() {},
    zoom(wheelDeltaY) {
      const button = wheelDeltaY < 0 ? zoomIn : zoomOut
      if (!button.disabled) button.click()
    },
  }
}

// 생성 좌석을 DOM 기준선이 받는 Seat[]로 바꾼다. 생성기 행·열은 구역마다 1부터라 겹치므로
// 월드 좌표를 반올림해 공연장 전체 격자의 행·열로 쓴다. 호 구역에서 반올림이 겹치는 칸이 있어도 좌석 노드 수는 같다
export function toGridSeats(layout: SeatMapLayout, statuses: SeatStatusMap): Seat[] {
  const positions = computeSeatPositions(layout)
  let minX = Infinity
  let minY = Infinity
  for (let i = 0; i < positions.length; i += 2) {
    minX = Math.min(minX, positions[i])
    minY = Math.min(minY, positions[i + 1])
  }
  return layout.seats.map((seat, index) => {
    const row = Math.round(positions[index * 2 + 1] - minY) + 1
    const column = Math.round(positions[index * 2] - minX) + 1
    return {
      seatId: seat.seatId,
      seatLayoutId: 0,
      sectorId: seat.sectorId,
      rowNum: String(row),
      columnNum: column,
      seatNumber: `${seat.sectorId}구역 ${seat.row}열 ${seat.column}번`,
      seatStatus: statuses.get(seat.seatId) ?? 'A',
    }
  })
}

// 다음 프레임 시작(requestAnimationFrame)까지 기다리고 그 시각을 돌려준다
function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve))
}

// 이번 프레임의 rAF 콜백·스타일·레이아웃·그리기가 끝난 뒤 실행되는 작업에서 시각을 잰다
function afterFrame(): Promise<number> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => resolve(performance.now())
    channel.port2.postMessage(null)
  })
}

// 평균·p95·최악. p95 = 정렬했을 때 95% 위치 값
function summarize(values: number[]): TimeSummary {
  const sorted = [...values].sort((a, b) => a - b)
  return {
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
    p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
    worst: sorted[sorted.length - 1],
  }
}

// 첫 렌더 측정 때 기다리는 프레임 수. 세 프레임인 이유: 캔버스 크기는 첫 프레임 끝의 ResizeObserver에서 정해져 실제 그리기는 둘째 프레임이고,
// 그 그림이 화면에 나간 뒤에야 셋째 프레임이 시작된다. 오차는 한 프레임(약 16ms) 안
const FIRST_RENDER_FRAMES = 3

// remount를 불러 좌석 맵을 새로 만든 뒤, 그 결과가 화면에 그려진 다음 프레임까지 걸린 시간을 잰다
async function measureFirstRender(remount: () => void): Promise<number> {
  const start = performance.now()
  remount()
  let end = start
  for (let frame = 0; frame < FIRST_RENDER_FRAMES; frame++) end = await nextFrame()
  return end - start
}

// 시나리오대로 프레임마다 조작을 하나씩 보내고, 프레임 간격과 메인 스레드 시간을 모은다
// 간격은 GPU·화면 출력 속도에도 묶여서(예: 30fps로만 내보내는 창) 우리 코드 비용은 work로 따로 본다
async function measureFrames(driver: SeatMapDriver): Promise<{ intervals: number[]; works: number[] }> {
  const intervals: number[] = []
  const works: number[] = []
  let last = await nextFrame()
  for (const part of SCENARIO) {
    if (part.dragX !== undefined) driver.startPan()
    for (let frame = 0; frame < part.frames; frame++) {
      if (part.wheelDeltaY !== undefined) driver.zoom(part.wheelDeltaY)
      else if (part.dragX !== undefined) driver.pan(part.dragX)
      const now = await nextFrame()
      works.push((await afterFrame()) - now)
      intervals.push(now - last)
      last = now
    }
    if (part.dragX !== undefined) driver.endPan()
  }
  return { intervals, works }
}

// 첫 렌더 시간을 잰 뒤 같은 화면에서 줌·패닝 시나리오를 돌려 프레임 시간 통계를 낸다
// getDriver는 remount 뒤 새로 생긴 화면 요소로 조작기를 만들어야 해서 함수로 받는다
export async function measureSeatMap(remount: () => void, getDriver: () => SeatMapDriver): Promise<FrameStats> {
  const firstRender = await measureFirstRender(remount)
  const { intervals, works } = await measureFrames(getDriver())
  return { firstRender, frameCount: intervals.length, interval: summarize(intervals), work: summarize(works) }
}
