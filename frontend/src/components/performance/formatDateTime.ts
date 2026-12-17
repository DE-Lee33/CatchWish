const WEEKDAYS = '일월화수목금토'

// 화면 01·03 시안 형식: 2026.12.20 (일) 18:00
export function formatDateTime(epochMillis: number): string {
  const date = new Date(epochMillis)
  const twoDigits = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}.${twoDigits(date.getMonth() + 1)}.${twoDigits(date.getDate())}`
    + ` (${WEEKDAYS[date.getDay()]}) ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`
}
