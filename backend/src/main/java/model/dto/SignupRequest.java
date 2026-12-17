package model.dto;

// POST /api/members 요청 본문 {"loginId", "password", "memberName", "email"}
public record SignupRequest(String loginId, String password, String memberName, String email) {

	// record 기본 toString은 모든 칸을 찍어 디버그 로그에 비밀번호가 평문으로 남으므로 비밀번호 칸을 뺀다
	@Override
	public String toString() {
		return "SignupRequest[loginId=" + loginId + ", memberName=" + memberName + ", email=" + email + "]";
	}
}
