package model.manager;

import java.security.SecureRandom;
import java.util.Date;

import org.springframework.stereotype.Service;

import common.auth.BookingEntrySession;
import common.error.ApiException;
import common.error.ErrorCode;
import common.util.AuthCodeImage;
import model.dao.PerformanceDAO;
import model.dao.PresaleCodeDAO;
import model.dao.QueueDAO;
import model.domain.Performance;
import model.domain.Queue;
import model.domain.enums.QueueStatus;
import model.dto.QueueStatusDTO;
import model.dto.QueueStatusResponse;

/**
 * 대기열·인증번호 (M14, M15).
 * 입장 방식: 입장(A) 상태인 인원이 정원(capacity) 미만이면 순번이 빠른 대기자부터 입장시킨다.
 * 보안문자를 확인하기 전에는 turnTimeoutSeconds, 통과한 뒤에는 입장 권한 시간(entrySeconds) 동안 정원을 차지하고,
 * 그 시간이 지나면 만료되어 정원이 비워진다. 만료된 뒤 다시 예매하려면 줄을 새로 서야 한다.
 */
@Service
public class QueueManager {
    private static final String AUTH_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int AUTH_CODE_LENGTH = 6;

    private final QueueDAO queueDAO;
    private final PerformanceDAO performanceDAO;
    private final PresaleCodeDAO presaleCodeDAO;
    private final SecureRandom random = new SecureRandom();
    // 진입·입장 처리를 한 번에 하나씩 처리 (서버 1대 기준)
    private final Object lock = new Object();

    public QueueManager(QueueDAO queueDAO, PerformanceDAO performanceDAO, PresaleCodeDAO presaleCodeDAO) {
        this.queueDAO = queueDAO;
        this.performanceDAO = performanceDAO;
        this.presaleCodeDAO = presaleCodeDAO;
    }

    /**
     * 대기열 진입. 이미 대기·입장 중이면 기존 순번을 그대로 돌려준다.
     * 없는 공연·승인되지 않은 공연은 404, 예매 오픈 전이면 BOOKING_NOT_OPEN.
     * 단, 선예매 기간 중 유효한 인증을 마친 회원은 일반 예매 오픈 전에도 들어올 수 있다.
     */
    public QueueStatusResponse enter(Long memberId, Long performanceId) throws Exception {
        requireBookingOpen(memberId, performanceId);   // 없는 공연 id가 FK 오류(500)로 번지지 않도록 먼저 확인
        synchronized (lock) {
            // 입장 권한 시간이 지난 행을 먼저 만료시켜야 옛 입장 행으로 줄 없이 들어오지 못한다
            refreshQueue(performanceId);
            Queue queue = queueDAO.selectActiveQueue(memberId, performanceId);
            Long queueId;
            if (queue == null) {
                queueId = queueDAO.insertQueue(memberId, performanceId);
                if (queueId == null) {
                    throw new ApiException(ErrorCode.INTERNAL_ERROR);
                }
                refreshQueue(performanceId);
            } else {
                queueId = queue.getQueueId();
            }
            return toResponse(queueDAO.selectQueueStatus(queueId), queueId);
        }
    }

    /** 대기 순번·전체 대기자 수. 대기열에 없거나 만료되었으면 EXPIRED. */
    public QueueStatusResponse findQueueStatus(Long memberId, Long performanceId) throws Exception {
        synchronized (lock) {
            refreshQueue(performanceId);
            Queue queue = queueDAO.selectActiveQueue(memberId, performanceId);
            if (queue == null) {
                return new QueueStatusResponse("EXPIRED", 0, 0);
            }
            return toResponse(queueDAO.selectQueueStatus(queue.getQueueId()), queue.getQueueId());
        }
    }

    /**
     * 결제가 확정된 뒤 이 회원의 입장 자리를 비운다 (결제 확정 직후 호출).
     * 입장(A) 상태가 아니면 아무 일도 하지 않고, 자리가 비면 기다리던 사람을 바로 입장시킨다.
     * 이미 만료되어 줄 밖이면 EXPIRED 행은 건드리지 않으므로 여러 번 불러도 안전하다.
     */
    public void releaseEntry(Long memberId, Long performanceId) throws Exception {
        synchronized (lock) {
            if (queueDAO.expireTurnOf(memberId, performanceId) > 0) {
                refreshQueue(performanceId);
            }
        }
    }
    
