package scheduler;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import model.manager.CanceledTicketScheduleManager;

@Component
public class CanceledTicketNotificationScheduler {
    private static final int LEAD_MINUTES = 10;

    private final CanceledTicketScheduleManager scheduleManager;

    public CanceledTicketNotificationScheduler(CanceledTicketScheduleManager scheduleManager) {
        this.scheduleManager = scheduleManager;
    }

    @Scheduled(fixedDelay = 30_000)
    public void publishDueNotifications() throws Exception {
        scheduleManager.publishDueNotifications(LEAD_MINUTES);
    }
}