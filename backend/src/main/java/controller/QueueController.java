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
import common.error.ApiException;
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
        QueueStatusResponse response =
                queueManager.enter(LoginSession.require(request).memberId(), performanceId);
        return checkSessionEntry(response, request, performanceId);
    }

    // M14 대기 순번 확인
    @GetMapping("/status")
    public QueueStatusResponse status(@PathVariable Long performanceId, HttpServletRequest request)
            throws Exception {
        QueueStatusResponse response =
                queueManager.findQueueStatus(LoginSession.require(request).memberId(), performanceId);
        return checkSessionEntry(response, request, performanceId);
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

    /**
     * DB에는 보안문자 통과(verified)로 남아 있어도 이 세션에 입장 권한이 없으면(재로그인 등)
     * verified를 false로 내려 화면이 인증 창을 다시 열게 한다. 그대로 두면 좌석 화면에서 권한 오류로 튕긴다.
     */
    private QueueStatusResponse checkSessionEntry(QueueStatusResponse response,
                                                  HttpServletRequest request, Long performanceId) {
        if (!response.verified()) {
            return response;
        }
        try {
            BookingEntrySession.require(request.getSession(), performanceId); // 없거나 만료면 ENTRY_REQUIRED
            return response;
        } catch (ApiException e) {
            return new QueueStatusResponse(response.status(), response.position(), response.totalWaiting(), false);
        }
    }
}