import client from './client.ts'

export type QueueState = 'WAITING' | 'ADMITTED' | 'EXPIRED'

export interface QueueStatus {
  status: QueueState
  position: number
  totalWaiting: number
  verified: boolean   // 이미 보안문자를 통과한 입장 상태면 true
}

export interface AuthCode {
  authCodeImage: string
}

export interface VerifyResult {
  verified: boolean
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
