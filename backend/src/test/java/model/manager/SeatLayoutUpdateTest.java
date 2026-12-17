package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.fail;

import java.util.ArrayList;
import java.util.List;

import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dto.PerformanceRegisterRequest.SectorInput;
import model.dto.PerformanceRegisterRequest.SeatInput;
import model.dto.SeatLayoutUpdateRequest;

/** M21 공연 좌석 구조 수정 (SeatManager.updateSeatLayout) */
public class SeatLayoutUpdateTest extends PerformanceEditTest {

    @Test
    public void ownerReplacesSeatsBeforeBookingOpen() throws Exception {
        seed(false);
        // 기존: 구역 1개·좌석 2개 → 변경: 구역 2개·좌석 5개 (A구역 3, B구역 2)
        SeatLayoutUpdateRequest req = request(
                sector("A구역", gradeId, seat("A", 1, "1"), seat("A", 2, "2"), seat("A", 3, "3")),
                sector("B구역", gradeId, seat("B", 1, "1"), seat("B", 2, "2")));

        seatManager.updateSeatLayout(ownerId, performanceId, req);

        assertEquals(5, countSeats());
        assertEquals(2, queryLong("SELECT COUNT(*) FROM SECTOR WHERE PERFORMANCE_ID = ?", performanceId));
        // 배치도 행은 그대로 (같은 번호로 좌석·구역만 교체)
        assertEquals(1, queryLong("SELECT COUNT(*) FROM SEAT_LAYOUT WHERE SEAT_LAYOUT_ID = ?", layoutId));
        // 새 좌석은 모두 예매가능(A)
        assertEquals(5, queryLong("SELECT COUNT(*) FROM SEAT WHERE SEAT_LAYOUT_ID = ? AND SEAT_STATUS = 'A'", layoutId));
    }

    @Test
    public void drawnVenueCapacityIsUpdated() throws Exception {
        seed(false);                                               // 직접 그린 공연장: VENUE_TEMPLATE_ID 없음
        SeatLayoutUpdateRequest req = request(
                sector("A구역", gradeId, seat("A", 1, "1"), seat("A", 2, "2"), seat("A", 3, "3")));

        seatManager.updateSeatLayout(ownerId, performanceId, req);

        assertEquals(3, queryLong("SELECT VENUE_CAPACITY FROM VENUE WHERE VENUE_ID = ?", venueId));
    }

    @Test
    public void templateVenueCapacityIsNotChanged() throws Exception {
        seed(true);                                                // 템플릿 공연장: VENUE_TEMPLATE_ID 있음
        SeatLayoutUpdateRequest req = request(
                sector("A구역", gradeId, seat("A", 1, "1"), seat("A", 2, "2"), seat("A", 3, "3")));

        seatManager.updateSeatLayout(ownerId, performanceId, req);

        assertEquals(3, countSeats());
        assertEquals(2, queryLong("SELECT VENUE_CAPACITY FROM VENUE WHERE VENUE_ID = ?", venueId)); // 처음 값 그대로
    }

    @Test
    public void notOwnerGetsNotFound() throws Exception {
        seed(false);
        SeatLayoutUpdateRequest req = request(sector("A구역", gradeId, seat("A", 1, "1")));
        expect(ErrorCode.NOT_FOUND, () -> seatManager.updateSeatLayout(otherId, performanceId, req));
        assertEquals(2, countSeats());                             // 아무것도 안 바뀜
    }

    @Test
    public void cannotEditAfterBookingOpen() throws Exception {
        seed(false);
        exec("UPDATE PERFORMANCE SET BOOKING_OPEN_AT = SYSDATE - 1 WHERE PERFORMANCE_ID = ?", performanceId);
        SeatLayoutUpdateRequest req = request(sector("A구역", gradeId, seat("A", 1, "1")));
        expect(ErrorCode.CONFLICT, () -> seatManager.updateSeatLayout(ownerId, performanceId, req));
        assertEquals(2, countSeats());
    }

    @Test
    public void cannotEditWhenBookingSeatExists() throws Exception {
        seed(false);
        insertBookingWithSeat();
        SeatLayoutUpdateRequest req = request(sector("A구역", gradeId, seat("A", 1, "1")));
        expect(ErrorCode.CONFLICT, () -> seatManager.updateSeatLayout(ownerId, performanceId, req));
        assertEquals(2, countSeats());                             // 롤백돼서 기존 좌석이 남아 있어야 한다
    }

    @Test
    public void gradeOfAnotherPerformanceIsRejected() throws Exception {
        seed(false);
        SeatLayoutUpdateRequest req = request(sector("A구역", gradeId + 999999, seat("A", 1, "1")));
        expect(ErrorCode.BAD_REQUEST, () -> seatManager.updateSeatLayout(ownerId, performanceId, req));
        assertEquals(2, countSeats());
    }

    @Test
    public void duplicatePositionIsRejected() throws Exception {
        seed(false);
        SeatLayoutUpdateRequest req = request(
                sector("A구역", gradeId, seat("A", 1, "1"), seat("A", 1, "2")));   // 같은 행·열
        expect(ErrorCode.BAD_REQUEST, () -> seatManager.updateSeatLayout(ownerId, performanceId, req));
        assertEquals(2, countSeats());
    }

    @Test
    public void emptySectorsAreRejected() throws Exception {
        seed(false);
        expect(ErrorCode.BAD_REQUEST, () -> seatManager.updateSeatLayout(ownerId, performanceId, request()));
        expect(ErrorCode.BAD_REQUEST, () -> seatManager.updateSeatLayout(ownerId, performanceId, null));
        assertEquals(2, countSeats());
    }

    // ===================== 헬퍼 =====================

    private long countSeats() throws Exception {
        return queryLong("SELECT COUNT(*) FROM SEAT WHERE SEAT_LAYOUT_ID = ?", layoutId);
    }

    private SeatLayoutUpdateRequest request(SectorInput... sectors) {
        SeatLayoutUpdateRequest r = new SeatLayoutUpdateRequest();
        List<SectorInput> list = new ArrayList<>();
        for (SectorInput s : sectors) list.add(s);
        r.setSectors(list);
        return r;
    }

    private SectorInput sector(String name, Long gradeId, SeatInput... seats) {
        SectorInput s = new SectorInput();
        s.setSectorName(name);
        s.setGradeId(gradeId);
        List<SeatInput> list = new ArrayList<>();
        for (SeatInput seat : seats) list.add(seat);
        s.setSeats(list);
        return s;
    }

    private SeatInput seat(String row, int col, String number) {
        SeatInput s = new SeatInput();
        s.setRowNum(row);
        s.setColumnNum(col);
        s.setSeatNumber(number);
        return s;
    }

    interface Call { void run() throws Exception; }

    private void expect(ErrorCode code, Call call) throws Exception {
        try {
            call.run();
        } catch (ApiException e) {
            assertEquals(code, e.getErrorCode());
            return;
        }
        fail(code + " 예외가 나야 합니다.");
    }
}