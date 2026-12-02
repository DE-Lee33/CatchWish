package model.manager;

import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.stereotype.Service;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.CanceledTicketScheduleDAO;
import model.dao.JDBCUtil;
import model.dao.PerformanceDAO;
import model.domain.CanceledTicketSchedule;
import model.domain.Performance;
import java.util.List;
import model.dto.CanceledTicketScheduleSummary;


@Service
public class CanceledTicketScheduleManager {
    private final PerformanceDAO performanceDAO;
    private final CanceledTicketScheduleDAO scheduleDAO;
    private final NotificationManager notificationManager;

    public CanceledTicketScheduleManager(
            PerformanceDAO performanceDAO,
            CanceledTicketScheduleDAO scheduleDAO,
            NotificationManager notificationManager) {
        this.performanceDAO = performanceDAO;
        this.scheduleDAO = scheduleDAO;
        this.notificationManager = notificationManager;
    }
    
    // 취소표 재오픈 일정 등록 (M27)
    public void registerSchedule(long performanceId, Timestamp openAt, long loginMemberId)
            throws Exception {
        if (openAt == null) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "재오픈 일시를 입력해 주세요.");
        }
        if (!openAt.toInstant().isAfter(Instant.now())) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "재오픈 일시는 현재보다 이후여야 합니다.");
        }

        Performance performance = performanceDAO.findById(performanceId);
        if (performance == null) {
            throw new ApiException(ErrorCode.NOT_FOUND, "공연을 찾을 수 없습니다.");
        }
        
        // 로그인한 회원이 해당 공연을 등록했는지 확인
        if (performance.getRegistrantId() != loginMemberId) {
            throw new ApiException(ErrorCode.FORBIDDEN, "공연 등록자만 재오픈 일정을 설정할 수 있습니다.");
        }

        CanceledTicketSchedule schedule = new CanceledTicketSchedule();
        schedule.setPerformanceId(performanceId);
        schedule.setOpenAt(openAt);

        JDBCUtil jdbcUtil = new JDBCUtil();

        try {
            if (scheduleDAO.insertSchedule(jdbcUtil, schedule) != 1) {
                throw new SQLException("재오픈 일정을 저장하지 못했습니다.");
            }
            jdbcUtil.commit();
        } catch (Exception e) {
            try {
                jdbcUtil.rollback();
            } catch (SQLException rollbackError) {
                e.addSuppressed(rollbackError);
            }
            throw e;
        } finally {
            jdbcUtil.close();
        }
    }
    private static final Logger log = LoggerFactory.getLogger(CanceledTicketScheduleManager.class);

    public void publishDueNotifications(int leadMinutes) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        List<CanceledTicketSchedule> schedules;
        try {
            schedules = scheduleDAO.selectDueForNotification(jdbcUtil, leadMinutes);
        } finally {
            jdbcUtil.close();
        }

        for (CanceledTicketSchedule schedule : schedules) {
            publishNotification(schedule, leadMinutes);
        }
    }

    private void publishNotification(CanceledTicketSchedule schedule, int leadMinutes) {
        JDBCUtil tx = new JDBCUtil();
        long scheduleId = schedule.getCanceledTicketScheduleId();

        try {
            // 같은 일정을 다른 실행에서 먼저 처리했거나, 재오픈 시각이 지나면 건너뛴다.
            if (scheduleDAO.markNotificationProcessed(tx, scheduleId, leadMinutes) == 0) {
                tx.rollback();
                return;
            }

            notificationManager.createCancelTicketNotifications(
                    tx, schedule.getPerformanceId(), scheduleId);

            // 알림과 처리 시각을 함께 저장한다. 대상이 0건이면 처리 시각만 저장된다.
            tx.commit();
        } catch (Exception e) {
            try {
                tx.rollback();
            } catch (SQLException rollbackError) {
                e.addSuppressed(rollbackError);
            }
            log.error("취소표 알림 생성 실패 scheduleId={}", scheduleId, e);
        } finally {
            tx.close();
        }
    }
    public List<CanceledTicketScheduleSummary> getSchedules(
            long performanceId, long memberId) throws Exception {
        return scheduleDAO.findByPerformanceAndRegistrant(performanceId, memberId);
    }
}