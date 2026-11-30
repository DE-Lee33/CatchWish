package model.manager;

import org.springframework.stereotype.Service;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.PresaleCodeDAO;
import model.domain.CheckAuthCode;
import model.domain.PresaleCode;
import java.util.List;

@Service
public class PresaleCodeManager {
    private final PresaleCodeDAO presaleCodeDAO;

    public PresaleCodeManager(PresaleCodeDAO presaleCodeDAO) {
        this.presaleCodeDAO = presaleCodeDAO;
    }

    // 입력한 선예매 코드를 검증하고 회원의 인증 기록을 저장(M29)
    public void verifyCode(long performanceId, long memberId, String codeValue) {
        if (codeValue == null || codeValue.isBlank()) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "선예매 코드를 입력해 주세요.");
        }

        // 해당 공연에서 현재 사용 가능한 코드인지 확인한다.
        PresaleCode code = presaleCodeDAO.selectValidCode(performanceId, codeValue);
        if (code == null) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "유효하지 않거나 만료된 선예매 코드입니다.");
        }

        // 유효한 인증이 이미 있으면 기존 기록을 사용한다.
        if (presaleCodeDAO.isVerified(memberId, performanceId)) {
            return;
        }

        CheckAuthCode verification = new CheckAuthCode();
        verification.setMemberId(memberId);
        verification.setPerformanceId(performanceId);
        verification.setIsVerified(true);
        verification.setExpiresAt(code.getEndAt());

        if (presaleCodeDAO.insertVerification(verification) != 1) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "선예매 인증 정보를 저장하지 못했습니다.");
        }
    }

    public record PresaleStatusResponse(
            List<PresaleCodeDAO.PresalePeriod> periods,
            boolean verified) {}

    public PresaleStatusResponse getStatus(long performanceId, Long memberId) {
        return new PresaleStatusResponse(
                presaleCodeDAO.selectPeriods(performanceId),
                memberId != null && presaleCodeDAO.isVerified(memberId, performanceId));
    }
}