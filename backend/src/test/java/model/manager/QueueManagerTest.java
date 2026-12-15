package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.sql.ResultSet;
import java.sql.Timestamp;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.JDBCUtil;
import model.dao.PerformanceDAO;
import model.dao.QueueDAO;
import model.dao.PresaleCodeDAO;
import model.dto.QueueStatusResponse;

/**
 * 공용 DB 사용. seed.sql이 들어가 있어야 한다
 * (seed_user1, seed_user2, '재즈 인 더 시티', '인디 밴드 연합 공연 Vol.3').
 *
 * 주의:
 * - '재즈 인 더 시티'의 QUEUE 행을 모두 지운다.
 * - '인디 밴드 연합 공연 Vol.3'의 공연 일정을 잠깐 변경했다가 되돌린다.
 * - 같은 공연으로 시연 중이면 실행하지 말 것.
 */
public class QueueManagerTest {

    private static class TestQueueManager extends QueueManager {
        int capacity = 1;
        int timeoutSeconds = 120;
        int entrySeconds = 900;

        TestQueueManager() {
            super(new QueueDAO(), new PerformanceDAO(null), new PresaleCodeDAO(null));
        }

        @Override
        protected int capacity() {
            return capacity;
        }

        @Override
        protected int turnTimeoutSeconds() {
            return timeoutSeconds;
        }

        @Override
        protected int entrySeconds() {
            return entrySeconds;
        }

        @Override
        protected String generateAuthCode() {
            return "AB12CD";
        }
    }

    private record PerformanceDates(
            Timestamp showAt,
            Timestamp bookingOpenAt,
            Timestamp cancelDeadlineAt
    ) {}

    private Long performanceId;
    private Long user1;
    private Long user2;

    @Before
    public void setUp() throws Exception {
        performanceId = queryId(
                "SELECT PERFORMANCE_ID FROM PERFORMANCE WHERE PERFORMANCE_NAME = ?",
                "재즈 인 더 시티");

        user1 = queryId(
                "SELECT MEMBER_ID FROM MEMBER WHERE LOGIN_ID = ?",
                "seed_user1");

        user2 = queryId(
                "SELECT MEMBER_ID FROM MEMBER WHERE LOGIN_ID = ?",
                "seed_user2");

        deleteQueueRows();
    }

    @After
    public void tearDown() throws Exception {
        deleteQueueRows();
    }

    @Test
    public void 정원이_차면_뒤_회원은_순번대로_대기한다() throws Exception {
        TestQueueManager manager = new TestQueueManager();

        QueueStatusResponse first = manager.enter(user1, performanceId);
        QueueStatusResponse second = manager.enter(user2, performanceId);

        assertEquals("ADMITTED", first.status());
        assertEquals("WAITING", second.status());
        assertEquals(1, second.position());
        assertEquals(1, second.totalWaiting());
    }

    @Test
    public void 이미_대기_중인_회원이_다시_진입하면_기존_순번을_돌려준다() throws Exception {
        TestQueueManager manager = new TestQueueManager();
        manager.enter(user1, performanceId);
        manager.enter(user2, performanceId);

        QueueStatusResponse again = manager.enter(user2, performanceId);

        assertEquals("WAITING", again.status());
        assertEquals(1, again.position());
    }

    @Test
    public void 입장_차례가_아니면_인증번호를_받을_수_없다() throws Exception {
        TestQueueManager manager = new TestQueueManager();
        manager.enter(user1, performanceId);
        manager.enter(user2, performanceId);

        try {
            manager.issueAuthCode(user2, performanceId);
            fail("ApiException이 발생해야 합니다");
        } catch (ApiException e) {
            assertEquals(ErrorCode.CONFLICT, e.getErrorCode());
        }
    }

