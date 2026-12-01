package model.dao;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Repository;

import model.domain.Notification;
import model.domain.Wishlist;
import model.domain.enums.SendStatus;
import model.domain.enums.BookingStatus;
import model.domain.enums.SeatStatus;

@Repository
public class NotificationDAO {
    
    // 알림만 단독으로 저장할 때 사용한다.
    public int insertNotification(Notification notification) {
        JDBCUtil jdbcUtil = new JDBCUtil();

        try {
            int result = insertNotification(jdbcUtil, notification);
            jdbcUtil.commit();
            return result;
        } catch (Exception e) {
            try { jdbcUtil.rollback(); } catch (SQLException ignore) { }
            throw new RuntimeException("알림 생성 실패", e);
        } finally {
            jdbcUtil.close();
        }
    }

    // 일정과 알림을 함께 저장할 때 사용한다.
    public int insertNotification(JDBCUtil jdbcUtil, Notification notification)
            throws Exception {
        String sql = "INSERT INTO NOTIFICATION "
                + "(NOTIFICATION_ID, NOTIFICATION_TYPE, SEND_STATUS, "
                + "CREATED_AT, MEMBER_ID, IS_READ, WISHLIST_ID, "
                + "CANCELED_TICKET_SCHEDULE_ID) "
                + "VALUES (SEQ_NOTIFICATION.NEXTVAL, ?, ?, SYSDATE, ?, 'N', ?, ?)";

        Object[] params = {
                notification.getNotificationType(),
                SendStatus.NOT_SENT.getCode(),
                notification.getMemberId(),
                notification.getWishlistId(),
                notification.getCanceledTicketScheduleId()
        };

        jdbcUtil.setSqlAndParameters(sql, params);
        return jdbcUtil.executeUpdate();
    }

    // 취소표 일정에 해당하는 위시리스트 알림 대상 조회
    public List<Wishlist> selectWishlistTargets(
            JDBCUtil jdbcUtil, Long scheduleId, Long sectorId) throws Exception {
        List<Wishlist> wishlists = new ArrayList<>();

        String sql = "SELECT w.WISHLIST_ID, w.MEMBER_ID, "
                + "w.PERFORMANCE_ID, w.SECTOR_ID "
                + "FROM WISHLIST w "
                + "JOIN CANCELED_TICKET_SCHEDULE c "
                + "ON w.PERFORMANCE_ID = c.PERFORMANCE_ID "
                + "WHERE c.CANCELED_TICKET_SCHEDULE_ID = ? "
                + "AND (w.SECTOR_ID = ? OR w.SECTOR_ID IS NULL) "
                + "AND NOT EXISTS ("
                + "    SELECT 1 FROM NOTIFICATION n "
                + "    WHERE n.CANCELED_TICKET_SCHEDULE_ID = c.CANCELED_TICKET_SCHEDULE_ID "
                + "    AND n.WISHLIST_ID = w.WISHLIST_ID "
                + "    AND n.NOTIFICATION_TYPE = ? "
                + "    AND n.SEND_STATUS = ?"
                + ")";

        jdbcUtil.setSqlAndParameters(sql, new Object[]{scheduleId, sectorId, "CANCEL", SendStatus.SENT.getCode()});

        try (ResultSet rs = jdbcUtil.executeQuery()) {
            while (rs.next()) {
                Wishlist wishlist = new Wishlist();
                wishlist.setWishlistId(rs.getLong("WISHLIST_ID"));
                wishlist.setMemberId(rs.getLong("MEMBER_ID"));
                wishlist.setPerformanceId(rs.getLong("PERFORMANCE_ID"));

                long sector = rs.getLong("SECTOR_ID");
                wishlist.setSectorId(rs.wasNull() ? null : sector);
                wishlists.add(wishlist);
            }
        }

        return wishlists;
    }
    
    // 해당 공연의 취소 대기 좌석이 있는 구역 조회
    public List<Long> selectCancelPendingSectorIds(Long performanceId) {
        JDBCUtil jdbcUtil = new JDBCUtil();
        
        try {
            return selectCancelPendingSectorIds(jdbcUtil, performanceId);
        } catch (Exception e) {
            throw new RuntimeException("취소 대기 좌석 구역 조회 실패", e);
        } finally {
            jdbcUtil.close();
        }
    }
    
    // 호출한 Manager의 트랜잭션에 참여하는 구역 조회
    public List<Long> selectCancelPendingSectorIds(JDBCUtil jdbcUtil, Long performanceId)
            throws Exception {
        List<Long> sectorIds = new ArrayList<>();

        String sql = "SELECT DISTINCT s.SECTOR_ID "
                + "FROM BOOKING b "
                + "JOIN BOOKING_SEAT bs ON bs.BOOKING_ID = b.BOOKING_ID "
                + "JOIN SEAT s ON s.SEAT_ID = bs.SEAT_ID "
                + "WHERE b.PERFORMANCE_ID = ? "
                + "AND b.BOOKING_STATUS = ? "
                + "AND s.SEAT_STATUS = ? "
                + "AND s.SECTOR_ID IS NOT NULL";

        Object[] params = {
                performanceId,
                BookingStatus.CANCELED.getCode(),
                SeatStatus.CANCEL_PENDING.getCode()
        };

        jdbcUtil.setSqlAndParameters(sql, params);
        try (ResultSet rs = jdbcUtil.executeQuery()) {
            while (rs.next()) {
                sectorIds.add(rs.getLong("SECTOR_ID"));
            }
        }

        return sectorIds;
    }

