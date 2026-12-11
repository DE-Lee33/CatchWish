package model.dto;

// M3-2 PUT /api/members/me/profile 요청 본문. newPassword가 null이면 비밀번호는 그대로 둔다
public record MyInfoUpdateRequest(String memberName, String email, String currentPassword, String newPassword) {

	// record 기본 toString은 모든 칸을 찍어 디버그 로그에 비밀번호가 평문으로 남으므로 비밀번호 칸을 뺀다
	@Override
	public String toString() {
		return "MyInfoUpdateRequest[memberName=" + memberName + ", email=" + email + "]";
	}
}
