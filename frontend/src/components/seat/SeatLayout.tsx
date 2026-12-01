import type { Seat } from '../../api/seats.ts'

// Canvas로 바꿀 때 이 컴포넌트만 교체한다. 페이지는 이 props 세 개로만 좌석 맵과 대화한다 (DECISIONS "렌더링 방식과 시점")
type SeatLayoutProps = {
  seatList: Seat[]
  selectedSeatIds: ReadonlySet<number>
  onSelect: (seatId: number) => void
}

const SEAT_SIZE = 24

// 편집기는 "A"~"Z", seed는 "1"·"2"로 저장한다. 둘 다 격자 행 번호로 바꿔 구역 사이 빈 행(통로)도 그대로 비워 둔다
// ponytail: 그 밖의 형식은 NaN이 되어 브라우저가 빈칸에 자동 배치. 새 형식이 생기면 여기에 추가
function rowPosition(rowNum: string): number {
  if (/^[A-Z]$/.test(rowNum)) return rowNum.charCodeAt(0) - 64
  return Number(rowNum)
}

const LABEL_STYLE = { fontSize: 11, display: 'grid', placeItems: 'center' } as const

// 편집기가 배치도 전체에서 (행, 열)이 겹치지 않게 저장하므로, 그 좌표를 그대로 격자 칸으로 쓴다
// 격자 첫 행은 열 번호, 첫 열은 행 이름 자리라 좌석은 한 칸씩 밀어서 놓는다
function SeatLayout({ seatList, selectedSeatIds, onSelect }: SeatLayoutProps) {
  const rowNums = [...new Set(seatList.map((seat) => seat.rowNum))]
  const columnNums = [...new Set(seatList.map((seat) => seat.columnNum))]

  return (
    <div>
      {/* 무대는 항상 첫 행 위쪽 (#45 리뷰에서 정함) */}
      <p style={{ textAlign: 'center' }}>무대</p>
      <div style={{ display: 'grid', gridAutoRows: SEAT_SIZE, gridAutoColumns: SEAT_SIZE, gap: 4 }}>
        {columnNums.map((columnNum) => (
          <span key={`column-${columnNum}`} style={{ ...LABEL_STYLE, gridRow: 1, gridColumn: columnNum + 1 }}>
            {columnNum}
          </span>
        ))}
        {rowNums.map((rowNum) => (
          <span key={`row-${rowNum}`} style={{ ...LABEL_STYLE, gridRow: rowPosition(rowNum) + 1, gridColumn: 1 }}>
            {rowNum}
          </span>
        ))}
        {seatList.map((seat) => {
          const available = seat.seatStatus === 'A'
          const selected = selectedSeatIds.has(seat.seatId)
          return (
            <button
              key={seat.seatId}
              type="button"
              title={seat.seatNumber}
              aria-label={`${seat.seatNumber} ${available ? '예매 가능' : '예매 불가'}`}
              aria-pressed={selected}
              disabled={!available}
              onClick={() => onSelect(seat.seatId)}
              style={{
                gridRow: rowPosition(seat.rowNum) + 1,
                gridColumn: seat.columnNum + 1,
                padding: 0,
                background: selected ? '#3b6ef5' : available ? '#fff' : '#ccc',
              }}
            />
          )
        })}
      </div>
    </div>
  )
}

export default SeatLayout
