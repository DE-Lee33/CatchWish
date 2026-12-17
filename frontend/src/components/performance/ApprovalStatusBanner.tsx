import type { Performance } from '../../api/performances.ts'

type ApprovalStatusBannerProps = {
  performance: Performance
}

// 미승인 공연 상세는 서버가 등록자 본인에게만 주므로 이 배너도 본인만 본다
function ApprovalStatusBanner({ performance }: ApprovalStatusBannerProps) {
  if (performance.approvalStatus === 'R') {
    return <p role="status" className="notice">반려된 공연입니다. 공개되지 않습니다. 반려 사유: {performance.rejectReason}</p>
  }
  return <p role="status" className="notice">심사 중인 공연입니다. 관리자가 승인하면 공개되고 예매할 수 있습니다.</p>
}

export default ApprovalStatusBanner
