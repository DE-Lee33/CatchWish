package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;

import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.BookingDAO;
import model.dao.BookingSeatDAO;
import model.dao.JDBCUtil;
import model.dao.PaymentDAO;
import model.dto.BookingResponse;
import model.dto.PaymentRequestDTO;
import model.dto.PaymentResponse;

public class PaymentManagerTest {

	private static class FakeBookingDAO extends BookingDAO {
		int confirmedRows = 1;
		BookingResponse booking = bookingOf(7L);

		@Override
		public BookingResponse selectBookingDetail(Long bookingId, Long memberId) {
			return booking;
		}

		@Override
		public int updateBookingStatusToConfirmed(JDBCUtil jdbcUtil, Long bookingId, Long memberId) {
			return confirmedRows;
		}
	}

	private static class FakeBookingSeatDAO extends BookingSeatDAO {
		int bookedRows = 2;
		long totalPrice = 230000;

		@Override
		public int updateSeatsToBooked(JDBCUtil jdbcUtil, long bookingId) {
			return bookedRows;
		}

		@Override
		public long selectTotalPrice(JDBCUtil jdbcUtil, long bookingId) {
			return totalPrice;
		}
	}

	// 결제 행이 어떤 값으로 들어갔는지, 완료 처리가 불렸는지 기억한다
	private static class FakePaymentDAO extends PaymentDAO {
		PaymentRequestDTO inserted;
		String completedTransactionId;

		@Override
		public int insertPayment(JDBCUtil jdbcUtil, PaymentRequestDTO request) {
			inserted = request;
			return 1;
		}

		@Override
		public int updatePaymentSuccess(JDBCUtil jdbcUtil, long bookingId, String transactionId) {
			completedTransactionId = transactionId;
			return 1;
		}
	}

	private static BookingResponse bookingOf(Long performanceId) {
		BookingResponse booking = new BookingResponse();
		booking.setPerformanceId(performanceId);
		return booking;
	}

	private final FakeBookingDAO bookingDAO = new FakeBookingDAO();
	private final FakeBookingSeatDAO bookingSeatDAO = new FakeBookingSeatDAO();
	private final FakePaymentDAO paymentDAO = new FakePaymentDAO();
	private final PaymentManager paymentManager = new PaymentManager(bookingDAO, bookingSeatDAO, paymentDAO);

	@Test
	public void 결제하면_좌석_가격_합으로_결제를_기록하고_완료_처리한다() {
		PaymentResponse response = paymentManager.pay(1L, 10L, "CARD");

		assertEquals(10L, response.bookingId());
		assertEquals(7L, response.performanceId());
		assertEquals(230000L, response.paymentAmount());
		assertEquals(10L, paymentDAO.inserted.getBookingId());
		assertEquals(230000.0, paymentDAO.inserted.getPaymentAmount(), 0);
		assertEquals("CARD", paymentDAO.inserted.getPaymentMethod());
		assertEquals(paymentDAO.inserted.getTransactionId(), paymentDAO.completedTransactionId);
	}

	@Test
	public void 예매가_W가_아니거나_만료면_HOLD_EXPIRED이고_결제를_기록하지_않는다() {
		bookingDAO.confirmedRows = 0;

		ApiException e = assertThrows(ApiException.class, () -> paymentManager.pay(1L, 10L, "CARD"));

		assertEquals(ErrorCode.HOLD_EXPIRED, e.getErrorCode());
		assertNull(paymentDAO.inserted);
	}

	@Test
	public void 내_예매가_아니거나_없는_예매면_HOLD_EXPIRED이고_결제를_기록하지_않는다() {
		bookingDAO.booking = null;

		ApiException e = assertThrows(ApiException.class, () -> paymentManager.pay(1L, 10L, "CARD"));

		assertEquals(ErrorCode.HOLD_EXPIRED, e.getErrorCode());
		assertNull(paymentDAO.inserted);
	}

	@Test
	public void 좌석이_H가_아니면_HOLD_EXPIRED이고_결제를_기록하지_않는다() {
		bookingSeatDAO.bookedRows = 0;

		ApiException e = assertThrows(ApiException.class, () -> paymentManager.pay(1L, 10L, "CARD"));

		assertEquals(ErrorCode.HOLD_EXPIRED, e.getErrorCode());
		assertNull(paymentDAO.inserted);
	}

	@Test
	public void 예매번호가_없거나_결제수단이_목록에_없으면_BAD_REQUEST() {
		ApiException noBooking = assertThrows(ApiException.class, () -> paymentManager.pay(1L, null, "CARD"));
		ApiException badMethod = assertThrows(ApiException.class, () -> paymentManager.pay(1L, 10L, "BITCOIN"));
		ApiException noMethod = assertThrows(ApiException.class, () -> paymentManager.pay(1L, 10L, null));

		assertEquals(ErrorCode.BAD_REQUEST, noBooking.getErrorCode());
		assertEquals(ErrorCode.BAD_REQUEST, badMethod.getErrorCode());
		assertEquals(ErrorCode.BAD_REQUEST, noMethod.getErrorCode());
	}
}
