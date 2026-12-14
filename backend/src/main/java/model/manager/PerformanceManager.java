package model.manager;

import java.util.ArrayList;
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
import model.dto.MyPerformanceSummary;
import model.dto.PerformanceDetailResponse;
import model.dto.PerformanceRegisterRequest;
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
        boolean visible = performance != null
                && (performance.isApproved() || (viewerId != null && viewerId == performance.getRegistrantId()));
        if (!visible) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        return new PerformanceDetailResponse(performance, performanceDAO.findGradeList(performanceId));
    }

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
                code.setSeatLimit(req.getMaxTicketsPerMember());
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

    private void validate(PerformanceRegisterRequest r) {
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
    
    // 선예매를 선택한 공연만 코드, 좌석 수, 기간을 검사한다.
    private void validatePresale(PerformanceRegisterRequest request) {
        PresaleInput presale = request.getPresale();
        if (presale == null) {
            return;
        }

        if (isBlank(presale.codeValue())) {
            if (isBlank(presale.codeValue())) {
                throw bad("선예매 코드를 입력해 주세요.");
            }
            // DB에 저장할 때와 같은 기준으로 앞뒤 공백을 제거한 뒤 길이를 검사한다.
            String codeValue = presale.codeValue().trim();
            if (codeValue.length() > 50) {
                throw bad("선예매 코드는 50자 이하여야 합니다.");
            }
            
            throw bad("선예매 코드를 입력해 주세요.");
        }

        Long startAt = presale.startAt();
        Long endAt = presale.endAt();
        if (startAt == null || endAt == null || startAt >= endAt) {
            throw bad("선예매 시작 시각은 종료 시각보다 앞서야 합니다.");
        }

        // 선예매 종료와 일반 예매 오픈은 같은 시각으로 설정할 수 있다.
        if (endAt > request.getBookingOpenAt().getTime()) {
            throw bad("선예매 종료 시각은 일반 예매 오픈 시각을 넘을 수 없습니다.");
        }
    }

    private ApiException bad(String message) {
        return new ApiException(ErrorCode.BAD_REQUEST, message);
    }

    private boolean isBlank(String s) { return s == null || s.isBlank(); }
}
