import { Link, Outlet } from 'react-router'
import { useAuth } from '../auth/AuthContext.ts'
import LogoutButton from '../auth/LogoutButton.tsx'
import NotificationPopover from './NotificationPopover.tsx'

function RootLayout() {
  const { member } = useAuth()

  return (
    <>
	  <header>
	  <nav aria-label="주 메뉴">
	            <Link to="/" className="logo">CatchWish</Link>

	            {member === null && (
	              <>
	                {' '}
	                <Link to="/login">로그인</Link>
	              </>
	            )}

	          {/* 로그인한 회원에게만 알림 버튼과 로그아웃 버튼을 표시한다. */}
	          {member && (
	            <>
				   {' '}
				   {/* 브라우저 두 개로 다른 계정을 동시에 쓸 때 누구로 로그인했는지 바로 보이게 한다 */}
				   <span className="member-name">{member.loginId}님</span>{' '}
				   <Link to="/mypage">마이페이지</Link>{' '}
				   <Link to="/performances/new">공연 등록</Link>{' '}
	              {/* 로그인 회원이 바뀌면 알림 목록 상태를 초기화한다. */}
	              <NotificationPopover key={member.memberId} />{' '}
	              <LogoutButton />
	            </>
	          )}
			  </nav>
	        </header>
      <main>
        <Outlet />
      </main>
    </>
  )
}

export default RootLayout
