import { Link, useLocation, useNavigate } from 'react-router'

function NotFoundPage() {
  const navigate = useNavigate()
  const location = useLocation()

  function goBack() {
    // 주소창에 직접 쳐서 들어오면 우리 사이트 안에 이전 페이지가 없다 (첫 화면의 key는 'default'). 뒤로 가면 사이트를 떠나므로 목록으로 보낸다
    if (location.key === 'default') navigate('/')
    else navigate(-1)
  }

  return (
    <section>
      <p>404</p>
      <h1>페이지를 찾을 수 없습니다</h1>
      <p>주소가 올바른지 확인하거나 공연 목록으로 이동해주세요.</p>
      <p className="actions">
        <Link to="/" className="button">공연 목록으로</Link>
        <button type="button" onClick={goBack}>이전 페이지</button>
      </p>
    </section>
  )
}

export default NotFoundPage
