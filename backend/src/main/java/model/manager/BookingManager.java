package model.manager;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.BookingDAO;
import model.dao.JDBCUtil;
import model.dao.PresaleCodeDAO;
import model.domain.enums.BookingStatus;
import model.dto.BookingHoldResponse;
import model.dto.BookingResponse;
import model.dto.BookingResponseDTO;

@Service
public class BookingManager {
    private static final Logger log = LoggerFactory.getLogger(BookingManager.class);

    private final BookingDAO bookingDAO;
    private final SeatManager seatManager;
    private final PresaleCodeDAO presaleCodeDAO;

    public BookingManager(BookingDAO bookingDAO, SeatManager seatManager, PresaleCodeDAO presaleCodeDAO) {
        this.bookingDAO = bookingDAO;
        this.seatManager = seatManager;
        this.presaleCodeDAO = presaleCodeDAO;
    }

    /** 좌석 선점 */
    public BookingHoldResponse hold(Long memberId, Long performanceId, List<Long> seatIds) {
        if (seatIds == null || seatIds.isEmpty()
                || new HashSet<>(seatIds).size() != seatIds.size()) {
            throw new ApiException(ErrorCode.BAD_REQUEST);
        }

        JDBCUtil j = new JDBCUtil();
        try {
            // 1) 승인·예매 오픈 확인 (선예매 여부 반환)
            boolean presale = checkEntry(j, memberId, performanceId);

            // 2) 이 회원의 같은 공연 기존 선점은 해제 (뒤로 가기 후 재선택 대응)
            for (Long oldId : bookingDAO.selectWaitingBookingIds(j, memberId, performanceId)) {
                if (bookingDAO.cancelWaitingBooking(j, oldId) == 1) {
                    seatManager.releaseSeats(j, oldId);
                }
            }

            // 3) 매수 제한: 이미 확정한 매수 + 이번 요청 매수
            int max = bookingDAO.selectMaxTicketsPerMember(j, performanceId);
            if (max < 0) throw new ApiException(ErrorCode.NOT_FOUND, "공연을 찾을 수 없습니다.");

            boolean presaleLimited = false;
            if (presale) {                                  // 선예매 중이면 코드의 SEAT_LIMIT도 적용
                Integer seatLimit = bookingDAO.selectPresaleSeatLimit(j, memberId, performanceId);
                if (seatLimit == null) {
                    log.warn("선예매 코드 SEAT_LIMIT 조회 실패 memberId={} performanceId={}", memberId, performanceId);
                } else if (seatLimit < max) {
                    max = seatLimit;
                    presaleLimited = true;
                }
            }

            int already = bookingDAO.countConfirmedSeats(j, memberId, performanceId);
            if (already + seatIds.size() > max) {
                throw new ApiException(ErrorCode.MAX_TICKETS_EXCEEDED,
                        (presaleLimited ? "선예매는 최대 " : "최대 ") + max + "매까지 예매 가능합니다.");
            }

            // 4) 예매 생성(W, HOLD_EXPIRES_AT 포함) + 좌석 선점. 중복 선점이면 예외 → 롤백
            Long bookingId = bookingDAO.insertHoldBooking(j, memberId, performanceId);
            seatManager.holdSeats(j, performanceId, bookingId, seatIds);

            int remaining = bookingDAO.selectRemainingSeconds(j, bookingId);
            j.commit();

            return new BookingHoldResponse(bookingId, performanceId, seatIds.stream().sorted().toList(),
                    System.currentTimeMillis() + remaining * 1000L, remaining);

        } catch (ApiException e) {
            rollbackQuietly(j);
            throw e;
        } catch (Exception e) {
            rollbackQuietly(j);
            log.error("좌석 선점 중 오류", e);
            throw new ApiException(ErrorCode.INTERNAL_ERROR);
        } finally {
            j.close();
        }
    }

