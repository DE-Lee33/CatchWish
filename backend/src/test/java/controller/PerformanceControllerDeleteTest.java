package controller;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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

public class PerformanceControllerDeleteTest {

    private static final String URL = "/api/performances/{performanceId}";

    private RecordingPerformanceManager manager;
    private MockMvc mockMvc;

    @Before
    public void setUp() {
        manager = new RecordingPerformanceManager();

        mockMvc = MockMvcBuilders
                .standaloneSetup(new PerformanceController(manager))
                .addInterceptors(new LoginCheckInterceptor())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private MockHttpSession loggedIn(long memberId) {
        MockHttpServletRequest request = new MockHttpServletRequest();

        LoginSession.login(request,
                new LoginMember(memberId, "test_user", "테스트 회원", "USER"));

        return (MockHttpSession) request.getSession(false);
    }

    @Test
    public void 삭제_성공시_204를_반환한다() throws Exception {
        mockMvc.perform(delete(URL, 1L)
                .session(loggedIn(10L)))
                .andExpect(status().isNoContent());

        assertTrue(manager.called);
        assertEquals(10L, manager.memberId);
        assertEquals(1L, manager.performanceId);
    }

    @Test
    public void 로그인하지_않으면_401을_반환한다() throws Exception {
        mockMvc.perform(delete(URL, 1L))
                .andExpect(status().isUnauthorized());

        assertFalse(manager.called);
    }

    @Test
    public void 등록자가_아니면_404를_반환한다() throws Exception {
        manager.exception = new ApiException(
                ErrorCode.NOT_FOUND,
                "삭제 권한이 없습니다."
        );

        mockMvc.perform(delete(URL, 1L)
                .session(loggedIn(10L)))
                .andExpect(status().isNotFound());

        assertTrue(manager.called);
    }

    @Test
    public void 예매_내역이_있으면_409를_반환한다() throws Exception {
        manager.exception = new ApiException(
                ErrorCode.CONFLICT,
                "삭제할 수 없습니다. 예매 내역이 있습니다."
        );

        mockMvc.perform(delete(URL, 1L)
                .session(loggedIn(10L)))
                .andExpect(status().isConflict());

        assertTrue(manager.called);
    }

    private static class RecordingPerformanceManager
            extends PerformanceManager {

        private boolean called;
        private long memberId;
        private long performanceId;
        private RuntimeException exception;

        RecordingPerformanceManager() {
            super(null, null, null, null, null);
        }

        @Override
        public void remove(long memberId, long performanceId)
                throws Exception {

            this.called = true;
            this.memberId = memberId;
            this.performanceId = performanceId;

            if (exception != null) {
                throw exception;
            }
        }
    }
}