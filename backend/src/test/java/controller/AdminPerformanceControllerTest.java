package controller;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.Before;
import org.junit.Test;
import org.springframework.http.MediaType;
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
import model.domain.Performance;
import model.manager.PerformanceManager;
import model.storage.FileStorage;

// HTTP 처리(권한·세션 관리자 번호·오류 응답)만 확인한다. 상태 전환 규칙은 Manager, SQL은 PerformanceDAOTest에서 확인
public class AdminPerformanceControllerTest {
    private static final long ADMIN_ID = 1L;

    private StubManager manager;
    private MockMvc mockMvc;

    static class StubManager extends PerformanceManager {
        long approvedId = -1;
        long approvedBy = -1;
        String rejectedReason;
        RuntimeException toThrow;

        StubManager() { super(null, null, null, null, null); }

        @Override
        public List<Performance> findPendingPerformances() {
            Performance performance = new Performance();
            performance.setPerformanceId(5L);
            performance.setPerformanceName("심사 대기 공연");
            return List.of(performance);
        }

        @Override
        public void approve(long performanceId, long adminId) {
            if (toThrow != null) throw toThrow;
            approvedId = performanceId;
            approvedBy = adminId;
        }

        @Override
        public void reject(long performanceId, long adminId, String rejectReason) {
            if (toThrow != null) throw toThrow;
            approvedBy = adminId;
            rejectedReason = rejectReason;
        }
    }

    @Before
    public void setUp() {
        manager = new StubManager();
        mockMvc = MockMvcBuilders
                .standaloneSetup(new AdminPerformanceController(manager, new FileStorage()))
                .addInterceptors(new LoginCheckInterceptor())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private MockHttpSession session(String role) {
        MockHttpSession session = new MockHttpSession();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setSession(session);
        LoginSession.login(request, new LoginMember(ADMIN_ID, "admin", "관리자", role));
        return (MockHttpSession) request.getSession();
    }

    @Test
    public void notLoggedInGets401() throws Exception {
        mockMvc.perform(get("/api/admin/performances"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
    }

    @Test
    public void normalMemberGets403() throws Exception {
        mockMvc.perform(post("/api/admin/performances/5/approve").session(session("USER")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        assertEquals(-1, manager.approvedId);
    }

    @Test
    public void adminListsPendingPerformances() throws Exception {
        mockMvc.perform(get("/api/admin/performances").session(session("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].performanceId").value(5));
    }

    @Test
    public void approveUsesSessionAdminId() throws Exception {
        mockMvc.perform(post("/api/admin/performances/5/approve").session(session("ADMIN")))
                .andExpect(status().isNoContent());
        assertEquals(5L, manager.approvedId);
        assertEquals(ADMIN_ID, manager.approvedBy);
    }

    @Test
    public void approveAlreadyReviewedGets409() throws Exception {
        manager.toThrow = new ApiException(ErrorCode.CONFLICT, "이미 심사가 끝난 공연입니다.");
        mockMvc.perform(post("/api/admin/performances/5/approve").session(session("ADMIN")))
                .andExpect(status().isConflict())
                .andExpect(content().string(org.hamcrest.CoreMatchers.containsString("이미 심사가 끝난 공연입니다.")));
    }

    @Test
    public void rejectPassesReasonAndSessionAdminId() throws Exception {
        mockMvc.perform(post("/api/admin/performances/5/reject")
                .session(session("ADMIN"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"rejectReason\":\"대관 기간 불일치\"}"))
                .andExpect(status().isNoContent());
        assertEquals("대관 기간 불일치", manager.rejectedReason);
        assertEquals(ADMIN_ID, manager.approvedBy);
    }

    @Test
    public void rejectWithoutReasonGets400() throws Exception {
        manager.toThrow = new ApiException(ErrorCode.BAD_REQUEST, "반려 사유를 입력하세요.");
        mockMvc.perform(post("/api/admin/performances/5/reject")
                .session(session("ADMIN"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        assertNull(manager.rejectedReason);
    }
}
