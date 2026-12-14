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
import jakarta.servlet.http.HttpServletRequest;
import model.dto.PerformanceSeatsResponse;
import model.dto.SeatLayoutUpdateRequest;
import model.manager.SeatManager;

@RestController
@RequestMapping("/api/performances/{performanceId}/seats")
public class SeatController {
    private final SeatManager seatManager;

    public SeatController(SeatManager seatManager) {
        this.seatManager = seatManager;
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
}
