package controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import common.auth.LoginRequired;
import model.dto.PerformanceSeatsResponse;
import model.manager.SeatManager;

@RestController
@RequestMapping("/api/performances/{performanceId}/seats")
public class SeatController {
    private final SeatManager seatManager;

    public SeatController(SeatManager seatManager) {
        this.seatManager = seatManager;
    }

    // M24 좌석 배치도. 예매 입장 권한(BookingEntrySession) 확인은 다은님 #44 머지 후 추가
    @LoginRequired
    @GetMapping
    public PerformanceSeatsResponse layout(@PathVariable long performanceId) throws Exception {
        return seatManager.findSeatLayout(performanceId);
    }
}
