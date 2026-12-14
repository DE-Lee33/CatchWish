package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.sql.Timestamp;
import java.util.List;

import org.junit.Before;
import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.PresaleCodeDAO;
import model.domain.CheckAuthCode;
import model.domain.PresaleCode;
import model.mapper.PresaleCodeMapper;

public class PresaleCodeManagerTest {
    private static final long PERFORMANCE_ID = 42L;
    private static final long MEMBER_ID = 7L;
    private static final String VALID_CODE = "EARLY01";
    private static final Timestamp CODE_END_AT = Timestamp.valueOf("2030-01-02 19:00:00");

    private TestPresaleCodeDAO dao;
    private PresaleCodeManager manager;

    @Before
    public void setUp() {
        dao = new TestPresaleCodeDAO();
        manager = new PresaleCodeManager(dao);
    }

    @Test
    public void savesVerificationWithCodeExpiration() {
        setUpValidCode();

        manager.verifyCode(PERFORMANCE_ID, MEMBER_ID, VALID_CODE);

        CheckAuthCode saved = dao.savedVerification;
        assertNotNull(saved);
        assertEquals(Long.valueOf(MEMBER_ID), saved.getMemberId());
        assertEquals(Long.valueOf(PERFORMANCE_ID), saved.getPerformanceId());
        assertTrue(saved.getIsVerified());
        assertEquals(CODE_END_AT, saved.getExpiresAt());
    }

    @Test
    public void rejectsBlankCodeBeforeQueryingDao() {
        assertError(ErrorCode.BAD_REQUEST, "   ");

        assertEquals(0, dao.codeLookupCount);
        assertNull(dao.savedVerification);
    }

    @Test
    public void rejectsInvalidCodeWithoutSavingVerification() {
        setUpValidCode();

        assertError(ErrorCode.BAD_REQUEST, "WRONG");

        assertEquals(1, dao.codeLookupCount);
        assertNull(dao.savedVerification);
    }

    @Test
    public void skipsInsertWhenMemberIsAlreadyVerified() {
        setUpValidCode();
        dao.alreadyVerified = true;

        manager.verifyCode(PERFORMANCE_ID, MEMBER_ID, VALID_CODE);

        assertNull(dao.savedVerification);
    }

    @Test
    public void returnsInternalErrorWhenInsertSavesNoRows() {
        setUpValidCode();
        dao.insertResult = 0;

        assertError(ErrorCode.INTERNAL_ERROR, VALID_CODE);
    }
    @Test
    public void guestStatusSkipsVerificationLookup() {
        var response = manager.getStatus(PERFORMANCE_ID, null);

        assertEquals(false, response.verified());
        assertEquals(0, dao.verificationLookupCount);
        assertEquals(1, response.periods().size());
        assertEquals(Timestamp.valueOf("2030-01-01 19:00:00").getTime(),
                response.periods().get(0).startAt());
        assertEquals(CODE_END_AT.getTime(), response.periods().get(0).endAt());
    }

    @Test
    public void loggedInStatusReflectsVerificationLookup() {
        assertEquals(false, manager.getStatus(PERFORMANCE_ID, MEMBER_ID).verified());

        dao.alreadyVerified = true;

        assertTrue(manager.getStatus(PERFORMANCE_ID, MEMBER_ID).verified());
        assertEquals(2, dao.verificationLookupCount);
    }

    private void setUpValidCode() {
        PresaleCode code = new PresaleCode();
        code.setEndAt(CODE_END_AT);
        dao.validCode = code;
    }

    private void assertError(ErrorCode expected, String codeValue) {
        try {
            manager.verifyCode(PERFORMANCE_ID, MEMBER_ID, codeValue);
            fail("ApiException이 발생해야 합니다.");
        } catch (ApiException e) {
            assertEquals(expected, e.getErrorCode());
        }
    }

    private static class TestPresaleCodeDAO extends PresaleCodeDAO {
        private PresaleCode validCode;
        private boolean alreadyVerified;
        private int codeLookupCount;
        private int verificationLookupCount;
        private int insertResult = 1;
        private CheckAuthCode savedVerification;

        TestPresaleCodeDAO() {
            super(performanceId -> List.of());
        }

        @Override
        public List<PresaleCodeMapper.PeriodRow> selectPeriods(long performanceId) {
            assertEquals(PERFORMANCE_ID, performanceId);
            return List.of(new PresaleCodeMapper.PeriodRow(
                    Timestamp.valueOf("2030-01-01 19:00:00"), CODE_END_AT));
        }

        @Override
        public PresaleCode selectValidCode(Long performanceId, String codeValue) {
            assertEquals(Long.valueOf(PERFORMANCE_ID), performanceId);
            codeLookupCount++;
            return VALID_CODE.equals(codeValue) ? validCode : null;
        }

        @Override
        public boolean isVerified(Long memberId, Long performanceId) {
            verificationLookupCount++;
            assertEquals(Long.valueOf(MEMBER_ID), memberId);
            assertEquals(Long.valueOf(PERFORMANCE_ID), performanceId);
            return alreadyVerified;
        }

        @Override
        public int insertVerification(CheckAuthCode verification) {
            savedVerification = verification;
            return insertResult;
        }
    }
}
