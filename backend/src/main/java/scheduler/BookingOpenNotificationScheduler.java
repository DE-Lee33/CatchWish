package scheduler;

import java.sql.Timestamp;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ScheduledFuture;

import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.InitializingBean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Component;

import model.dao.NotificationDAO.BookingOpenTime;
import model.manager.NotificationManager;

@Component
public class BookingOpenNotificationScheduler implements InitializingBean, DisposableBean {
    private static final Logger log =
            LoggerFactory.getLogger(BookingOpenNotificationScheduler.class);

    private final NotificationManager notificationManager;
    private final ThreadPoolTaskScheduler taskScheduler = new ThreadPoolTaskScheduler();

    // 공연 번호별로 현재 예약된 발송 작업을 보관한다.
    private final Map<Long, Reservation> reservations = new HashMap<>();

    public BookingOpenNotificationScheduler(NotificationManager notificationManager) {
        this.notificationManager = notificationManager;
    }

    @Override
    public synchronized void afterPropertiesSet() {
        taskScheduler.setThreadNamePrefix("booking-open-");
        taskScheduler.setRemoveOnCancelPolicy(true);
        taskScheduler.initialize();

        // 서버가 꺼져 있는 동안 지난 오픈 건은 제외하고 미래 예약만 복원한다.
        try {
            for (BookingOpenTime opening : notificationManager.findFutureBookingOpenTimes()) {
                schedule(opening.performanceId(), opening.openAt());
            }
        } catch (Exception e) {
            log.error("예매 오픈 알림 예약 복원 실패", e);
        }
    }

    // 공연 등록이나 오픈 시각 수정 트랜잭션이 커밋된 뒤 호출한다.
    public synchronized void reschedule(long performanceId) {
        try {
            Timestamp openAt = notificationManager.findFutureBookingOpenTime(performanceId);

            // 기존 예약을 취소하고, 변경된 오픈 시각이 미래라면 새로 예약한다.
            Reservation previous = reservations.remove(performanceId);
            if (previous != null) {
                previous.future().cancel(false);
            }

            if (openAt != null) {
                schedule(performanceId, openAt);
            }
        } catch (Exception e) {
            log.error("예매 오픈 알림 예약 실패 performanceId={}", performanceId, e);
        }
    }

    // 지정한 오픈 시각에 딱 한 번 실행할 작업을 등록한다.
    // 이 메서드는 start() 또는 reschedule()이 잠금을 잡은 상태에서 호출한다.
    private void schedule(long performanceId, Timestamp openAt) {
        Object token = new Object();
        ScheduledFuture<?> future = taskScheduler.schedule(
                () -> publishIfCurrent(performanceId, openAt, token),
                openAt.toInstant());

        reservations.put(performanceId, new Reservation(token, future));
    }

    private void publishIfCurrent(long performanceId, Timestamp openAt, Object token) {
        synchronized (this) {
            Reservation current = reservations.get(performanceId);

            // 취소되었거나 새 오픈 시각으로 교체된 예약이면 실행을 끝낸다.
            if (current == null || current.token() != token) {
                return;
            }

            reservations.remove(performanceId);
        }

        // DB에서 승인 상태와 오픈 시각을 확인한 뒤, 오픈 전에 찜한 회원에게 저장한다.
        try {
            notificationManager.publishBookingOpenNotifications(performanceId, openAt);
        } catch (Exception e) {
            log.error("예매 오픈 알림 발송 실패 performanceId={}", performanceId, e);
        }
    }

    @Override
    public synchronized void destroy() {
        // 서버 종료 시 대기 중인 예약을 정리한다.
        reservations.clear();
        taskScheduler.shutdown();
    }

    private record Reservation(Object token, ScheduledFuture<?> future) {}
}