    /**
     * M7 예매 내역. 결제 완료(C)만 좌석과 함께 최근 예매 순으로 돌려준다.
     * 선점만 하고 시간이 지난 예매도 취소(X)로 쌓여서, 그대로 보여 주면 목록이 지저분해진다.
     */
    // ponytail: 예매마다 상세 조회 1번(N+1). 회원 한 명의 예매는 몇 건이라 괜찮고, 많아지면 좌석까지 한 번에 묶는 쿼리로 바꾼다
    public List<BookingResponse> findMyBookings(Long memberId) {
        try {
            List<BookingResponse> bookings = new ArrayList<>();
            for (BookingResponseDTO booking : bookingDAO.selectBookingsByMemberId(memberId)) {
                if (booking.getBookingStatus() == BookingStatus.CONFIRMED) {
                    bookings.add(bookingDAO.selectBookingDetail(booking.getBookingId(), memberId));
                }
            }
            return bookings;
        } catch (Exception e) {
            log.error("예매 내역 조회 중 오류 memberId={}", memberId, e);
            throw new ApiException(ErrorCode.INTERNAL_ERROR);
        }
    }

    /**
     * M16 예매 상세. 결제 완료(C) 예매와, 결제 후 취소한(환불 계좌가 남은 X) 예매만 보여 준다.
     * 남의 예매·없는 예매·선점만 하다 만료된 예매는 구분하지 않고 모두 404 (예매 번호가 있는지 알려 주지 않는다)
     */
    public BookingResponse findBooking(Long memberId, Long bookingId) {
        try {
            BookingResponse booking = bookingDAO.selectBookingDetail(bookingId, memberId);
            if (booking == null || !isBookingHistory(booking)) {
                throw new ApiException(ErrorCode.NOT_FOUND, "예매 내역을 찾을 수 없습니다.");
            }
            return booking;
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            log.error("예매 상세 조회 중 오류 bookingId={} memberId={}", bookingId, memberId, e);
            throw new ApiException(ErrorCode.INTERNAL_ERROR);
        }
    }

    // 환불 계좌 컬럼 길이를 확인하지 못해 보수적으로 50자로 막는다 (DB 오류로 500이 나지 않게)
    static final int MAX_REFUND_ACCOUNT_LENGTH = 50;

    /**
     * M17 예매 취소: 예매 C→X(+환불 계좌), 좌석 B→C(취소 대기)를 한 트랜잭션으로 처리한다.
     * 좌석은 바로 풀리지 않고, 재오픈 시각에 restoreCancelledSeats()가 예매 가능(A)으로 되돌린다.
     * 결제(PAYMENT) 상태는 바꾸지 않는다: 결제 취소 코드가 DB에 없다 (docs/STATUS_CODES.md)
     */
    public BookingResponse cancel(Long memberId, Long bookingId, String refundAccount) {
        String account = refundAccount == null ? "" : refundAccount.trim();
        if (bookingId == null || account.isEmpty() || account.length() > MAX_REFUND_ACCOUNT_LENGTH) {
            throw new ApiException(ErrorCode.BAD_REQUEST,
                    "환불 계좌를 " + MAX_REFUND_ACCOUNT_LENGTH + "자 이내로 입력해 주세요.");
        }

        JDBCUtil j = new JDBCUtil();
        try {
            // 1) 내 예매인지, 결제 완료 상태인지. 남의 예매·없는 예매는 404로 묶는다
            BookingResponse booking = bookingDAO.selectBookingDetail(bookingId, memberId);
            if (booking == null) {
                throw new ApiException(ErrorCode.NOT_FOUND, "예매 내역을 찾을 수 없습니다.");
            }
            if (booking.getBookingStatus() != BookingStatus.CONFIRMED) {
                throw new ApiException(ErrorCode.BOOKING_NOT_CANCELABLE);
            }
            // 2) 취소 기한 (DB 시간 기준)
            if (bookingDAO.selectCancelDeadlineState(j, bookingId, memberId) != 0) {
                throw new ApiException(ErrorCode.CANCEL_DEADLINE_PASSED);
            }
            // 3) 예매 C→X. 조건부 UPDATE라 더블클릭·동시 요청이면 한쪽은 0행 → 이미 취소된 예매로 처리
            if (bookingDAO.updateBookingStatusToCancelled(j, bookingId, memberId, account) == 0) {
                throw new ApiException(ErrorCode.BOOKING_NOT_CANCELABLE);
            }
            // 4) 좌석 B→C. 확정된 예매인데 바꿀 좌석이 없으면 데이터가 이상한 것이라 되돌린다
            //    (예매를 먼저 X로 바꿔야 이 UPDATE의 조건이 맞는다. 순서를 바꾸지 말 것)
            if (bookingDAO.updateSeatStatusToCancelWaiting(j, bookingId, memberId) == 0) {
                throw new IllegalStateException("취소 대기로 바꿀 좌석이 없습니다 bookingId=" + bookingId);
            }
            j.commit();
        } catch (ApiException e) {
            rollbackQuietly(j);
            throw e;
        } catch (Exception e) {
            rollbackQuietly(j);
            log.error("예매 취소 중 오류 bookingId={} memberId={}", bookingId, memberId, e);
            throw new ApiException(ErrorCode.INTERNAL_ERROR);
        } finally {
            j.close();
        }
        return findBooking(memberId, bookingId);
    }

