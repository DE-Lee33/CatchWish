package controller;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import common.auth.LoginMember;
import common.auth.LoginSession;
import jakarta.servlet.http.HttpServletRequest;
import model.dto.PayRequest;
import model.dto.PaymentResponse;
import model.manager.PaymentManager;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {
    private final PaymentManager paymentManager;

    public PaymentController(PaymentManager paymentManager) {
        this.paymentManager = paymentManager;
    }

    // M23 결제 확정. 예매 입장 권한(15분)은 다시 보지 않는다: 만료 전 내 홀드가 있다는 것 자체가 결제 자격이고,
    // 입장 14분째에 선점하면 결제 시점엔 입장권이 끝나 있을 수 있어서
    @PostMapping
    public PaymentResponse pay(@RequestBody PayRequest body, HttpServletRequest request) {
        LoginMember me = LoginSession.require(request);
        return paymentManager.pay(me.memberId(), body.bookingId(), body.paymentMethod());
    }
}
