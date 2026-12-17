package model.dao;

import java.sql.SQLException; 

import org.springframework.stereotype.Repository;

import model.domain.CanceledTicketSchedule;
import model.domain.enums.ScheduleStatus;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.List;
import model.dto.CanceledTicketScheduleSummary;

@Repository
public class CanceledTicketScheduleDAO {
    // 취소표 재오픈 일정 등록 (M27)
    public int insertSchedule(CanceledTicketSchedule schedule) {

        JDBCUtil jdbcUtil = new JDBCUtil();

        try {
            int result = insertSchedule(jdbcUtil, schedule);
            jdbcUtil.commit();
            return result;
        } catch (Exception e) {
            try { jdbcUtil.rollback(); } catch (SQLException ignore) { }
            throw new RuntimeException("취소표 재오픈 일정 등록 실패", e);

        } finally {
            jdbcUtil.close();
        }
    }
    
    public int insertSchedule(JDBCUtil jdbcUtil, CanceledTicketSchedule schedule)
            throws Exception {
        String sql = "INSERT INTO CANCELED_TICKET_SCHEDULE "
                + "(CANCELED_TICKET_SCHEDULE_ID, OPEN_AT, "
                + "SCHEDULE_STATUS, CREATED_AT, PERFORMANCE_ID) "
                + "VALUES (SEQ_CANCELED_TICKET_SCHEDULE.NEXTVAL, "
                + "?, ?, SYSDATE, ?)";

        Object[] params = {
                schedule.getOpenAt(),
                ScheduleStatus.PLANNED.getCode(),
                schedule.getPerformanceId()
        };

        jdbcUtil.setSqlAndParameters(sql, params);
        return jdbcUtil.executeUpdate();
    }
    
    public List<CanceledTicketSchedule> selectDueForNotification(JDBCUtil tx, int leadMinutes)
            throws Exception {
        String sql = "SELECT CANCELED_TICKET_SCHEDULE_ID, PERFORMANCE_ID "
                + "FROM CANCELED_TICKET_SCHEDULE "
                + "WHERE SCHEDULE_STATUS = ? "
                + "AND NOTIFICATION_PROCESSED_AT IS NULL "
                + "AND OPEN_AT > SYSDATE "
                + "AND OPEN_AT <= SYSDATE + (? / 1440) "
                + "ORDER BY OPEN_AT, CANCELED_TICKET_SCHEDULE_ID";

        tx.setSqlAndParameters(sql, new Object[]{
                ScheduleStatus.PLANNED.getCode(), leadMinutes
        });

        List<CanceledTicketSchedule> schedules = new ArrayList<>();
        try (ResultSet rs = tx.executeQuery()) {
            while (rs.next()) {
                CanceledTicketSchedule schedule = new CanceledTicketSchedule();
                schedule.setCanceledTicketScheduleId(rs.getLong("CANCELED_TICKET_SCHEDULE_ID"));
                schedule.setPerformanceId(rs.getLong("PERFORMANCE_ID"));
                schedules.add(schedule);
            }
        }
        return schedules;
    }

    public int markNotificationProcessed(JDBCUtil tx, long scheduleId, int leadMinutes)
            throws Exception {
        String sql = "UPDATE CANCELED_TICKET_SCHEDULE "
                + "SET NOTIFICATION_PROCESSED_AT = SYSDATE "
                + "WHERE CANCELED_TICKET_SCHEDULE_ID = ? "
                + "AND SCHEDULE_STATUS = ? "
                + "AND NOTIFICATION_PROCESSED_AT IS NULL "
                + "AND OPEN_AT > SYSDATE "
                + "AND OPEN_AT <= SYSDATE + (? / 1440)";

        tx.setSqlAndParameters(sql, new Object[]{
                scheduleId, ScheduleStatus.PLANNED.getCode(), leadMinutes
        });
        return tx.executeUpdate();
    }
    public List<CanceledTicketScheduleSummary> findByPerformanceAndRegistrant(
            long performanceId, long memberId) throws Exception {
        JDBCUtil jdbc = new JDBCUtil();

        try {
            jdbc.setSqlAndParameters("""
                    SELECT s.CANCELED_TICKET_SCHEDULE_ID, s.OPEN_AT
                    FROM CANCELED_TICKET_SCHEDULE s
                    JOIN PERFORMANCE p ON p.PERFORMANCE_ID = s.PERFORMANCE_ID
                    WHERE s.PERFORMANCE_ID = ?
                      AND p.REGISTRANT_ID = ?
                    ORDER BY s.OPEN_AT DESC, s.CANCELED_TICKET_SCHEDULE_ID DESC
                    """, new Object[] { performanceId, memberId });

            List<CanceledTicketScheduleSummary> schedules = new ArrayList<>();

            try (ResultSet rs = jdbc.executeQuery()) {
                while (rs.next()) {
                    schedules.add(new CanceledTicketScheduleSummary(
                            rs.getLong("CANCELED_TICKET_SCHEDULE_ID"),
                            rs.getTimestamp("OPEN_AT").getTime()));
                }
            }

            return schedules;
        } finally {
            jdbc.close();
        }
    }
}