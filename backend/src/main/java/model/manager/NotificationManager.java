package model.manager;

import java.util.List;
import java.sql.SQLException;
import java.util.HashSet;
import java.util.Set;
import java.sql.Timestamp;

import model.dao.JDBCUtil;
import model.domain.Wishlist;
import model.dao.NotificationDAO;
import model.domain.Notification;
import model.dao.NotificationDAO.BookingOpenTime;
import model.dto.NotificationResponse;

import org.springframework.stereotype.Service;

@Service
public class NotificationManager {
    private final NotificationDAO notificationDAO;

    public NotificationManager(NotificationDAO notificationDAO) {
        this.notificationDAO = notificationDAO;
    }

    // 로그인한 회원의 알림 목록을 최신순으로 조회(M32-1)
    public List<NotificationResponse> getNotifications(long memberId) {
        return notificationDAO.selectNotificationDetailsByMemberId(memberId);
    }
    
    // 취소 대기 구역에 해당하는 위시리스트에 재오픈 알림을 생성(M28)
    public void createCancelTicketNotifications(
            JDBCUtil jdbcUtil, long performanceId, long scheduleId) throws Exception {
        List<Long> sectorIds =
                notificationDAO.selectCancelPendingSectorIds(jdbcUtil, performanceId);
        Set<Long> notifiedWishlistIds = new HashSet<>();

        for (Long sectorId : sectorIds) {
            List<Wishlist> targets =
                    notificationDAO.selectWishlistTargets(jdbcUtil, scheduleId, sectorId);

            for (Wishlist wishlist : targets) {
                long wishlistId = wishlist.getWishlistId();

                // 공연 전체 찜은 여러 구역에서 조회돼도 일정당 한 번만 처리한다.
                if (!notifiedWishlistIds.add(wishlistId)) {
                    continue;
                }

                int published = notificationDAO.publishPendingCancelNotification(
                        jdbcUtil, scheduleId, wishlistId);

                if (published == 1) {
                    continue;
                }
                if (published > 1) {
                    throw new SQLException("같은 위시리스트의 대기 알림이 중복되어 있습니다.");
                }

                Notification notification = new Notification();
                notification.setNotificationType("CANCEL");
                notification.setMemberId(wishlist.getMemberId());
                notification.setWishlistId(wishlistId);
                notification.setCanceledTicketScheduleId(scheduleId);

                if (notificationDAO.insertNotification(jdbcUtil, notification) != 1) {
                    throw new SQLException("취소표 알림을 저장하지 못했습니다.");
                }

                if (notificationDAO.publishPendingCancelNotification(
                        jdbcUtil, scheduleId, wishlistId) != 1) {
                    throw new SQLException("취소표 알림을 발송 완료로 변경하지 못했습니다.");
                }
            }
        }
    }
    
    private static final org.slf4j.Logger log =
            org.slf4j.LoggerFactory.getLogger(NotificationManager.class);

    // 서버가 다시 시작될 때 복원할 미래 오픈 예약을 조회한다.
    public List<BookingOpenTime> findFutureBookingOpenTimes() throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            return notificationDAO.findFutureBookingOpenTimes(jdbcUtil);
        } finally {
            jdbcUtil.close();
        }
    }

    // 등록 또는 수정된 공연 한 건의 예약 시각을 조회한다.
    public Timestamp findFutureBookingOpenTime(long performanceId) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            return notificationDAO.findFutureBookingOpenTime(jdbcUtil, performanceId);
        } finally {
            jdbcUtil.close();
        }
    }

    // 예약된 공연 한 건을 처리한다.
    // 공연 행을 잠그는 작업과 알림 저장을 같은 트랜잭션으로 묶는다.
    public void publishBookingOpenNotifications(long performanceId, Timestamp openAt)
            throws Exception {
        JDBCUtil tx = new JDBCUtil();

        try {
            if (notificationDAO.lockOpenBookingPerformance(tx, performanceId, openAt)) {
                notificationDAO.insertBookingOpenNotifications(tx, performanceId, openAt);
            }
            tx.commit();
        } catch (Exception e) {
            try {
                tx.rollback();
            } catch (SQLException rollbackError) {
                e.addSuppressed(rollbackError);
            }
            throw e;
        } finally {
            tx.close();
        }
    }
    
    // DAO가 알림 번호와 로그인 회원 번호가 모두 일치할 때만 수정한다.
    public void markNotificationRead(long notificationId, long memberId) {
        notificationDAO.updateReadStatus(notificationId, memberId);
    }
    
    // 공연 등록이 끝난 뒤 스케줄러가 예약할 선예매 시작 시각을 가져온다.
    public Timestamp findFuturePresaleOpenTime(long performanceId) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            return notificationDAO.findFuturePresaleOpenTime(jdbcUtil, performanceId);
        } finally {
            jdbcUtil.close();
        }
    }

    // 예약 시각에 실행된다. 발송 조건을 확인하고 같은 연결에서 알림을 저장한다.
    public void publishPresaleOpenNotifications(long performanceId, Timestamp openAt)
            throws Exception {
        JDBCUtil tx = new JDBCUtil();
        try {
            if (notificationDAO.lockPresaleOpenPerformance(tx, performanceId, openAt)) {
                notificationDAO.insertOpenNotifications(
                        tx, performanceId, openAt, "PRESALE_OPEN");
            }
            tx.commit();
        } catch (Exception e) {
            try {
                tx.rollback();
            } catch (SQLException rollbackError) {
                e.addSuppressed(rollbackError);
            }
            throw e;
        } finally {
            tx.close();
        }
    }
    
    public List<BookingOpenTime> findFuturePresaleOpenTimes() throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            return notificationDAO.findFuturePresaleOpenTimes(jdbcUtil);
        } finally {
            jdbcUtil.close();
        }
    }
}