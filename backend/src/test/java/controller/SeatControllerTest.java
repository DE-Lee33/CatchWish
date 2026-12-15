package controller;

import static org.hamcrest.CoreMatchers.containsString;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.Before;
import org.junit.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import common.auth.BookingEntrySession;
import common.auth.LoginCheckInterceptor;
import common.auth.LoginMember;
import common.auth.LoginSession;
import common.error.GlobalExceptionHandler;
import model.dto.PerformanceSeatsResponse;
import model.manager.PerformanceManager;
import model.manager.SeatManager;

public class SeatControllerTest {
    private MockMvc mockMvc;
    private StubSeatManager seatManager;

    // 입장 권한을 통과했을 때만 불리는지 보려고 불린 공연 번호를 기억한다 (좌석 조회 규칙은 SeatManagerTest에서 확인)
    static class StubSeatManager extends SeatManager {
        Long requestedPerformanceId;
        Long requestedMemberId;

        StubSeatManager() {
            super(null, null, null, null, null);
        }

        @Override
        public PerformanceSeatsResponse findSeatLayout(long performanceId, long memberId) {
            requestedPerformanceId = performanceId;
            requestedMemberId = memberId;
            return new PerformanceSeatsResponse(List.of(), List.of(), 0);
        }
    }

    @Before
    public void setUp() {
        seatManager = new StubSeatManager();

        PerformanceManager performanceManager = new PerformanceManager(null, seatManager, null, null, null);

        mockMvc = MockMvcBuilders.standaloneSetup(
                new SeatController(seatManager, performanceManager))
                .setControllerAdvice(new GlobalExceptionHandler())
                .addInterceptors(new LoginCheckInterceptor())
                .build();
    }

    private MockHttpSession login() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        LoginSession.login(request, new LoginMember(42L, "tester", "테스터", "USER"));
        return (MockHttpSession) request.getSession();
    }

    @Test
    public void 비로그인이면_401() throws Exception {
        mockMvc.perform(get("/api/performances/113/seats"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().string(containsString("\"AUTH_REQUIRED\"")));
    }

    @Test
    public void 로그인했지만_입장권이_없으면_403_ENTRY_REQUIRED() throws Exception {
        mockMvc.perform(get("/api/performances/113/seats").session(login()))
                .andExpect(status().isForbidden())
                .andExpect(content().string(containsString("\"ENTRY_REQUIRED\"")));

        assertNull(seatManager.requestedPerformanceId);
    }

    @Test
    public void 다른_공연의_입장권으로는_403() throws Exception {
        MockHttpSession session = login();
        BookingEntrySession.grant(session, 200L);

        mockMvc.perform(get("/api/performances/113/seats").session(session))
                .andExpect(status().isForbidden());

        assertNull(seatManager.requestedPerformanceId);
    }

    @Test
    public void 입장권이_있으면_좌석을_조회한다() throws Exception {
        MockHttpSession session = login();
        BookingEntrySession.grant(session, 113L);

        mockMvc.perform(get("/api/performances/113/seats").session(session))
                .andExpect(status().isOk());

        assertEquals(Long.valueOf(113L), seatManager.requestedPerformanceId);
        // 내 확정 매수는 요청 파라미터가 아니라 세션의 회원 번호로 센다
        assertEquals(Long.valueOf(42L), seatManager.requestedMemberId);
    }
}
