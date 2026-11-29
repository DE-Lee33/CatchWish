package controller.session;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.time.Instant;

import org.junit.Test;
import org.springframework.mock.web.MockHttpSession;

import common.error.ApiException;
import common.error.ErrorCode;

public class BookingEntrySessionTest {

    @Test
    public void 권한을_저장하면_해당_공연만_통과한다() {
        MockHttpSession session = new MockHttpSession();
        BookingEntrySession.grant(session, 1L);

        assertTrue(BookingEntrySession.has(session, 1L));
        assertFalse(BookingEntrySession.has(session, 2L));
    }

    @Test
    public void 만료된_권한은_통과하지_못한다() {
        MockHttpSession session = new MockHttpSession();
        BookingEntrySession.grant(session, 1L, Instant.now().minusSeconds(1));

        try {
            BookingEntrySession.require(session, 1L);
            fail("ApiException이 발생해야 합니다");
        } catch (ApiException e) {
            assertTrue(e.getErrorCode() == ErrorCode.ENTRY_REQUIRED);
        }
    }
}
