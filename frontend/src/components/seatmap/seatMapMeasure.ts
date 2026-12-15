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

// 캔버스에 실제 휠·드래그 이벤트를 프레임마다 하나씩 보내고, 프레임 간격과 메인 스레드 시간을 모은다
// 간격은 GPU·화면 출력 속도에도 묶여서(예: 30fps로만 내보내는 창) 우리 코드 비용은 work로 따로 본다
async function measureFrames(canvas: HTMLCanvasElement): Promise<{ intervals: number[]; works: number[] }> {
  const rect = canvas.getBoundingClientRect()
  const centerX = rect.left + rect.width / 2
  const centerY = rect.top + rect.height / 2
  const pointer = { pointerId: MOUSE_POINTER_ID, button: 0, clientY: centerY, bubbles: true }
  const intervals: number[] = []
  const works: number[] = []
  let last = await nextFrame()
  for (const part of SCENARIO) {
    let pointerX = centerX
    if (part.dragX !== undefined) canvas.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, clientX: pointerX }))
    for (let frame = 0; frame < part.frames; frame++) {
      if (part.wheelDeltaY !== undefined) {
        canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: part.wheelDeltaY, clientX: centerX, clientY: centerY, cancelable: true }))
      } else if (part.dragX !== undefined) {
        pointerX += part.dragX
        canvas.dispatchEvent(new PointerEvent('pointermove', { ...pointer, clientX: pointerX }))
      }
      const now = await nextFrame()
      works.push((await afterFrame()) - now)
      intervals.push(now - last)
      last = now
    }
    if (part.dragX !== undefined) canvas.dispatchEvent(new PointerEvent('pointerup', { ...pointer, clientX: pointerX }))
  }
  return { intervals, works }
}

// 첫 렌더 시간을 잰 뒤 같은 화면에서 줌·패닝 시나리오를 돌려 프레임 시간 통계를 낸다
// getCanvas는 remount 뒤 새로 생긴 캔버스를 찾아야 해서 함수로 받는다
export async function measureSeatMap(remount: () => void, getCanvas: () => HTMLCanvasElement | null): Promise<FrameStats> {
  const firstRender = await measureFirstRender(remount)
  const canvas = getCanvas()
  if (!canvas) throw new Error('측정할 캔버스가 없습니다')
  const { intervals, works } = await measureFrames(canvas)
  return { firstRender, frameCount: intervals.length, interval: summarize(intervals), work: summarize(works) }
}
