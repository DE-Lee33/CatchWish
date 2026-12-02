import type { FormEvent } from 'react'

type SearchBarProps = {
  // 주소에 있는 지금 검색어. 입력창의 처음 값으로만 쓴다
  keyword: string
  onSearch: (keyword: string) => void
}

function SearchBar({ keyword, onSearch }: SearchBarProps) {
  // 글자마다 state를 바꿀 필요가 없어서 입력창은 브라우저가 들고 있고, 제출할 때만 값을 꺼낸다
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('keyword')
    onSearch(typeof value === 'string' ? value.trim() : '')
  }

  return (
    <form role="search" className="search-bar" onSubmit={handleSubmit}>
      <input
        type="search"
        name="keyword"
        defaultValue={keyword}
        placeholder="공연명 또는 출연진"
        aria-label="공연명 또는 출연진"
      />
      <button type="submit">검색</button>
    </form>
  )
}

export default SearchBar