    /**
     * M18 취소 좌석 복원 (스케줄러가 호출). 재오픈 시각이 지난 일정마다
     * 일정 P→O 와 그 공연의 취소 대기(C) 좌석 → 예매 가능(A)을 한 트랜잭션으로 처리한다. 복원한 좌석 수 반환.
     * 일정 단위로 commit해서 한 공연이 실패해도 다른 공연에 영향이 없다.
     */
    public int restoreCancelledSeats() {
        int restored = 0;
        JDBCUtil j = new JDBCUtil();
        try {
            for (BookingDAO.DueReopen due : bookingDAO.selectDueReopens(j)) {
                try {
                    // 다른 실행이 먼저 처리했으면 0행 → 건너뛴다
                    if (bookingDAO.markScheduleOpened(j, due.scheduleId()) == 1) {
                        restored += bookingDAO.restoreCancelPendingSeats(j, due.performanceId());
                    }
                    j.commit();
                } catch (Exception e) {
                    rollbackQuietly(j);
                    log.error("취소 좌석 복원 실패 scheduleId={}", due.scheduleId(), e);
                }
            }
        } catch (Exception e) {
            rollbackQuietly(j);
            log.error("취소표 재오픈 일정 조회 실패", e);
            throw new ApiException(ErrorCode.INTERNAL_ERROR);
        } finally {
            j.close();
        }
        return restored;
    }

    // 예매 내역·상세에 보여 줄 예매: 결제 완료(C), 또는 결제 후 취소(X + 환불 계좌 있음)
    private static boolean isBookingHistory(BookingResponse booking) {
        BookingStatus status = booking.getBookingStatus();
        if (status == BookingStatus.CONFIRMED) return true;
        return status == BookingStatus.CANCELED
                && booking.getRefundAccount() != null && !booking.getRefundAccount().isBlank();
    }
    
    /** 홀드 만료 처리 (스케줄러가 호출). 만료 처리한 예매 수 반환 */
    public int expireHolds() {
        int count = 0;
        JDBCUtil j = new JDBCUtil();
        try {
            List<Long> ids = bookingDAO.selectExpiredWaitingIds(j);
            for (Long id : ids) {
                try {
                    // 조건부 UPDATE: 그 사이 결제 확정됐다면 0행 → 좌석도 건드리지 않음
                    if (bookingDAO.cancelWaitingBooking(j, id) == 1) {
                        seatManager.releaseSeats(j, id);
                        count++;
                    }
                    j.commit();                       // 예매 단위 commit → 한 건 실패가 다른 건에 영향 없음
                } catch (Exception e) {
                    rollbackQuietly(j);
                    log.error("홀드 만료 처리 실패 bookingId={}", id, e);
                }
            }
        } catch (Exception e) {
            log.error("홀드 만료 목록 조회 실패", e);
            throw new ApiException(ErrorCode.INTERNAL_ERROR);
        } finally {
            j.close();
        }
        return count;
    }

    /**
     * 승인된 공연(A)이고 예매 오픈 시각이 지났을 것. 선예매 인증 회원은 오픈 전에도 가능.
     * @return true면 오픈 전 선예매로 들어온 것 (SEAT_LIMIT 적용 대상)
     */
    private boolean checkEntry(JDBCUtil j, Long memberId, Long performanceId) throws Exception {
        BookingDAO.PerformanceEntryInfo info = bookingDAO.selectEntryInfo(j, performanceId);
        if (info == null || !"A".equals(info.approvalStatus())) {
            throw new ApiException(ErrorCode.NOT_FOUND, "공연을 찾을 수 없습니다.");
        }
        if (info.open()) return false;
        if (!presaleCodeDAO.isVerified(memberId, performanceId)) {
            throw new ApiException(ErrorCode.BOOKING_NOT_OPEN);
        }
        return true;   // 오픈 전 선예매로 들어옴
    }

    private void rollbackQuietly(JDBCUtil j) {
        try { j.rollback(); } catch (Exception ignore) { }
    }
}