    /** 인증번호 발급. 입장 차례가 된 회원만 받을 수 있고, 호출할 때마다 새 코드로 바뀐다. */
    public String issueAuthCode(Long memberId, Long performanceId) throws Exception {
        String code = generateAuthCode();
        synchronized (lock) {
            Queue queue = requireTurn(memberId, performanceId);
            if (queueDAO.issueAuthCode(queue.getQueueId(), code) == 0) {
                throw new ApiException(ErrorCode.ENTRY_REQUIRED);
            }
        }
        return AuthCodeImage.toDataUri(code);
    }

    /** 인증번호 확인. 틀리면 코드를 폐기해서 재발급을 받아야 다시 시도할 수 있다. */
    public boolean verify(Long memberId, Long performanceId, String authCode) throws Exception {
        if (authCode == null || authCode.isBlank()) {
            throw new ApiException(ErrorCode.BAD_REQUEST);
        }
        synchronized (lock) {
            Queue queue = requireTurn(memberId, performanceId);
            boolean matched = queueDAO.verifyAuthCode(queue.getQueueId(), authCode.trim().toUpperCase()) == 1;
            if (!matched) {
                queueDAO.issueAuthCode(queue.getQueueId(), null); // 코드 폐기 (NULL이면 어떤 입력도 일치하지 않음)
            }
            return matched;
        }
    }

    // ---- 테스트에서 바꿀 수 있도록 열어 둔 부분 ----

    protected int capacity() {
        return 5;
    }

    /** 입장했지만 보안문자를 아직 통과하지 못한 사람이 자리를 지킬 수 있는 시간 */
    protected int turnTimeoutSeconds() {
        return 120;
    }

    /** 보안문자를 통과한 사람이 정원을 차지하는 시간 (세션의 예매 입장 권한 시간과 같게 둔다) */
    protected int entrySeconds() {
        return (int) (BookingEntrySession.ENTRY_MINUTES * 60L);
    }

    protected String generateAuthCode() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < AUTH_CODE_LENGTH; i++) {
            sb.append(AUTH_CODE_CHARS.charAt(random.nextInt(AUTH_CODE_CHARS.length())));
        }
        return sb.toString();
    }

    // ---- 내부 ----

    /** 승인된 공연이고 예매 오픈 시각이 지났는지(또는 선예매 인증을 마쳤는지) 확인한다. */
    private void requireBookingOpen(Long memberId, Long performanceId) throws Exception {
        Performance performance = performanceDAO.findById(performanceId);
        // 없는 공연·심사 중·반려 공연은 대기열 대상이 아니다. 있는지 여부를 숨기려고 404
        if (performance == null || !performance.isApproved()) {
            throw new ApiException(ErrorCode.NOT_FOUND);
        }
        if (performance.getBookingOpenAt().after(new Date())
                // 선예매 인증은 코드가 유효한 기간(시작~종료)에만 만들어지고 종료 시각에 만료된다
                && !presaleCodeDAO.isVerified(memberId, performanceId)) {
            throw new ApiException(ErrorCode.BOOKING_NOT_OPEN);
        }
    }

    /** 만료 처리 후, 빈 자리만큼 대기자를 입장시킨다. lock 안에서만 호출. */
    private void refreshQueue(Long performanceId) throws Exception {
        queueDAO.expireStaleTurns(performanceId, turnTimeoutSeconds(), entrySeconds());
        int free = capacity() - queueDAO.countActiveTurns(performanceId);
        if (free > 0) {
            queueDAO.admitWaiting(performanceId, free);
        }
    }

    private Queue requireTurn(Long memberId, Long performanceId) throws Exception {
        refreshQueue(performanceId);
        Queue queue = queueDAO.selectActiveQueue(memberId, performanceId);
        if (queue == null) {
            throw new ApiException(ErrorCode.ENTRY_REQUIRED);
        }
        if (queue.getStatus() == QueueStatus.WAITING) {
            throw new ApiException(ErrorCode.CONFLICT, "아직 입장 차례가 아닙니다.");
        }
        return queue;
    }

    private QueueStatusResponse toResponse(QueueStatusDTO dto, Long queueId) throws Exception {
        if (dto == null) {
            return new QueueStatusResponse("EXPIRED", 0, 0);
        }
        switch (dto.getStatus()) {
            case WAITING:
                return new QueueStatusResponse("WAITING", dto.getWaitingPosition(), dto.getTotalWaiting());
            case TURN:
                // 이미 보안문자를 통과한 입장자인지 (QueueDAO.isVerified 사용)
                return new QueueStatusResponse("ADMITTED", 0, dto.getTotalWaiting(), queueDAO.isVerified(queueId));
            default:
                return new QueueStatusResponse("EXPIRED", 0, dto.getTotalWaiting());
        }
    }
}
