package model.manager;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.fail;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;

import org.junit.Test;

import common.error.ApiException;
import common.error.ErrorCode;
import model.domain.Performance;
import model.domain.SeatGrade;
import model.domain.enums.ApprovalStatus;
import model.dto.PerformanceRegisterRequest;
import model.dto.PerformanceRegisterRequest.GradeInput;
import model.dto.PerformanceRegisterRequest.RentalInput;

/** M10 공연 수정 (PerformanceManager.update). 파일은 바꾸지 않는 경로(proof·poster = null)만 검사한다 */
public class PerformanceUpdateTest extends PerformanceEditTest {

    @Test
    public void ownerCanUpdateInfoAndGradePrice() throws Exception {
        seed(false);
        PerformanceRegisterRequest req = requestFromDb();
        req.setPerformanceName("수정된 공연명");
        req.setRunningTime(150);
        req.getGrades().get(0).setPrice(120000);

        performanceManager.update(ownerId, performanceId, req, null, null);

        Performance after = performanceDAO.findById(performanceId);
        assertEquals("수정된 공연명", after.getPerformanceName());
        assertEquals(150, after.getRunningTime());
        assertEquals(120000, performanceDAO.findGradeList(performanceId).get(0).getPrice());
    }

    @Test
    public void notOwnerGetsNotFound() throws Exception {
        seed(false);
        PerformanceRegisterRequest req = requestFromDb();
        expect(ErrorCode.NOT_FOUND, () -> performanceManager.update(otherId, performanceId, req, null, null));
    }

    @Test
    public void unknownPerformanceGetsNotFound() throws Exception {
        seed(false);
        PerformanceRegisterRequest req = requestFromDb();
        expect(ErrorCode.NOT_FOUND, () -> performanceManager.update(ownerId, -1L, req, null, null));
    }

    @Test
    public void pastPerformanceCannotBeEdited() throws Exception {
        seed(false);
        // 이미 지난 공연: 공연 3일 전, 오픈 10일 전, 취소 마감 3일 전
        exec("UPDATE PERFORMANCE SET SHOW_AT = SYSDATE - 3, BOOKING_OPEN_AT = SYSDATE - 10, "
                + "CANCEL_DEADLINE_AT = SYSDATE - 3 WHERE PERFORMANCE_ID = ?", performanceId);
        PerformanceRegisterRequest req = requestFromDb();
        expect(ErrorCode.CONFLICT, () -> performanceManager.update(ownerId, performanceId, req, null, null));
    }

    @Test
    public void gradeCannotBeAddedOrRemoved() throws Exception {
        seed(false);
        PerformanceRegisterRequest req = requestFromDb();
        req.getGrades().add(newGrade(null, "신규", 50000));       // 추가
        expect(ErrorCode.BAD_REQUEST, () -> performanceManager.update(ownerId, performanceId, req, null, null));

        PerformanceRegisterRequest req2 = requestFromDb();
        req2.setGrades(new ArrayList<>());                         // 삭제
        expect(ErrorCode.BAD_REQUEST, () -> performanceManager.update(ownerId, performanceId, req2, null, null));
    }

    @Test
    public void gradeFromAnotherPerformanceIsRejected() throws Exception {
        seed(false);
        PerformanceRegisterRequest req = requestFromDb();
        req.getGrades().get(0).setGradeId(-1L);
        expect(ErrorCode.BAD_REQUEST, () -> performanceManager.update(ownerId, performanceId, req, null, null));
    }

    @Test
    public void venueTemplateCannotChange() throws Exception {
        seed(true);
        PerformanceRegisterRequest req = requestFromDb();
        req.setVenueTemplateId(venueId + 999999);
        expect(ErrorCode.BAD_REQUEST, () -> performanceManager.update(ownerId, performanceId, req, null, null));
    }

    @Test
    public void rejectedBecomesPendingAndReasonCleared() throws Exception {
        seed(false);
        exec("UPDATE PERFORMANCE SET APPROVAL_STATUS = 'R', REJECT_REASON = '사유' WHERE PERFORMANCE_ID = ?", performanceId);

        performanceManager.update(ownerId, performanceId, requestFromDb(), null, null);

        Performance after = performanceDAO.findById(performanceId);
        assertEquals(ApprovalStatus.PENDING, after.getApprovalStatus());
        assertNull(after.getRejectReason());
    }

    @Test
    public void pendingStaysPending() throws Exception {
        seed(false);
        exec("UPDATE PERFORMANCE SET APPROVAL_STATUS = 'P' WHERE PERFORMANCE_ID = ?", performanceId);
        performanceManager.update(ownerId, performanceId, requestFromDb(), null, null);
        assertEquals(ApprovalStatus.PENDING, performanceDAO.findById(performanceId).getApprovalStatus());
    }

    @Test
    public void approvedStaysApprovedWhenScheduleSame() throws Exception {
        seed(false);
        exec("UPDATE PERFORMANCE SET APPROVAL_STATUS = 'A' WHERE PERFORMANCE_ID = ?", performanceId);
        PerformanceRegisterRequest req = requestFromDb();
        req.setPerformanceName("이름만 변경");
        performanceManager.update(ownerId, performanceId, req, null, null);
        assertEquals(ApprovalStatus.APPROVED, performanceDAO.findById(performanceId).getApprovalStatus());
    }

