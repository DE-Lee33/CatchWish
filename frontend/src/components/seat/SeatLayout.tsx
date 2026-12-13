import { useEffect, useRef, useState } from 'react'
import type { Seat } from '../../api/seats.ts'

// Canvas로 바꿀 때 이 컴포넌트만 교체한다. 페이지는 이 props로만 좌석 맵과 대화한다 (DECISIONS "렌더링 방식과 시점")
// 확대·축소도 좌석 맵 안의 일이라 여기서만 다루고 props는 늘리지 않는다
type SeatLayoutProps = {
  seatList: Seat[]
  selectedSeatIds: ReadonlySet<number>
  onSelect: (seatId: number) => void
  // M33 내 위시 구역. 이 구역의 예매 가능 좌석에만 테두리를 겹쳐 그린다
  wishSectorIds: ReadonlySet<number>
}

// 좌석 한 칸 크기(px) 범위. 4px보다 작으면 누를 수 없고, 32px보다 크면 소규모 공연장도 한 화면에 안 들어온다
const MIN_SEAT_SIZE = 4
const MAX_SEAT_SIZE = 32
// 측정 전 첫 그림과 버튼 한 번에 바뀌는 배율
const DEFAULT_SEAT_SIZE = 24
const ZOOM_STEP = 1.25
// 좌석 맵 영역 최대 높이(창 높이 대비). 버튼·제목이 같이 보이도록 남긴다
const MAP_HEIGHT_RATIO = 0.7
// 행 이름 칸 너비·열 번호 칸 높이는 좌석 크기와 상관없이 고정해서 좌석이 작아져도 글자가 들어가게 한다
const ROW_LABEL_WIDTH = 28
const COLUMN_LABEL_HEIGHT = 16
// 번호끼리 겹치지 않으려면 필요한 간격(px). 열 번호는 두 자리 숫자라 더 넓다
const ROW_LABEL_SPACE = 12
const COLUMN_LABEL_SPACE = 20

// 색 값은 index.css(--seat-*)에 둔다. Canvas로 바꾸면 fillStyle이 var()를 못 읽으니 getComputedStyle로 꺼내 쓴다
const SEAT_COLOR = {
  selected: 'var(--seat-selected)',
  available: 'var(--seat-available)',
  unavailable: 'var(--seat-unavailable)',
  wish: 'var(--seat-wish)',
  border: 'var(--seat-border)',
} as const

function clampSeatSize(size: number): number {
  return Math.min(MAX_SEAT_SIZE, Math.max(MIN_SEAT_SIZE, Math.floor(size)))
}

// 칸 사이 간격도 칸 크기에 비례시켜 줄였을 때 간격만 남는 일이 없게 한다
function gapFor(seatSize: number): number {
  return Math.max(1, Math.round(seatSize / 6))
}

// 칸이 작으면 번호를 전부 쓸 때 겹치므로 1, 5, 10…처럼 건너뛰어 쓴다. 한 칸 간격(pitch)으로 몇 칸마다 쓸지 정한다
function labelStep(pitch: number, space: number): number {
  return [1, 2, 5, 10, 20].find((step) => step * pitch >= space) ?? 50
}

function showLabel(position: number, step: number): boolean {
  return position === 1 || position % step === 0
}

// 편집기는 "A"~"Z", seed는 "1"·"2"로 저장한다. 둘 다 격자 행 번호로 바꿔 구역 사이 빈 행(통로)도 그대로 비워 둔다
// ponytail: 그 밖의 형식은 NaN이 되어 브라우저가 빈칸에 자동 배치. 새 형식이 생기면 여기에 추가
function rowPosition(rowNum: string): number {
  if (/^[A-Z]$/.test(rowNum)) return rowNum.charCodeAt(0) - 64
  return Number(rowNum)
}

