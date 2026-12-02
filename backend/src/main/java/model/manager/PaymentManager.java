package model.manager;

import java.util.Set;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.BookingDAO;
import model.dao.BookingSeatDAO;
import model.dao.JDBCUtil;
import model.dao.PaymentDAO;
import model.dto.BookingResponse;
import model.dto.PaymentRequestDTO;
import model.dto.PaymentResponse;

@Service
public class PaymentManager {
    private static final Logger log = LoggerFactory.getLogger(PaymentManager.class);

    // 결제 화면의 선택지와 같다. PAYMENT_METHOD에 아무 문자열이나 들어가지 않게 서버에서 한 번 더 막는다
    static final Set<String> PAYMENT_METHODS = Set.of("CARD", "BANK_TRANSFER");

    private final BookingDAO bookingDAO;
    private final BookingSeatDAO bookingSeatDAO;
    private final PaymentDAO paymentDAO;

    public PaymentManager(BookingDAO bookingDAO, BookingSeatDAO bookingSeatDAO, PaymentDAO paymentDAO) {
        this.bookingDAO = bookingDAO;
        this.bookingSeatDAO = bookingSeatDAO;
        this.paymentDAO = paymentDAO;
    }

    // M23 결제 확정: 예매·좌석·결제 세 테이블을 한 연결(JDBCUtil 하나)에서 바꾸고 한 번에 commit한다.
    // 하나라도 실패하면 rollback해서 "결제는 됐는데 좌석은 풀림" 같은 반쪽 상태가 남지 않는다
    public PaymentResponse pay(long memberId, Long bookingId, String paymentMethod) {
        // Set.of는 contains(null)에서 예외를 던져서 null을 먼저 거른다
        if (bookingId == null || paymentMethod == null || !PAYMENT_METHODS.contains(paymentMethod)) {
            throw new ApiException(ErrorCode.BAD_REQUEST);
        }

        JDBCUtil j = new JDBCUtil();
        try {
            // 0) 결제 후 대기열 자리를 거두려면 공연 번호가 필요하다. 남의 예매·없는 예매는 null이라 1)과 같은 오류로 묶는다
            BookingResponse booking = bookingDAO.selectBookingDetail(bookingId, memberId);
            if (booking == null) {
                throw new ApiException(ErrorCode.HOLD_EXPIRED);
            }
            // 1) 예매 W→C. 조건(내 예매, W, 만료 전)이 하나라도 안 맞으면 0행.
            //    홀드 만료 스케줄러도 같은 행을 "W일 때만" 바꾸므로, 동시에 오면 Oracle 행 잠금으로 한쪽이 기다렸다가 0행이 된다
            //    예매를 좌석보다 먼저 바꾸는 순서도 스케줄러(예매 → 좌석)와 같아 서로 잠금을 기다리는 교착이 안 생긴다
            if (bookingDAO.updateBookingStatusToConfirmed(j, bookingId, memberId) == 0) {
                throw new ApiException(ErrorCode.HOLD_EXPIRED);
            }
            // 2) 좌석 H→B. 예매가 살아 있으면 좌석도 H여야 하지만, 아니면 확정하지 않고 되돌린다
            if (bookingSeatDAO.updateSeatsToBooked(j, bookingId) == 0) {
                throw new ApiException(ErrorCode.HOLD_EXPIRED);
            }
            // 3) 결제 기록. 모의 결제라 바로 승인: 대기(P)로 넣고 같은 트랜잭션에서 완료(C)로 바꾼다
            long amount = bookingSeatDAO.selectTotalPrice(j, bookingId);
            String transactionId = "MOCK-" + UUID.randomUUID();
            paymentDAO.insertPayment(j, new PaymentRequestDTO(bookingId, amount, paymentMethod, transactionId));
            paymentDAO.updatePaymentSuccess(j, bookingId, transactionId);

            j.commit();
            return new PaymentResponse(bookingId, booking.getPerformanceId(), amount, paymentMethod);
        } catch (ApiException e) {
            rollbackQuietly(j);
            throw e;
        } catch (Exception e) {
            rollbackQuietly(j);
            log.error("결제 확정 중 오류 bookingId={}", bookingId, e);
            throw new ApiException(ErrorCode.INTERNAL_ERROR);
        } finally {
            j.close();
        }
    }

    private void rollbackQuietly(JDBCUtil j) {
        try {
            j.rollback();
        } catch (Exception ignore) {
            // 이미 실패를 처리하는 중이라 롤백 실패는 원래 오류를 덮지 않게 무시한다
        }
    }
}
