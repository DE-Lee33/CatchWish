package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.List;

import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.BookingDAO;
import model.dao.JDBCUtil;
import model.domain.enums.BookingStatus;
import model.dto.BookingResponse;

// 예매 상세(M16)·취소(M17)·취소 좌석 복원(M18)은 가짜 DAO로 본다 (DB 없이)
public class BookingManagerCancelTest {

    private static class FakeBookingDAO extends BookingDAO {
        BookingResponse booking = bookingOf(BookingStatus.CONFIRMED, null);
        int deadlineState = 0;
        int cancelledRows = 1;
        int seatRows = 2;
        String cancelledAccount;
        boolean seatUpdated;

        List<DueReopen> due = new ArrayList<>();
        List<Long> opened = new ArrayList<>();
        List<Long> restoredPerformances = new ArrayList<>();
        int openedRows = 1;
        int restoredSeats = 3;

        @Override
        public BookingResponse selectBookingDetail(Long bookingId, Long memberId) {
            return booking;
        }

        @Override
        public int selectCancelDeadlineState(JDBCUtil jdbcUtil, Long bookingId, Long memberId) {
            return deadlineState;
        }

        @Override
        public int updateBookingStatusToCancelled(
                JDBCUtil jdbcUtil, Long bookingId, Long memberId, String refundAccount) {
            cancelledAccount = refundAccount;
            if (cancelledRows == 1) {
                booking = bookingOf(BookingStatus.CANCELED, refundAccount);
            }
            return cancelledRows;
        }

        @Override
        public int updateSeatStatusToCancelWaiting(
                JDBCUtil jdbcUtil, Long bookingId, Long memberId) {
            seatUpdated = true;
            return seatRows;
        }

        @Override
        public List<DueReopen> selectDueReopens(JDBCUtil jdbcUtil) {
            return due;
        }

        @Override
        public int markScheduleOpened(JDBCUtil jdbcUtil, long scheduleId) {
            opened.add(scheduleId);
            return openedRows;
        }

        @Override
        public int restoreCancelPendingSeats(JDBCUtil jdbcUtil, long performanceId) {
            restoredPerformances.add(performanceId);
            return restoredSeats;
        }
    }

    private static BookingResponse bookingOf(BookingStatus status, String refundAccount) {
        BookingResponse booking = new BookingResponse();
        booking.setBookingId(10L);
        booking.setBookingStatus(status);
        booking.setRefundAccount(refundAccount);
        return booking;
    }

    private final FakeBookingDAO bookingDAO = new FakeBookingDAO();
    private final BookingManager bookingManager = new BookingManager(bookingDAO, null, null);
    
    private ErrorCode cancelError(String refundAccount) {
        return assertThrows(
                ApiException.class,
                () -> bookingManager.cancel(1L, 10L, refundAccount)
        ).getErrorCode();
    }

    // M16 상세

    @Test
    public void 결제_완료_예매와_결제_후_취소한_예매는_상세가_보인다() {
        assertEquals(
                BookingStatus.CONFIRMED,
                bookingManager.findBooking(1L, 10L).getBookingStatus()
        );

        bookingDAO.booking = bookingOf(BookingStatus.CANCELED, "국민 111-222-333444");

        assertEquals(
                BookingStatus.CANCELED,
                bookingManager.findBooking(1L, 10L).getBookingStatus()
        );
    }

    @Test
    public void 없는_예매_선점중_예매_환불계좌_없는_취소_예매는_상세가_NOT_FOUND() {
        bookingDAO.booking = null;

        assertEquals(
                ErrorCode.NOT_FOUND,
                assertThrows(ApiException.class,
                        () -> bookingManager.findBooking(1L, 10L)).getErrorCode()
        );

        bookingDAO.booking = bookingOf(BookingStatus.WAITING_PAYMENT, null);

        assertEquals(
                ErrorCode.NOT_FOUND,
                assertThrows(ApiException.class,
                        () -> bookingManager.findBooking(1L, 10L)).getErrorCode()
        );

        bookingDAO.booking = bookingOf(BookingStatus.CANCELED, null);

        assertEquals(
                ErrorCode.NOT_FOUND,
                assertThrows(ApiException.class,
                        () -> bookingManager.findBooking(1L, 10L)).getErrorCode()
        );
    }

