package controller;

import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import common.auth.LoginMember;
import common.auth.LoginRequired;
import common.auth.LoginSession;
import jakarta.servlet.http.HttpServletRequest;
import model.dto.PerformanceDetailResponse;
import model.dto.PerformanceListResponse;
import model.dto.PerformanceRegisterRequest;
import model.manager.PerformanceManager;

@RestController
@RequestMapping("/api/performances")
public class PerformanceController {
    private final PerformanceManager performanceManager;

    public PerformanceController(PerformanceManager performanceManager) {
        this.performanceManager = performanceManager;
    }

    // 메인 화면이라 로그인 없이 부른다. genre가 없으면 전체
    @GetMapping
    public PerformanceListResponse list(@RequestParam(required = false) String genre,
            @RequestParam(defaultValue = "1") int page) throws Exception {
        return new PerformanceListResponse(
                performanceManager.findPerformanceList(genre, page),
                performanceManager.countPerformances(genre));
    }

    // 목록과 같이 로그인 없이 부른다. 공연명·출연진 부분 일치, keyword가 없으면 전체
    @GetMapping("/search")
    public PerformanceListResponse search(@RequestParam(required = false) String keyword,
            @RequestParam(required = false) String genre,
            @RequestParam(defaultValue = "1") int page) throws Exception {
        return new PerformanceListResponse(
                performanceManager.searchPerformances(keyword, genre, page),
                performanceManager.countSearchResults(keyword, genre));
    }

    // 로그인 없이 부르지만, 미승인 공연은 등록자 본인인지 봐야 해서 세션이 있으면 memberId를 넘긴다
    @GetMapping("/{performanceId}")
    public PerformanceDetailResponse detail(@PathVariable long performanceId, HttpServletRequest request)
            throws Exception {
        LoginMember loginMember = LoginSession.get(request);
        return performanceManager.findPerformance(performanceId, loginMember == null ? null : loginMember.memberId());
    }

    @LoginRequired
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> register(
            @RequestPart("data") PerformanceRegisterRequest req,
            @RequestPart("proof") MultipartFile proof,
            @RequestPart(value = "poster", required = false) MultipartFile poster,
            HttpServletRequest request) throws Exception {
        long memberId = LoginSession.require(request).memberId();
        long id = performanceManager.registerPerformance(memberId, req, proof, poster);
        return ResponseEntity.status(201).body(Map.of("performanceId", id));
    }
}
