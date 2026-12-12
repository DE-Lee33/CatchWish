package model.dto;

import java.util.Date;

import model.domain.Member;

// M3-1 내 정보 응답. Member를 그대로 보내면 비밀번호 해시가 나가므로 화면에 보여 줄 칸만 담는다
public record MyInfoResponse(String loginId, String memberName, String email, Date createdAt) {

	// DB에서 읽은 회원을 응답 모양으로 바꾼다
	public static MyInfoResponse from(Member member) {
		return new MyInfoResponse(member.getLoginId(), member.getMemberName(), member.getEmail(), member.getCreatedAt());
	}
}
