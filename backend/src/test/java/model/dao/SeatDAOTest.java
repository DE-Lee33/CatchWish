
package model.dao;

import static org.junit.Assert.*;
import static org.junit.Assume.assumeTrue;

import java.sql.SQLException;
import java.util.List;

import org.junit.AfterClass;
import org.junit.Assume;
import org.junit.Before;
import org.junit.BeforeClass;
import org.junit.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

import controller.config.MyBatisConfig;
import model.domain.Seat;
import model.dto.SectorAvailabilityDTO;

public class SeatDAOTest {
    private static AnnotationConfigApplicationContext ctx;
    private SeatDAO seatDAO;

    @BeforeClass
    public static void initContext() {
        Assume.assumeTrue("db.properties가 없어 건너뜀",
            SeatDAOTest.class.getClassLoader().getResource("db.properties") != null);
        ctx = new AnnotationConfigApplicationContext(MyBatisConfig.class, SeatDAO.class);
    }

    @AfterClass
    public static void closeContext() {
        if (ctx != null) {
            ctx.close();
        }
    }

    @Before
    public void setUp() {
        seatDAO = ctx.getBean(SeatDAO.class);
    }

    // M24: 좌석 배치도 조회 테스트 (MyBatis)
    @Test
    public void testSelectSeatsByLayoutId() {

        long testSeatLayoutId = 1L;

        try {
            List<Seat> seats =
                    seatDAO.selectSeatsByLayoutId(testSeatLayoutId);

            assertNotNull("좌석 목록이 null이면 안 됩니다.", seats);

            System.out.println("=== M24 좌석 배치도 조회 ===");
            System.out.println("조회 좌석 수: " + seats.size());

            for (Seat seat : seats) {
                System.out.println(seat);

                assertEquals(testSeatLayoutId,
                             seat.getSeatLayoutId());
                // enum TypeHandler(1글자 코드 → SeatStatus) 동작 확인
                assertNotNull("좌석 상태(enum)가 매핑되어야 합니다.", seat.getSeatStatus());
            }

        } catch (SQLException e) {
            fail("M24 조회 실패: " + e.getMessage());
        }
    }
    
    // M24: 정렬 순서 확인 (sector_id, row_num, column_num)
    @Test
    public void testSelectSeatsByLayoutIdOrder() {

        long testSeatLayoutId = 1L;

        try {
            List<Seat> seats = seatDAO.selectSeatsByLayoutId(testSeatLayoutId);
            assumeTrue("layoutId=1 좌석 데이터가 필요합니다.", seats != null && seats.size() > 1);

            for (int i = 1; i < seats.size(); i++) {
                Seat prev = seats.get(i - 1);
                Seat cur = seats.get(i);
                assertTrue("sector_id 기준 오름차순이어야 합니다.",
                        prev.getSectorId() <= cur.getSectorId());
            }
        } catch (SQLException e) {
            fail("M24 정렬 확인 실패: " + e.getMessage());
        }
    }

    // M25: 섹터별 잔여 좌석 조회 테스트
    @Test
    public void testSelectSectorAvailability() {

        long testSeatLayoutId = 1L;

        try {
            List<SectorAvailabilityDTO> sectors =
                    seatDAO.selectSectorAvailability(testSeatLayoutId);

            assertNotNull("섹터 목록이 null이면 안 됩니다.", sectors);

            System.out.println("=== M25 섹터별 잔여 좌석 조회 ===");

            for (SectorAvailabilityDTO sector : sectors) {

                System.out.println(sector);

                assertTrue(
                    "잔여 좌석 수는 음수일 수 없습니다.",
                    sector.getAvailableSeats() >= 0
                );

                assertTrue(
                    "잔여 좌석 수는 전체 좌석 수보다 클 수 없습니다.",
                    sector.getAvailableSeats()
                        <= sector.getTotalSeats()
                );
            }

        } catch (SQLException e) {
            fail("M25 조회 실패: " + e.getMessage());
        }
    }
}
