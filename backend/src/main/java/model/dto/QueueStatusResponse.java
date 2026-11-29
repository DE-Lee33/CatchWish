// QueueStatusResponse.java
package model.dto;

/** status: WAITING / ADMITTED / EXPIRED, position: 대기 중일 때 내 순번(1부터), 아니면 0 */
public record QueueStatusResponse(String status, int position, int totalWaiting) {
}
