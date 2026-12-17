package controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;

import common.auth.LoginRequired;
import common.auth.LoginSession;
import jakarta.servlet.http.HttpServletRequest;
import model.manager.NotificationManager;
import model.dto.NotificationResponse;

@RestController
public class NotificationController {
    private final NotificationManager notificationManager;

    public NotificationController(NotificationManager notificationManager) {
        this.notificationManager = notificationManager;
    }

    // 로그인한 회원의 알림 목록을 최신순으로 조회한다.(M32-1)
    @LoginRequired
    @GetMapping("/api/notifications")
    public List<NotificationResponse> getNotifications(HttpServletRequest request) {
        long memberId = LoginSession.require(request).memberId();

        return notificationManager.getNotifications(memberId);
    }
    
    // 로그인한 회원 본인의 알림을 읽음 처리한다.
    @LoginRequired
    @PatchMapping("/api/notifications/{notificationId}/read")
    public ResponseEntity<Void> markNotificationRead(
            @PathVariable("notificationId") long notificationId,
            HttpServletRequest request) {
        long memberId = LoginSession.require(request).memberId();
        notificationManager.markNotificationRead(notificationId, memberId);

        // 이미 읽은 알림을 다시 클릭해도 같은 방식으로 응답한다.
        return ResponseEntity.noContent().build();
    }
}