package controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import common.auth.BookingEntrySession;
import common.auth.LoginMember;
import common.auth.LoginRequired;
import common.auth.LoginSession;
import common.error.ApiException;
import common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import model.dto.PerformanceSeatsResponse;
import model.dto.SeatLayoutUpdateRequest;
import model.manager.SeatManager;
import model.domain.Performance;
import model.manager.PerformanceManager;

@RestController
@RequestMapping("/api/performances/{performanceId}/seats")
public class SeatController {
    private final SeatManager seatManager;
    private final PerformanceManager performanceManager;

    public SeatController(SeatManager seatManager, PerformanceManager performanceManager) {
        this.seatManager = seatManager;
        this.performanceManager = performanceManager;
    }

    // M24 좌석 배치도. 주소를 직접 쳐서 대기열을 건너뛰지 못하게, 인증번호를 통과한 세션만 본다
    // (로그인 확인은 @LoginRequired 인터셉터가 먼저 해서 비로그인은 401, 로그인했지만 입장권이 없으면 403)
    @LoginRequired
    @GetMapping
    public PerformanceSeatsResponse layout(@PathVariable long performanceId, HttpServletRequest request)
            throws Exception {
        BookingEntrySession.require(request.getSession(), performanceId);
        LoginMember me = LoginSession.require(request);
        return seatManager.findSeatLayout(performanceId, me.memberId());
    }
    
    // M21 좌석 배치 수정
    @LoginRequired
    @PutMapping
    public ResponseEntity<Void> updateLayout(
            @PathVariable long performanceId,
            @RequestBody SeatLayoutUpdateRequest req,
            HttpServletRequest request) throws Exception {
        long memberId = LoginSession.require(request).memberId();
        seatManager.updateSeatLayout(memberId, performanceId, req);
        return ResponseEntity.noContent().build();
    }
    
    // M21 수정 화면에 기존 구역과 좌석을 채우기 위한 등록자 전용 조회 API
    // GET /api/performances/{performanceId}/seats/edit
    @LoginRequired
    @GetMapping("/edit")
    public PerformanceSeatsResponse findEditableLayout(
            @PathVariable long performanceId,
            HttpServletRequest request) throws Exception {
        long memberId = LoginSession.require(request).memberId();
        Performance performance =
                performanceManager.findPerformance(performanceId, memberId).performance();

        // 공개 공연이라도 수정용 좌석 조회는 등록자 본인에게만 허용한다.
        if (!Long.valueOf(memberId).equals(performance.getRegistrantId())) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }

        // 기존 M21 수정 제한과 같이 일반예매 오픈 이후에는 편집을 막는다.
        if (performance.getBookingOpenAt().getTime() <= System.currentTimeMillis()) {
            throw new ApiException(ErrorCode.CONFLICT, "예매가 시작되어 좌석 배치를 변경할 수 없습니다.");
        }

        return seatManager.findSeatLayout(performanceId, memberId);
    }
}
