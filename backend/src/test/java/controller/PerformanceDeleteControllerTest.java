package controller;

import static org.junit.Assert.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.Before;
import org.junit.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import common.auth.LoginCheckInterceptor;
import common.auth.LoginMember;
import common.auth.LoginSession;
import common.error.ApiException;
import common.error.ErrorCode;
import common.error.GlobalExceptionHandler;
import model.manager.PerformanceManager;

public class PerformanceDeleteControllerTest {

    private static final long MEMBER_ID = 7L;

    private StubManager manager;
    private MockMvc mockMvc;

    static class StubManager extends PerformanceManager {

        long removedBy = -1;
        long removedId = -1;
        RuntimeException toThrow;

        StubManager() {
            super(null, null, null, null);
        }

        @Override
        public void remove(long memberId, long performanceId) {
            if (toThrow != null) {
                throw toThrow;
            }

            removedBy = memberId;
            removedId = performanceId;
        }
    }

    @Before
    public void setUp() {
        manager = new StubManager();

        mockMvc = MockMvcBuilders
            .standaloneSetup(new PerformanceController(manager))
            .addInterceptors(new LoginCheckInterceptor())
            .setControllerAdvice(new GlobalExceptionHandler())
            .build();
    }

    private MockHttpSession loginSession() {
        MockHttpServletRequest request = new MockHttpServletRequest();

        LoginSession.login(
            request,
            new LoginMember(MEMBER_ID, "host", "등록자", "USER")
        );

        return (MockHttpSession) request.getSession();
    }

    @Test
    public void notLoggedInGets401() throws Exception {
        mockMvc.perform(delete("/api/performances/5"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));

        assertEquals(-1, manager.removedId);
    }

    @Test
    public void removeUsesSessionMemberId() throws Exception {
        mockMvc.perform(
            delete("/api/performances/5").session(loginSession())
        ).andExpect(status().isNoContent());

        assertEquals(5L, manager.removedId);
        assertEquals(MEMBER_ID, manager.removedBy);
    }

    @Test
    public void performanceWithBookingsGets409() throws Exception {
        manager.toThrow = new ApiException(
            ErrorCode.CONFLICT,
            "삭제할 수 없습니다. 예매 내역이 있습니다."
        );

        mockMvc.perform(
            delete("/api/performances/5").session(loginSession())
        )
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    public void notMyPerformanceGets404() throws Exception {
        manager.toThrow = new ApiException(
            ErrorCode.NOT_FOUND,
            "삭제 권한이 없습니다."
        );

        mockMvc.perform(
            delete("/api/performances/5").session(loginSession())
        )
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }
}