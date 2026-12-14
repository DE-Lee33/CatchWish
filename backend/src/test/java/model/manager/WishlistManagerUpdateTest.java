package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.WishlistDAO;
import model.domain.Wishlist;
import model.dto.WishlistResponseDTO;

// M34 위시 수정은 가짜 DAO로 본다 (DB 없이)
public class WishlistManagerUpdateTest {

    private static final long ME = 1L;
    private static final long PERFORMANCE = 100L;

    private static class FakeWishlistDAO extends WishlistDAO {
        List<WishlistResponseDTO> mine = new ArrayList<>();
        boolean sectorInPerformance = true;
        int updatedRows = 1;
        SQLException updateError;
        Long updatedWishlistId;
        Long updatedSectorId;
        boolean updated;

        FakeWishlistDAO() {
            super(null);
        }

        @Override
        public List<WishlistResponseDTO> selectWishlistByMemberId(Long memberId) {
            return mine;
        }

        @Override
        public boolean existsSectorInPerformance(Long sectorId, Long performanceId) {
            return sectorInPerformance;
        }

        @Override
        public int updateSector(Long wishlistId, Long memberId, Long sectorId)
                throws SQLException {
            if (updateError != null) throw updateError;
            updated = true;
            updatedWishlistId = wishlistId;
            updatedSectorId = sectorId;
            return updatedRows;
        }
    }

    private static WishlistResponseDTO item(
            long wishlistId, long performanceId, Long sectorId) {
        return new WishlistResponseDTO(
            new Wishlist(wishlistId, ME, performanceId, sectorId, null, null),
            "공연", null, null
        );
    }

    private final FakeWishlistDAO dao = new FakeWishlistDAO();
    private final WishlistManager manager = new WishlistManager(dao);

    private ErrorCode updateError(long wishlistId, Long sectorId) {
        return assertThrows(
            ApiException.class,
            () -> manager.update(wishlistId, ME, sectorId)
        ).getErrorCode();
    }

    @Test
    public void 구역을_바꾸면_DAO에_넘기고_바뀐_목록을_돌려준다() throws Exception {
        dao.mine.add(item(10L, PERFORMANCE, null));

        List<WishlistResponseDTO> result = manager.update(10L, ME, 7L);

        assertEquals(Long.valueOf(10L), dao.updatedWishlistId);
        assertEquals(Long.valueOf(7L), dao.updatedSectorId);
        assertEquals(dao.mine, result);
    }

    @Test
    public void 구역을_null로_바꾸면_공연_전체로_바꾼다() throws Exception {
        dao.mine.add(item(10L, PERFORMANCE, 7L));

        manager.update(10L, ME, null);

        assertEquals(Long.valueOf(10L), dao.updatedWishlistId);
        assertNull(dao.updatedSectorId);
    }

    @Test
    public void 같은_구역으로_바꾸는_요청은_바꾸지_않고_그대로_돌려준다()
            throws Exception {
        dao.mine.add(item(10L, PERFORMANCE, 7L));

        List<WishlistResponseDTO> result = manager.update(10L, ME, 7L);

        assertEquals(dao.mine, result);
        assertEquals(false, dao.updated);
    }

    @Test
    public void 없는_항목이나_남의_항목은_NOT_FOUND() {
        dao.mine.add(item(10L, PERFORMANCE, null));

        assertEquals(ErrorCode.NOT_FOUND, updateError(99L, 7L));
        assertEquals(false, dao.updated);
    }

    @Test
    public void 그_공연의_구역이_아니면_NOT_FOUND() {
        dao.mine.add(item(10L, PERFORMANCE, null));
        dao.sectorInPerformance = false;

        assertEquals(ErrorCode.NOT_FOUND, updateError(10L, 7L));
        assertEquals(false, dao.updated);
    }

    @Test
    public void 같은_공연에_이미_그_구역_위시가_있으면_CONFLICT() {
        dao.mine.add(item(10L, PERFORMANCE, null));
        dao.mine.add(item(11L, PERFORMANCE, 7L));

        assertEquals(ErrorCode.CONFLICT, updateError(10L, 7L));
        assertEquals(false, dao.updated);
    }

    @Test
    public void 다른_공연의_같은_구역_번호는_중복이_아니다()
            throws Exception {
        dao.mine.add(item(10L, PERFORMANCE, null));
        dao.mine.add(item(11L, 200L, 7L));

        manager.update(10L, ME, 7L);

        assertEquals(Long.valueOf(7L), dao.updatedSectorId);
    }

    @Test
    public void 사전_확인_뒤_DB_유니크_위반이_나면_CONFLICT() {
        dao.mine.add(item(10L, PERFORMANCE, null));
        dao.updateError = new SQLException("unique", "23000", 1);

        assertEquals(ErrorCode.CONFLICT, updateError(10L, 7L));
    }

    @Test
    public void UPDATE가_0행이면_NOT_FOUND() {
        dao.mine.add(item(10L, PERFORMANCE, null));
        dao.updatedRows = 0;

        assertEquals(ErrorCode.NOT_FOUND, updateError(10L, 7L));
    }
}
