package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertThrows;

import java.util.List;

import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.PerformanceDAO;
import model.dao.SeatDAO;
import model.domain.Seat;
import model.dto.PerformanceSeatsResponse;
import model.dto.SectorAvailabilityDTO;

public class SeatManagerTest {

	private static class FakePerformanceDAO extends PerformanceDAO {
		Long seatLayoutId;

		// 검색을 안 부르는 테스트라 매퍼는 필요 없다
		FakePerformanceDAO() {
			super(null);
		}

		@Override
		public Long findSeatLayoutId(long performanceId) {
			return seatLayoutId;
		}
	}

	// 어떤 배치도 번호로 불렸는지 기억한다
	private static class FakeSeatDAO extends SeatDAO {
		long requestedLayoutId;
		List<SectorAvailabilityDTO> sectorList = List.of(new SectorAvailabilityDTO(1L, "A구역", 10, 8));
		List<Seat> seatList = List.of(new Seat());
		
		private FakeSeatDAO() {
		    super(null);
		}

		@Override
		public List<SectorAvailabilityDTO> selectSectorAvailability(long seatLayoutId) {
			requestedLayoutId = seatLayoutId;
			return sectorList;
		}

		@Override
		public List<Seat> selectSeatsByLayoutId(long seatLayoutId) {
			requestedLayoutId = seatLayoutId;
			return seatList;
		}
	}

	private final FakePerformanceDAO performanceDAO = new FakePerformanceDAO();
	private final FakeSeatDAO seatDAO = new FakeSeatDAO();
	private final SeatManager seatManager = new SeatManager(null, null, seatDAO, performanceDAO);

	@Test
	public void 공연의_배치도_번호로_구역과_좌석을_모두_돌려준다() throws Exception {
		performanceDAO.seatLayoutId = 12L;

		PerformanceSeatsResponse response = seatManager.findSeatLayout(3L);

		assertEquals(12L, seatDAO.requestedLayoutId);
		assertSame(seatDAO.sectorList, response.sectorList());
		assertSame(seatDAO.seatList, response.seatList());
	}

	@Test
	public void 배치도가_없는_공연이면_NOT_FOUND() {
		ApiException ex = assertThrows(ApiException.class, () -> seatManager.findSeatLayout(3L));
		assertEquals(ErrorCode.NOT_FOUND, ex.getErrorCode());
	}
}
