package model.manager;

import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.sql.Timestamp;

import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import scheduler.BookingOpenNotificationScheduler;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.JDBCUtil;
import model.dao.PerformanceDAO;
import model.domain.Performance;
import model.domain.SeatGrade;
import model.domain.VenueRentalProof;
import model.domain.enums.ApprovalStatus;
import model.dto.MyPerformanceSummary;
import model.dto.PerformanceDetailResponse;
import model.dto.PerformanceRegisterRequest;
import model.dto.PerformanceReviewResponse;
import model.dto.PerformanceRegisterRequest.GradeInput;
import model.dto.PerformanceRegisterRequest.RentalInput;
import model.storage.FileStorage;
import model.storage.StoredFile;
import model.dao.PresaleCodeDAO;
import model.domain.PresaleCode;
import model.dto.PerformanceRegisterRequest.PresaleInput;

@Service
public class PerformanceManager {
    // 화면이 한 페이지 개수를 정하면 요청마다 다르게 보낼 수 있어 서버가 고정한다
    static final int PAGE_SIZE = 10;

    // PERFORMANCE.REJECT_REASON VARCHAR2(500): 바이트 단위라 한글(UTF-8 3바이트)은 약 160자까지 들어간다
    private static final int MAX_REJECT_REASON_BYTES = 500;

    private final PerformanceDAO performanceDAO;
    private final SeatManager seatManager;
    private final FileStorage fileStorage;
    private final BookingOpenNotificationScheduler bookingOpenNotificationScheduler;
    private final PresaleCodeDAO presaleCodeDAO;

    public PerformanceManager(
            PerformanceDAO performanceDAO, 
            SeatManager seatManager, 
            FileStorage fileStorage,
            BookingOpenNotificationScheduler bookingOpenNotificationScheduler,
            PresaleCodeDAO presaleCodeDAO) {

        this.performanceDAO = performanceDAO;
        this.seatManager = seatManager;
        this.fileStorage = fileStorage;
        this.bookingOpenNotificationScheduler = bookingOpenNotificationScheduler;
        this.presaleCodeDAO = presaleCodeDAO;
        }

    public List<Performance> findPerformanceList(String genre, int page) throws Exception {
        checkPage(page);
        return performanceDAO.findApprovedList(genre, page, PAGE_SIZE);
    }

    public int countPerformances(String genre) throws Exception {
        return performanceDAO.countApproved(genre);
    }

    // keyword가 없거나 비면 DAO가 전체로 검색한다 (DECISIONS "빈 검색어")
    public List<Performance> searchPerformances(String keyword, String genre, int page) throws Exception {
        checkPage(page);
        return performanceDAO.search(keyword, genre, page, PAGE_SIZE);
    }

    public int countSearchResults(String keyword, String genre) throws Exception {
        return performanceDAO.countSearch(keyword, genre);
    }

    // DAO는 page가 1보다 작으면 IllegalArgumentException(500)을 던지므로 그 전에 400으로 막는다
    private void checkPage(int page) {
        if (page < 1) {
            throw new ApiException(ErrorCode.BAD_REQUEST);
        }
    }

    // M8 내가 등록한 공연. 심사 상태와 상관없이 전부, 최근 등록 순 + 공연별 전체 좌석 수·잔여석 수
    public List<MyPerformanceSummary> findMyPerformances(long registrantId) throws Exception {
        return performanceDAO.findMyList(registrantId);
    }

