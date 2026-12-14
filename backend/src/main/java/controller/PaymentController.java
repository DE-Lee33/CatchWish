package controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import common.auth.BookingEntrySession;
import common.auth.LoginMember;
import common.auth.LoginSession;
import jakarta.servlet.http.HttpServletRequest;
import model.dto.PayRequest;
import model.dto.PaymentResponse;
import model.manager.PaymentManager;
import model.manager.QueueManager;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {
    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);

    private final PaymentManager paymentManager;
    private final QueueManager queueManager;

    public PaymentController(PaymentManager paymentManager, QueueManager queueManager) {
        this.paymentManager = paymentManager;
        this.queueManager = queueManager;
    }

    // M23 결제 확정. 예매 입장 권한(15분)은 다시 보지 않는다: 만료 전 내 홀드가 있다는 것 자체가 결제 자격이고,
    // 입장 14분째에 선점하면 결제 시점엔 입장권이 끝나 있을 수 있어서
    @PostMapping
    public PaymentResponse pay(@RequestBody PayRequest body, HttpServletRequest request) {
        LoginMember me = LoginSession.require(request);
        PaymentResponse response = paymentManager.pay(me.memberId(), body.bookingId(), body.paymentMethod());

        // 결제한 회원은 다시 줄을 서야 한다 (한 회원에게 표가 몰리지 않게, #64 정책)
        BookingEntrySession.revoke(request.getSession(), response.performanceId());
        try {
            queueManager.releaseEntry(me.memberId(), response.performanceId());
        } catch (Exception e) {
            // 결제는 이미 commit됐다. 자리 해제에 실패해도 입장 시간(15분)이 지나면 저절로 풀리므로 결제는 성공으로 돌려준다
            log.warn("결제 후 대기열 자리 해제 실패 memberId={} performanceId={}", me.memberId(), response.performanceId(), e);
        }
        return response;
    }
}
