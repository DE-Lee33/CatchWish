package model.manager;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;

import org.springframework.stereotype.Service;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.BookingDAO;
import model.dao.BookingSeatDAO;
import model.dao.JDBCUtil;
import model.dao.PerformanceDAO;
import model.dao.SeatDAO;
import model.dao.SeatLayoutDAO;
import model.dao.VenueDAO;
import model.domain.Performance;
import model.domain.SeatGrade;
import model.dto.PerformanceRegisterRequest.LayoutInput;
import model.dto.PerformanceRegisterRequest.SectorInput;
import model.dto.PerformanceRegisterRequest.SeatInput;
import model.dto.PerformanceSeatsResponse;
import model.dto.SeatLayoutUpdateRequest;

@Service
public class SeatManager {
    private final BookingSeatDAO bookingSeatDAO;
    private final SeatLayoutDAO seatLayoutDAO;
    private final SeatDAO seatDAO;
    private final PerformanceDAO performanceDAO;
    private final BookingDAO bookingDAO;

    public SeatManager(BookingSeatDAO bookingSeatDAO, SeatLayoutDAO seatLayoutDAO, SeatDAO seatDAO, PerformanceDAO performanceDAO,
            BookingDAO bookingDAO) {
        this.bookingSeatDAO = bookingSeatDAO;
        this.seatLayoutDAO = seatLayoutDAO;
        this.seatDAO = seatDAO;
        this.performanceDAO = performanceDAO;
        this.bookingDAO = bookingDAO;
    }

    /** M24 좌석 배치도: 공연 → 배치도 번호 → 구역별 잔여석 + 좌석 전체 + 내가 이미 확정한 좌석 수 */
    public PerformanceSeatsResponse findSeatLayout(long performanceId, long memberId) throws Exception {
        Long seatLayoutId = performanceDAO.findSeatLayoutId(performanceId);
        if (seatLayoutId == null) {
            throw new ApiException(ErrorCode.NOT_FOUND, "좌석 배치도가 없는 공연입니다.");
        }
        return new PerformanceSeatsResponse(
                seatDAO.selectSectorAvailability(seatLayoutId),
                seatDAO.selectSeatsByLayoutId(seatLayoutId),
                countConfirmedSeats(memberId, performanceId));
    }

    // 선점 API의 매수 검사(BookingManager.hold)와 같은 쿼리를 써서 화면과 서버의 기준을 맞춘다. 조회만이라 commit 없음
    private int countConfirmedSeats(long memberId, long performanceId) throws Exception {
        JDBCUtil j = new JDBCUtil();
        try {
            return bookingDAO.countConfirmedSeats(j, memberId, performanceId);
        } finally {
            j.close();
        }
    }

    /** 좌석 선점 + 예매 연결. 하나라도 실패하면 예외 → 호출자가 전체 롤백 */
    public void holdSeats(JDBCUtil j, Long performanceId, Long bookingId, List<Long> seatIds) throws Exception {
        List<Long> sorted = new ArrayList<>(seatIds);
        Collections.sort(sorted);

        for (Long seatId : sorted) {
            var price = bookingSeatDAO.selectSeatPrice(j, seatId, performanceId);
            if (price == null) {
                throw new ApiException(ErrorCode.NOT_FOUND, "해당 공연의 좌석이 아닙니다.");
            }
            if (bookingSeatDAO.updateSeatToHeld(j, seatId) == 0) {
                throw new ApiException(ErrorCode.SEAT_ALREADY_HELD);
            }
            bookingSeatDAO.insertBookingSeat(j, bookingId, seatId, price.doubleValue());
        }
    }

    /** 예매의 선점중(H) 좌석을 예매가능(A)으로 복원 */
    public int releaseSeats(JDBCUtil j, Long bookingId) throws Exception {
        return bookingSeatDAO.releaseSeatsByBookingId(j, bookingId);
    }

