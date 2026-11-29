package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.sql.ResultSet;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.JDBCUtil;
import model.dao.QueueDAO;
import model.dto.QueueStatusResponse;

/** 공용 DB 사용. seed.sql이 들어가 있어야 한다 (seed_user1, seed_user2, '재즈 인 더 시티'). */
public class QueueManagerTest {

    private static class TestQueueManager extends QueueManager {
        int capacity = 1;
        int timeoutSeconds = 120;

        TestQueueManager() {
            super(new QueueDAO());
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
        protected String generateAuthCode() {
            return "AB12CD";
        }
    }

    private Long performanceId;
    private Long user1;
    private Long user2;

    @Before
    public void setUp() throws Exception {
        performanceId = queryId("SELECT PERFORMANCE_ID FROM PERFORMANCE WHERE PERFORMANCE_NAME = ?", "재즈 인 더 시티");
        user1 = queryId("SELECT MEMBER_ID FROM MEMBER WHERE LOGIN_ID = ?", "seed_user1");
        user2 = queryId("SELECT MEMBER_ID FROM MEMBER WHERE LOGIN_ID = ?", "seed_user2");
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

        assertTrue(manager.issueAuthCode(user1, performanceId).startsWith("data:image/png;base64,"));
        assertFalse(manager.verify(user1, performanceId, "ZZZZZZ"));
        // 한 번 틀리면 코드가 폐기되어 맞는 코드로도 통과할 수 없다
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

        assertEquals("EXPIRED", manager.findQueueStatus(user1, performanceId).status());
        assertEquals("ADMITTED", manager.findQueueStatus(user2, performanceId).status());
    }

    // ---- 테스트 도우미 ----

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

    private void deleteQueueRows() throws Exception {
        JDBCUtil jdbcUtil = new JDBCUtil();
        try {
            jdbcUtil.setSqlAndParameters("DELETE FROM QUEUE WHERE PERFORMANCE_ID = ?",
                    new Object[] { performanceId });
            jdbcUtil.executeUpdate();
            jdbcUtil.commit();
        } catch (Exception ex) {
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }
            throw ex;
        } finally {
            jdbcUtil.close();
        }
    }
}
