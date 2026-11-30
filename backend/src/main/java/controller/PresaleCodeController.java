package controller;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;

import common.auth.LoginRequired;
import common.auth.LoginSession;
import common.error.ApiException;
import common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import model.manager.PresaleCodeManager;
import model.manager.PresaleCodeManager.PresaleStatusResponse;

@RestController
public class PresaleCodeController {
    private final PresaleCodeManager presaleCodeManager;

    public PresaleCodeController(PresaleCodeManager presaleCodeManager) {
        this.presaleCodeManager = presaleCodeManager;
    }

    // 로그인한 회원의 선예매 코드를 인증(M29)
    @LoginRequired
    @PostMapping("/api/performances/{performanceId}/presale/verify")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void verify(
            @PathVariable("performanceId") long performanceId,
            @RequestBody VerifyPresaleRequest body,
            HttpServletRequest request) {
        long memberId = LoginSession.require(request).memberId();
        presaleCodeManager.verifyCode(performanceId, memberId, body.codeValue());
    }

    public record VerifyPresaleRequest(String codeValue) {}
    @GetMapping("/api/performances/{performanceId}/presale/status")
    public ResponseEntity<PresaleStatusResponse> getStatus(@PathVariable("performanceId") long performanceId, HttpServletRequest request) {
        Long memberId = null;

        try {
            memberId = LoginSession.require(request).memberId();
        } catch (ApiException e) {
            if (e.getErrorCode() != ErrorCode.AUTH_REQUIRED) {
                throw e;
            }
        }

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(presaleCodeManager.getStatus(performanceId, memberId));
    }
}