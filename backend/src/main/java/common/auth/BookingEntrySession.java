package common.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import common.error.ApiException;
import common.error.ErrorCode;
import jakarta.servlet.http.HttpSession;

/**
 * 세션에 저장하는 예매 입장 권한 (공연ID -> 만료 시각).
 * 인증번호 확인에 성공하면 grant()로 저장하고,
 * 좌석 조회·선점·결제 쪽에서는 require()로 확인한다.
 */
public final class BookingEntrySession {
    public static final long ENTRY_MINUTES = 15;
    private static final String ATTRIBUTE = "bookingEntries";

    private BookingEntrySession() {
    }

    public static void grant(HttpSession session, Long performanceId) {
        grant(session, performanceId, Instant.now().plus(Duration.ofMinutes(ENTRY_MINUTES)));
    }

    public static void grant(HttpSession session, Long performanceId, Instant expiresAt) {
        synchronized (session) {
            entries(session).put(performanceId, expiresAt);
        }
    }

    public static boolean has(HttpSession session, Long performanceId) {
        synchronized (session) {
            Instant expiresAt = entries(session).get(performanceId);
            return expiresAt != null && Instant.now().isBefore(expiresAt);
        }
    }

    /** 결제가 끝난 뒤 이 공연의 입장 권한을 거둔다. 없어도 아무 일도 하지 않는다 */
    public static void revoke(HttpSession session, Long performanceId) {
        synchronized (session) {
            entries(session).remove(performanceId);
        }
    }
    
    /** 권한이 없거나 만료되었으면 403 ENTRY_REQUIRED */
    public static void require(HttpSession session, Long performanceId) {
        if (!has(session, performanceId)) {
            throw new ApiException(ErrorCode.ENTRY_REQUIRED);
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<Long, Instant> entries(HttpSession session) {
        Map<Long, Instant> map = (Map<Long, Instant>) session.getAttribute(ATTRIBUTE);
        if (map == null) {
            map = new HashMap<>();
            session.setAttribute(ATTRIBUTE, map);
        }
        return map;
    }
}