    @Test
    public void 인증번호가_맞으면_통과하고_틀리면_폐기된다() throws Exception {
        TestQueueManager manager = new TestQueueManager();
        manager.enter(user1, performanceId);

        assertTrue(manager.issueAuthCode(user1, performanceId)
                .startsWith("data:image/png;base64,"));

        assertFalse(manager.verify(user1, performanceId, "ZZZZZZ"));
        assertFalse(manager.verify(user1, performanceId, "AB12CD"));

        manager.issueAuthCode(user1, performanceId);
        assertTrue(manager.verify(user1, performanceId, "ab12cd"));
    }

    @Test
    public void 입장_후_제한_시간이_지나면_만료되고_다음_대기자가_입장한다() throws Exception {
        TestQueueManager manager = new TestQueueManager();
        manager.timeoutSeconds = 1;

        manager.enter(user1, performanceId);
        manager.enter(user2, performanceId);

        Thread.sleep(2500);

        assertEquals("EXPIRED",
                manager.findQueueStatus(user1, performanceId).status());
        assertEquals("ADMITTED",
                manager.findQueueStatus(user2, performanceId).status());
    }

    @Test
    public void 보안문자를_통과해도_입장_권한_시간_동안은_정원을_차지한다() throws Exception {
        TestQueueManager manager = new TestQueueManager();
        manager.enter(user1, performanceId);
        manager.issueAuthCode(user1, performanceId);

        assertTrue(manager.verify(user1, performanceId, "AB12CD"));

        QueueStatusResponse second = manager.enter(user2, performanceId);

        assertEquals("WAITING", second.status());
        assertEquals(1, second.position());
    }

    @Test
    public void 입장_권한_시간이_지나면_통과자도_만료되고_다음_대기자가_입장한다() throws Exception {
        TestQueueManager manager = new TestQueueManager();
        manager.entrySeconds = 3;

        manager.enter(user1, performanceId);
        manager.issueAuthCode(user1, performanceId);
        assertTrue(manager.verify(user1, performanceId, "AB12CD"));

        assertEquals("WAITING", manager.enter(user2, performanceId).status());

        Thread.sleep(4500);

        assertEquals("EXPIRED",
                manager.findQueueStatus(user1, performanceId).status());
        assertEquals("ADMITTED",
                manager.findQueueStatus(user2, performanceId).status());
    }

    @Test
    public void 통과자가_입장_권한이_끝난_뒤_다시_진입하면_줄을_새로_선다() throws Exception {
        TestQueueManager manager = new TestQueueManager();
        manager.entrySeconds = 3;

        manager.enter(user1, performanceId);
        manager.issueAuthCode(user1, performanceId);
        assertTrue(manager.verify(user1, performanceId, "AB12CD"));
        manager.enter(user2, performanceId);

        Thread.sleep(4500);

        QueueStatusResponse again = manager.enter(user1, performanceId);

        assertEquals("WAITING", again.status());
        assertEquals(1, again.position());
    }

    @Test
    public void 인증_전에는_입장해도_verified가_false다() throws Exception {
        TestQueueManager manager = new TestQueueManager();

        QueueStatusResponse first = manager.enter(user1, performanceId);

        assertEquals("ADMITTED", first.status());
        assertFalse(first.verified());
    }

    @Test
    public void 인증을_마친_회원이_다시_진입하면_verified가_true다() throws Exception {
        TestQueueManager manager = new TestQueueManager();

        manager.enter(user1, performanceId);
        manager.issueAuthCode(user1, performanceId);
        assertTrue(manager.verify(user1, performanceId, "AB12CD"));

        QueueStatusResponse again = manager.enter(user1, performanceId);
        QueueStatusResponse polled = manager.findQueueStatus(user1, performanceId);

        assertEquals("ADMITTED", again.status());
        assertTrue(again.verified());
        assertTrue(polled.verified());
    }

    @Test
    public void 예매_오픈_전_공연은_대기열_진입이_막힌다() throws Exception {
        Long notOpenId = findPerformanceId("인디 밴드 연합 공연 Vol.3");
        PerformanceDates original = findPerformanceDates(notOpenId);

        try {
            setTemporaryFutureDates(notOpenId);

            TestQueueManager manager = new TestQueueManager();

            try {
                manager.enter(user1, notOpenId);
                fail("ApiException이 발생해야 합니다");
            } catch (ApiException e) {
                assertEquals(ErrorCode.BOOKING_NOT_OPEN, e.getErrorCode());
            }
        } finally {
            updatePerformanceDates(notOpenId, original);
        }
    }

