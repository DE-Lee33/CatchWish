import client from './client.ts'

// 서버 model.dto.SignupRequest record와 같은 모양
export type SignupRequest = {
  loginId: string
  password: string
  memberName: string
  email: string
}

// 가입 후 자동 로그인은 하지 않는다. 화면이 /login으로 보낸다
export async function signup(request: SignupRequest): Promise<void> {
  await client.post('/members', request)
}

// 가입 전 안내용. true여도 가입 순간 남이 먼저 가져가면 signup이 DUPLICATE_LOGIN_ID로 실패할 수 있다
export async function checkLoginId(loginId: string): Promise<boolean> {
  const response = await client.get<{ available: boolean }>('/members/check-id', { params: { loginId } })
  return response.data.available
}

// 서버 model.dto.MyInfoResponse와 같은 모양. createdAt은 epoch 밀리초
export type MyInfo = {
  loginId: string
  memberName: string
  email: string
  createdAt: number
}

// 서버 model.dto.MyInfoUpdateRequest와 같은 모양. newPassword가 null이면 비밀번호는 그대로
export type MyInfoUpdateRequest = {
  memberName: string
  email: string
  currentPassword: string
  newPassword: string | null
}

// M3-1 마이페이지 내 정보 탭. /members/me(세션 값)와 달리 DB에서 읽어 이메일까지 준다
export async function fetchMyInfo(signal?: AbortSignal): Promise<MyInfo> {
  const response = await client.get<MyInfo>('/members/me/profile', { signal })
  return response.data
}

// M3-2 현재 비밀번호가 맞아야 바뀐다. 성공하면 바뀐 내 정보를 돌려준다
export async function updateMyInfo(request: MyInfoUpdateRequest): Promise<MyInfo> {
  const response = await client.put<MyInfo>('/members/me/profile', request)
  return response.data
}