    // M17 취소

    @Test
    public void 취소하면_환불_계좌_앞뒤_공백을_지우고_예매와_좌석을_바꾼_뒤_취소된_예매를_돌려준다() {
        BookingResponse result =
                bookingManager.cancel(1L, 10L, "  국민 111-222-333444  ");

        assertEquals("국민 111-222-333444", bookingDAO.cancelledAccount);
        assertTrue(bookingDAO.seatUpdated);
        assertEquals(BookingStatus.CANCELED, result.getBookingStatus());
        assertEquals("국민 111-222-333444", result.getRefundAccount());
    }

    @Test
    public void 환불_계좌가_비었거나_너무_길면_BAD_REQUEST이고_아무것도_바꾸지_않는다() {
        assertEquals(ErrorCode.BAD_REQUEST, cancelError(null));
        assertEquals(ErrorCode.BAD_REQUEST, cancelError("   "));
        assertEquals(
                ErrorCode.BAD_REQUEST,
                cancelError("1".repeat(BookingManager.MAX_REFUND_ACCOUNT_LENGTH + 1))
        );
        assertNull(bookingDAO.cancelledAccount);
    }

    @Test
    public void 없는_예매나_남의_예매는_NOT_FOUND() {
        bookingDAO.booking = null;

        assertEquals(ErrorCode.NOT_FOUND, cancelError("국민 111"));
        assertNull(bookingDAO.cancelledAccount);
    }

    @Test
    public void 이미_취소됐거나_결제_전_예매는_BOOKING_NOT_CANCELABLE() {
        bookingDAO.booking = bookingOf(BookingStatus.CANCELED, "국민 111");

        assertEquals(
                ErrorCode.BOOKING_NOT_CANCELABLE,
                cancelError("국민 111")
        );

        bookingDAO.booking = bookingOf(BookingStatus.WAITING_PAYMENT, null);

        assertEquals(
                ErrorCode.BOOKING_NOT_CANCELABLE,
                cancelError("국민 111")
        );
        assertNull(bookingDAO.cancelledAccount);
    }

    @Test
    public void 취소_기한이_지나면_CANCEL_DEADLINE_PASSED이고_아무것도_바꾸지_않는다() {
        bookingDAO.deadlineState = 1;

        assertEquals(
                ErrorCode.CANCEL_DEADLINE_PASSED,
                cancelError("국민 111")
        );
        assertNull(bookingDAO.cancelledAccount);
    }

    @Test
    public void 동시에_취소해_예매_UPDATE가_0행이면_BOOKING_NOT_CANCELABLE이고_좌석은_건드리지_않는다() {
        bookingDAO.cancelledRows = 0;

        assertEquals(
                ErrorCode.BOOKING_NOT_CANCELABLE,
                cancelError("국민 111")
        );
        assertTrue(!bookingDAO.seatUpdated);
    }

    @Test
    public void 바꿀_좌석이_없으면_INTERNAL_ERROR로_되돌린다() {
        bookingDAO.seatRows = 0;

        assertEquals(ErrorCode.INTERNAL_ERROR, cancelError("국민 111"));
    }

    // M18 복원

    @Test
    public void 재오픈_시각이_지난_일정마다_일정을_열고_그_공연의_취소_대기_좌석을_복원한다() {
        bookingDAO.due.add(new BookingDAO.DueReopen(1L, 100L));
        bookingDAO.due.add(new BookingDAO.DueReopen(2L, 200L));

        int restored = bookingManager.restoreCancelledSeats();

        assertEquals(List.of(1L, 2L), bookingDAO.opened);
        assertEquals(List.of(100L, 200L), bookingDAO.restoredPerformances);
        assertEquals(6, restored);
    }

    @Test
    public void 다른_실행이_먼저_처리한_일정은_복원하지_않는다() {
        bookingDAO.due.add(new BookingDAO.DueReopen(1L, 100L));
        bookingDAO.openedRows = 0;

        int restored = bookingManager.restoreCancelledSeats();

        assertEquals(0, restored);
        assertTrue(bookingDAO.restoredPerformances.isEmpty());
    }

    @Test
    public void 복원할_일정이_없으면_0() {
        assertEquals(0, bookingManager.restoreCancelledSeats());
    }
}
