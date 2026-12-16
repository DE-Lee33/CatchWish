// 좌석 색 범례와 무대 위치. DOM 좌석 맵(SeatLayout)과 Canvas 좌석 맵(SeatMapCanvas)이 같이 쓴다
function SeatLegend({ showsWish }: { showsWish: boolean }) {
  return (
    <>
      <p>
        <span style={{ color: 'var(--seat-available)' }}>■</span> 예매 가능{' '}
        <span style={{ color: 'var(--seat-selected)' }}>■</span> 선택{' '}
        <span style={{ color: 'var(--seat-unavailable)' }}>■</span> 예매 불가
        {showsWish && (
          <>
            {' '}
            <span style={{ color: 'var(--seat-wish)' }}>□</span> 내 위시 구역 (예매 가능)
          </>
        )}
      </p>
      {/* 무대는 항상 첫 행 위쪽 (#45 리뷰에서 정함) */}
      <p className="seat-stage">무대</p>
    </>
  )
}

export default SeatLegend
