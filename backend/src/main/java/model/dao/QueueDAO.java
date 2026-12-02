package model.dao;

import java.sql.ResultSet;
import java.sql.SQLException;

import org.springframework.stereotype.Repository;

import model.domain.Queue;
import model.domain.enums.QueueStatus;
import model.dto.QueueStatusDTO;

@Repository
public class QueueDAO {

    // 1. 대기열 진입
    public Long insertQueue(Long memberId, Long performanceId)
            throws Exception {

        JDBCUtil jdbcUtil = new JDBCUtil();

        try {
            // 1) 대기 순번으로 사용할 시퀀스 번호 발급
            String sequenceSql =
                    "SELECT SEQ_QUEUE.NEXTVAL AS QUEUE_ID FROM DUAL";

            jdbcUtil.setSqlAndParameters(
                    sequenceSql,
                    new Object[] {}
            );

            ResultSet rs = jdbcUtil.executeQuery();

            if (rs == null || !rs.next()) {
                jdbcUtil.rollback();
                return null;
            }

            Long queueId = rs.getLong("QUEUE_ID");

            // 2) 발급받은 번호를 QUEUE_ID와 POSITION에 함께 사용
            String sql =
                    "INSERT INTO QUEUE " +
                    "(QUEUE_ID, POSITION, STATUS, CREATED_AT, MEMBER_ID, PERFORMANCE_ID) " +
                    "VALUES (?, ?, ?, SYSDATE, ?, ?)";

            jdbcUtil.setSqlAndParameters(
                    sql,
                    new Object[] {
                            queueId,
                            queueId,
                            QueueStatus.WAITING.getCode(),
                            memberId,
                            performanceId
                    }
            );

            int result = jdbcUtil.executeUpdate();

            if (result == 0) {
                jdbcUtil.rollback();
                return null;
            }

            jdbcUtil.commit();

            return queueId;

        } catch (Exception ex) {
            try { jdbcUtil.rollback(); } catch (SQLException ignore) { } 
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    // 2. 기존 대기열 확인
    public Queue selectActiveQueue(Long memberId, Long performanceId)
            throws Exception {

        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql =
                "SELECT QUEUE_ID, POSITION, STATUS " +
                "FROM QUEUE " +
                "WHERE MEMBER_ID = ? AND PERFORMANCE_ID = ? " +
                "AND STATUS IN (?, ?)";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[] {
                    memberId, performanceId,
                    QueueStatus.WAITING.getCode(), QueueStatus.TURN.getCode()
            });

            ResultSet rs = jdbcUtil.executeQuery();

            if (rs != null && rs.next()) {
                return new Queue(
                        rs.getLong("QUEUE_ID"),
                        rs.getInt("POSITION"),
                        QueueStatus.fromCode(rs.getString("STATUS"))
                );
            }

            return null;

        } finally {
            jdbcUtil.close();
        }
    }

    // 3. 대기 순번 및 전체 대기자 수 조회
    public QueueStatusDTO selectQueueStatus(Long queueId)
            throws Exception {

        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql =
                "SELECT q.QUEUE_ID, q.POSITION, q.STATUS, " +
                "CASE " +
                "WHEN q.STATUS = ? THEN 0 " +
                "WHEN q.STATUS = ? THEN (" +
                "SELECT COUNT(*) + 1 " +
                "FROM QUEUE q2 " +
                "WHERE q2.PERFORMANCE_ID = q.PERFORMANCE_ID " +
                "AND q2.STATUS = ? " +
                "AND q2.POSITION < q.POSITION) " +
                "ELSE 0 END AS WAITING_POSITION, " +
                "(SELECT COUNT(*) " +
                "FROM QUEUE q3 " +
                "WHERE q3.PERFORMANCE_ID = q.PERFORMANCE_ID " +
                "AND q3.STATUS = ?) AS TOTAL_WAITING " +
                "FROM QUEUE q " +
                "WHERE q.QUEUE_ID = ?";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[] {
                    QueueStatus.TURN.getCode(), QueueStatus.WAITING.getCode(), QueueStatus.WAITING.getCode(), QueueStatus.WAITING.getCode(),
                    queueId
            });

            ResultSet rs = jdbcUtil.executeQuery();

            if (rs != null && rs.next()) {
                return new QueueStatusDTO(
                        rs.getLong("QUEUE_ID"),
                        rs.getInt("POSITION"),
                        QueueStatus.fromCode(rs.getString("STATUS")),
                        rs.getInt("WAITING_POSITION"),
                        rs.getInt("TOTAL_WAITING")
                );
            }

