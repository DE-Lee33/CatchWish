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
    
    private Long performanceId;
    private String performanceName;
    private Long sendAt;

    public NotificationResponse(Long notificationId, String notificationType,
                                Long performanceId, String performanceName, Long sendAt) {
        this(notificationId, notificationType);
        this.performanceId = performanceId;
        this.performanceName = performanceName;
        this.sendAt = sendAt;
    }

    public Long getPerformanceId() {
        return performanceId;
    }

    public String getPerformanceName() {
        return performanceName;
    }

    public Long getSendAt() {
        return sendAt;
    }
    
    // 읽음 처리
    private boolean read;

    public boolean isRead() {
        return read;
    }

    public void setRead(boolean read) {
        this.read = read;
    }
}