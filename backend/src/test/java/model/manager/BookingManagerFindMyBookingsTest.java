package model.manager;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.List;

import org.junit.Test;

import model.dao.BookingDAO;
import model.domain.enums.BookingStatus;
import model.dto.BookingResponse;
import model.dto.BookingResponseDTO;

// BookingManagerTest는 공용 DB에 붙는 통합 테스트라, 예매 내역은 가짜 DAO로 따로 본다
public class BookingManagerFindMyBookingsTest {

	private static class FakeBookingDAO extends BookingDAO {
		List<BookingResponseDTO> bookings = new ArrayList<>();
		List<Long> detailRequested = new ArrayList<>();

		@Override
		public List<BookingResponseDTO> selectBookingsByMemberId(Long memberId) {
			return bookings;
		}

		@Override
		public BookingResponse selectBookingDetail(Long bookingId, Long memberId) {
			detailRequested.add(bookingId);
			BookingResponse detail = new BookingResponse();
			detail.setBookingId(bookingId);
			return detail;
		}
	}

	private final FakeBookingDAO bookingDAO = new FakeBookingDAO();
	private final BookingManager bookingManager = new BookingManager(bookingDAO, null, null);
	
	private void addBooking(long bookingId, BookingStatus status) {
		bookingDAO.bookings.add(new BookingResponseDTO(bookingId, 1L, "공연", status, null));
	}

	@Test
	public void 예매_내역은_결제_완료_건만_목록_순서대로_상세를_붙여_돌려준다() {
		addBooking(30L, BookingStatus.CONFIRMED);
		addBooking(20L, BookingStatus.CANCELED);
		addBooking(15L, BookingStatus.WAITING_PAYMENT);
		addBooking(10L, BookingStatus.CONFIRMED);

		List<BookingResponse> result = bookingManager.findMyBookings(1L);

		assertEquals(List.of(30L, 10L), bookingDAO.detailRequested);
		assertEquals(2, result.size());
		assertEquals(Long.valueOf(30L), result.get(0).getBookingId());
		assertEquals(Long.valueOf(10L), result.get(1).getBookingId());
	}

	@Test
	public void 예매가_없으면_빈_목록이다() {
		assertEquals(0, bookingManager.findMyBookings(1L).size());
	}
}
