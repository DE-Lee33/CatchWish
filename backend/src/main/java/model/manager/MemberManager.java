package model.manager;

import java.sql.SQLException;

import org.springframework.stereotype.Service;

import common.error.ApiException;
import common.error.ErrorCode;
import model.dao.MemberDAO;
import model.domain.Member;

@Service
public class MemberManager {
	// Oracle ORA-00001: UNIQUE 제약 위반
	private static final int ORACLE_UNIQUE_VIOLATION = 1;
	// 중복확인과 가입이 같은 규칙을 쓰도록 한 곳에 둔다
	private static final String LOGIN_ID_PATTERN = "[A-Za-z0-9]{4,20}";
	// 가입과 내 정보 수정이 같은 이메일 규칙을 쓴다
	private static final String EMAIL_PATTERN = "[^@\\s]+@[^@\\s]+\\.[^@\\s]+";

	private final MemberDAO memberDAO;

	public MemberManager(MemberDAO memberDAO) {
		this.memberDAO = memberDAO;
	}

	public Member login(String loginId, String password) throws Exception {
		Member member = memberDAO.findByLoginId(loginId);
		// 없는 아이디와 틀린 비밀번호를 같은 오류로 응답해 가입된 아이디를 알아낼 수 없게 한다
		if (member == null || !PasswordHasher.hash(password).equals(member.getPasswordHash())) {
			throw new ApiException(ErrorCode.LOGIN_FAILED);
		}
		return member;
	}

	// 형식이 틀린 아이디는 어차피 가입할 수 없으므로 "사용 가능"이라 답하지 않고 BAD_REQUEST
	public boolean existsLoginId(String loginId) throws Exception {
		if (!matches(loginId, LOGIN_ID_PATTERN)) {
			throw new ApiException(ErrorCode.BAD_REQUEST);
		}
		return memberDAO.existsLoginId(loginId);
	}

	public long create(String loginId, String password, String memberName, String email) throws Exception {
		// 프론트 검사는 Postman 등으로 건너뛸 수 있어 서버에서 다시 검사한다
		if (!matches(loginId, LOGIN_ID_PATTERN) || password == null || password.length() < 8
				|| memberName == null || memberName.isBlank() || !matches(email, EMAIL_PATTERN)) {
			throw new ApiException(ErrorCode.BAD_REQUEST);
		}
		if (memberDAO.existsLoginId(loginId)) {
			throw new ApiException(ErrorCode.DUPLICATE_LOGIN_ID);
		}
		if (memberDAO.existsEmail(email, 0)) {
			throw new ApiException(ErrorCode.DUPLICATE_EMAIL);
		}
		try {
			return memberDAO.create(new Member(loginId, PasswordHasher.hash(password), memberName, email));
		} catch (SQLException ex) {
			// 위 확인과 INSERT 사이에 누가 먼저 가입하면 DB UNIQUE(LOGIN_ID, EMAIL)가 막는다
			// 오류에 제약 이름만 나와 어느 칸인지 모르므로 아이디를 다시 조회해 구분한다
			if (ex.getErrorCode() == ORACLE_UNIQUE_VIOLATION) {
				throw new ApiException(memberDAO.existsLoginId(loginId)
						? ErrorCode.DUPLICATE_LOGIN_ID : ErrorCode.DUPLICATE_EMAIL);
			}
			throw ex;
		}
	}

	// M3-1 내 정보. 세션에는 이메일이 없어 DB에서 다시 읽는다. 세션은 있는데 회원 행이 없으면 NOT_FOUND
	public Member findMember(long memberId) throws Exception {
		Member member = memberDAO.findById(memberId);
		if (member == null) {
			throw new ApiException(ErrorCode.NOT_FOUND);
		}
		return member;
	}

	// M3-2 내 정보 수정. 현재 비밀번호가 맞아야 이름·이메일·비밀번호를 바꾼다 (화면을 켜 둔 채 자리를 비운 사이 남이 바꾸지 못하게)
	public Member update(long memberId, String memberName, String email, String currentPassword, String newPassword)
			throws Exception {
		// 이름·이메일은 가입과 같은 규칙. 새 비밀번호는 바꿀 때만 8자 이상 검사
		if (memberName == null || memberName.isBlank() || !matches(email, EMAIL_PATTERN) || currentPassword == null
				|| (newPassword != null && newPassword.length() < 8)) {
			throw new ApiException(ErrorCode.BAD_REQUEST);
		}
		Member member = findMember(memberId);
		if (!PasswordHasher.hash(currentPassword).equals(member.getPasswordHash())) {
			throw new ApiException(ErrorCode.WRONG_PASSWORD);
		}
		// 본인이 지금 쓰는 이메일은 중복이 아니므로 자기 번호는 빼고 찾는다
		if (memberDAO.existsEmail(email, memberId)) {
			throw new ApiException(ErrorCode.DUPLICATE_EMAIL);
		}
		member.setMemberName(memberName);
		member.setEmail(email);
		if (newPassword != null) {
			member.setPasswordHash(PasswordHasher.hash(newPassword));
		}
		try {
			memberDAO.update(member);
		} catch (SQLException ex) {
			// 위 확인과 UPDATE 사이에 남이 같은 이메일로 가입·수정하면 DB UNIQUE(EMAIL)가 막는다
			if (ex.getErrorCode() == ORACLE_UNIQUE_VIOLATION) {
				throw new ApiException(ErrorCode.DUPLICATE_EMAIL);
			}
			throw ex;
		}
		return member;
	}

	private static boolean matches(String value, String regex) {
		return value != null && value.matches(regex);
	}
}