    // 발송 대기 중인 알림 조회
    public List<Notification> selectPendingNotifications() {
        JDBCUtil jdbcUtil = new JDBCUtil();
        List<Notification> notifications = new ArrayList<>();

        String sql = "SELECT * FROM NOTIFICATION "
                + "WHERE SEND_STATUS = ? "
                + "ORDER BY CREATED_AT";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[]{ SendStatus.NOT_SENT.getCode() });

            ResultSet rs = jdbcUtil.executeQuery();

            while (rs.next()) {
                notifications.add(mapNotification(rs));
            }

            return notifications;

        } catch (Exception e) {
            throw new RuntimeException("발송 대기 알림 조회 실패", e);

        } finally {
            jdbcUtil.close();
        }
    }

    // 알림 발송 상태 변경
    public int updateSendStatus(
            Long notificationId, SendStatus sendStatus) {

        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql = "UPDATE NOTIFICATION "
                + "SET SEND_STATUS = ?, "
                + "SEND_AT = CASE WHEN ? = ? "
                + "THEN SYSDATE ELSE SEND_AT END "
                + "WHERE NOTIFICATION_ID = ? "
                + "AND SEND_STATUS = ?";

        Object[] params = {
                sendStatus.getCode(), sendStatus.getCode(), SendStatus.SENT.getCode(),
                notificationId, SendStatus.NOT_SENT.getCode()
        };

        try {
            jdbcUtil.setSqlAndParameters(sql, params);
            int result = jdbcUtil.executeUpdate();
            jdbcUtil.commit();
            return result;

        } catch (Exception e) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }   
            throw new RuntimeException("알림 발송 상태 변경 실패", e);

        } finally {
            jdbcUtil.close();
        }
    }

    // 회원별 알림 목록 조회
    public List<Notification> selectNotificationByMemberId(Long memberId) {
        JDBCUtil jdbcUtil = new JDBCUtil();
        List<Notification> notifications = new ArrayList<>();

        String sql = "SELECT * FROM NOTIFICATION "
                + "WHERE MEMBER_ID = ? "
                + "AND SEND_STATUS = ? "
                + "ORDER BY CREATED_AT DESC";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[]{memberId, SendStatus.SENT.getCode()});
            
            ResultSet rs = jdbcUtil.executeQuery();

            while (rs.next()) {
                notifications.add(mapNotification(rs));
            }

            return notifications;

        } catch (Exception e) {
            throw new RuntimeException("회원별 알림 조회 실패", e);

        } finally {
            jdbcUtil.close();
        }
    }

    // 회원이 알림을 읽음 처리
    public int updateReadStatus(Long notificationId, Long memberId) {
        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql = "UPDATE NOTIFICATION "
                + "SET IS_READ = 'Y' "
                + "WHERE NOTIFICATION_ID = ? "
                + "AND MEMBER_ID = ? "
                + "AND IS_READ = 'N'";

        try {
            jdbcUtil.setSqlAndParameters(
                    sql, new Object[]{notificationId, memberId});

            int result = jdbcUtil.executeUpdate();
            jdbcUtil.commit();
            return result;

        } catch (Exception e) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }  
            throw new RuntimeException("알림 읽음 처리 실패", e);

        } finally {
            jdbcUtil.close();
        }
    }

    // 조회 결과를 Notification 객체로 변환
    private Notification mapNotification(ResultSet rs)
            throws SQLException {

        Notification notification = new Notification();

        notification.setNotificationId(rs.getLong("NOTIFICATION_ID"));
        notification.setNotificationType(rs.getString("NOTIFICATION_TYPE"));
        notification.setSendStatus(SendStatus.fromCode(rs.getString("SEND_STATUS")));
        notification.setCreatedAt(rs.getTimestamp("CREATED_AT"));
        notification.setSendAt(rs.getTimestamp("SEND_AT"));
        notification.setMemberId(rs.getLong("MEMBER_ID"));
        notification.setIsRead("Y".equals(rs.getString("IS_READ")));
        
        long wishlistId = rs.getLong("WISHLIST_ID");
        notification.setWishlistId(rs.wasNull() ? null : wishlistId);

        long scheduleId = rs.getLong("CANCELED_TICKET_SCHEDULE_ID");
        notification.setCanceledTicketScheduleId(
                rs.wasNull() ? null : scheduleId);

        return notification;
    }
    public int publishPendingCancelNotification(JDBCUtil tx, long scheduleId, long wishlistId)
            throws Exception {
        String sql = "UPDATE NOTIFICATION "
                + "SET SEND_STATUS = ?, SEND_AT = SYSDATE "
                + "WHERE CANCELED_TICKET_SCHEDULE_ID = ? "
                + "AND WISHLIST_ID = ? "
                + "AND NOTIFICATION_TYPE = ? "
                + "AND SEND_STATUS = ?";

        tx.setSqlAndParameters(sql, new Object[]{
                SendStatus.SENT.getCode(), scheduleId, wishlistId,
                "CANCEL", SendStatus.NOT_SENT.getCode()
        });
        return tx.executeUpdate();
    }
}