    /** M20 좌석 배치 저장 */
    public long createLayout(JDBCUtil jdbcUtil, long performanceId, Long venueTemplateId,
                             String venueName, String venueAddress,
                             LayoutInput layout, Map<String, Long> gradeIdByKey) throws Exception {
        long venueId;
        if (venueTemplateId != null) {
            venueId = venueTemplateId;
        } else {
            int total = 0;
            for (SectorInput s : layout.getSectors()) total += s.getSeats().size();
            venueId = VenueDAO.createVenue(jdbcUtil, venueName, venueAddress, total);
        }

        long layoutId = seatLayoutDAO.createSeatLayout(jdbcUtil, layout.getSeatLayoutName(),
                venueId, layout.getSourceLayoutId(), layout.isShareAsTemplate());

        for (SectorInput s : layout.getSectors()) {
            long sectorId = seatLayoutDAO.createSector(jdbcUtil, layoutId, s.getSectorName(),
                    gradeIdByKey.get(s.getGradeKey()), performanceId);
            for (SeatInput seat : s.getSeats()) {
                seatLayoutDAO.insertSeat(jdbcUtil, layoutId, sectorId,
                        seat.getRowNum(), seat.getColumnNum(), seat.getSeatNumber());
            }
        }
        return layoutId;
    }

    /**
     * M21 공연 좌석 구조 수정: 이 공연의 구역·좌석을 지우고 요청 내용으로 다시 만든다.
     * - 등록자만, 예매 오픈 전까지만 가능
     * - 배치도 행(SEAT_LAYOUT)과 원본 템플릿, 다른 공연은 건드리지 않는다
     * - 직접 그린 공연장이면 VENUE_CAPACITY도 새 좌석 수로 갱신한다 (템플릿 공연장은 그대로)
     */
    public void updateSeatLayout(long memberId, long performanceId, SeatLayoutUpdateRequest req) throws Exception {
        // 1) 권한·시점: 없는 공연, 남의 공연은 404
        Performance performance = performanceDAO.findById(performanceId);
        if (performance == null) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        if (performance.getRegistrantId() != memberId) {
            throw new ApiException(ErrorCode.NOT_FOUND, "수정 권한이 없습니다.");
        }
        if (!performance.getBookingOpenAt().after(new Date())) {
            throw new ApiException(ErrorCode.CONFLICT, "수정할 수 없습니다. 예매가 이미 오픈되었습니다.");
        }

        // 2) 입력 검증: 구역의 등급은 이 공연의 기존 등급(gradeId)이어야 한다
        if (req == null) {
            throw bad("요청이 비어 있습니다.");
        }
        Set<Long> gradeIds = new HashSet<>();
        for (SeatGrade g : performanceDAO.findGradeList(performanceId)) {
            gradeIds.add(g.getGradeId());
        }
        validateSectors(req.getSectors(), s -> s.getGradeId() != null && gradeIds.contains(s.getGradeId()));

        Long seatLayoutId = performanceDAO.findSeatLayoutId(performanceId);
        if (seatLayoutId == null) {
            throw new ApiException(ErrorCode.NOT_FOUND, "좌석 배치도가 없는 공연입니다.");
        }

        // 3) 저장 (한 트랜잭션)
        JDBCUtil j = new JDBCUtil();
        try {
            // 안전장치: 예매에 한 번이라도 쓰인 좌석이 있으면 지울 수 없다 (BOOKING_SEAT가 SEAT를 참조)
            if (bookingSeatDAO.countByPerformanceId(j, performanceId) > 0) {
                throw new ApiException(ErrorCode.CONFLICT, "수정할 수 없습니다. 예매·선점 내역이 있습니다.");
            }

            seatLayoutDAO.deleteSeatsByPerformanceId(j, performanceId);      // 좌석 → 구역 순서 (FK)
            seatLayoutDAO.deleteSectorsByPerformanceId(j, performanceId);

            int totalSeats = 0;
            for (SectorInput s : req.getSectors()) {
                long sectorId = seatLayoutDAO.createSector(j, seatLayoutId, s.getSectorName(),
                        s.getGradeId(), performanceId);
                for (SeatInput seat : s.getSeats()) {
                    seatLayoutDAO.insertSeat(j, seatLayoutId, sectorId,
                            seat.getRowNum(), seat.getColumnNum(), seat.getSeatNumber());
                    totalSeats++;
                }
            }

            // 직접 그린 공연장(VENUE_TEMPLATE_ID 없음)만 정원 갱신. 템플릿 공연장의 정원은 개별 공연 수정으로 바꾸지 않는다
            if (performance.getVenueTemplateId() == null) {
                VenueDAO.updateCapacityByLayoutId(j, seatLayoutId, totalSeats);
            }

            j.commit();
        } catch (Exception e) {
            // 순서 중요: Oracle은 commit 없이 close하면 자동 커밋하므로 rollback이 먼저
            try { j.rollback(); } catch (Exception ignore) { }
            throw e;
        } finally {
            j.close();
        }
    }

