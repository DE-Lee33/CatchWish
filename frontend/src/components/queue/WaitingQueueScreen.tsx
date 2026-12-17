import type { QueueStatus } from '../../api/queueApi.ts'

interface Props {
  queue: QueueStatus
}

export default function WaitingQueueScreen({ queue }: Props) {
  if (queue.status === 'ADMITTED') {
    return <p>입장 차례입니다. 인증번호를 입력해 주세요.</p>
  }
  return (
    <div>
      <p>대기 순번: {queue.position}번</p>
      <p>전체 대기자: {queue.totalWaiting}명</p>
      <p>잠시만 기다려 주세요. 순번은 자동으로 갱신됩니다.</p>
    </div>
  )
}
