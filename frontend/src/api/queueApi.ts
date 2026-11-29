import axios from 'axios'
import client from './client.ts'

export type QueueState = 'WAITING' | 'ADMITTED' | 'EXPIRED'

export interface QueueStatus {
  status: QueueState
  position: number
  totalWaiting: number
}

export interface AuthCode {
  authCodeImage: string
}

export interface VerifyResult {
  verified: boolean
}

// 서버 오류 응답 { code, message }에서 code만 꺼낸다
export function getErrorCode(error: unknown): string | undefined {
  if (axios.isAxiosError<{ code?: string }>(error)) {
    return error.response?.data?.code
  }
  return undefined
}

export async function enterQueue(performanceId: number): Promise<QueueStatus> {
  const response = await client.post<QueueStatus>(`/performances/${performanceId}/queue`)
  return response.data
}

export async function getQueueStatus(performanceId: number): Promise<QueueStatus> {
  const response = await client.get<QueueStatus>(`/performances/${performanceId}/queue/status`)
  return response.data
}

export async function getAuthCode(performanceId: number): Promise<AuthCode> {
  const response = await client.get<AuthCode>(`/performances/${performanceId}/queue/auth-code`)
  return response.data
}

export async function verifyAuthCode(performanceId: number, authCode: string): Promise<VerifyResult> {
  const response = await client.post<VerifyResult>(`/performances/${performanceId}/queue/verify`, { authCode })
  return response.data
}
