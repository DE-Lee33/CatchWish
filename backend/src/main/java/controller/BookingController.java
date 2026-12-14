package controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import common.auth.BookingEntrySession;
import common.auth.LoginMember;
import common.auth.LoginSession;
import common.error.ApiException;
import common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import model.dto.BookingHoldResponse;
import model.dto.BookingResponse;
import model.dto.CancelRequest;
import model.dto.HoldRequest;
import model.manager.BookingManager;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {
    private final BookingManager bookingManager;

    public BookingController(BookingManager bookingManager) {
        this.bookingManager = bookingManager;
    }

    // M7 내 예매 내역 (결제 완료 건, 좌석 포함). memberId는 세션에서만 받는다
    @GetMapping
    public List<BookingResponse> myBookings(HttpServletRequest request) {
        LoginMember me = LoginSession.require(request);          // 비로그인이면 401
        return bookingManager.findMyBookings(me.memberId());
    }

    // M16 예매 상세 (좌석 포함). 내 예매만 볼 수 있다
    @GetMapping("/{bookingId}")
    public BookingResponse detail(@PathVariable Long bookingId, HttpServletRequest request) {
        LoginMember me = LoginSession.require(request);          // 비로그인이면 401
        return bookingManager.findBooking(me.memberId(), bookingId);
    }

    // M17 예매 취소. 기록은 남기고 상태만 바꾸므로 DELETE가 아니라 POST .../cancel
    @PostMapping("/{bookingId}/cancel")
    public BookingResponse cancel(@PathVariable Long bookingId, @RequestBody CancelRequest req,
                                  HttpServletRequest request) {
        LoginMember me = LoginSession.require(request);          // 비로그인이면 401
        return bookingManager.cancel(me.memberId(), bookingId, req.refundAccount());
    }

    @PostMapping("/hold")
    public BookingHoldResponse hold(@RequestBody HoldRequest req, HttpServletRequest request) {
        LoginMember me = LoginSession.require(request);          // 비로그인이면 401
        if (req.performanceId() == null) throw new ApiException(ErrorCode.BAD_REQUEST);
        BookingEntrySession.require(request.getSession(), req.performanceId());   // 입장 권한 없거나 만료 시 403 ENTRY_REQUIRED
        return bookingManager.hold(me.memberId(), req.performanceId(), req.seatIds());
    }
}