    @Test
    public void 선예매_인증을_마친_회원은_예매_오픈_전에도_대기열에_진입한다() throws Exception {
        Long notOpenId = findPerformanceId("인디 밴드 연합 공연 Vol.3");
        PerformanceDates original = findPerformanceDates(notOpenId);

        try {
            setTemporaryFutureDates(notOpenId);
            insertPresaleVerification(user1, notOpenId);

            TestQueueManager manager = new TestQueueManager();

            // 인증을 마친 user1은 들어가고, 인증이 없는 user2는 여전히 막힌다
            assertEquals("ADMITTED", manager.enter(user1, notOpenId).status());

            try {
                manager.enter(user2, notOpenId);
                fail("ApiException이 발생해야 합니다");
            } catch (ApiException e) {
                assertEquals(ErrorCode.BOOKING_NOT_OPEN, e.getErrorCode());
            }
        } finally {
            deletePresaleVerification(user1, notOpenId);
            deleteQueueRowsOf(notOpenId);
            updatePerformanceDates(notOpenId, original);
        }
    }

    @Test
    public void 결제_후_입장_자리를_해제하면_다음_대기자가_입장한다() throws Exception {
        TestQueueManager manager = new TestQueueManager();

        manager.enter(user1, performanceId);
        manager.enter(user2, performanceId);
        manager.issueAuthCode(user1, performanceId);
        assertTrue(manager.verify(user1, performanceId, "AB12CD"));

        manager.releaseEntry(user1, performanceId);

        assertEquals("EXPIRED",
                manager.findQueueStatus(user1, performanceId).status());
        assertEquals("ADMITTED",
                manager.findQueueStatus(user2, performanceId).status());
    }

    @Test
    public void 입장_상태가_아닌_회원의_자리_해제는_아무_일도_하지_않는다() throws Exception {
        TestQueueManager manager = new TestQueueManager();

        manager.enter(user1, performanceId);
        manager.enter(user2, performanceId);

        manager.releaseEntry(user2, performanceId);
        manager.releaseEntry(user2, performanceId);

        assertEquals("ADMITTED",
                manager.findQueueStatus(user1, performanceId).status());
        assertEquals("WAITING",
                manager.findQueueStatus(user2, performanceId).status());
    }

    @Test
    public void 심사_중인_공연은_대기열_진입이_404로_막힌다() throws Exception {
        Long pendingId = findPerformanceId("봄날의 별빛 콘서트");
        TestQueueManager manager = new TestQueueManager();

        try {
            manager.enter(user1, pendingId);
            fail("ApiException이 발생해야 합니다");
        } catch (ApiException e) {
            assertEquals(ErrorCode.NOT_FOUND, e.getErrorCode());
        }
    }

    @Test
    public void 없는_공연은_FK_오류_대신_404로_막힌다() throws Exception {
        TestQueueManager manager = new TestQueueManager();

        try {
            manager.enter(user1, -1L);
            fail("ApiException이 발생해야 합니다");
        } catch (ApiException e) {
            assertEquals(ErrorCode.NOT_FOUND, e.getErrorCode());
        }
    }

    // ===================== 테스트 도우미 =====================

    private Long findPerformanceId(String name) throws Exception {
        return queryId(
                "SELECT PERFORMANCE_ID FROM PERFORMANCE WHERE PERFORMANCE_NAME = ?",
                name);
    }

    private Long queryId(String sql, String param) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(sql, new Object[] { param });
            ResultSet rs = jdbcUtil.executeQuery();

