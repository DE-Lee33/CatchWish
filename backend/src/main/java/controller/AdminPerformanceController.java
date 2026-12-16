package controller;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import common.auth.LoginRequired;
import common.auth.LoginSession;
import common.error.ApiException;
import common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import model.domain.Performance;
import model.domain.VenueRentalProof;
import model.dto.PerformanceReviewResponse;
import model.dto.RejectRequest;
import model.manager.PerformanceManager;
import model.storage.FileStorage;

// M30 관리자 공연 심사. 클래스 전체가 관리자 전용이라 일반 회원은 403, 비로그인은 401
@RestController
@RequestMapping("/api/admin/performances")
@LoginRequired(adminOnly = true)
public class AdminPerformanceController {
    private final PerformanceManager performanceManager;
    private final FileStorage fileStorage;

    public AdminPerformanceController(PerformanceManager performanceManager, FileStorage fileStorage) {
        this.performanceManager = performanceManager;
        this.fileStorage = fileStorage;
    }

    // M30-1 심사 대기 목록 (먼저 신청한 순)
    @GetMapping
    public List<Performance> listPending() throws Exception {
        return performanceManager.findPendingPerformances();
    }

    // M30-1 심사 상세: 공연 정보 + 대관 증빙 정보
    @GetMapping("/{performanceId}")
    public PerformanceReviewResponse reviewDetail(@PathVariable long performanceId) throws Exception {
        return performanceManager.findPerformanceForReview(performanceId);
    }

    // M30-1 대관 증빙 파일 열기. 저장 경로를 화면에 주지 않고 서버가 파일을 직접 내려 준다
    @GetMapping("/{performanceId}/proof")
    public ResponseEntity<Resource> proofFile(@PathVariable long performanceId) throws Exception {
        VenueRentalProof proof = performanceManager.findRentalProofForReview(performanceId);
        Path path = fileStorage.resolve(proof.getFilePath());
        if (!Files.isRegularFile(path)) {
            throw new ApiException(ErrorCode.NOT_FOUND, "대관 증빙 파일을 찾을 수 없습니다.");
        }
        return ResponseEntity.ok()
                .contentType(mediaTypeOf(path))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename(proof.getOriginalFileName(), StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(new FileSystemResource(path));
    }

    // M30-2 승인. 승인한 관리자는 세션에서 꺼낸다
    @PostMapping("/{performanceId}/approve")
    public ResponseEntity<Void> approve(@PathVariable long performanceId, HttpServletRequest request)
            throws Exception {
        performanceManager.approve(performanceId, LoginSession.require(request).memberId());
        return ResponseEntity.noContent().build();
    }

    // M30-3 반려. 사유는 필수
    @PostMapping("/{performanceId}/reject")
    public ResponseEntity<Void> reject(@PathVariable long performanceId,
            @RequestBody RejectRequest body, HttpServletRequest request) throws Exception {
        performanceManager.reject(performanceId, LoginSession.require(request).memberId(), body.getRejectReason());
        return ResponseEntity.noContent().build();
    }

    // 증빙은 PDF·이미지만 업로드할 수 있다 (FileStorage.PROOF_EXT)
    private MediaType mediaTypeOf(Path path) {
        String name = path.getFileName().toString().toLowerCase(Locale.ROOT);
        if (name.endsWith(".pdf")) return MediaType.APPLICATION_PDF;
        if (name.endsWith(".png")) return MediaType.IMAGE_PNG;
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return MediaType.IMAGE_JPEG;
        return MediaType.APPLICATION_OCTET_STREAM;
    }
}