    // viewerId는 로그인 안 했으면 null
    public PerformanceDetailResponse findPerformance(long performanceId, Long viewerId) throws Exception {
        Performance performance = performanceDAO.findById(performanceId);
        // 심사 중·반려 공연은 등록자 본인만 본다. 남에게는 있다는 것도 숨기려고 403 대신 404
        boolean owner = performance != null
                && viewerId != null
                && viewerId.equals(performance.getRegistrantId());

        // 공개된 공연과 등록자 본인의 공연을 조회할 수 있다.
        boolean visible = performance != null && (performance.isApproved() || owner);
        if (!visible) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        PerformanceDetailResponse.RentalPeriod rental = null;

        if (owner) {
            VenueRentalProof proof = performanceDAO.findRentalProof(performanceId);

            if (proof != null && proof.getRentalStartAt() != null && proof.getRentalEndAt() != null) {
                rental = new PerformanceDetailResponse.RentalPeriod(
                        proof.getRentalStartAt().getTime(),
                        proof.getRentalEndAt().getTime());
            }
        }

        return new PerformanceDetailResponse(
                performance, performanceDAO.findGradeList(performanceId), rental);
    }

    // ===================== M30 관리자 심사 =====================

    /** M30-1 심사 대기 목록 (먼저 신청한 순) */
    public List<Performance> findPendingPerformances() throws Exception {
        return performanceDAO.findListByStatus(ApprovalStatus.PENDING);
    }

    /** M30-1 심사 상세: 공연 정보 + 대관 증빙. 없는 공연이면 404 */
    public PerformanceReviewResponse findPerformanceForReview(long performanceId) throws Exception {
        Performance performance = performanceDAO.findById(performanceId);
        if (performance == null) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        return new PerformanceReviewResponse(performance, performanceDAO.findRentalProof(performanceId));
    }

    /** M30-1 증빙 파일: 심사 화면에서 열어 볼 증빙의 서버 경로. 없으면 404 */
    public VenueRentalProof findRentalProofForReview(long performanceId) throws Exception {
        VenueRentalProof proof = performanceDAO.findRentalProof(performanceId);
        if (proof == null) {
            throw new ApiException(ErrorCode.NOT_FOUND, "대관 증빙 파일이 없습니다.");
        }
        return proof;
    }

    /** M30-2 승인. 심사 중(P)인 공연만 바뀌므로 이미 처리된 공연이면 409 */
    public void approve(long performanceId, long adminId) throws Exception {
        if (performanceDAO.approve(performanceId, adminId) == 0) {
            throw reviewConflictOrNotFound(performanceId);
        }
    }

