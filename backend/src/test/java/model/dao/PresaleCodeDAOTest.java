package model.dao;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assume.assumeTrue;

import java.sql.ResultSet;
import java.sql.Timestamp;
import java.util.Date;
import java.util.UUID;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.mybatis.spring.SqlSessionTemplate;

import model.domain.CheckAuthCode;
import model.domain.Performance;
import model.domain.PresaleCode;
import controller.config.MyBatisConfig;
import model.mapper.PresaleCodeMapper;
import model.mapper.PerformanceMapper;

public class PresaleCodeDAOTest {
    private static final long DAY = 24L * 60 * 60 * 1000;

    private PresaleCodeDAO dao;

    private long memberId;
    private long performanceId;
    private long now;

    @Before
    public void setUp() throws Exception {
        assumeTrue("db.properties를 만들어주세요", getClass().getClassLoader().getResource("db.properties") != null);

        MyBatisConfig config = new MyBatisConfig();
        SqlSessionTemplate session = new SqlSessionTemplate(
                config.sqlSessionFactory(config.dataSource()));
        dao = new PresaleCodeDAO(session.getMapper(PresaleCodeMapper.class));

        String suffix = UUID.randomUUID().toString().substring(0, 8);
        insertTestMember("t_presale_" + suffix);

        now = System.currentTimeMillis();
        Performance performance = new Performance();
        performance.setRegistrantId(memberId);
        performance.setPerformanceName("선예매 테스트_" + suffix);
        performance.setGenre("CONCERT");
        performance.setCastInfo("테스트밴드");
        performance.setDescription("선예매 코드 DAO 테스트");
        performance.setRunningTime(120);
        performance.setShowAt(new Date(now + 30 * DAY));
        performance.setBookingOpenAt(new Date(now + DAY));
        performance.setCancelDeadlineAt(new Date(now + 29 * DAY));
        performance.setMaxTicketsPerMember(4);
        performance.setVenueName("테스트홀");
        performance.setVenueAddress("서울시 테스트구");

        PerformanceDAO performanceDAO = new PerformanceDAO(session.getMapper(PerformanceMapper.class));
        performanceId = performanceDAO.create(performance);
        assertTrue("테스트 공연 등록 실패", performanceId > 0);
    }

    @Test
    public void insertPresaleCodeSavesCodeAndListsItForPerformance() {
        PresaleCode code = newPresaleCode("EARLY01");

        assertFalse(dao.existsCode(performanceId, "EARLY01"));
        assertEquals(1, dao.insertPresaleCode(code));
        assertTrue(dao.existsCode(performanceId, "EARLY01"));

        PresaleCode saved = dao.selectValidCode(performanceId, "EARLY01");
        assertNotNull("등록한 선예매 코드가 조회되지 않습니다", saved);
        assertEquals("EARLY01", saved.getCodeValue());
        assertEquals(2, (int) saved.getSeatLimit());

        assertEquals(1, dao.selectPresaleCodeByPerformanceId(performanceId).size());
        assertEquals(saved.getCodeId(),
                dao.selectPresaleCodeByPerformanceId(performanceId).get(0).getCodeId());
    }

    @Test
    public void updateAndDeletePresaleCode() {
        assertEquals(1, dao.insertPresaleCode(newPresaleCode("EARLY01")));

        PresaleCode saved = dao.selectValidCode(performanceId, "EARLY01");
        assertNotNull("수정할 선예매 코드가 조회되지 않습니다", saved);

        saved.setCodeValue("EARLY02");
        saved.setSeatLimit(3);

        assertEquals(1, dao.updatePresaleCode(saved));
        assertFalse(dao.existsCode(performanceId, "EARLY01"));

        PresaleCode updated = dao.selectValidCode(performanceId, "EARLY02");
        assertNotNull("수정한 선예매 코드가 조회되지 않습니다", updated);
        assertEquals(saved.getCodeId(), updated.getCodeId());
        assertEquals(3, (int) updated.getSeatLimit());

        assertEquals(1, dao.deletePresaleCode(updated.getCodeId(), performanceId));
        assertFalse(dao.existsCode(performanceId, "EARLY02"));
    }

