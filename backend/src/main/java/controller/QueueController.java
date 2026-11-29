package controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import common.auth.BookingEntrySession;
import common.auth.LoginRequired;
import common.auth.LoginSession;
import jakarta.servlet.http.HttpServletRequest;
import model.dto.AuthCodeResponse;
import model.dto.QueueStatusResponse;
import model.dto.QueueVerifyRequest;
import model.dto.QueueVerifyResponse;
import model.manager.QueueManager;

@RestController
@RequestMapping("/api/performances/{performanceId}/queue")
@LoginRequired
public class QueueController {
    private final QueueManager queueManager;

    public QueueController(QueueManager queueManager) {
        this.queueManager = queueManager;
    }

    // M14 대기열 진입
    @PostMapping
    public QueueStatusResponse enter(@PathVariable Long performanceId, HttpServletRequest request)
            throws Exception {
        return queueManager.enter(LoginSession.require(request).memberId(), performanceId);
    }

    // M14 대기 순번 확인
    @GetMapping("/status")
    public QueueStatusResponse status(@PathVariable Long performanceId, HttpServletRequest request)
            throws Exception {
        return queueManager.findQueueStatus(LoginSession.require(request).memberId(), performanceId);
    }

    // M15 인증번호 발급
    @GetMapping("/auth-code")
    public AuthCodeResponse authCode(@PathVariable Long performanceId, HttpServletRequest request)
            throws Exception {
        return new AuthCodeResponse(
                queueManager.issueAuthCode(LoginSession.require(request).memberId(), performanceId));
    }

    // M15 인증번호 확인: 성공하면 세션에 예매 입장 권한 저장
    @PostMapping("/verify")
    public QueueVerifyResponse verify(@PathVariable Long performanceId,
                                      @RequestBody QueueVerifyRequest body,
                                      HttpServletRequest request) throws Exception {
        boolean verified = queueManager.verify(
                LoginSession.require(request).memberId(), performanceId, body.authCode());
        if (verified) {
            BookingEntrySession.grant(request.getSession(), performanceId);
        }
        return new QueueVerifyResponse(verified);
    }
}
