package model.manager;

import static org.junit.Assert.assertNotNull;
import static org.junit.Assume.assumeTrue;

import java.sql.ResultSet;
import java.util.Date;

import org.junit.After;
import org.junit.AfterClass;
import org.junit.Before;
import org.junit.BeforeClass;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

import controller.config.MyBatisConfig;
import model.dao.BookingDAO;
import model.dao.BookingSeatDAO;
import model.dao.JDBCUtil;
import model.dao.NotificationDAO;
import model.dao.PerformanceDAO;
import model.dao.PresaleCodeDAO;
import model.dao.SeatDAO;
import model.dao.SeatLayoutDAO;
import model.dao.VenueDAO;
import model.domain.Performance;
import model.domain.SeatGrade;
import model.domain.VenueRentalProof;
import model.storage.FileStorage;
import scheduler.BookingOpenNotificationScheduler;

/**
 * M10·M21 Manager 테스트 공통: 회원 2명 + 공연 1개(등급 1, 구역 1, 좌석 2, 배치도, 공연장, 대관 증빙)를 만들고
 * 끝나면 FK 순서대로 전부 지운다. 팀 공용 DB를 쓰므로 정리가 빠지면 안 된다.
 */
public abstract class PerformanceEditTest {
    protected static final long DAY = 24L * 60 * 60 * 1000;
    protected static final long HOUR = 60L * 60 * 1000;

    protected static AnnotationConfigApplicationContext ctx;

    protected PerformanceDAO performanceDAO;
    protected SeatLayoutDAO seatLayoutDAO;
    protected PerformanceManager performanceManager;
    protected SeatManager seatManager;

    protected long ownerId;       // 공연 등록자
    protected long otherId;       // 남
    protected long performanceId;
    protected long venueId;
    protected long layoutId;
    protected long gradeId;
    protected long sectorId;
    protected String suffix;

    @BeforeClass
    public static void initContext() {
        assumeTrue("db.properties를 만들어주세요",
                PerformanceEditTest.class.getClassLoader().getResource("db.properties") != null);
        // 필요한 빈만 등록. SeatDAO·BookingDAO 등이 다른 빈(매퍼 등)을 더 요구하면 여기에 추가한다
        ctx = new AnnotationConfigApplicationContext(
                MyBatisConfig.class,
                PerformanceDAO.class,
                PresaleCodeDAO.class,  // 추가
                SeatLayoutDAO.class,
                SeatDAO.class,
                BookingDAO.class,
                BookingSeatDAO.class,
                VenueDAO.class,
                FileStorage.class,
                SeatManager.class,
                PerformanceManager.class,
                BookingOpenNotificationScheduler.class,
                NotificationManager.class,
                NotificationDAO.class
        );
    }

    @AfterClass
    public static void closeContext() {
        if (ctx != null) ctx.close();
    }

    @Before
    public void baseSetUp() throws Exception {
        performanceDAO = ctx.getBean(PerformanceDAO.class);
        seatLayoutDAO = ctx.getBean(SeatLayoutDAO.class);
        performanceManager = ctx.getBean(PerformanceManager.class);
        seatManager = ctx.getBean(SeatManager.class);

        suffix = String.valueOf(System.currentTimeMillis() % 100000000L);
        ownerId = insertTestMember("t_own_" + suffix);
        otherId = insertTestMember("t_oth_" + suffix);
    }

    @After
    public void baseTearDown() throws Exception {
        if (performanceId != 0) {
            exec("DELETE FROM BOOKING_SEAT WHERE BOOKING_ID IN (SELECT BOOKING_ID FROM BOOKING WHERE PERFORMANCE_ID = ?)", performanceId);
            exec("DELETE FROM BOOKING WHERE PERFORMANCE_ID = ?", performanceId);
        }
        if (layoutId != 0) exec("DELETE FROM SEAT WHERE SEAT_LAYOUT_ID = ?", layoutId);
        if (performanceId != 0) exec("DELETE FROM SECTOR WHERE PERFORMANCE_ID = ?", performanceId);
        if (layoutId != 0) exec("DELETE FROM SEAT_LAYOUT WHERE SEAT_LAYOUT_ID = ?", layoutId);
        if (performanceId != 0) exec("DELETE FROM PERFORMANCE WHERE PERFORMANCE_ID = ?", performanceId); // 등급·증빙 CASCADE
        if (venueId != 0) exec("DELETE FROM VENUE WHERE VENUE_ID = ?", venueId);
        if (ownerId != 0) exec("DELETE FROM MEMBER WHERE MEMBER_ID = ?", ownerId);
        if (otherId != 0) exec("DELETE FROM MEMBER WHERE MEMBER_ID = ?", otherId);
    }

    // ===================== 테스트 데이터 =====================