    @Test
    public void selectValidCodeExcludesExpiredCode() {
        PresaleCode expired = newPresaleCode("EXPIRED");
        expired.setStartAt(new Timestamp(now - 2 * DAY));
        expired.setEndAt(new Timestamp(now - DAY));

        assertEquals(1, dao.insertPresaleCode(expired));
        assertTrue(dao.existsCode(performanceId, "EXPIRED"));
        assertNull(dao.selectValidCode(performanceId, "EXPIRED"));
    }

    @Test
    public void insertVerificationMakesMemberVerified() {
        CheckAuthCode auth = new CheckAuthCode();
        auth.setMemberId(memberId);
        auth.setPerformanceId(performanceId);
        auth.setIsVerified(true);
        auth.setExpiresAt(new Timestamp(now + DAY));

        assertFalse(dao.isVerified(memberId, performanceId));
        assertEquals(1, dao.insertVerification(auth));
        assertTrue(dao.isVerified(memberId, performanceId));
    }
    @Test
    public void selectPeriodsReturnsSavedTimestamps() {
        assertTrue(dao.selectPeriods(performanceId).isEmpty());

        assertEquals(1, dao.insertPresaleCode(newPresaleCode("EARLY01")));
        PresaleCode saved = dao.selectValidCode(performanceId, "EARLY01");
        assertNotNull(saved);

        // MyBatis와 JDBC가 같은 시작·종료 시각을 읽는지 확인한다.
        var periods = dao.selectPeriods(performanceId);
        assertEquals(1, periods.size());
        assertEquals(saved.getStartAt(), periods.get(0).startAt());
        assertEquals(saved.getEndAt(), periods.get(0).endAt());
    }

    @After
    public void tearDown() throws Exception {
        if (performanceId > 0) {
            deleteTestData("DELETE FROM CHECK_AUTH_CODE WHERE PERFORMANCE_ID = ?", performanceId);
            deleteTestData("DELETE FROM PRESALE_CODE WHERE PERFORMANCE_ID = ?", performanceId);
            deleteTestData("DELETE FROM PERFORMANCE WHERE PERFORMANCE_ID = ?", performanceId);
        }

        if (memberId > 0) {
            deleteTestData("DELETE FROM MEMBER WHERE MEMBER_ID = ?", memberId);
        }
    }

    private PresaleCode newPresaleCode(String codeValue) {
        PresaleCode code = new PresaleCode();
        code.setPerformanceId(performanceId);
        code.setCodeValue(codeValue);
        code.setSeatLimit(2);
        code.setStartAt(new Timestamp(now - DAY));
        code.setEndAt(new Timestamp(now + DAY));
        return code;
    }

    private void insertTestMember(String loginId) throws Exception {
        JDBCUtil jdbc = new JDBCUtil();
        try {
            jdbc.setSqlAndParameters("SELECT SEQ_MEMBER.NEXTVAL FROM DUAL", null);

            try (ResultSet rs = jdbc.executeQuery()) {
                assertNotNull("회원 ID 조회 실패", rs);
                assertTrue(rs.next());
                memberId = rs.getLong(1);
            }

            jdbc.setSqlAndParameters(
                    "INSERT INTO MEMBER "
                            + "(MEMBER_ID, LOGIN_ID, PASSWORD_HASH, MEMBER_NAME, "
                            + "EMAIL, MEMBER_ROLE, CREATED_AT) "
                            + "VALUES (?, ?, 'test_hash', '테스트', ?, 'USER', SYSDATE)",
                    new Object[] { memberId, loginId, loginId + "@test.com" });

            assertEquals(1, jdbc.executeUpdate());
            jdbc.commit();
        } finally {
            jdbc.close();
        }
    }

    private void deleteTestData(String sql, long id) throws Exception {
        JDBCUtil jdbc = new JDBCUtil();
        try {
            jdbc.setSqlAndParameters(sql, new Object[] { id });
            jdbc.executeUpdate();
            jdbc.commit();
        } finally {
            jdbc.close();
        }
    }
}