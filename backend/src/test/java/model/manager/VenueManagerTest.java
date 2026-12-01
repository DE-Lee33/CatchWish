package model.manager;

import static org.junit.Assert.*;
import static org.junit.Assume.assumeTrue;

import java.sql.ResultSet;
import java.util.List;

import org.junit.AfterClass;
import org.junit.Assume;
import org.junit.Before;
import org.junit.BeforeClass;
import org.junit.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

import common.error.ApiException;
import common.error.ErrorCode;
import controller.config.MyBatisConfig;
import model.dao.JDBCUtil;
import model.dao.SeatDAO;
import model.dao.SeatLayoutDAO;
import model.dao.VenueDAO;
import model.dto.VenueTemplateResponse;
import model.dto.VenueTemplateResponse.TemplateSector;
import model.dto.VenueTemplateSummaryDTO;

public class VenueManagerTest {
    private static AnnotationConfigApplicationContext ctx;
    private VenueManager manager;

    @BeforeClass
    public static void initContext() {
        Assume.assumeTrue("db.properties가 없어 건너뜀",
            VenueManagerTest.class.getClassLoader().getResource("db.properties") != null);
        ctx = new AnnotationConfigApplicationContext(MyBatisConfig.class,
                VenueDAO.class, SeatLayoutDAO.class, SeatDAO.class, VenueManager.class);
    }

    @AfterClass
    public static void closeContext() {
        if (ctx != null) ctx.close();
    }

    @Before
    public void setUp() {
        manager = ctx.getBean(VenueManager.class);
    }

    @Test
    public void 목록은_템플릿_배치도만_나온다() throws Exception {
        List<VenueTemplateSummaryDTO> list = manager.findTemplateList();
        assertNotNull(list);
        assumeTrue("템플릿 데이터가 필요합니다.", !list.isEmpty());

        for (VenueTemplateSummaryDTO t : list) {
            assertEquals("목록에는 IS_TEMPLATE='Y'만 나와야 합니다.", "Y",
                    queryString("SELECT IS_TEMPLATE FROM SEAT_LAYOUT WHERE SEAT_LAYOUT_ID = ?", t.getSeatLayoutId()));
            assertNotNull(t.getVenueName());
        }
    }

    @Test
    public void 구조_좌석_수가_DB와_같다() throws Exception {
        List<VenueTemplateSummaryDTO> list = manager.findTemplateList();
        assumeTrue("템플릿 데이터가 필요합니다.", !list.isEmpty());

        long layoutId = list.get(0).getSeatLayoutId();
        VenueTemplateResponse t = manager.findTemplate(layoutId);
        assertEquals(layoutId, t.seatLayoutId());

        int seatCount = 0;
        for (TemplateSector s : t.sectors()) {
            assertNotNull(s.sectorName());
            seatCount += s.seats().size();
        }
        int expected = Integer.parseInt(queryString(
                "SELECT COUNT(*) FROM SEAT WHERE SEAT_LAYOUT_ID = ?", layoutId));
        assertEquals("섹터별로 묶은 좌석 합계가 DB 좌석 수와 같아야 합니다.", expected, seatCount);
        System.out.println("템플릿 " + layoutId + ": 섹터 " + t.sectors().size() + "개, 좌석 " + seatCount + "개");
    }

    @Test
    public void 없는_id는_NOT_FOUND() throws Exception {
        try {
            manager.findTemplate(Long.MAX_VALUE);
            fail("ApiException이 나와야 합니다.");
        } catch (ApiException expected) {
            assertEquals(ErrorCode.NOT_FOUND, expected.getErrorCode());
        }
    }

    @Test
    public void 템플릿이_아닌_배치도는_NOT_FOUND() throws Exception {
        String id = queryString("SELECT MIN(SEAT_LAYOUT_ID) FROM SEAT_LAYOUT WHERE IS_TEMPLATE = 'N'", null);
        assumeTrue("IS_TEMPLATE='N' 데이터가 필요합니다.", id != null);
        try {
            manager.findTemplate(Long.parseLong(id));
            fail("공연 전용 배치도는 조회되면 안 됩니다.");
        } catch (ApiException expected) {
            assertEquals(ErrorCode.NOT_FOUND, expected.getErrorCode());
        }
    }

    private String queryString(String sql, Long param) throws Exception {
        JDBCUtil jdbc = new JDBCUtil();
        jdbc.setSqlAndParameters(sql, param == null ? null : new Object[] { param });
        try {
            ResultSet rs = jdbc.executeQuery();
            return rs.next() ? rs.getString(1) : null;
        } finally {
            jdbc.close();
        }
    }
}