package controller;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import common.auth.LoginMember;
import common.auth.LoginSession;
import jakarta.servlet.http.HttpServletRequest;
import model.dto.MyInfoResponse;
import model.dto.MyInfoUpdateRequest;
import model.dto.SignupRequest;
import model.manager.MemberManager;

@RestController
@RequestMapping("/api/members")
public class MemberController {
	private final MemberManager memberManager;

	public MemberController(MemberManager memberManager) {
		this.memberManager = memberManager;
	}

	// 입력 형식·중복 검사는 MemberManager.create가 한다. 가입 후 자동 로그인은 하지 않는다 (화면이 /login으로 보냄)
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public Map<String, Long> register(@RequestBody SignupRequest body) throws Exception {
		long memberId = memberManager.create(body.loginId(), body.password(), body.memberName(), body.email());
		return Map.of("memberId", memberId);
	}

	// 가입 버튼 전에 미리 알려 주는 용도일 뿐 보장은 아니다. 가입할 때 create가 다시 확인한다
	@GetMapping("/check-id")
	public Map<String, Boolean> checkLoginId(@RequestParam("loginId") String loginId) throws Exception {
		return Map.of("available", !memberManager.existsLoginId(loginId));
	}

	// 새로고침하면 화면의 로그인 상태가 사라지므로 앱이 켜질 때 이걸 불러 복원한다
	// 세션 값을 그대로 돌려줘 DB를 조회하지 않는다. 이메일 등 내 정보는 /me/profile (DECISIONS "내 정보 API를 /me와 나눌지")
	@GetMapping("/me")
	public LoginMember me(HttpServletRequest request) {
		return LoginSession.require(request);
	}

	// M3-1 마이페이지 내 정보 탭이 열릴 때만 부른다. 회원 번호는 세션에서 꺼낸다
	@GetMapping("/me/profile")
	public MyInfoResponse getMyInfo(HttpServletRequest request) throws Exception {
		LoginMember loginMember = LoginSession.require(request);
		return MyInfoResponse.from(memberManager.findMember(loginMember.memberId()));
	}

	// M3-2 내 정보 수정. 세션의 이름은 아무도 읽지 않아 갱신하지 않는다 (DECISIONS "세션 이름 갱신")
	@PutMapping("/me/profile")
	public MyInfoResponse updateMyInfo(@RequestBody MyInfoUpdateRequest body, HttpServletRequest request) throws Exception {
		LoginMember loginMember = LoginSession.require(request);
		return MyInfoResponse.from(memberManager.update(loginMember.memberId(), body.memberName(), body.email(),
				body.currentPassword(), body.newPassword()));
	}
}
