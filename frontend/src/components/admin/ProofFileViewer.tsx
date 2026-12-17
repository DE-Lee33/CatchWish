import { proofFileUrl, type VenueRentalProof } from '../../api/performances.ts'
import { formatDateTime } from '../performance/formatDateTime.ts'

type ProofFileViewerProps = {
  performanceId: number
  proof: VenueRentalProof | null
}

// M30-1 대관 증빙. 서버 저장 경로는 숨기고, 파일은 새 탭으로 연다 (PDF·이미지)
function ProofFileViewer({ performanceId, proof }: ProofFileViewerProps) {
  if (proof === null) return <p role="alert">대관 증빙 파일이 없습니다.</p>

  return (
    <p>
      대관 기간 {formatDateTime(proof.rentalStartAt)} ~ {formatDateTime(proof.rentalEndAt)}
      <br />
      <a href={proofFileUrl(performanceId)} target="_blank" rel="noreferrer">
        {proof.originalFileName}
      </a>
    </p>
  )
}

export default ProofFileViewer