            return null;

        } finally {
            jdbcUtil.close();
        }
    }

    // 4. 대기 상태 변경
    public int updateQueueStatus(Long queueId, QueueStatus status)
            throws Exception {

        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql =
                "UPDATE QUEUE SET STATUS = ? WHERE QUEUE_ID = ?";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[] {
                    status.getCode(), queueId
            });

            int result = jdbcUtil.executeUpdate();
            jdbcUtil.commit();

            return result;

        } catch (Exception ex) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }  
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    // 5. 인증번호 발급
    public int issueAuthCode(Long queueId, String authCode)
            throws Exception {

        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql =
                "UPDATE QUEUE " +
                "SET AUTH_CODE = ?, IS_VERIFIED = 'N' " +
                "WHERE QUEUE_ID = ? AND STATUS = ?";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[] {
                    authCode, queueId, QueueStatus.TURN.getCode()
            });

            int result = jdbcUtil.executeUpdate();
            jdbcUtil.commit();

            return result;

        } catch (Exception ex) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }  
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    // 6. 인증번호 확인
    public int verifyAuthCode(Long queueId, String authCode)
            throws Exception {

        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql =
                "UPDATE QUEUE " +
                "SET IS_VERIFIED = 'Y' " +
                "WHERE QUEUE_ID = ? " +
                "AND AUTH_CODE = ? " +
                "AND STATUS = ? " +
                "AND IS_VERIFIED = 'N'";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[] {
                    queueId, authCode, QueueStatus.TURN.getCode()
            });

            int result = jdbcUtil.executeUpdate();
            jdbcUtil.commit();

            return result;

        } catch (Exception ex) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }  
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    // 7. 대기열 인증 여부 조회
    public boolean isVerified(Long queueId) throws Exception {

        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql =
                "SELECT IS_VERIFIED " +
                "FROM QUEUE " +
                "WHERE QUEUE_ID = ? AND STATUS = ?";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[] {
                    queueId, QueueStatus.TURN.getCode()
            });

            ResultSet rs = jdbcUtil.executeQuery();

            if (rs != null && rs.next()) {
                return "Y".equals(rs.getString("IS_VERIFIED"));
            }

            return false;

        } finally {
            jdbcUtil.close();
        }
    }
    
    // 8. 입장(A) 상태의 만료 처리 (인증 전·후 시간을 따로 적용)
    /**
     * 입장(A) 상태의 만료 처리.
     * 보안문자 확인 전(N/NULL)은 turnTimeoutSeconds, 통과한 사람(Y)은 entrySeconds(입장 권한 시간)가 지나면 E로 바꾼다.
     */
    public int expireStaleTurns(Long performanceId, int turnTimeoutSeconds, int entrySeconds) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "UPDATE QUEUE SET STATUS = ? "
                    + "WHERE PERFORMANCE_ID = ? AND STATUS = ? "
                    + "AND COALESCE(ADMITTED_AT, CREATED_AT) < "
                    + "SYSDATE - (CASE WHEN IS_VERIFIED = 'Y' THEN ? ELSE ? END) / 86400",
                    new Object[] { QueueStatus.EXPIRED.getCode(), performanceId, QueueStatus.TURN.getCode(),
                            entrySeconds, turnTimeoutSeconds });
            int result = jdbcUtil.executeUpdate();
            jdbcUtil.commit();
            return result;
        } catch (Exception ex) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }
    
    // 8-1. 한 회원의 입장(A) 상태를 만료(E)로 바꿔 정원 자리를 비운다 (결제 완료 후 해제용)
    public int expireTurnOf(Long memberId, Long performanceId) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "UPDATE QUEUE SET STATUS = ? "
                    + "WHERE MEMBER_ID = ? AND PERFORMANCE_ID = ? AND STATUS = ?",
                    new Object[] { QueueStatus.EXPIRED.getCode(), memberId, performanceId,
                            QueueStatus.TURN.getCode() });
            int result = jdbcUtil.executeUpdate();
            jdbcUtil.commit();
            return result;
        } catch (Exception ex) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    // 9. 현재 정원을 차지한 인원 (입장 상태 전체)
    /** 입장(A) 상태 전체. 보안문자 통과자(IS_VERIFIED='Y')도 입장 권한 시간 동안 포함한다. */
    public int countActiveTurns(Long performanceId) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "SELECT COUNT(*) FROM QUEUE WHERE PERFORMANCE_ID = ? AND STATUS = ?",
                    new Object[] { performanceId, QueueStatus.TURN.getCode() });
            ResultSet rs = jdbcUtil.executeQuery();
            return rs.next() ? rs.getInt(1) : 0;
        } finally {
            jdbcUtil.close();
        }
    }

    // 10. 순번이 빠른 대기자부터 limit명을 입장 처리
    public int admitWaiting(Long performanceId, int limit)
            throws Exception {

        JDBCUtil jdbcUtil = new JDBCUtil();

        String sql =
                "UPDATE QUEUE SET STATUS = ?, ADMITTED_AT = SYSDATE " +
                "WHERE QUEUE_ID IN (" +
                "SELECT QUEUE_ID FROM (" +
                "SELECT QUEUE_ID FROM QUEUE " +
                "WHERE PERFORMANCE_ID = ? AND STATUS = ? " +
                "ORDER BY POSITION) " +
                "WHERE ROWNUM <= ?)";

        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[] {
                    QueueStatus.TURN.getCode(), performanceId,
                    QueueStatus.WAITING.getCode(), limit
            });

            int result = jdbcUtil.executeUpdate();
            jdbcUtil.commit();

            return result;

        } catch (Exception ex) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }
}
