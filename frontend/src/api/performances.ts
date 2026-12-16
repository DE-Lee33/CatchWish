import client from './client.ts'

// 서버 model.domain.Performance와 같은 모양. 날짜는 epoch 밀리초 숫자로 온다 (docs/API.md)
export type Performance = {
  performanceId: number
  registrantId: number
  managerId: number | null
  venueTemplateId: number | null
  performanceName: string
  genre: string
  castInfo: string
  description: string
  posterUrl: string | null
  runningTime: number
  showAt: number
  bookingOpenAt: number
  cancelDeadlineAt: number
  maxTicketsPerMember: number
  venueName: string
  venueAddress: string
  approvalStatus: 'P' | 'A' | 'R'
  approved: boolean
  rejectReason: string | null
  reviewedAt: number | null
  createdAt: number
}

// 서버 PERFORMANCE.GENRE 값과 같아야 한다. M9 공연 등록도 같은 코드를 쓴다 (DECISIONS "장르 탭")
export const GENRES = [
  { code: '', label: '전체' },
  { code: 'CONCERT', label: '콘서트' },
  { code: 'MUSICAL', label: '뮤지컬' },
  { code: 'PLAY', label: '연극' },
  { code: 'ETC', label: '기타' },
]

// 서버에 새 장르 코드가 생겨도 화면이 깨지지 않게 모르는 코드는 그대로 보여 준다
export function genreLabel(code: string): string {
  return GENRES.find((genre) => genre.code === code)?.label ?? code
}

// 서버 PerformanceManager.PAGE_SIZE와 같아야 페이지 수가 맞는다
export const PAGE_SIZE = 10

// 서버 model.dto.PerformanceListResponse
export type PerformanceList = {
  performanceList: Performance[]
  totalCount: number
}

export async function fetchPerformances(genre: string, page: number): Promise<PerformanceList> {
  const response = await client.get<PerformanceList>('/performances', { params: { genre, page } })
  return response.data
}

// 공연명·출연진 부분 일치. keyword가 비면 서버가 전체를 준다 (docs/API.md)
export async function searchPerformances(keyword: string, genre: string, page: number): Promise<PerformanceList> {
  const response = await client.get<PerformanceList>('/performances/search', { params: { keyword, genre, page } })
  return response.data
}

// 서버 model.domain.SeatGrade
export type SeatGrade = {
  gradeId: number
  performanceId: number
  gradeName: string
  price: number
}

// 서버 model.dto.PerformanceDetailResponse. gradeList는 비싼 등급부터 온다
export type PerformanceDetail = {
  performance: Performance
  gradeList: SeatGrade[]
  rental?: {
      rentalStartAt: number
      rentalEndAt: number
    } | null
}

// 주소창 값을 그대로 받는다. 숫자가 아니면 서버가 400, 없거나 볼 수 없는 공연이면 404를 준다
export async function fetchPerformance(performanceId: string): Promise<PerformanceDetail> {
  const response = await client.get<PerformanceDetail>(`/performances/${encodeURIComponent(performanceId)}`)
  return response.data
}

// M8 내 공연 목록의 항목 한 건. 공연 정보와 좌석 집계 값을 함께 받는다.
export type MyPerformanceSummary = {
  performance: {
    performanceId: number
    performanceName: string
    approvalStatus: 'P' | 'A' | 'R'
  }
  totalSeats: number
  availableSeats: number
}

// 서버가 로그인 세션에서 회원 ID를 확인해 본인이 등록한 공연만 반환한다.
export async function getMyPerformances(signal?: AbortSignal) {
  const { data } = await client.get<MyPerformanceSummary[]>(
    '/performances/mine',
    { signal },
  )
  return data
}

// M11 공연 삭제. 등록자 본인만 가능하며, 예매 내역이 있으면 서버가 409를 반환한다.
export async function deletePerformance(performanceId: number): Promise<void> {
  await client.delete(`/performances/${performanceId}`)
}

// ===================== M30 관리자 심사 =====================

// 서버 model.domain.VenueRentalProof. 저장 경로(filePath)는 화면에서 쓰지 않고 proofFileUrl로 연다
export type VenueRentalProof = {
  proofId: number
  performanceId: number
  originalFileName: string
  rentalStartAt: number
  rentalEndAt: number
  submittedAt: number
}

// 서버 model.dto.PerformanceReviewResponse
export type PerformanceReview = {
  performance: Performance
  rentalProof: VenueRentalProof | null
}

// 심사 대기(P) 공연. 먼저 신청한 순
export async function fetchPendingPerformances(signal?: AbortSignal): Promise<Performance[]> {
  const response = await client.get<Performance[]>('/admin/performances', { signal })
  return response.data
}

export async function fetchPerformanceReview(performanceId: number, signal?: AbortSignal): Promise<PerformanceReview> {
  const response = await client.get<PerformanceReview>(`/admin/performances/${performanceId}`, { signal })
  return response.data
}

// 대관 증빙 파일은 관리자 세션 쿠키로 서버가 직접 내려 준다. 새 탭 링크로 연다
export function proofFileUrl(performanceId: number): string {
  return `/api/admin/performances/${performanceId}/proof`
}

export async function approvePerformance(performanceId: number): Promise<void> {
  await client.post(`/admin/performances/${performanceId}/approve`)
}

export async function rejectPerformance(performanceId: number, rejectReason: string): Promise<void> {
  await client.post(`/admin/performances/${performanceId}/reject`, { rejectReason })
}
