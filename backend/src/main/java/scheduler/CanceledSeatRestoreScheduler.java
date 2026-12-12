package scheduler;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import model.manager.BookingManager;

// M18 재오픈 시각이 지난 공연의 취소 대기 좌석을 예매 가능으로 되돌린다
@Component
public class CanceledSeatRestoreScheduler {
    private static final Logger log = LoggerFactory.getLogger(CanceledSeatRestoreScheduler.class);
    private final BookingManager bookingManager;

    public CanceledSeatRestoreScheduler(BookingManager bookingManager) {
        this.bookingManager = bookingManager;
    }

    /** 이전 실행이 끝난 뒤 30초 후 재실행 (겹쳐 실행되지 않음) */
    @Scheduled(fixedDelay = 30_000)
    public void restoreCancelledSeats() {
        try {
            int n = bookingManager.restoreCancelledSeats();
            if (n > 0) log.info("취소 좌석 복원: {}석", n);
        } catch (Exception e) {
            log.error("취소 좌석 복원 스케줄러 오류", e);
        }
    }
}