// 편집기가 배치도 전체에서 (행, 열)이 겹치지 않게 저장하므로, 그 좌표를 그대로 격자 칸으로 쓴다
// 격자 첫 행은 열 번호, 첫 열은 행 이름 자리라 좌석은 한 칸씩 밀어서 놓는다
function SeatLayout({ seatList, selectedSeatIds, onSelect, wishSectorIds }: SeatLayoutProps) {
  const rowNums = [...new Set(seatList.map((seat) => seat.rowNum))]
  const columnNums = [...new Set(seatList.map((seat) => seat.columnNum))]

  // 좌석 맵 영역의 실제 너비. 창 크기가 바뀌어도 "화면에 맞춤"이 따라가도록 ResizeObserver로 잰다
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  // null = 화면에 맞춤, 숫자 = 사용자가 [+]·[−]로 고른 칸 크기
  const [manualSeatSize, setManualSeatSize] = useState<number | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width))
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  // 처음 들어오면 좌석 전체가 보여야 해서 가로·세로 둘 다 맞는 크기 중 작은 쪽을 쓴다
  // 번호 칸을 뺀 나머지를 마지막 좌석 열(행) 수로 나눈다. 칸 하나가 (크기 + 간격 = 크기 × 7/6)을 차지한다
  const lastColumn = Math.max(1, ...columnNums)
  const lastRow = Math.max(1, ...rowNums.map(rowPosition).filter(Number.isFinite))
  // ponytail: 창 높이만 바뀌면 다시 계산하지 않는다(너비가 바뀔 때 같이 갱신). 문제가 되면 resize 이벤트 추가
  const mapHeight = window.innerHeight * MAP_HEIGHT_RATIO
  const fitSeatSize =
    containerWidth > 0
      ? clampSeatSize(
          Math.min((containerWidth - ROW_LABEL_WIDTH) / lastColumn, (mapHeight - COLUMN_LABEL_HEIGHT) / lastRow) *
            (6 / 7),
        )
      : DEFAULT_SEAT_SIZE
  const seatSize = manualSeatSize ?? fitSeatSize
  const gap = gapFor(seatSize)
  const rowStep = labelStep(seatSize + gap, ROW_LABEL_SPACE)
  const columnStep = labelStep(seatSize + gap, COLUMN_LABEL_SPACE)
  const labelStyle = { fontSize: 10, display: 'grid', placeItems: 'center', whiteSpace: 'nowrap' } as const

  return (
    <div>
      <div>
        <button type="button" onClick={() => setManualSeatSize(clampSeatSize(seatSize / ZOOM_STEP))} disabled={seatSize <= MIN_SEAT_SIZE}>
          축소 −
        </button>{' '}
        <button type="button" onClick={() => setManualSeatSize(clampSeatSize(seatSize * ZOOM_STEP))} disabled={seatSize >= MAX_SEAT_SIZE}>
          확대 +
        </button>{' '}
        <button type="button" onClick={() => setManualSeatSize(null)} disabled={manualSeatSize === null}>
          화면에 맞춤
        </button>
      </div>
      <p>
        <span style={{ color: SEAT_COLOR.available }}>■</span> 예매 가능{' '}
        <span style={{ color: SEAT_COLOR.selected }}>■</span> 선택{' '}
        <span style={{ color: SEAT_COLOR.unavailable }}>■</span> 예매 불가
        {wishSectorIds.size > 0 && (
          <>
            {' '}
            <span style={{ color: SEAT_COLOR.wish }}>□</span> 내 위시 구역 (예매 가능)
          </>
        )}
      </p>
      {/* 무대는 항상 첫 행 위쪽 (#45 리뷰에서 정함) */}
      <p className="seat-stage">무대</p>
      {/* 확대해서 화면보다 커지면 이 영역 안에서만 스크롤된다 */}
      <div ref={containerRef} style={{ overflow: 'auto', maxHeight: `${MAP_HEIGHT_RATIO * 100}vh` }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `${ROW_LABEL_WIDTH}px`,
            gridTemplateRows: `${COLUMN_LABEL_HEIGHT}px`,
            gridAutoColumns: seatSize,
            gridAutoRows: seatSize,
            gap,
          }}
        >
          {columnNums
            .filter((columnNum) => showLabel(columnNum, columnStep))
            .map((columnNum) => (
              <span key={`column-${columnNum}`} style={{ ...labelStyle, gridRow: 1, gridColumn: columnNum + 1 }}>
                {columnNum}
              </span>
            ))}
          {rowNums
            .filter((rowNum) => showLabel(rowPosition(rowNum), rowStep))
            .map((rowNum) => (
              <span key={`row-${rowNum}`} style={{ ...labelStyle, gridRow: rowPosition(rowNum) + 1, gridColumn: 1 }}>
                {rowNum}
              </span>
            ))}
          {seatList.map((seat) => {
            const available = seat.seatStatus === 'A'
            const selected = selectedSeatIds.has(seat.seatId)
            // 칸이 작으면 테두리가 칸을 거의 덮어 상태 색이 안 보인다. 이미 나간 좌석은 위시여도 의미가 없으니 테두리를 빼서 회색으로 구분되게 한다
            const wished = available && wishSectorIds.has(seat.sectorId)
            return (
              <button
                key={seat.seatId}
                type="button"
                className="seat"
                title={seat.seatNumber}
                aria-label={`${seat.seatNumber} ${available ? '예매 가능' : '예매 불가'}${wished ? ' 위시 구역' : ''}`}
                aria-pressed={selected}
                disabled={!available}
                onClick={() => onSelect(seat.seatId)}
                style={{
                  gridRow: rowPosition(seat.rowNum) + 1,
                  gridColumn: seat.columnNum + 1,
                  padding: 0,
                  // 브라우저 기본 버튼 테두리(2px)는 작은 칸을 다 덮어서 1px로 줄인다
                  border: `1px solid ${SEAT_COLOR.border}`,
                  // 테두리 굵기를 바꾸면 칸 크기가 달라지므로 안쪽으로 그리는 outline을 쓴다
                  outline: wished ? `2px solid ${SEAT_COLOR.wish}` : undefined,
                  outlineOffset: -2,
                  background: selected
                    ? SEAT_COLOR.selected
                    : available
                      ? SEAT_COLOR.available
                      : SEAT_COLOR.unavailable,
                }}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default SeatLayout
