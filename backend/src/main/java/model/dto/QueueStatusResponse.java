package model.dto;

/** verified: 보안문자를 이미 통과한 입장 상태인지 (true면 화면이 인증 창 없이 좌석 화면으로 이동) */
public record QueueStatusResponse(String status, int position, int totalWaiting, boolean verified) {

    /** 인증 여부와 상관없는 응답(대기·만료)용 */
    public QueueStatusResponse(String status, int position, int totalWaiting) {
        this(status, position, totalWaiting, false);
    }
}