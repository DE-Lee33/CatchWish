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
    private final Map<ReservationKey, Reservation> reservations = new HashMap<>();
    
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
                schedule(new ReservationKey(opening.performanceId(), OpenType.GENERAL),
                        opening.openAt());            }
        } catch (Exception e) {
            log.error("일반예매 오픈 알림 예약 복원 실패", e);
        }
        
        try {
            for (BookingOpenTime opening : notificationManager.findFuturePresaleOpenTimes()) {
                schedule(new ReservationKey(opening.performanceId(), OpenType.PRESALE),
                        opening.openAt());
            }
        } catch (Exception e) {
            log.error("선예매 오픈 알림 예약 복원 실패", e);
        }
    }

    // 공연 등록이 커밋된 뒤 일반예매와 선예매 예약을 각각 갱신한다.
    public synchronized void reschedule(long performanceId) {
        try {
            replaceReservation(new ReservationKey(performanceId, OpenType.GENERAL),
                    notificationManager.findFutureBookingOpenTime(performanceId));
        } catch (Exception e) {
            log.error("일반예매 알림 예약 실패 performanceId={}", performanceId, e);
        }
        
        try {
            replaceReservation(new ReservationKey(performanceId, OpenType.PRESALE),
                    notificationManager.findFuturePresaleOpenTime(performanceId));
        } catch (Exception e) {
            log.error("선예매 알림 예약 실패 performanceId={}", performanceId, e);
        }
    }
    
    private void replaceReservation(ReservationKey key, Timestamp openAt) {
        Reservation previous = reservations.remove(key);
        if (previous != null) {
            previous.future().cancel(false);
        }

        // 선예매 설정이 없거나 이미 오픈했다면 예약할 시각이 없다.
        if (openAt != null) {
            schedule(key, openAt);
        }
    }

    // 지정한 오픈 시각에 딱 한 번 실행할 작업을 등록한다.
    // 이 메서드는 start() 또는 reschedule()이 잠금을 잡은 상태에서 호출한다.
    private void schedule(ReservationKey key, Timestamp openAt) {
        Object token = new Object();
        ScheduledFuture<?> future = taskScheduler.schedule(
                () -> publishIfCurrent(key, openAt, token),
                openAt.toInstant());

        reservations.put(key, new Reservation(token, future));
    }

    private void publishIfCurrent(ReservationKey key, Timestamp openAt, Object token) {
        synchronized (this) {
            Reservation current = reservations.get(key);

            // 취소되었거나 새 오픈 시각으로 교체된 예약이면 실행을 끝낸다.
            if (current == null || current.token() != token) {
                return;
            }

            reservations.remove(key);
        }

        try {
            if (key.type() == OpenType.PRESALE) {
                notificationManager.publishPresaleOpenNotifications(
                        key.performanceId(), openAt);
            } else {
                notificationManager.publishBookingOpenNotifications(
                        key.performanceId(), openAt);
            }
        } catch (Exception e) {
            log.error("오픈 알림 발송 실패 performanceId={}, type={}",
                    key.performanceId(), key.type(), e);
        }    }

    @Override
    public synchronized void destroy() {
        // 서버 종료 시 대기 중인 예약을 정리한다.
        reservations.clear();
        taskScheduler.shutdown();
    }

    private enum OpenType { GENERAL, PRESALE }
    private record ReservationKey(long performanceId, OpenType type) {}
    private record Reservation(Object token, ScheduledFuture<?> future) {}
}