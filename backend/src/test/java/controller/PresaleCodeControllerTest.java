package controller;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.assertNull;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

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
import model.manager.PresaleCodeManager;
import model.dto.PresaleStatusResponse;
import java.util.List;

public class PresaleCodeControllerTest {
    private static final String URL = "/api/performances/{performanceId}/presale/verify";
    private static final String REQUEST_BODY = "{\"codeValue\":\"EARLY01\"}";
    private static final String STATUS_URL = "/api/performances/{performanceId}/presale/status";

    private RecordingPresaleCodeManager manager;
    private MockMvc mockMvc;

    @Before
    public void setUp() {
        manager = new RecordingPresaleCodeManager();
        mockMvc = MockMvcBuilders
                .standaloneSetup(new PresaleCodeController(manager))
                .addInterceptors(new LoginCheckInterceptor())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    public void passesPerformanceIdSessionMemberIdAndCodeToManager() throws Exception {
        mockMvc.perform(post(URL, 42L)
                .session(createLoginSession())
                .contentType(MediaType.APPLICATION_JSON)
                .content(REQUEST_BODY))
                .andExpect(status().isNoContent());

        assertTrue(manager.called);
        assertEquals(42L, manager.performanceId);
        assertEquals(7L, manager.memberId);
        assertEquals("EARLY01", manager.codeValue);
    }

    @Test
    public void rejectsRequestWithoutLogin() throws Exception {
        mockMvc.perform(post(URL, 42L)
                .contentType(MediaType.APPLICATION_JSON)
                .content(REQUEST_BODY))
                .andExpect(status().isUnauthorized());

        assertFalse(manager.called);
    }

    @Test
    public void returnsBadRequestWhenManagerRejectsCode() throws Exception {
        manager.failure = new ApiException(
                ErrorCode.BAD_REQUEST, "유효하지 않거나 만료된 선예매 코드입니다.");

        mockMvc.perform(post(URL, 42L)
                .session(createLoginSession())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"codeValue\":\"WRONG\"}"))
                .andExpect(status().isBadRequest());

        assertTrue(manager.called);
        assertEquals("WRONG", manager.codeValue);
    }
    @Test
    public void returnsEmptyPresalePeriodsWithoutLogin() throws Exception {
        String body = mockMvc.perform(get(STATUS_URL, 42L))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode response = new ObjectMapper().readTree(body);
        JsonNode periods = response.path("periods");

        assertTrue(periods.isArray());
        assertEquals(0, periods.size());
        assertEquals(Boolean.FALSE, response.path("verified").booleanValue());
        assertTrue(response.path("verified").isBoolean());
        assertEquals(42L, manager.statusPerformanceId);
        assertNull(manager.statusMemberId);
    }

    @Test
    public void returnsVerifiedStatusForLoggedInMember() throws Exception {
        manager.verified = true;

        String body = mockMvc.perform(get(STATUS_URL, 42L).session(createLoginSession()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode response = new ObjectMapper().readTree(body);

        assertTrue(response.path("verified").isBoolean());
        assertTrue(response.path("verified").booleanValue());
        assertEquals(42L, manager.statusPerformanceId);
        assertEquals(Long.valueOf(7L), manager.statusMemberId);
    }

    private MockHttpSession createLoginSession() {
        MockHttpServletRequest loginRequest = new MockHttpServletRequest();
        LoginSession.login(loginRequest,
                new LoginMember(7L, "test_user", "테스트 회원", "USER"));
        return (MockHttpSession) loginRequest.getSession(false);
    }

    private static class RecordingPresaleCodeManager extends PresaleCodeManager {
        private boolean called;
        private long performanceId;
        private long memberId;
        private String codeValue;
        private ApiException failure;
        private long statusPerformanceId;
        private Long statusMemberId;
        private boolean verified;

        RecordingPresaleCodeManager() {
            super(null);
        }

        @Override
        public void verifyCode(long performanceId, long memberId, String codeValue) {
            this.called = true;
            this.performanceId = performanceId;
            this.memberId = memberId;
            this.codeValue = codeValue;

            if (failure != null) {
                throw failure;
            }
        }
        @Override
        public PresaleStatusResponse getStatus(long performanceId, Long memberId) {
            this.statusPerformanceId = performanceId;
            this.statusMemberId = memberId;
            return new PresaleStatusResponse(List.of(), memberId != null && verified);
        }
    }
}