import client from './client.ts'

export type Seat = {
  rowNum: string
  columnNum: number
  seatNumber: string
}

export type Grade = {
  gradeKey: string
  gradeName: string
  price: number
}

export type Sector = {
  sectorName: string
  gradeKey: string
  seats: Seat[]
}

// 서버의 공연 등록 요청 DTO와 같은 구조. 날짜는 날짜·시간 문자열로 보낸다.
export type PerformanceRegisterRequest = {
  venueTemplateId: number | null
  performanceName: string
  genre: string
  castInfo: string
  description: string
  runningTime: number
  maxTicketsPerMember: number
  showAt: string
  bookingOpenAt: string
  cancelDeadlineAt: string
  venueName: string
  venueAddress: string | null
  grades: Grade[]
  rental: {
    rentalStartAt: string
    rentalEndAt: string
  }
  layout: {
    seatLayoutName: string
    sourceLayoutId: number | null
    shareAsTemplate: boolean
    sectors: Sector[]
  }
  presale?: {
    codeValue: string
    startAt: number
    endAt: number
	seatLimit?: number
  }
}

export type VenueTemplate = {
  venueId: number
  venueName: string
  venueAddress: string | null
  seatLayoutId: number
  seatLayoutName: string
}

export async function fetchVenueTemplates() {
  const response = await client.get<VenueTemplate[]>('/venues/templates')
  return response.data
}

export async function fetchVenueTemplate(id: number) {
  const response = await client.get<
    VenueTemplate & { sectors: { sectorName: string; seats: Seat[] }[] }
  >(`/venues/templates/${id}`)

  return response.data
}

export async function registerPerformance(
  data: PerformanceRegisterRequest,
  proof: File,
  poster?: File,
): Promise<number> {
  const form = new FormData()

  // 서버의 @RequestPart("data")가 등록 요청 DTO로 읽도록 JSON 타입을 지정한다.
  form.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }))
  form.append('proof', proof)

  if (poster) {
    form.append('poster', poster)
  }

  const response = await client.post<{ performanceId: number }>('/performances', form)
  return response.data.performanceId
}

export type PerformanceUpdateRequest = Omit<
  PerformanceRegisterRequest,
  'grades' | 'layout' | 'presale'
> & {
  grades: { gradeId: number; gradeName: string; price: number }[]
}

// 공연 수정 API는 성공하면 204와 빈 본문을 반환한다.
export async function updatePerformance(
  performanceId: string,
  data: PerformanceUpdateRequest,
  proof?: File,
  poster?: File,
): Promise<void> {
  const form = new FormData()

  form.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }))
  if (proof) form.append('proof', proof)
  if (poster) form.append('poster', poster)

  await client.put(`/performances/${encodeURIComponent(performanceId)}`, form)
}