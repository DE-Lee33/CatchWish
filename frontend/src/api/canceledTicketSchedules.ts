import client from './client.ts'

export async function registerCanceledTicketSchedule(
  performanceId: number,
  openAt: string,
) {
  // 서버는 재오픈 일시를 한국 시간으로 해석한다.
  // datetime-local 값(예: 2030-01-02T19:00)을 그대로 보낸다.
  await client.post(`/performances/${performanceId}/canceled-ticket-schedules`, {
    openAt,
  })
}

export type CanceledTicketScheduleSummary = {
  scheduleId: number
  openAt: number
}

export async function getCanceledTicketSchedules(
  performanceId: number,
  signal?: AbortSignal,
) {
  const { data } = await client.get<CanceledTicketScheduleSummary[]>(
    `/performances/${performanceId}/canceled-ticket-schedules`,
    { signal },
  )
  return data
}