import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { toApiError } from '../../api/client.ts'
import { fetchMyInfo, type MyInfo } from '../../api/members.ts'
import { formatDateTime } from '../performance/formatDateTime.ts'
import MyInfoForm from './MyInfoForm.tsx'

// 조회 중, 실패, 성공을 구분한다 (BookingHistoryList와 같은 방식)
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; myInfo: MyInfo }

// M3 마이페이지 내 정보 탭. 보기와 수정 폼을 오가고, 저장하면 서버가 돌려준 값으로 보기 화면을 바꾼다
function MyInfoView() {
  const navigate = useNavigate()
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetchMyInfo(controller.signal).then(
      (myInfo) => setState({ status: 'success', myInfo }),
      (caught: unknown) => {
        // 탭을 벗어나 취소된 요청은 실패로 표시하지 않는다
        if (controller.signal.aborted) return
        const { code, message } = toApiError(caught)
        if (code === 'AUTH_REQUIRED') {
          navigate('/login?redirect=/mypage/info', { replace: true })
          return
        }
        setState({ status: 'error', message })
      },
    )
    return () => controller.abort()
  }, [navigate])

  function handleSaved(myInfo: MyInfo) {
    setState({ status: 'success', myInfo })
    setEditing(false)
    setSaved(true)
  }

  function startEditing() {
    setEditing(true)
    setSaved(false)
  }

  return (
    <section aria-labelledby="my-info-title">
      <h2 id="my-info-title">내 정보</h2>

      {state.status === 'loading' && <p role="status">내 정보를 불러오는 중입니다.</p>}
      {state.status === 'error' && <p role="alert">{state.message}</p>}

      {state.status === 'success' &&
        (editing ? (
          <MyInfoForm myInfo={state.myInfo} onSaved={handleSaved} onCancel={() => setEditing(false)} />
        ) : (
          <>
            {saved && <p role="status">저장했습니다.</p>}
            <dl>
              <dt>아이디</dt>
              <dd>{state.myInfo.loginId}</dd>
              <dt>이름</dt>
              <dd>{state.myInfo.memberName}</dd>
              <dt>이메일</dt>
              <dd>{state.myInfo.email}</dd>
              <dt>가입일</dt>
              <dd>{formatDateTime(state.myInfo.createdAt)}</dd>
            </dl>
            <button type="button" onClick={startEditing}>
              수정
            </button>
          </>
        ))}
    </section>
  )
}

export default MyInfoView
