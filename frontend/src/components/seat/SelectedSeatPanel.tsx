import { totalPrice, type SelectedSeatRow } from './selectedSeatRows.ts'

type SelectedSeatPanelProps = {
  // 지금 예매 가능한 좌석만, 등급·가격까지 찾아서 넘어온다 (toSelectedSeatRows)
  rows: SelectedSeatRow[]
  onRemove: (seatId: number) => void
  // 선점 API 호출·결과 처리는 페이지가 한다. 패널은 버튼만 그린다
  onHold: () => void
  holding: boolean
}

// M22 선택 좌석 패널: 고른 좌석의 번호·구역·등급·가격과 합계, [예매하기]
function SelectedSeatPanel({ rows, onRemove, onHold, holding }: SelectedSeatPanelProps) {
  return (
    <aside aria-label="선택한 좌석" className="card">
      <h2>선택한 좌석</h2>
      {rows.length === 0 ? (
        <p>좌석 맵에서 좌석을 선택해주세요.</p>
      ) : (
        <ul>
          {rows.map((row) => (
            <li key={row.seatId}>
              {row.seatNumber} · {row.sectorName}
              {/* 등급을 못 찾으면(데이터 불일치) 가격 없이 좌석만 보여 준다 */}
              {row.gradeName && ` · ${row.gradeName} ${row.price.toLocaleString('ko-KR')}원`}{' '}
              <button type="button" aria-label={`${row.seatNumber} 선택 취소`} onClick={() => onRemove(row.seatId)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <p>합계 {totalPrice(rows).toLocaleString('ko-KR')}원</p>
      <button type="button" className="button-primary" onClick={onHold} disabled={rows.length === 0 || holding}>
        {holding ? '예매 중...' : '예매하기'}
      </button>
    </aside>
  )
}

export default SelectedSeatPanel
