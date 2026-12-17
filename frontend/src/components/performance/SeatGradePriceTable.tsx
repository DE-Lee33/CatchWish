import type { SeatGrade } from '../../api/performances.ts'

type SeatGradePriceTableProps = {
  gradeList: SeatGrade[]
}

// 순서는 서버가 정한 비싼 등급부터 그대로 쓴다
function SeatGradePriceTable({ gradeList }: SeatGradePriceTableProps) {
  return (
    <table>
      <caption>좌석 등급별 가격</caption>
      <tbody>
        {gradeList.map((grade) => (
          <tr key={grade.gradeId}>
            <th scope="row">{grade.gradeName}</th>
            <td>{grade.price.toLocaleString('ko-KR')}원</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default SeatGradePriceTable
