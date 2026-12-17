// 목록(M4)·검색(M5) 화면이 주소(?keyword=&genre=&page=)를 같은 규칙으로 읽고 만들게 한 곳에 둔다

// 주소창은 누구나 고칠 수 있어서 숫자가 아니거나 1보다 작으면 1페이지로 본다
export function readPage(searchParams: URLSearchParams): number {
  return Math.max(1, Number.parseInt(searchParams.get('page') ?? '', 10) || 1)
}

// 기본값(검색어 없음, 전체 장르, 1페이지)은 주소에서 빼서 첫 화면 주소를 짧게 둔다
export function toQuery(keyword: string, genre: string, page: number): URLSearchParams {
  const params = new URLSearchParams()
  if (keyword) params.set('keyword', keyword)
  if (genre) params.set('genre', genre)
  if (page > 1) params.set('page', String(page))
  return params
}
