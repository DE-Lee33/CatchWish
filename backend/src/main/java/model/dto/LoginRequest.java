package model.dto;

// POST /api/auth/login 요청 본문 {"loginId": "...", "password": "..."}
public record LoginRequest(String loginId, String password) {

	// record 기본 toString은 모든 칸을 찍어 디버그 로그에 비밀번호가 평문으로 남으므로 비밀번호 칸을 뺀다
	@Override
	public String toString() {
		return "LoginRequest[loginId=" + loginId + "]";
	}
}
