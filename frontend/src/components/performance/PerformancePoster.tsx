import { useState } from 'react'
import { genreLabel, type Performance } from '../../api/performances.ts'

type PerformancePosterProps = {
  performance: Performance
}

// 목록 카드와 상세 화면이 같이 쓴다. 포스터가 없거나 못 불러오면 같은 크기 칸에 장르만 써서 카드 높이를 맞춘다
// 등록 화면에서 올린 포스터(/upload/...)는 아직 서버가 제공하지 않아 지금은 이 빈 칸으로 보인다
function PerformancePoster({ performance }: PerformancePosterProps) {
  const [failed, setFailed] = useState(false)

  if (!performance.posterUrl || failed) {
    return <div className="poster poster-empty">{genreLabel(performance.genre)}</div>
  }
  return (
    <img
      className="poster"
      src={performance.posterUrl}
      alt={`${performance.performanceName} 포스터`}
      onError={() => setFailed(true)}
    />
  )
}

export default PerformancePoster
