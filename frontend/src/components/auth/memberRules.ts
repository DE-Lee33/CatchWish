// 서버 MemberManager와 같은 입력 규칙. 가입 폼과 내 정보 수정 폼이 같이 쓴다. 바꾸면 서버도 같이 바꾼다
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
export const PASSWORD_MIN_LENGTH = 8

export const MEMBER_NAME_ERROR = '이름을 입력해주세요.'
export const EMAIL_FORMAT_ERROR = '이메일 형식이 올바르지 않습니다.'
export const PASSWORD_LENGTH_ERROR = `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상 입력해주세요.`
export const PASSWORD_CONFIRM_ERROR = '비밀번호가 일치하지 않습니다.'
export const DUPLICATE_EMAIL_ERROR = '이미 사용 중인 이메일입니다.'