            assertTrue("seed 데이터가 필요합니다: " + param, rs.next());
            return rs.getLong(1);
        } finally {
            jdbcUtil.close();
        }
    }

    private PerformanceDates findPerformanceDates(Long id) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "SELECT SHOW_AT, BOOKING_OPEN_AT, CANCEL_DEADLINE_AT "
                    + "FROM PERFORMANCE WHERE PERFORMANCE_ID = ?",
                    new Object[] { id });

            ResultSet rs = jdbcUtil.executeQuery();
            assertTrue("공연이 필요합니다: " + id, rs.next());

            return new PerformanceDates(
                    rs.getTimestamp("SHOW_AT"),
                    rs.getTimestamp("BOOKING_OPEN_AT"),
                    rs.getTimestamp("CANCEL_DEADLINE_AT"));
        } finally {
            jdbcUtil.close();
        }
    }

    /**
     * 테스트용 일정:
     * 예매 오픈 1시간 뒤, 취소 마감 2시간 뒤, 공연 시작 3시간 뒤.
     * 예매 오픈과 취소 마감이 공연 시작보다 앞서도록 설정한다.
     */
    private void setTemporaryFutureDates(Long id) throws Exception {
        long now = System.currentTimeMillis();

        PerformanceDates dates = new PerformanceDates(
                new Timestamp(now + 3L * 60 * 60 * 1000),
                new Timestamp(now + 1L * 60 * 60 * 1000),
                new Timestamp(now + 2L * 60 * 60 * 1000));

        updatePerformanceDates(id, dates);
    }

    private void updatePerformanceDates(Long id, PerformanceDates dates) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "UPDATE PERFORMANCE "
                    + "SET SHOW_AT = ?, BOOKING_OPEN_AT = ?, CANCEL_DEADLINE_AT = ? "
                    + "WHERE PERFORMANCE_ID = ?",
                    new Object[] {
                            dates.showAt(),
                            dates.bookingOpenAt(),
                            dates.cancelDeadlineAt(),
                            id
                    });

            jdbcUtil.executeUpdate();
            jdbcUtil.commit();
        } catch (Exception ex) {
            try {
                jdbcUtil.rollback();
            } catch (Exception ignore) {
            }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    private void insertPresaleVerification(Long memberId, Long perfId) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "INSERT INTO CHECK_AUTH_CODE "
                    + "(AUTH_CODE_ID, MEMBER_ID, PERFORMANCE_ID, IS_VERIFIED, EXPIRES_AT, CREATED_AT) "
                    + "VALUES (SEQ_AUTH_CODE.NEXTVAL, ?, ?, 'Y', SYSDATE + 1, DATE '2000-01-02')",
                    new Object[] { memberId, perfId });

            jdbcUtil.executeUpdate();
            jdbcUtil.commit();
        } catch (Exception ex) {
            try {
                jdbcUtil.rollback();
            } catch (Exception ignore) {
            }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    private void deletePresaleVerification(Long memberId, Long perfId) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "DELETE FROM CHECK_AUTH_CODE "
                    + "WHERE MEMBER_ID = ? AND PERFORMANCE_ID = ? "
                    + "AND CREATED_AT = DATE '2000-01-02'",
                    new Object[] { memberId, perfId });

            jdbcUtil.executeUpdate();
            jdbcUtil.commit();
        } catch (Exception ex) {
            try {
                jdbcUtil.rollback();
            } catch (Exception ignore) {
            }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    private void deleteQueueRowsOf(Long perfId) throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "DELETE FROM QUEUE WHERE PERFORMANCE_ID = ?",
                    new Object[] { perfId });

            jdbcUtil.executeUpdate();
            jdbcUtil.commit();
        } catch (Exception ex) {
            try {
                jdbcUtil.rollback();
            } catch (Exception ignore) {
            }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }

    private void deleteQueueRows() throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters(
                    "DELETE FROM QUEUE WHERE PERFORMANCE_ID = ?",
                    new Object[] { performanceId });

            jdbcUtil.executeUpdate();
            jdbcUtil.commit();
        } catch (Exception ex) {
            try {
                jdbcUtil.rollback();
            } catch (Exception ignore) {
            }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }
}
