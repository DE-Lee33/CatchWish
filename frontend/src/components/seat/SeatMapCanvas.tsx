import { useMemo, useState } from 'react'
import type { Seat, SectorAvailability } from '../../api/seats.ts'
import SeatCanvas from '../seatmap/SeatCanvas.tsx'
import { toSeatMapLayout, toStatusMap } from '../seatmap/dbSeatLayout.ts'
import type { SeatMapLayout } from '../seatmap/seatMapTypes.ts'
import SeatLegend from './SeatLegend.tsx'

// 기존 SeatLayout과 같은 props에 구역 이름(sectorList)만 더 받는다. 페이지는 이 props로만 좌석 맵과 대화한다
type SeatMapCanvasProps = {
  seatList: Seat[]
  sectorList: SectorAvailability[]
  selectedSeatIds: ReadonlySet<number>
  onSelect: (seatId: number) => void
  wishSectorIds: ReadonlySet<number>
}

// 배치도가 같은지 가르는 값. 폴링마다 seatList 배열은 새로 오지만 배치도 번호와 좌석 수가 같으면 배치는 그대로다
function layoutKeyOf(seatList: Seat[]): string {
  return `${seatList[0]?.seatLayoutId}:${seatList.length}`
}

// 예매 화면의 Canvas 좌석 맵. DB 좌석을 렌더러 배치로 바꿔 넘기고, 예매 가능한 좌석 클릭만 페이지에 알린다
function SeatMapCanvas({ seatList, sectorList, selectedSeatIds, onSelect, wishSectorIds }: SeatMapCanvasProps) {
  // 배치는 배치도가 바뀔 때만 다시 만든다. 렌더러는 배치가 바뀌면 위치를 다시 계산하고 카메라를 맞추기 때문 (React 문서의 "렌더 중 state 조정" 방식)
  const [layoutState, setLayoutState] = useState<{ key: string; layout: SeatMapLayout }>(() => ({
    key: layoutKeyOf(seatList),
    layout: toSeatMapLayout(seatList, sectorList),
  }))
  const layoutKey = layoutKeyOf(seatList)
  if (layoutState.key !== layoutKey) setLayoutState({ key: layoutKey, layout: toSeatMapLayout(seatList, sectorList) })
  const statuses = useMemo(() => toStatusMap(seatList), [seatList])

  // 기존 DOM 좌석 맵이 예매 불가 좌석 버튼을 막아 둔 것과 같게, 예매 가능 좌석만 넘긴다
  function handleSeatClick(seatId: number) {
    if (statuses.get(seatId) === 'A') onSelect(seatId)
  }

  return (
    <div>
      <SeatLegend showsWish={wishSectorIds.size > 0} />
      <SeatCanvas
        layout={layoutState.layout}
        statuses={statuses}
        selectedSeatIds={selectedSeatIds}
        wishSectorIds={wishSectorIds}
        lod
        culling
        onSeatClick={handleSeatClick}
      />
    </div>
  )
}

export default SeatMapCanvas