    /**
     * 공연 1개를 만든다. 예매 오픈은 내일, 공연은 30일 뒤.
     * @param templateVenue true면 PERFORMANCE.VENUE_TEMPLATE_ID를 채운다 (템플릿 공연장), false면 직접 그린 공연장
     * 공연장 정원은 좌석 수와 같은 2로 시작한다.
     */
    protected void seed(boolean templateVenue) throws Exception {
        JDBCUtil j = new JDBCUtil();
        try {
            venueId = VenueDAO.createVenue(j, "테스트홀_" + suffix, "서울시 테스트구", 2);
            layoutId = seatLayoutDAO.createSeatLayout(j, "배치_" + suffix, venueId, null, false);

            long now = System.currentTimeMillis() / 1000 * 1000;   // Oracle DATE는 밀리초가 없으니 초 단위로 맞춘다
            Performance p = new Performance();
            p.setRegistrantId(ownerId);
            p.setVenueTemplateId(templateVenue ? venueId : null);
            p.setPerformanceName("수정테스트_" + suffix);
            p.setGenre("CONCERT");
            p.setCastInfo("출연진");
            p.setDescription("설명");
            p.setRunningTime(120);
            p.setShowAt(new Date(now + 30 * DAY));
            p.setBookingOpenAt(new Date(now + 1 * DAY));
            p.setCancelDeadlineAt(new Date(now + 29 * DAY));
            p.setMaxTicketsPerMember(4);
            p.setVenueName("테스트홀");
            p.setVenueAddress("서울시 테스트구");
            performanceId = performanceDAO.create(j, p);

            SeatGrade g = new SeatGrade(performanceId, "R", 100000);
            gradeId = performanceDAO.createGrade(j, g);

            sectorId = seatLayoutDAO.createSector(j, layoutId, "A구역", gradeId, performanceId);
            seatLayoutDAO.insertSeat(j, layoutId, sectorId, "A", 1, "1");
            seatLayoutDAO.insertSeat(j, layoutId, sectorId, "A", 2, "2");

            VenueRentalProof vp = new VenueRentalProof();
            vp.setPerformanceId(performanceId);
            vp.setFilePath("/upload/proof/test.pdf");
            vp.setOriginalFileName("대관확인서.pdf");
            vp.setRentalStartAt(new Date(p.getShowAt().getTime() - 2 * HOUR));
            vp.setRentalEndAt(new Date(p.getShowAt().getTime() + 5 * HOUR));
            performanceDAO.createRentalProof(j, vp);

            j.commit();
        } catch (Exception e) {
            try { j.rollback(); } catch (Exception ignore) { }
            throw e;
        } finally {
            j.close();
        }
    }

    /**
     * 확정 예매 1건 + 좌석 1개 연결. 팀 BOOKING 테이블 컬럼이 다르면 이 INSERT만 맞춰 주세요.
     * (BOOKING 스키마를 받지 못해 컬럼명을 추측했습니다)
     */
    protected void insertBookingWithSeat() throws Exception {
        long bookingId = queryLong("SELECT SEQ_BOOKING.NEXTVAL FROM DUAL");
        exec2("INSERT INTO BOOKING (BOOKING_ID, MEMBER_ID, PERFORMANCE_ID, BOOKING_STATUS, HOLD_EXPIRES_AT, CREATED_AT) "
                + "VALUES (?, ?, ?, 'C', SYSDATE + 1, SYSDATE)", bookingId, otherId, performanceId);
        long seatId = queryLong("SELECT MIN(SEAT_ID) FROM SEAT WHERE SEAT_LAYOUT_ID = ?", layoutId);
        exec2("INSERT INTO BOOKING_SEAT (BOOKING_SEAT_ID, BOOKING_ID, SEAT_ID, PRICE_AT_BOOKING) "
                + "VALUES (SEQ_BOOKING_SEAT.NEXTVAL, ?, ?, 100000)", bookingId, seatId);
    }

    // ===================== DB 헬퍼 =====================

    protected long insertTestMember(String loginId) throws Exception {
        JDBCUtil j = new JDBCUtil();
        try {
            j.setSqlAndParameters("SELECT SEQ_MEMBER.NEXTVAL FROM DUAL", null);
            ResultSet rs = j.executeQuery();
            assertNotNull("쿼리 실행 실패 — db.properties 접속 정보를 확인하세요", rs);
            rs.next();
            long memberId = rs.getLong(1);
            j.setSqlAndParameters(
                    "INSERT INTO MEMBER (MEMBER_ID, LOGIN_ID, PASSWORD_HASH, MEMBER_NAME, EMAIL, MEMBER_ROLE, CREATED_AT) "
                            + "VALUES (?, ?, 'test_hash', '테스트', ?, 'USER', SYSDATE)",
                    new Object[] { memberId, loginId, loginId + "@test.com" });
            j.executeUpdate();
            j.commit();
            return memberId;
        } finally {
            j.close();
        }
    }

    protected void exec(String sql, long id) throws Exception {
        exec2(sql, id);
    }

    protected void exec2(String sql, Object... params) throws Exception {
        JDBCUtil j = new JDBCUtil();
        try {
            j.setSqlAndParameters(sql, params);
            j.executeUpdate();
            j.commit();
        } finally {
            j.close();
        }
    }

    protected long queryLong(String sql, Object... params) throws Exception {
        JDBCUtil j = new JDBCUtil();
        try {
            j.setSqlAndParameters(sql, params.length == 0 ? null : params);
            ResultSet rs = j.executeQuery();
            rs.next();
            return rs.getLong(1);
        } finally {
            j.close();
        }
    }
}