    /** DB 저장 전 검증 (M9 등록): 등급은 화면 임시키(gradeKey)로 확인한다 */
    public void validateLayout(LayoutInput layout, Set<String> gradeKeys) {
        if (layout == null || layout.getSectors() == null || layout.getSectors().isEmpty())
            throw bad("구역이 하나 이상 필요합니다.");
        if (layout.getSeatLayoutName() == null || layout.getSeatLayoutName().isBlank()
                || layout.getSeatLayoutName().length() > 50)
            throw bad("좌석 배치 이름은 1~50자여야 합니다.");

        validateSectors(layout.getSectors(), s -> gradeKeys.contains(s.getGradeKey()));
    }
    
    /**
     * M11 공연 삭제용: 좌석 → 구역 → 공연 전용 배치도 삭제
     * 트랜잭션은 호출한 PerformanceManager가 관리한다.
     */
    public void deleteSeatStructure(JDBCUtil j, long performanceId, Long seatLayoutId) throws Exception {
        seatLayoutDAO.deleteSeatsByPerformanceId(j, performanceId);
        seatLayoutDAO.deleteSectorsByPerformanceId(j, performanceId);
        if (seatLayoutId != null) {
            seatLayoutDAO.deletePerformanceLayout(j, seatLayoutId);
        }
    }

    // 구역·좌석 검증 (M9 등록과 M21 수정 공통). gradeOk: 구역의 등급이 유효한지 판단하는 쪽(등록은 gradeKey, 수정은 gradeId)
    private void validateSectors(List<SectorInput> sectors, Predicate<SectorInput> gradeOk) {
        if (sectors == null || sectors.isEmpty())
            throw bad("구역이 하나 이상 필요합니다.");

        Set<String> usedPositions = new HashSet<>();
        for (SectorInput s : sectors) {
            if (s.getSectorName() == null || s.getSectorName().isBlank() || s.getSectorName().length() > 50)
                throw bad("구역 이름은 1~50자여야 합니다.");
            if (!gradeOk.test(s))
                throw bad("구역 '" + s.getSectorName() + "'의 등급이 올바르지 않습니다.");
            if (s.getSeats() == null || s.getSeats().isEmpty())
                throw bad("구역 '" + s.getSectorName() + "'에 좌석이 없습니다.");
            for (SeatInput seat : s.getSeats()) {
                if (seat.getRowNum() == null || seat.getRowNum().isBlank() || seat.getRowNum().length() > 10)
                    throw bad("행 번호는 1~10자여야 합니다.");
                if (seat.getSeatNumber() == null || seat.getSeatNumber().isBlank() || seat.getSeatNumber().length() > 20)
                    throw bad("좌석 번호는 1~20자여야 합니다.");
                if (!usedPositions.add(seat.getRowNum() + "-" + seat.getColumnNum()))
                    throw bad("좌석 위치가 중복되었습니다: " + seat.getRowNum() + "행 " + seat.getColumnNum() + "열");
            }
        }
    }

    private ApiException bad(String message) {
        return new ApiException(ErrorCode.BAD_REQUEST, message);
    }
}