    /** M30-3 반려. 사유는 필수(앞뒤 공백 제거 후 1자 이상, 500바이트 이하) */
    public void reject(long performanceId, long adminId, String rejectReason) throws Exception {
        String reason = rejectReason == null ? "" : rejectReason.trim();
        if (reason.isEmpty()) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "반려 사유를 입력하세요.");
        }
        if (reason.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > MAX_REJECT_REASON_BYTES) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "반려 사유가 너무 깁니다. 한글 기준 160자 이내로 입력하세요.");
        }
        if (performanceDAO.reject(performanceId, adminId, reason) == 0) {
            throw reviewConflictOrNotFound(performanceId);
        }
    }

    // UPDATE가 0행이면 공연이 없거나 이미 심사가 끝난 것이다. 둘을 구분해서 알려 준다
    private ApiException reviewConflictOrNotFound(long performanceId) throws Exception {
        if (performanceDAO.findById(performanceId) == null) {
            return new ApiException(ErrorCode.NOT_FOUND);
        }
        return new ApiException(ErrorCode.CONFLICT, "이미 심사가 끝난 공연입니다.");
    }

    // ===================== M9 등록 =====================

    public long registerPerformance(long registrantId, PerformanceRegisterRequest req,
            MultipartFile proof, MultipartFile poster) throws Exception {
        validate(req);
        fileStorage.validateProof(proof);
        fileStorage.validatePoster(poster);

        JDBCUtil jdbcUtil = new JDBCUtil();              // 트랜잭션 소유자 = Manager
        List<StoredFile> savedFiles = new ArrayList<>();

        try {
            // 1. 포스터: 공연 INSERT에 URL이 필요해서 먼저 저장 (선택)
            Performance p = new Performance();
            if (poster != null && !poster.isEmpty()) {
                StoredFile posterFile = fileStorage.savePoster(poster);
                savedFiles.add(posterFile);
                p.setPosterUrl(posterFile.getWebPath());
            }

            // 2. 공연 (심사중 P) -> TEMP: 즉시 승인(A)
            p.setRegistrantId(registrantId);
            p.setVenueTemplateId(req.getVenueTemplateId());
            p.setPerformanceName(req.getPerformanceName());
            p.setGenre(req.getGenre());
            p.setCastInfo(req.getCastInfo());
            p.setDescription(req.getDescription());
            p.setRunningTime(req.getRunningTime());
            p.setShowAt(req.getShowAt());
            p.setBookingOpenAt(req.getBookingOpenAt());
            p.setCancelDeadlineAt(req.getCancelDeadlineAt());
            p.setMaxTicketsPerMember(req.getMaxTicketsPerMember());
            p.setVenueName(req.getVenueName());
            p.setVenueAddress(req.getVenueAddress());
            long perfId = performanceDAO.create(jdbcUtil, p);

            // 3. 등급: 임시키 → 실제 grade_id
            Map<String, Long> gradeIdByKey = new HashMap<>();
            for (GradeInput g : req.getGrades()) {
                SeatGrade grade = new SeatGrade();
                grade.setPerformanceId(perfId);
                grade.setGradeName(g.getGradeName());
                grade.setPrice(g.getPrice());
                gradeIdByKey.put(g.getGradeKey(), performanceDAO.createGrade(jdbcUtil, grade));
            }

            // 4. (VENUE) + 좌석 배치 + 구역 + 좌석
            seatManager.createLayout(jdbcUtil, perfId, req.getVenueTemplateId(),
                    req.getVenueName(), req.getVenueAddress(), req.getLayout(), gradeIdByKey);

            // 선예매를 선택했으면 새 공연 번호로 코드를 저장한다.
            PresaleInput presale = req.getPresale();
            if (presale != null) {
                PresaleCode code = new PresaleCode();
                code.setPerformanceId(perfId);
                code.setCodeValue(presale.codeValue().trim());
                code.setSeatLimit(presaleSeatLimit(presale, req.getMaxTicketsPerMember()));
                code.setStartAt(new Timestamp(presale.startAt()));
                code.setEndAt(new Timestamp(presale.endAt()));

                if (presaleCodeDAO.insertPresaleCode(jdbcUtil, code) != 1) {
                    throw new IllegalStateException("선예매 코드를 저장하지 못했습니다.");
                }
            }
            // 5. 대관 증빙: 롤백이 안 되는 파일 저장은 맨 뒤
            StoredFile proofFile = fileStorage.saveProof(proof);
            savedFiles.add(proofFile);

            VenueRentalProof vp = new VenueRentalProof();
            vp.setPerformanceId(perfId);
            vp.setFilePath(proofFile.getWebPath());
            vp.setOriginalFileName(proofFile.getOriginalName());
            vp.setRentalStartAt(req.getRental().getRentalStartAt());
            vp.setRentalEndAt(req.getRental().getRentalEndAt());
            performanceDAO.createRentalProof(jdbcUtil, vp);

            jdbcUtil.commit();
            
            // 공연 정보가 DB에 확정된 뒤 저장된 오픈 시각에 알림 발송을 예약한다.
            bookingOpenNotificationScheduler.reschedule(perfId);
            
            return perfId;
        } catch (Exception e) {
            // 순서 중요: Oracle은 commit 없이 close하면 자동 커밋하므로 rollback이 먼저
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }
            for (StoredFile f : savedFiles) fileStorage.delete(f);
            throw e;
        } finally {
            jdbcUtil.close();
        }
    }

    // ===================== M10 수정 =====================

    /**
     * M10 공연 수정. 요청 형식은 M9와 같다 (proof·poster는 바꿀 때만, layout·venueTemplateId는 바꿀 수 없어 무시).
     * 등급은 gradeId로 기존 등급을 가리켜야 한다.
     */
    public void update(long memberId, long performanceId, PerformanceRegisterRequest req,
            MultipartFile proof, MultipartFile poster) throws Exception {
        // 1) 권한·상태: 없는 공연, 남의 공연은 404
        Performance p = performanceDAO.findById(performanceId);
        if (p == null) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        if (p.getRegistrantId() != memberId) {
            throw new ApiException(ErrorCode.NOT_FOUND, "수정 권한이 없습니다.");
        }
        Date now = new Date();
        if (p.getShowAt().before(now)) {
            throw cannotEdit("이미 지난 공연입니다.");
        }

        // 2) 입력 검증
        validateCommon(req);
        if (req.getVenueTemplateId() != null && !req.getVenueTemplateId().equals(p.getVenueTemplateId())) {
            throw bad("공연장 템플릿은 변경할 수 없습니다.");
        }
        boolean newProof = proof != null && !proof.isEmpty();
        boolean newPoster = poster != null && !poster.isEmpty();
        if (newProof) fileStorage.validateProof(proof);
        if (newPoster) fileStorage.validatePoster(poster);

        // 3) 등급: 기존 등급을 빠짐없이 한 번씩, 추가·삭제 없이. 예매가 있으면 등급명은 그대로
        boolean hasBookings = performanceDAO.hasBookings(performanceId);
        Map<Long, SeatGrade> oldGradeById = new HashMap<>();
        for (SeatGrade g : performanceDAO.findGradeList(performanceId)) {
            oldGradeById.put(g.getGradeId(), g);
        }
        if (req.getGrades() == null || req.getGrades().size() != oldGradeById.size()) {
            throw bad("등급은 추가하거나 삭제할 수 없습니다.");
        }
        Set<Long> seenGradeIds = new HashSet<>();
        List<SeatGrade> gradesToUpdate = new ArrayList<>();
        for (GradeInput g : req.getGrades()) {
            SeatGrade oldGrade = g.getGradeId() == null ? null : oldGradeById.get(g.getGradeId());
            if (oldGrade == null || !seenGradeIds.add(g.getGradeId())) {
                throw bad("등급 정보가 올바르지 않습니다.");
            }
            if (isBlank(g.getGradeName()) || g.getGradeName().length() > 20)
                throw bad("등급명은 1~20자여야 합니다.");
            if (g.getPrice() < 0 || g.getPrice() > 99_999_999)
                throw bad("가격이 올바르지 않습니다.");
            if (hasBookings && !oldGrade.getGradeName().equals(g.getGradeName())) {
                throw cannotEdit("예매 내역이 있어 등급명은 바꿀 수 없습니다.");
            }
            SeatGrade ng = new SeatGrade();
            ng.setGradeId(g.getGradeId());
            ng.setPerformanceId(performanceId);
            ng.setGradeName(g.getGradeName());
            ng.setPrice(g.getPrice());
            gradesToUpdate.add(ng);
        }

        // 4) 일시 변경: 예매 오픈 후이거나 예매 내역이 있으면 불가
        boolean scheduleChanged = differs(p.getShowAt(), req.getShowAt())
                || differs(p.getBookingOpenAt(), req.getBookingOpenAt())
                || differs(p.getCancelDeadlineAt(), req.getCancelDeadlineAt());
        if (scheduleChanged) {
            if (!p.getBookingOpenAt().after(now)) {
                throw cannotEdit("예매가 오픈된 공연은 일시를 변경할 수 없습니다.");
            }
            if (hasBookings) {
                throw cannotEdit("예매 내역이 있는 공연은 일시를 변경할 수 없습니다.");
            }
        }

        // 5) 심사 상태: 반려(R)면 재심사(P), 승인(A)인데 일시가 바뀌면 재심사(P), 그 외 유지
        //    A 공연의 다른 핵심 정보 변경도 재심사할지는 미정 → 정해지면 이 부분만 고친다
        ApprovalStatus oldStatus = p.getApprovalStatus();
        ApprovalStatus newStatus = oldStatus;
        if (oldStatus == ApprovalStatus.REJECTED) {
            newStatus = ApprovalStatus.PENDING;
        } else if (oldStatus == ApprovalStatus.APPROVED && scheduleChanged) {
            newStatus = ApprovalStatus.PENDING;
        }

        // 6) 대관 증빙: 처음부터 없던 공연은 새로 넣어야 하므로 파일이 필수
        VenueRentalProof oldProof = performanceDAO.findRentalProof(performanceId);
        if (oldProof == null && !newProof) {
            throw bad("대관 증빙 파일을 첨부해주세요.");
        }
        String oldPosterUrl = p.getPosterUrl();

        // 7) 저장 (한 트랜잭션)
        JDBCUtil jdbcUtil = new JDBCUtil();
        List<StoredFile> newFiles = new ArrayList<>();
        try {
            if (newPoster) {
                StoredFile posterFile = fileStorage.savePoster(poster);
                newFiles.add(posterFile);
                p.setPosterUrl(posterFile.getWebPath());
            }
            p.setPerformanceName(req.getPerformanceName());
            p.setGenre(req.getGenre());
            p.setCastInfo(req.getCastInfo());
            p.setDescription(req.getDescription());
            p.setRunningTime(req.getRunningTime());
            p.setShowAt(req.getShowAt());
            p.setBookingOpenAt(req.getBookingOpenAt());
            p.setCancelDeadlineAt(req.getCancelDeadlineAt());
            p.setMaxTicketsPerMember(req.getMaxTicketsPerMember());
            p.setVenueName(req.getVenueName());
            p.setVenueAddress(req.getVenueAddress());
            p.setApprovalStatus(newStatus);
            if (newStatus == ApprovalStatus.PENDING) {
                p.setRejectReason(null);                 // 재심사로 넘어가면 이전 반려 사유는 지운다
            }

            // 수정 화면을 연 뒤 관리자가 먼저 승인·반려했으면 0행 → 덮어쓰지 않고 충돌 처리
            if (performanceDAO.update(jdbcUtil, p, oldStatus) == 0) {
                throw new ApiException(ErrorCode.CONFLICT, "심사 상태가 바뀌었습니다. 새로고침 후 다시 시도해 주세요.");
            }

            for (SeatGrade g : gradesToUpdate) {
                if (performanceDAO.updateGrade(jdbcUtil, g) == 0) {
                    throw bad("등급 정보가 올바르지 않습니다.");
                }
            }

            // 롤백이 안 되는 파일 저장은 DB 작업 맨 뒤
            VenueRentalProof vp = new VenueRentalProof();
            vp.setPerformanceId(performanceId);
            vp.setRentalStartAt(req.getRental().getRentalStartAt());
            vp.setRentalEndAt(req.getRental().getRentalEndAt());
            if (newProof) {
                StoredFile proofFile = fileStorage.saveProof(proof);
                newFiles.add(proofFile);
                vp.setFilePath(proofFile.getWebPath());
                vp.setOriginalFileName(proofFile.getOriginalName());
            } else {
                vp.setFilePath(oldProof.getFilePath());
                vp.setOriginalFileName(oldProof.getOriginalFileName());
            }
            if (oldProof == null) {
                performanceDAO.createRentalProof(jdbcUtil, vp);
            } else {
                performanceDAO.updateRentalProof(jdbcUtil, vp);
            }

            jdbcUtil.commit();
        } catch (Exception e) {
            // 순서 중요: Oracle은 commit 없이 close하면 자동 커밋하므로 rollback이 먼저
            try { jdbcUtil.rollback(); } catch (Exception ignore) { }
            for (StoredFile f : newFiles) fileStorage.delete(f);
            throw e;
        } finally {
            jdbcUtil.close();
        }
        // 일정 변경이 DB에 확정된 뒤 새 오픈 시각으로 알림 예약을 갱신한다.
        if (scheduleChanged) {
            bookingOpenNotificationScheduler.reschedule(performanceId);
        }

        // 8) 커밋 뒤 교체된 옛 파일 정리 (실패해도 수정 결과에는 영향 없음)
        if (newPoster) fileStorage.deleteByWebPath(oldPosterUrl);
        if (newProof && oldProof != null) fileStorage.deleteByWebPath(oldProof.getFilePath());
    }
    
    // ===================== M11 삭제 =====================

    /**
     * M11 공연 삭제:
     * 등록자 본인만, 예매 내역이 없을 때만 가능하다.
     */
    public void remove(long memberId, long performanceId) throws Exception {

        Performance performance = performanceDAO.findById(performanceId);

        if (performance == null) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }

        if (performance.getRegistrantId() != memberId) {
            throw new ApiException(ErrorCode.NOT_FOUND, "삭제 권한이 없습니다.");
        }

        // 파일 삭제를 위해 기존 경로 확보
        Long seatLayoutId = performanceDAO.findSeatLayoutId(performanceId);
        VenueRentalProof proof = performanceDAO.findRentalProof(performanceId);

        JDBCUtil jdbcUtil = new JDBCUtil();

        try {
            // 예매 내역 확인
            if (performanceDAO.countBookings(jdbcUtil, performanceId) > 0) {
                throw new ApiException(
                    ErrorCode.CONFLICT,
                    "삭제할 수 없습니다. 예매 내역이 있습니다."
                );
            }

            // 종속 데이터 삭제
            performanceDAO.deleteDependents(jdbcUtil, performanceId);

            // 좌석, 구역, 배치도 삭제
            seatManager.deleteSeatStructure(jdbcUtil, performanceId, seatLayoutId);

            // 공연 삭제
            if (performanceDAO.delete(jdbcUtil, performanceId) == 0) {
                throw new ApiException(ErrorCode.NOT_FOUND);
            }

            jdbcUtil.commit();
        } catch (Exception e) {
            try {
                jdbcUtil.rollback();
            } catch (Exception ignore) {
            }
            throw e;
        } finally {
            jdbcUtil.close();
        }

        // 커밋 이후 파일 정리
        fileStorage.deleteByWebPath(performance.getPosterUrl());
        if (proof != null) {
            fileStorage.deleteByWebPath(proof.getFilePath());
        }

        // 예매 오픈 알림 예약 취소
        bookingOpenNotificationScheduler.reschedule(performanceId);
    }

    // ===================== 검증 =====================

    // 등록(M9) 전체 검증 = 공통 + 등급(임시키) + 템플릿 + 좌석 배치
    private void validate(PerformanceRegisterRequest r) {
        validateCommon(r);

        // 등급
        if (r.getGrades() == null || r.getGrades().isEmpty())
            throw bad("좌석 등급이 하나 이상 필요합니다.");
        Set<String> gradeKeys = new HashSet<>();
        for (GradeInput g : r.getGrades()) {
            if (isBlank(g.getGradeKey()) || !gradeKeys.add(g.getGradeKey()))
                throw bad("등급 키가 비었거나 중복되었습니다.");
            if (isBlank(g.getGradeName()) || g.getGradeName().length() > 20)
                throw bad("등급명은 1~20자여야 합니다.");
            if (g.getPrice() < 0 || g.getPrice() > 99_999_999)
                throw bad("가격이 올바르지 않습니다.");
        }

        // 원본 템플릿(sourceLayoutId)이 있으면 그 공연장(venueTemplateId)도 있어야 한다
        if (r.getLayout() != null && r.getLayout().getSourceLayoutId() != null && r.getVenueTemplateId() == null)
            throw bad("템플릿을 불러왔다면 공연장 템플릿 정보가 필요합니다.");

        seatManager.validateLayout(r.getLayout(), gradeKeys);
        validatePresale(r);
    }

    // 등록(M9)·수정(M10) 공통 검증: 공연 기본 정보, 일시, 대관 기간
    private void validateCommon(PerformanceRegisterRequest r) {
        if (r == null) throw bad("요청이 비어 있습니다.");
        if (isBlank(r.getPerformanceName()) || r.getPerformanceName().length() > 200)
            throw bad("공연명은 1~200자여야 합니다.");
        if (isBlank(r.getGenre()) || isBlank(r.getVenueName()))
            throw bad("장르와 공연장 이름은 필수입니다.");
        if (r.getVenueName().length() > 100) throw bad("공연장 이름은 100자 이하여야 합니다.");
        if (r.getVenueAddress() != null && r.getVenueAddress().length() > 255)
            throw bad("공연장 주소는 255자 이하여야 합니다.");
        if (r.getRunningTime() <= 0 || r.getRunningTime() > 9999)
            throw bad("러닝타임이 올바르지 않습니다.");
        if (r.getMaxTicketsPerMember() < 1 || r.getMaxTicketsPerMember() > 99)
            throw bad("1인 최대 예매 매수는 1~99여야 합니다.");

        // DB CHECK(CK_PERF_DATES)와 같은 규칙
        if (r.getShowAt() == null || r.getBookingOpenAt() == null || r.getCancelDeadlineAt() == null)
            throw bad("공연·예매 오픈·취소 마감 일시는 필수입니다.");
        if (!r.getBookingOpenAt().before(r.getShowAt()))
            throw bad("예매 오픈은 공연 일시보다 앞서야 합니다.");
        if (r.getCancelDeadlineAt().after(r.getShowAt()))
            throw bad("취소 마감은 공연 일시 이전이어야 합니다.");

        // 대관 기간은 공연 일시를 포함해야 함
        RentalInput rental = r.getRental();
        if (rental == null || rental.getRentalStartAt() == null || rental.getRentalEndAt() == null)
            throw bad("대관 기간은 필수입니다.");
        if (rental.getRentalStartAt().after(r.getShowAt()) || rental.getRentalEndAt().before(r.getShowAt()))
            throw bad("대관 기간이 공연 일시를 포함해야 합니다.");
    }

    // 선예매를 설정한 경우에만 코드와 기간을 검사한다.
    private void validatePresale(PerformanceRegisterRequest request) {
        PresaleInput presale = request.getPresale();
        if (presale == null) {
            return;
        }
        int seatLimit = presaleSeatLimit(presale, request.getMaxTicketsPerMember());
        if (seatLimit < 1 || seatLimit > request.getMaxTicketsPerMember()) {
            throw bad("선예매 1인 최대 매수는 1매 이상, 전체 1인 최대 매수 이하여야 합니다.");
        }
        if (isBlank(presale.codeValue())) {
            throw bad("선예매 코드를 입력해 주세요.");
        }

        String codeValue = presale.codeValue().trim();
        if (codeValue.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 50) {
            throw bad("선예매 코드는 50바이트 이하여야 합니다.");
        }

        Long startAt = presale.startAt();
        Long endAt = presale.endAt();
        if (startAt == null || endAt == null || startAt >= endAt) {
            throw bad("선예매 시작 시각은 종료 시각보다 앞서야 합니다.");
        }

        if (endAt > request.getBookingOpenAt().getTime()) {
            throw bad("선예매 종료 시각은 일반 예매 오픈 시각을 넘을 수 없습니다.");
        }
    }

    // Oracle DATE는 밀리초를 저장하지 않으므로 초 단위로 비교한다.
    private boolean differs(Date a, Date b) {
        return Math.floorDiv(a.getTime(), 1000L) != Math.floorDiv(b.getTime(), 1000L);
    }

    private int presaleSeatLimit(PresaleInput presale, int maxTicketsPerMember) {
        return presale.seatLimit() == null ? maxTicketsPerMember : presale.seatLimit();
    }

    private ApiException bad(String message) {
        return new ApiException(ErrorCode.BAD_REQUEST, message);
    }

    // 요청 형식은 맞지만 공연의 현재 상태 때문에 수정할 수 없는 경우 (409)
    private ApiException cannotEdit(String reason) {
        return new ApiException(ErrorCode.CONFLICT, "수정할 수 없습니다. " + reason);
    }

    private boolean isBlank(String s) { return s == null || s.isBlank(); }
}