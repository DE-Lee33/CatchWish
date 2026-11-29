package model.dto;

public class NotificationResponse {

    private Long notificationId;
    private String notificationType;

    public NotificationResponse() {
    }

    public NotificationResponse(Long notificationId, String notificationType) {
        this.notificationId = notificationId;
        this.notificationType = notificationType;
    }

    public Long getNotificationId() {
        return notificationId;
    }

    public void setNotificationId(Long notificationId) {
        this.notificationId = notificationId;
    }

    public String getNotificationType() {
        return notificationType;
    }

    public void setNotificationType(String notificationType) {
        this.notificationType = notificationType;
    }
}