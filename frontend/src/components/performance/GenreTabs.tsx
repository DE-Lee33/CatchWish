import { GENRES } from '../../api/performances.ts'

type GenreTabsProps = {
  genre: string
  onChange: (genre: string) => void
}

function GenreTabs({ genre, onChange }: GenreTabsProps) {
  return (
    <div className="tab-track">
      {GENRES.map(({ code, label }) => (
        // 고른 탭은 다시 눌러도 바뀔 게 없어서 비활성화한다. 선택 표시는 aria-pressed로 CSS가 그린다
        <button key={code} type="button" aria-pressed={code === genre} disabled={code === genre} onClick={() => onChange(code)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export default GenreTabs
