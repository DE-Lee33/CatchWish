package model.dao;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.sql.Timestamp;

import org.springframework.stereotype.Repository;

import model.domain.Notification;
import model.domain.Wishlist;
import model.domain.enums.SendStatus;
import model.domain.enums.BookingStatus;
import model.domain.enums.SeatStatus;
import model.dto.NotificationResponse;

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
    
 // 스케줄러가 예약에 사용하는 공연 번호와 일반 예매 오픈 시각.
    public record BookingOpenTime(long performanceId, Timestamp openAt) {}

    // 서버 시작 시 아직 오픈하지 않은 공연의 예약을 복원한다.
    // 실제 발송 여부는 예약이 실행될 때 공연의 승인 상태를 확인해 결정한다.
    public List<BookingOpenTime> findFutureBookingOpenTimes(JDBCUtil jdbcUtil)
            throws Exception {
        String sql = "SELECT PERFORMANCE_ID, BOOKING_OPEN_AT FROM PERFORMANCE "
                + "WHERE BOOKING_OPEN_AT > SYSDATE";

        jdbcUtil.setSqlAndParameters(sql, new Object[0]);

        List<BookingOpenTime> openings = new ArrayList<>();
        try (ResultSet rs = jdbcUtil.executeQuery()) {
            while (rs.next()) {
                openings.add(new BookingOpenTime(
                        rs.getLong("PERFORMANCE_ID"),
                        rs.getTimestamp("BOOKING_OPEN_AT")));
            }
        }

        return openings;
    }

    // 공연 등록이나 수정이 커밋된 뒤 DB에 실제 저장된 오픈 시각을 가져온다.
    // 이미 열렸거나 삭제된 공연이면 null을 반환한다.
    public Timestamp findFutureBookingOpenTime(JDBCUtil jdbcUtil, long performanceId)
            throws Exception {
        String sql = "SELECT BOOKING_OPEN_AT FROM PERFORMANCE "
                + "WHERE PERFORMANCE_ID = ? "
                + "AND BOOKING_OPEN_AT > SYSDATE";

        jdbcUtil.setSqlAndParameters(sql, new Object[] { performanceId });

        try (ResultSet rs = jdbcUtil.executeQuery()) {
            return rs.next() ? rs.getTimestamp("BOOKING_OPEN_AT") : null;
        }
    }

    // 예약 시각이 DB의 현재 오픈 시각과 일치하는 승인 공연만 잠근다.
    public boolean lockOpenBookingPerformance(
            JDBCUtil jdbcUtil, long performanceId, Timestamp scheduledOpenAt)
            throws Exception {
        String sql = "SELECT PERFORMANCE_ID FROM PERFORMANCE "
                + "WHERE PERFORMANCE_ID = ? "
                + "AND APPROVAL_STATUS = 'A' "
                + "AND BOOKING_OPEN_AT = ? "
                + "AND SHOW_AT > SYSDATE "
                + "FOR UPDATE";

        jdbcUtil.setSqlAndParameters(
                sql, new Object[] { performanceId, scheduledOpenAt });

        try (ResultSet rs = jdbcUtil.executeQuery()) {
            return rs.next();
        }
    }

    // 오픈 시각보다 먼저 찜한 회원에게만 알림을 저장한다.
    public int insertBookingOpenNotifications(
            JDBCUtil jdbcUtil, long performanceId, Timestamp openAt)
            throws Exception {
        
        return insertOpenNotifications(jdbcUtil, performanceId, openAt, "BOOKING_OPEN");
    }
    
    public int insertOpenNotifications(
            JDBCUtil jdbcUtil, long performanceId, Timestamp openAt,
            String notificationType) throws Exception {
            
        String sql = "INSERT INTO NOTIFICATION "
                + "(NOTIFICATION_ID, NOTIFICATION_TYPE, SEND_STATUS, CREATED_AT, SEND_AT, "
                + "MEMBER_ID, IS_READ, WISHLIST_ID) "
                + "SELECT SEQ_NOTIFICATION.NEXTVAL, ?, ?, SYSDATE, SYSDATE, "
                + "target.MEMBER_ID, 'N', target.WISHLIST_ID "
                + "FROM ( "
                + "    SELECT w.MEMBER_ID, MIN(w.WISHLIST_ID) AS WISHLIST_ID "
                + "    FROM WISHLIST w "
                + "    WHERE w.PERFORMANCE_ID = ? "
                + "    AND w.CREATED_AT < ? "
                + "    GROUP BY w.MEMBER_ID "
                + ") target "
                + "WHERE NOT EXISTS ( "
                + "    SELECT 1 FROM NOTIFICATION n "
                + "    JOIN WISHLIST sent ON sent.WISHLIST_ID = n.WISHLIST_ID "
                + "    WHERE n.NOTIFICATION_TYPE = ? "
                + "    AND n.MEMBER_ID = target.MEMBER_ID "
                + "    AND sent.PERFORMANCE_ID = ? "
                + "    AND n.SEND_AT >= ? "
                + ")";

        // 현재 오픈 시각부터 발송한 이력이 있으면 같은 회원에게 다시 저장하지 않는다.
        // 오픈 시각이 미래로 옮겨졌다면 그 이전 발송 이력은 새 발송을 막지 않는다.
        jdbcUtil.setSqlAndParameters(sql, new Object[] {
                notificationType,
                SendStatus.SENT.getCode(),
                performanceId,
                openAt,
                notificationType,
                performanceId,
                openAt
        });
        
        return jdbcUtil.executeUpdate();
    }
    
    // 로그인한 회원의 발송 완료 알림을 공연 정보와 함께 최신순으로 조회한다.
    public List<NotificationResponse> selectNotificationDetailsByMemberId(long memberId) {
        String sql = """
                SELECT n.NOTIFICATION_ID, n.NOTIFICATION_TYPE, n.SEND_AT, n.IS_READ,
                       p.PERFORMANCE_ID, p.PERFORMANCE_NAME
                FROM NOTIFICATION n
                LEFT JOIN WISHLIST w
                       ON w.WISHLIST_ID = n.WISHLIST_ID
                LEFT JOIN CANCELED_TICKET_SCHEDULE c
                       ON c.CANCELED_TICKET_SCHEDULE_ID = n.CANCELED_TICKET_SCHEDULE_ID
                LEFT JOIN PERFORMANCE p
                       ON p.PERFORMANCE_ID = COALESCE(c.PERFORMANCE_ID, w.PERFORMANCE_ID)
                WHERE n.MEMBER_ID = ? AND n.SEND_STATUS = ?
                ORDER BY n.CREATED_AT DESC, n.NOTIFICATION_ID DESC
                """;

        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    sql, new Object[] { memberId, SendStatus.SENT.getCode() });

            List<NotificationResponse> items = new ArrayList<>();
            try (ResultSet rs = jdbcUtil.executeQuery()) {
                while (rs.next()) {
                    long id = rs.getLong("PERFORMANCE_ID");
                    Long performanceId = rs.wasNull() ? null : id;
                    java.sql.Timestamp sendAt = rs.getTimestamp("SEND_AT");

                    NotificationResponse notification = new NotificationResponse(
                            rs.getLong("NOTIFICATION_ID"),
                            rs.getString("NOTIFICATION_TYPE"),
                            performanceId,
                            rs.getString("PERFORMANCE_NAME"),
                            sendAt == null ? null : sendAt.getTime());

                    // DB의 Y/N을 응답의 true/false로 변환한다.
                    notification.setRead("Y".equals(rs.getString("IS_READ")));
                    items.add(notification);
                }
            }
            return items;
        } catch (Exception e) {
            throw new RuntimeException("알림 목록 조회 실패", e);
        } finally {
            jdbcUtil.close();
        }
    }
    
    // 공연의 첫 선예매 시작 시각을 조회한다.
    // 선예매 설정이 없거나 첫 선예매가 이미 시작됐으면 null을 반환한다.
    public Timestamp findFuturePresaleOpenTime(JDBCUtil jdbcUtil, long performanceId) throws Exception {
        String sql = """
             SELECT MIN(START_AT) AS OPEN_AT
             FROM PRESALE_CODE
             WHERE PERFORMANCE_ID = ?
             HAVING MIN(START_AT) > SYSDATE
             """;

        jdbcUtil.setSqlAndParameters(sql, new Object[] { performanceId });

        try (ResultSet rs = jdbcUtil.executeQuery()) {
            return rs.next() ? rs.getTimestamp("OPEN_AT") : null;
        }
    }
    
    public boolean lockPresaleOpenPerformance(
            JDBCUtil jdbcUtil, long performanceId, Timestamp openAt) throws Exception {
        String sql = """
                SELECT p.PERFORMANCE_ID
                FROM PERFORMANCE p
                WHERE p.PERFORMANCE_ID = ?
                  AND p.APPROVAL_STATUS = 'A'
                  AND p.BOOKING_OPEN_AT > SYSDATE
                  AND ? = (
                      SELECT MIN(pc.START_AT)
                      FROM PRESALE_CODE pc
                      WHERE pc.PERFORMANCE_ID = p.PERFORMANCE_ID
                  )
                FOR UPDATE OF p.PERFORMANCE_ID
                """;

        jdbcUtil.setSqlAndParameters(sql, new Object[] { performanceId, openAt });

        try (ResultSet rs = jdbcUtil.executeQuery()) {
            return rs.next();
        }
    }
    
    // 공연별 첫 선예매 시작 시각 중 아직 지나지 않은 것만 조회한다.
    public List<BookingOpenTime> findFuturePresaleOpenTimes(JDBCUtil jdbcUtil)
            throws Exception {
        String sql = """
                SELECT PERFORMANCE_ID, MIN(START_AT) AS OPEN_AT
                FROM PRESALE_CODE
                GROUP BY PERFORMANCE_ID
                HAVING MIN(START_AT) > SYSDATE
                """;

        jdbcUtil.setSqlAndParameters(sql, new Object[0]);

        List<BookingOpenTime> openings = new ArrayList<>();
        try (ResultSet rs = jdbcUtil.executeQuery()) {
            while (rs.next()) {
                openings.add(new BookingOpenTime(
                        rs.getLong("PERFORMANCE_ID"),
                        rs.getTimestamp("OPEN_AT")));
            }
        }
        return openings;
    }
}