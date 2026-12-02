-- 실행 전. SQL Developer에서 실행한 뒤 이 줄을 "-- 이미 팀 공용 DB에 반영됨. 재실행 금지"로 바꾼다
-- =========================================================
-- seed 공연 16개에 포스터 주소 넣기 (데이터만, 스키마 변경 없음)
--   * 포스터 파일: frontend/public/posters/*.svg (Vite가 /posters/... 로 제공)
--   * 공연 이름 기준으로 덮어쓰므로 여러 번 실행해도 결과 같음
--   * 사용자가 직접 올린 포스터(/upload/...)가 있는 공연은 건드리지 않음
-- 선행: db/seed.sql 공연이 들어가 있어야 함
-- =========================================================
UPDATE PERFORMANCE SET POSTER_URL = '/posters/festival-2026.svg' WHERE PERFORMANCE_NAME = '2026 캐치위시 페스티벌' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/indie-band-vol3.svg' WHERE PERFORMANCE_NAME = '인디 밴드 연합 공연 Vol.3' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/spring-starlight.svg' WHERE PERFORMANCE_NAME = '봄날의 별빛 콘서트' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/musical-last-letter.svg' WHERE PERFORMANCE_NAME = '뮤지컬 마지막 편지' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/unfinished-symphony.svg' WHERE PERFORMANCE_NAME = '미완성 교향곡 콘서트' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/acoustic-night.svg' WHERE PERFORMANCE_NAME = '별빛 아래 어쿠스틱 나이트' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/winter-live-tour.svg' WHERE PERFORMANCE_NAME = '윈터 라이브 투어 - 서울' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/jazz-in-the-city.svg' WHERE PERFORMANCE_NAME = '재즈 인 더 시티' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/rock-festival-returns.svg' WHERE PERFORMANCE_NAME = '락 페스티벌 리턴즈' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/classic-gala.svg' WHERE PERFORMANCE_NAME = '클래식 갈라 콘서트' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/new-year-countdown.svg' WHERE PERFORMANCE_NAME = '새해 카운트다운 콘서트' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/autumn-picnic.svg' WHERE PERFORMANCE_NAME = '가을 소풍 콘서트' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/musical-starlight-garden.svg' WHERE PERFORMANCE_NAME = '뮤지컬 별빛 정원' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/musical-time-station.svg' WHERE PERFORMANCE_NAME = '뮤지컬 시간의 정거장' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/musical-cat-detective.svg' WHERE PERFORMANCE_NAME = '뮤지컬 고양이 탐정' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
UPDATE PERFORMANCE SET POSTER_URL = '/posters/busking-day.svg' WHERE PERFORMANCE_NAME = '소극장 버스킹 데이' AND (POSTER_URL IS NULL OR POSTER_URL LIKE '/posters/%');
COMMIT;

-- 확인: 16행이 나와야 함
SELECT PERFORMANCE_ID, PERFORMANCE_NAME, POSTER_URL FROM PERFORMANCE WHERE POSTER_URL LIKE '/posters/%' ORDER BY PERFORMANCE_ID;