    @Test
    public void approvedBecomesPendingWhenScheduleChanged() throws Exception {
        seed(false);                                               // 예매 오픈 전(내일), 예매 내역 없음
        exec("UPDATE PERFORMANCE SET APPROVAL_STATUS = 'A' WHERE PERFORMANCE_ID = ?", performanceId);
        PerformanceRegisterRequest req = requestFromDb();
        moveShow(req, 1 * DAY);                                    // 공연·취소마감·대관을 하루 뒤로

        performanceManager.update(ownerId, performanceId, req, null, null);

        Performance after = performanceDAO.findById(performanceId);
        assertEquals(ApprovalStatus.PENDING, after.getApprovalStatus());
        assertEquals(req.getShowAt().getTime(), after.getShowAt().getTime());
    }

    @Test
    public void scheduleCannotChangeAfterBookingOpen() throws Exception {
        seed(false);
        exec("UPDATE PERFORMANCE SET BOOKING_OPEN_AT = SYSDATE - 1 WHERE PERFORMANCE_ID = ?", performanceId);
        PerformanceRegisterRequest req = requestFromDb();
        moveShow(req, 1 * DAY);
        expect(ErrorCode.CONFLICT, () -> performanceManager.update(ownerId, performanceId, req, null, null));
    }

    @Test
    public void infoCanChangeAfterBookingOpenIfScheduleSame() throws Exception {
        seed(false);
        exec("UPDATE PERFORMANCE SET BOOKING_OPEN_AT = SYSDATE - 1 WHERE PERFORMANCE_ID = ?", performanceId);
        PerformanceRegisterRequest req = requestFromDb();           // 일시는 그대로
        req.setCastInfo("출연진 변경");
        performanceManager.update(ownerId, performanceId, req, null, null);
        assertEquals("출연진 변경", performanceDAO.findById(performanceId).getCastInfo());
    }

    @Test
    public void scheduleCannotChangeWhenBookingExists() throws Exception {
        seed(false);
        insertBookingWithSeat();
        PerformanceRegisterRequest req = requestFromDb();
        moveShow(req, 1 * DAY);
        expect(ErrorCode.CONFLICT, () -> performanceManager.update(ownerId, performanceId, req, null, null));
    }

    @Test
    public void gradeNameLockedButPriceAllowedWhenBookingExists() throws Exception {
        seed(false);
        insertBookingWithSeat();

        PerformanceRegisterRequest rename = requestFromDb();
        rename.getGrades().get(0).setGradeName("이름변경");
        expect(ErrorCode.CONFLICT, () -> performanceManager.update(ownerId, performanceId, rename, null, null));

        PerformanceRegisterRequest price = requestFromDb();
        price.getGrades().get(0).setPrice(130000);
        performanceManager.update(ownerId, performanceId, price, null, null);
        assertEquals(130000, performanceDAO.findGradeList(performanceId).get(0).getPrice());
    }

    // ===================== 헬퍼 =====================

    /** 현재 DB 값 그대로 담은 수정 요청 (여기서 필요한 값만 바꿔서 쓴다) */
    private PerformanceRegisterRequest requestFromDb() throws Exception {
        Performance p = performanceDAO.findById(performanceId);
        PerformanceRegisterRequest r = new PerformanceRegisterRequest();
        r.setVenueTemplateId(p.getVenueTemplateId());
        r.setPerformanceName(p.getPerformanceName());
        r.setGenre(p.getGenre());
        r.setCastInfo(p.getCastInfo());
        r.setDescription(p.getDescription());
        r.setRunningTime(p.getRunningTime());
        r.setMaxTicketsPerMember(p.getMaxTicketsPerMember());
        r.setShowAt(p.getShowAt());
        r.setBookingOpenAt(p.getBookingOpenAt());
        r.setCancelDeadlineAt(p.getCancelDeadlineAt());
        r.setVenueName(p.getVenueName());
        r.setVenueAddress(p.getVenueAddress());

        List<GradeInput> grades = new ArrayList<>();
        for (SeatGrade g : performanceDAO.findGradeList(performanceId)) {
            grades.add(newGrade(g.getGradeId(), g.getGradeName(), g.getPrice()));
        }
        r.setGrades(grades);

        RentalInput rental = new RentalInput();
        rental.setRentalStartAt(new Date(p.getShowAt().getTime() - 2 * HOUR));
        rental.setRentalEndAt(new Date(p.getShowAt().getTime() + 5 * HOUR));
        r.setRental(rental);
        return r;
    }

    private GradeInput newGrade(Long gradeId, String name, int price) {
        GradeInput g = new GradeInput();
        g.setGradeId(gradeId);
        g.setGradeName(name);
        g.setPrice(price);
        return g;
    }

    /** 공연·취소마감 일시를 뒤로 밀고 대관 기간도 새 공연 일시를 포함하게 맞춘다 */
    private void moveShow(PerformanceRegisterRequest r, long delta) {
        r.setShowAt(new Date(r.getShowAt().getTime() + delta));
        r.setCancelDeadlineAt(new Date(r.getCancelDeadlineAt().getTime() + delta));
        r.getRental().setRentalStartAt(new Date(r.getShowAt().getTime() - 2 * HOUR));
        r.getRental().setRentalEndAt(new Date(r.getShowAt().getTime() + 5 * HOUR));
    }

    interface Call { void run() throws Exception; }

    /** 지정한 ErrorCode의 ApiException이 나야 통과. ApiException의 코드 getter 이름이 다르면 여기만 고친다 */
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