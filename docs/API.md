# API 명세

구현된 API의 요청·응답 계약입니다. 노션 MVC 표가 설계라면 이 문서는 **구현 결과**이고, 둘이 다르면 여기가 기준입니다.

## 규칙

- API를 추가·변경하면 **같은 PR에서** 이 문서도 고칩니다 (PR 템플릿 체크박스)
- [목록](#목록)에 한 줄 + Controller 섹션에 [작성 틀](#작성-틀)대로 상세
- URI: `/api/` + 복수 명사, 상태 변경은 `POST /api/자원/{id}/동작`, **memberId는 받지 않고 세션에서**
- 오류는 `ErrorCode` 이름 그대로. 새 코드가 필요하면 다은님께 먼저 요청

## 공통

**로그인 표시** — `-` 불필요 / `로그인` 안 했으면 `401 AUTH_REQUIRED` / `관리자` 아니면 `403 FORBIDDEN`

**오류 응답** — 실패하면 항상 이 모양. 화면 분기는 `code`로 (`message`는 바뀔 수 있음)

```json
{ "code": "LOGIN_FAILED", "message": "아이디 또는 비밀번호가 올바르지 않습니다." }
```

깨진 JSON(`400 BAD_REQUEST`), 서버 오류(`500 INTERNAL_ERROR`)처럼 모든 API에 공통인 오류는 상세에 적지 않습니다. 전체 목록: `common/error/ErrorCode.java`

업로드 용량 초과(`413 FILE_TOO_LARGE`)는 파일을 받는 API에 해당합니다. 파일당 10MB / 요청 전체 20MB가 서버 한도이고, API별 세부 한도는 상세에 적습니다.

## 목록

| ID | Method | URI | 설명 | 로그인 | 담당 |
|---|---|---|---|---|---|
| M2 | POST | `/api/auth/login` | 로그인 | - | 현지 |
| M2 | POST | `/api/auth/logout` | 로그아웃 | - | 현지 |
| M2 | GET | `/api/members/me` | 내 로그인 정보 | 로그인 | 현지 |
| M3 | GET | `/api/members/me/profile` | 내 정보 (마이페이지 내 정보 탭) | 로그인 | 현지 |
| M3 | PUT | `/api/members/me/profile` | 내 정보 수정 (이름·이메일·비밀번호) | 로그인 | 현지 |
| M1 | POST | `/api/members` | 회원가입 | - | 현지 |
| M1 | GET | `/api/members/check-id` | 아이디 중복확인 | - | 현지 |
| M7 | GET | `/api/bookings` | 내 예매 내역 (결제 완료 건, 좌석 포함) | 로그인 | 현지 |
| M22 | POST | `/api/bookings/hold` | 좌석 선점 및 예매 생성 | 로그인 | 재원 |
| M23 | POST | `/api/payments` | 결제 확정 (예매·좌석·결제 한 트랜잭션) | 로그인 | 현지 |
| M12 | POST | `/api/wishlist` | 위시리스트 등록 | 로그인 | 다은 |
| M30 | GET | `/api/admin/performances` | 심사 대기 공연 목록 | 관리자 | 다은 |
| M30 | GET | `/api/admin/performances/{performanceId}` | 심사 상세 (공연 정보 + 대관 증빙) | 관리자 | 다은 |
| M30 | GET | `/api/admin/performances/{performanceId}/proof` | 대관 증빙 파일 열기 | 관리자 | 다은 |
| M30 | POST | `/api/admin/performances/{performanceId}/approve` | 공연 승인 | 관리자 | 다은 |
| M30 | POST | `/api/admin/performances/{performanceId}/reject` | 공연 반려 | 관리자 | 다은 |
| M13 | GET | `/api/wishlist` | 위시리스트 조회 | 로그인 | 다은 |
| M12 | GET | `/api/wishlist/sectors` | 위시 등록용 구역 선택지 | 로그인 | 다은 |
| M13 | DELETE | `/api/wishlist/{id}` | 위시리스트 삭제 | 로그인 | 다은 |
| M13 | PUT | `/api/wishlist/{id}/priority` | 우선순위 변경 | 로그인 | 다은 |
| M13 | PUT | `/api/wishlist/order` | 우선순위 일괄 변경 | 로그인 | 다은 |
| M4 | GET | `/api/performances` | 공연 목록 (장르, 페이지) | - | 현지 |
| M5 | GET | `/api/performances/search` | 공연 검색 (공연명·출연진, 장르, 페이지) | - | 현지 |
| M8 | GET | `/api/performances/mine` | 내가 등록한 공연 (심사 상태, 좌석 수·잔여석) | 로그인 | 현지 |
| M6 | GET | `/api/performances/{performanceId}` | 공연 상세 (등급별 가격 포함) | - | 현지 |
| M24 | GET | `/api/performances/{performanceId}/seats` | 좌석 배치도 (구역별 잔여석 + 좌석 전체) | 로그인 | 현지 |
| M9 | POST | `/api/performances` | 공연 등록 (좌석 배치 M20 포함, 심사중으로 생성) | 로그인 | 재원 |
| M10 | PUT | `/api/performances/{performanceId}` | 공연 수정 | 로그인 | 재원 |
| M21 | PUT | `/api/performances/{performanceId}/seats` | 공연 좌석 구조 수정 | 로그인 | 재원 |
| M19 | GET | `/api/venues/templates` | 공연장 템플릿 목록 (배치도 단위) | 로그인 | 재원 |
| M19 | GET | `/api/venues/templates/{id}` | 템플릿 구조 (섹터·좌석) | 로그인 | 재원 |
| M14 | POST | `/api/performances/{performanceId}/queue` | 대기열 진입 | 로그인 | 다은 |
| M14 | GET | `/api/performances/{performanceId}/queue/status` | 대기 순번 확인 | 로그인 | 다은 |
| M15 | GET | `/api/performances/{performanceId}/queue/auth-code` | 인증번호 발급 | 로그인 | 다은 |
| M15 | POST | `/api/performances/{performanceId}/queue/verify` | 인증번호 확인 | 로그인 | 다은 |
| M27 | GET | `/api/performances/{performanceId}/canceled-ticket-schedules` | 내 공연 취소표 일정 조회 | 로그인 | 지우 |
| M32-1 | GET | `/api/notifications` | 인앱 알림 목록 조회 | 로그인 | 지우 |
| M29 | POST | `/api/performances/{performanceId}/presale/verify` | 선예매 코드 인증 | 로그인 | 지우 |
| M29 | GET | `/api/performances/{performanceId}/presale/status` | 선예매 기간 및 인증 상태 조회 | - | 지우 |
| M21 | GET | `/api/performances/{performanceId}/seats/edit` | 수정용 기존 좌석 배치 조회 | 로그인 · 등록자 본인 | 지우 |
| M34 | PUT | `/api/wishlist/{id}` | 위시리스트 수정 (구역 변경) | 로그인 | 다은 |
| M16 | GET | `/api/bookings/{bookingId}` | 예매 상세 (좌석 포함) | 로그인 | 다은 |
| M17 | POST | `/api/bookings/{bookingId}/cancel` | 예매 취소 (환불 계좌 저장, 좌석 취소 대기) | 로그인 | 다은 |
| M11 | DELETE | `/api/performances/{performanceId}` | 공연 삭제 | 로그인 | 다은 |

---

## AuthController

### `POST /api/auth/login` 로그인

- 요청: `{ "loginId": string, "password": string }` 둘 다 필수
- 성공: `200` [LoginMember](#loginmember) + 세션 쿠키 발급
- 오류: `400 BAD_REQUEST` 빈 값 · `401 LOGIN_FAILED` 없는 아이디 또는 틀린 비밀번호 (구분하지 않음)

### `POST /api/auth/logout` 로그아웃

- 요청: 없음
- 성공: `204` (이미 로그아웃이어도 204)

## MemberController

### `GET /api/members/me` 내 로그인 정보

새로고침 후 로그인 상태 복원용. DB 조회 없이 세션 값을 돌려줍니다.

- 성공: `200` [LoginMember](#loginmember)
- 오류: `401 AUTH_REQUIRED` 로그인 안 함·세션 만료(30분)

### `GET /api/members/me/profile` 내 정보

마이페이지 내 정보 탭용. `/me`와 달리 DB에서 읽어 이메일·가입일까지 줍니다. 비밀번호 해시는 주지 않습니다.

- 성공: `200` `{ "loginId": string, "memberName": string, "email": string, "createdAt": number }` (`createdAt`은 epoch 밀리초)
- 오류: `401 AUTH_REQUIRED` · `404 NOT_FOUND` 세션은 있는데 회원 행이 없음

### `PUT /api/members/me/profile` 내 정보 수정

현재 비밀번호가 맞아야 바뀝니다. 아이디는 바꿀 수 없습니다. 이름·이메일만 바꿀 때도 현재 비밀번호가 필요합니다.

- 요청: `{ "memberName": string, "email": string, "currentPassword": string, "newPassword": string | null }`
  - `memberName` 공백만 불가 · `email` 형식 검사(가입과 같음) · `currentPassword` 필수 · `newPassword` null이면 그대로, 값이 있으면 8자 이상
- 성공: `200` 수정된 내 정보 (`GET /api/members/me/profile`과 같은 모양)
- 오류: `400 BAD_REQUEST` 빈 값·형식 오류 · `400 WRONG_PASSWORD` 현재 비밀번호 틀림 · `401 AUTH_REQUIRED` · `409 DUPLICATE_EMAIL` 남이 쓰는 이메일 (동시 수정으로 DB에서 막혀도 같은 응답)
- 세션의 이름(`/api/members/me`의 `memberName`)은 갱신하지 않습니다. 다시 로그인하면 바뀐 이름이 나옵니다

### `POST /api/members` 회원가입

일반회원(USER)으로 가입합니다. 자동 로그인은 하지 않습니다.

- 요청: `{ "loginId": string, "password": string, "memberName": string, "email": string }` 모두 필수
  - `loginId` 영문·숫자 4~20자 · `password` 8자 이상 · `memberName` 공백만 불가 · `email` 형식만 검사
- 성공: `201` `{ "memberId": number }`
- 오류: `400 BAD_REQUEST` 빈 값·형식 오류 · `409 DUPLICATE_LOGIN_ID` 아이디 중복 · `409 DUPLICATE_EMAIL` 이메일 중복 (동시 가입으로 DB에서 막혀도 같은 응답)

### `GET /api/members/check-id` 아이디 중복확인

가입 전 안내용입니다. `true`여도 가입 순간에 다른 사람이 먼저 가져가면 가입이 `409 DUPLICATE_LOGIN_ID`로 실패할 수 있습니다.

- 경로·쿼리: `loginId` string 필수 (영문·숫자 4~20자)
- 성공: `200` `{ "available": boolean }` 가입 가능하면 `true`
- 오류: `400 BAD_REQUEST` `loginId` 없음·형식 오류

## BookingController

### `GET /api/bookings` 내 예매 내역
결제 완료(`C`)된 예매만 최근 예매 순으로, 좌석과 함께 돌려줍니다. 선점 후 결제하지 않고 만료된 예매(`X`)와 결제 대기(`W`)는 빠집니다.
- 요청: 없음 (회원은 세션에서)
- 성공: `200` [BookingResponse](#bookingresponse) 배열 (0건이면 빈 배열)
- 오류: `401 AUTH_REQUIRED` 로그인하지 않음

### `GET /api/bookings/{bookingId}` 예매 상세

결제 완료(`C`) 예매와, 결제 후 취소한(환불 계좌가 남은 `X`) 예매만 볼 수 있습니다. 남의 예매·없는 예매·선점만 하다 만료된 예매는 구분하지 않고 모두 `404`입니다.

- 경로·쿼리: `bookingId` number 필수
- 성공: `200` [BookingResponse](#bookingresponse)
- 오류: `401 AUTH_REQUIRED` 로그인하지 않음 · `404 NOT_FOUND` 없는 예매, 남의 예매, 볼 수 없는 상태의 예매 · `400 BAD_REQUEST` bookingId가 숫자가 아닐 때

### `POST /api/bookings/{bookingId}/cancel` 예매 취소

결제 완료(`C`) 예매를 취소합니다. 예매 `C→X`(환불 계좌 저장)와 좌석 `B→C`(취소 대기)를 한 트랜잭션으로 처리하고, 하나라도 실패하면 모두 되돌립니다. 좌석은 바로 풀리지 않고 취소표 재오픈 시각(M27 일정)이 지나면 스케줄러가 예매 가능(`A`)으로 되돌립니다(M18). 복원은 공연 단위로 취소 대기(`C`) 좌석을 모두 `A`로 바꾸므로, 일정 오픈 시각 이후에 취소된 좌석도 이번 오픈에 함께 풀립니다. 결제(`PAYMENT`) 상태는 바꾸지 않습니다. 취소하면 이 공연의 내 확정 매수에서 빠집니다.

- 경로·쿼리: `bookingId` number 필수
- 요청: `{ "refundAccount": string }` 필수 · 앞뒤 공백 제거 후 1~50자
- 성공: `200` 취소된 [BookingResponse](#bookingresponse) (`bookingStatus: "X"`, `refundAccount` 채워짐)
- 오류: `401 AUTH_REQUIRED` 로그인하지 않음 · `400 BAD_REQUEST` 환불 계좌 없음·50자 초과 · `404 NOT_FOUND` 없는 예매 또는 남의 예매 · `400 CANCEL_DEADLINE_PASSED` 공연의 취소 기한(`cancelDeadlineAt`)이 지남 · `409 BOOKING_NOT_CANCELABLE` 이미 취소됨, 결제 전(`W`) 예매, 또는 동시에 취소 요청이 겹침

### `POST /api/bookings/hold` 좌석 선점 및 예매 생성

로그인한 회원이 선택한 공연의 좌석을 선점하고 예매 정보를 생성합니다. 선점된 좌석은 약 10분 동안 유지되며, 만료되면 자동으로 예매가 취소되고 좌석이 복원됩니다.

- 요청: `{ "performanceId": number, "seatIds": number[] }`
  - `performanceId`: 공연 ID (필수)
  - `seatIds`: 선점할 좌석 ID 목록 (필수, 중복 불가)
- 성공: `200` [BookingHoldResponse](#bookingholdresponse)
- 오류:
  - `401 AUTH_REQUIRED` 로그인하지 않음
  - `400 BAD_REQUEST` 공연 ID 누락 · 좌석 목록 누락 또는 비어 있음 · 중복 좌석 요청
  - `404 NOT_FOUND` 존재하지 않는 공연 · 해당 공연에 속하지 않는 좌석
  - `409 SEAT_ALREADY_HELD` 다른 회원이 이미 선점한 좌석
  - `400 MAX_TICKETS_EXCEEDED` 최대 예매 가능 매수 초과

## PaymentController

### `POST /api/payments` 결제 확정
선점(W)한 예매를 모의 결제로 확정합니다. 예매 `W→C`, 좌석 `H→B`, 결제 기록 `C`를 한 트랜잭션으로 처리하고, 하나라도 실패하면 모두 되돌립니다. 결제 금액은 서버가 선점 때 저장한 좌석 가격의 합으로 계산합니다(요청에 금액 없음). 결제 실패(거절) 처리는 없습니다. 결제가 끝나면 그 공연의 대기열 입장 자리와 예매 입장 권한을 거두므로, 더 예매하려면 다시 줄을 서야 합니다.
- 요청: `{ "bookingId": number, "paymentMethod": "CARD" | "BANK_TRANSFER" }`
- 성공: `200` [PaymentResponse](#paymentresponse)
- 오류: `401 AUTH_REQUIRED` 로그인하지 않음 · `400 BAD_REQUEST` bookingId 누락·결제 수단이 목록에 없음 · `409 HOLD_EXPIRED` 선점 시간 만료, 이미 결제됨, 내 예매가 아님, 없는 예매 (구분하지 않음)

## WishlistController

### `POST /api/wishlist` 위시리스트 등록
같은 공연·구역 조합은 한 번만 등록할 수 있습니다.
- 요청: `{ "performanceId": number, "sectorId": number | null, "priority": number | null }` performanceId 필수 · sectorId, priority 선택 · priority는 1 이상
- 성공: `201` [WishlistItem](#wishlistitem)
- 오류: `400 BAD_REQUEST` 공연 없음·우선순위 1 미만 · `404 NOT_FOUND` 없는 공연·구역, 또는 해당 공연의 구역이 아님 · `409 CONFLICT` 이미 등록된 공연·구역(동시 요청 포함)

### `GET /api/wishlist` 위시리스트 조회
우선순위 오름차순(우선순위 없는 항목은 뒤), 같으면 최근 등록순입니다.
- 요청: 없음
- 성공: `200` [WishlistItem](#wishlistitem) 배열 (0건이면 빈 배열)

### `GET /api/wishlist/sectors` 위시 등록용 구역 선택지
공연 상세의 위시 등록 폼 드롭다운용. 좌석 조회(`/api/performances/{id}/seats`)는 대기열 입장 권한이 필요해서 따로 둡니다.
- 쿼리: `performanceId` number 필수
- 성공: `200` `{ sectorId: number, sectorName: string, gradeName: string }` 배열. 승인된 공연의 구역만 오고, 없는 공연·미승인 공연은 빈 배열
- 오류: `400 BAD_REQUEST` performanceId 없음·숫자 아님

### `DELETE /api/wishlist/{id}` 위시리스트 삭제
- 경로·쿼리: `id` number 필수 (위시리스트 ID)
- 성공: `204`
- 오류: `404 NOT_FOUND` 없는 항목 또는 본인 항목 아님

### `PUT /api/wishlist/{id}/priority` 우선순위 변경
- 경로·쿼리: `id` number 필수 (위시리스트 ID)
- 요청: `{ "priority": number }` 필수 · 1 이상
- 성공: `200` 변경 후 [WishlistItem](#wishlistitem) 배열
- 오류: `400 BAD_REQUEST` 우선순위 없음·1 미만 · `404 NOT_FOUND` 없는 항목 또는 본인 항목 아님

### `PUT /api/wishlist/order` 우선순위 일괄 변경
화면에 보이는 순서대로 내 위시리스트 ID 전체를 보내면 1, 2, 3... 으로 다시 매깁니다. 한 트랜잭션으로 처리됩니다.
- 요청: `{ "wishlistIds": number[] }` 필수 · 내 위시리스트 ID 전체, 중복 불가
- 성공: `200` 변경 후 [WishlistItem](#wishlistitem) 배열
- 오류: `400 BAD_REQUEST` 빈 목록·중복 ID · `404 NOT_FOUND` 항목 없음 · `409 CONFLICT` 보낸 ID 목록이 현재 내 위시리스트와 다름(새로고침 필요)

### `PUT /api/wishlist/{id}` 위시리스트 수정
위시의 구역을 바꿉니다. 공연은 바꿀 수 없고(다른 공연이면 삭제 후 새로 등록), 우선순위는 바꾸지 않습니다(우선순위 변경 API 사용). 같은 구역으로 보내면 아무것도 바꾸지 않고 현재 목록을 돌려줍니다.
- 경로·쿼리: `id` number 필수 (위시리스트 ID)
- 요청: `{ "sectorId": number | null }` · `null`이거나 생략하면 공연 전체로 바꿈 (`filterConditions`는 아직 없음)
- 성공: `200` 변경 후 [WishlistItem](#wishlistitem) 배열
- 오류: `404 NOT_FOUND` 없는 항목·본인 항목 아님(구분하지 않음), 또는 이 공연의 구역이 아님 · `409 CONFLICT` 같은 공연·구역 위시가 이미 있음(동시 요청 포함)

## PerformanceController

### `GET /api/performances` 공연 목록
승인됐고 공연 일시가 지나지 않은 공연만, 공연 일시가 빠른 순으로 한 페이지에 10개씩 줍니다.
- 경로·쿼리: `genre` string 선택(없거나 비면 전체, 예: `CONCERT`) · `page` number 선택(기본 1)
- 성공: `200` `{ performanceList: Performance[], totalCount: number }`. totalCount는 이 장르 전체 개수(페이지 수 = ceil(totalCount / 10)). 마지막 페이지를 넘기면 빈 배열
- 오류: `400 BAD_REQUEST` page가 숫자가 아니거나 1보다 작을 때

### `GET /api/performances/search` 공연 검색
공연명 또는 출연진에 검색어가 들어간 공연을 찾습니다(부분 일치). 범위·정렬·페이지 크기는 [공연 목록](#get-apiperformances-공연-목록)과 같습니다(승인됐고 공연 전, 공연 일시 순, 10개씩). MyBatis로 조회합니다.
- 경로·쿼리: `keyword` string 선택(앞뒤 공백 제거, 없거나 비면 전체) · `genre` string 선택(없거나 비면 전체) · `page` number 선택(기본 1)
- 성공: `200` `{ performanceList: Performance[], totalCount: number }`. totalCount는 이 검색 조건의 전체 개수. 결과가 없으면 빈 배열과 0
- 오류: `400 BAD_REQUEST` page가 숫자가 아니거나 1보다 작을 때

### `GET /api/performances/mine` 내가 등록한 공연
마이페이지 내 공연 탭(M8). 로그인한 회원이 등록한 공연을 심사 상태(`P`·`A`·`R`)와 상관없이 전부, 최근 등록 순으로 줍니다. 회원 번호는 세션에서 꺼냅니다.
- 요청: 없음
- 성공: `200` [MyPerformanceSummary](#myperformancesummary)`[]`. 등록한 공연이 없으면 `[]`
- 오류: `401 AUTH_REQUIRED` 로그인하지 않음

### `GET /api/performances/{performanceId}` 공연 상세
로그인 없이 부를 수 있습니다. 승인된 공연은 누구나, 심사 중(`P`)·반려(`R`) 공연은 **등록자 본인으로 로그인했을 때만** 보입니다. 지난 공연도 보입니다(예매 가능 여부는 화면이 `showAt`·`bookingOpenAt`으로 판단).
- 경로·쿼리: `performanceId` number 필수
- 성공: `200` `{ performance: Performance, gradeList: SeatGrade[] }`. [Performance](#performance), [SeatGrade](#seatgrade). gradeList는 비싼 등급부터
  - 등록자 본인이 조회하면 `rental`에 기존 대관 시작·종료 시각(`rentalStartAt`, `rentalEndAt`)을 epoch 밀리초로 반환합니다. 조회할 수 있는 대관 기간이 없으면 `rental`은 `null`이거나 생략됩니다.
- 오류: `404 NOT_FOUND` 없는 공연, 또는 미승인 공연을 등록자가 아닌 사람(비로그인 포함)이 볼 때 · `400 BAD_REQUEST` performanceId가 숫자가 아닐 때

### `POST /api/performances` 공연 등록

공연 등록(M9)과 좌석 배치(M20)를 **한 번의 요청, 한 트랜잭션**으로 저장합니다. 공연은 심사중(`P`) 상태로 생성되고, 중간에 실패하면 DB는 롤백되고 이미 저장된 파일도 삭제됩니다. 좌석 상태는 항상 `AVAILABLE`로 서버가 고정합니다.

- 요청: `multipart/form-data` (최대 파트 3개)
  - `data` 필수 · 공연 정보 JSON, **파트 Content-Type을 `application/json`으로 지정** · [PerformanceRegisterRequest](#performanceregisterrequest)
  	- `presale` 선택 · 선예매를 설정할 때만 보냅니다.
      - `codeValue`: 선예매 인증에 사용할 코드
      - `seatLimit` 선택 · 선예매 기간의 1인 최대 예매 매수. 1 이상 `maxTicketsPerMember` 이하의 정수이며, 생략하면 `maxTicketsPerMember`를 사용합니다.
      - `startAt`, `endAt`: 선예매 시작·종료 시각(epoch 밀리초)
      - 선예매 시작은 종료보다 앞서야 하며, 종료는 일반예매 오픈 시각과 같거나 그보다 앞서야 합니다.
  - `proof` 필수 · 대관 증빙 · pdf/jpg/jpeg/png · 10MB 이하
  - `poster` 선택 · 포스터 · jpg/jpeg/png/webp · 5MB 이하
  - 1인 최대 예매 매수(`maxTicketsPerMember`)는 같은 공연의 선예매와 일반예매를 합산하여 적용합니다.
- 성공: `201` `{ "performanceId": number }`
- 오류: `401 AUTH_REQUIRED` 로그인 안 함 · `400 BAD_REQUEST` 필수 파트(`data`, `proof`) 누락, 입력값 검증 실패(message에 사유), 허용되지 않는 파일 형식 · `413 FILE_TOO_LARGE` 증빙 10MB / 포스터 5MB 초과, 요청 전체 20MB 초과 · `415 UNSUPPORTED_MEDIA_TYPE` multipart가 아닌 요청 또는 `data` 파트가 JSON이 아님

### `PUT /api/performances/{performanceId}` 공연 수정

등록자 본인이 자신의 공연 정보를 수정합니다(M10). 요청 형식은 [공연 등록](#post-apiperformances-공연-등록)과 같고 한 트랜잭션으로 저장합니다. `proof`·`poster`는 **바꿀 때만** 보내며, 교체되면 커밋 뒤 옛 파일이 삭제됩니다.

- 수정할 수 있는 것: 공연 정보, 일시, 기존 등급의 이름·가격, 대관 기간, 포스터·증빙 파일
- 수정할 수 없는 것: 등급 추가·삭제, 공연에 연결된 공연장 템플릿(`venueTemplateId`), 좌석 구조(`layout`은 무시, 좌석은 [M21](#put-apiperformancesperformanceidseats-공연-좌석-구조-수정))
- 등급은 `gradeKey` 대신 **`gradeId`로 기존 등급을 빠짐없이 한 번씩** 보냅니다. 예매 내역이 있으면 등급명은 바꿀 수 없고 가격만 바꿀 수 있습니다(기존 예매 금액은 유지).
- 일시(`showAt`·`bookingOpenAt`·`cancelDeadlineAt`)는 예매 오픈 전이고 예매 내역이 없을 때만 바꿀 수 있습니다.
- 심사 상태: 반려(`R`)면 수정 후 `P`로 바뀌고 반려 사유가 지워집니다. 승인(`A`)은 일시를 바꿀 때만 `P`로 바뀝니다. 그 외에는 유지됩니다.
- 요청: `multipart/form-data`
  - `data` 필수 · [PerformanceRegisterRequest](#performanceregisterrequest) (수정 때는 `grades[].gradeId` 사용)
  - `proof` 선택 · 대관 증빙 · pdf/jpg/jpeg/png · 10MB 이하
  - `poster` 선택 · 포스터 · jpg/jpeg/png/webp · 5MB 이하
- 성공: `204` 본문 없음
- 오류: `401 AUTH_REQUIRED` 로그인 안 함 · `400 BAD_REQUEST` 입력값 검증 실패(message에 사유), 등급 추가·삭제·잘못된 `gradeId`, `venueTemplateId` 변경 시도, 허용되지 않는 파일 형식 · `404 NOT_FOUND` 없는 공연 또는 등록자가 아님(message "수정 권한이 없습니다.") · `409 CONFLICT` 이미 지난 공연, 예매 오픈 후·예매 내역이 있어 일시 변경 불가, 예매 내역이 있어 등급명 변경 불가, 수정 중 심사 상태가 바뀜 · `413 FILE_TOO_LARGE` 파일 용량 초과 · `415 UNSUPPORTED_MEDIA_TYPE` multipart가 아닌 요청

### `DELETE /api/performances/{performanceId}` 공연 삭제

등록자 본인만, 예매 내역이 하나도 없을 때만 삭제합니다. 위시리스트·알림·취소표 일정·대기열·선예매 코드와 좌석·구역·공연 전용 배치도를 한 트랜잭션으로 함께 지우고, 커밋 뒤에 포스터·대관 증빙 파일을 정리합니다. 공연장 템플릿은 지우지 않습니다.

- 경로·쿼리: `performanceId` number 필수
- 요청: 없음
- 성공: `204`
- 오류: `401 AUTH_REQUIRED` · `404 NOT_FOUND` 없는 공연, 내 공연이 아님("삭제 권한이 없습니다.") · `409 CONFLICT` 예매 내역이 있음("삭제할 수 없습니다. 예매 내역이 있습니다.", 취소·만료된 예매도 포함)

## VenueController

### `GET /api/venues/templates` 공연장 템플릿 목록
공연 등록·수정 화면에서 고를 수 있는 템플릿 배치도 목록입니다. 한 공연장에 템플릿 배치도가 여러 개면 여러 줄로 나오고, 템플릿이 없는 공연장은 나오지 않습니다. 공연장 이름순입니다.
- 요청: 없음
- 성공: `200` [VenueTemplateSummary](#venuetemplatesummary) 배열 (0건이면 빈 배열)
- 오류: `401 AUTH_REQUIRED` 로그인 안 함

### `GET /api/venues/templates/{id}` 템플릿 구조
선택한 템플릿 배치도의 섹터·좌석을 줍니다. 화면에서 복사해 편집하고, 저장은 `POST /api/performances`(M9)에서 합니다. 등급(`gradeKey`)과 좌석 상태는 내려주지 않습니다. 등급은 화면에서 새로 정해 M9로 보냅니다.
- 경로·쿼리: `id` number 필수 (목록의 `seatLayoutId`)
- 성공: `200` [VenueTemplate](#venuetemplate)
- 오류: `401 AUTH_REQUIRED` 로그인 안 함 · `404 NOT_FOUND` 없는 id 또는 템플릿이 아닌 배치도
- M9 요청 매핑: `venueTemplateId` ← `venueId`, `layout.sourceLayoutId` ← `seatLayoutId`

## SeatController

### `GET /api/performances/{performanceId}/seats` 좌석 배치도
공연장 전체를 한 번에 그릴 수 있게 구역별 잔여석과 **좌석 전체**를 줍니다. 좌석의 `rowNum`·`columnNum`은 배치도 전체에서 겹치지 않는 위치(편집기 규칙)라 화면의 (행, 열)로 그대로 씁니다. 대기열에서 인증번호를 통과한 세션(예매 입장 권한, 15분)만 볼 수 있습니다.
- 경로·쿼리: `performanceId` number 필수
- 성공: `200` `{ sectorList: SectorAvailability[], seatList: Seat[], myBookedCount: number }`. [SectorAvailability](#sectoravailability), [Seat](#seat). sectorList는 구역 번호 순, seatList는 구역·행·열 순. myBookedCount는 로그인한 회원이 이 공연에서 이미 확정(`C`)한 좌석 수(선점 API 매수 검사와 같은 기준)
- 오류: `401 AUTH_REQUIRED` 로그인 안 함 · `403 ENTRY_REQUIRED` 이 공연의 입장 권한이 없거나 만료됨(화면은 대기열로 이동) · `404 NOT_FOUND` 없는 공연이거나 좌석 배치도가 없는 공연 · `400 BAD_REQUEST` performanceId가 숫자가 아닐 때

### `GET /api/performances/{performanceId}/seats/edit` 수정용 좌석 배치 조회

공연 등록자 본인이 일반예매 오픈 전에 기존 구역과 좌석을 조회합니다. 마이페이지의 공연 수정 화면에서 사용하며, 예매 대기열 입장 권한은 필요하지 않습니다.

- 경로: `performanceId` number 필수
- 요청: 없음
- 성공: `200` `{ sectorList: SectorAvailability[], seatList: Seat[], myBookedCount: number }`
- 오류: `401 AUTH_REQUIRED` 로그인 안 함 · `404 NOT_FOUND` 없는 공연, 등록자가 아님 또는 좌석 배치도가 없음 · `409 CONFLICT` 일반예매 오픈 이후

### `PUT /api/performances/{performanceId}/seats` 공연 좌석 구조 수정

등록자 본인이 예매 오픈 전까지 자신의 공연 좌석 구조를 바꿉니다(M21). 이 공연의 구역·좌석을 모두 지우고 요청 내용으로 다시 만들며, 한 트랜잭션으로 처리합니다. 배치도 행, 원본 템플릿, 다른 공연은 바뀌지 않습니다. 새 좌석은 모두 예매가능(`A`)입니다. 직접 그린 공연장(`venueTemplateId`가 null)이면 공연장 정원(`VENUE_CAPACITY`)을 새 좌석 수로 갱신하고, 템플릿 공연장의 정원은 바꾸지 않습니다.

- 경로·쿼리: `performanceId` number 필수
- 요청: [SeatLayoutUpdateRequest](#seatlayoutupdaterequest)
- 성공: `204` 본문 없음
- 오류: `401 AUTH_REQUIRED` 로그인 안 함 · `400 BAD_REQUEST` 구역·좌석 검증 실패(message에 사유), 이 공연의 등급이 아닌 `gradeId`, `(rowNum, columnNum)` 중복 · `404 NOT_FOUND` 없는 공연, 등록자가 아님(message "수정 권한이 없습니다."), 좌석 배치도가 없는 공연 · `409 CONFLICT` 예매 오픈 후, 예매·선점 내역이 있음

## QueueController

### `POST /api/performances/{performanceId}/queue` 대기열 진입
이미 대기·입장 중이면 기존 상태를 그대로 돌려줍니다. 입장 후 보안문자 확인 전에는 2분, 확인 후에는 15분이 지나면 만료되어 다시 줄을 서야 합니다. 예매 오픈 전이라도 선예매 기간 중 유효한 인증(`presale/verify`)을 마친 회원은 진입할 수 있습니다.
- 경로: `performanceId` number 필수
- 요청: 없음
- 성공: `200` [QueueStatus](#응답-객체)
- 오류: `400 BOOKING_NOT_OPEN` 예매 오픈 전이고 유효한 선예매 인증도 없음 · `404 NOT_FOUND` 없는 공연 또는 승인되지 않은 공연

### `GET /api/performances/{performanceId}/queue/status` 대기 순번 확인
대기열에 없거나 시간이 지났으면 EXPIRED를 돌려줍니다.
- 경로: `performanceId` number 필수
- 성공: `200` [QueueStatus](#응답-객체)

### `GET /api/performances/{performanceId}/queue/auth-code` 인증번호 발급
호출할 때마다 새 코드로 바뀝니다.
- 경로: `performanceId` number 필수
- 성공: `200` `{ "authCodeImage": string }` (PNG data URI)
- 오류: `409 CONFLICT` 아직 입장 차례 아님 · `403 ENTRY_REQUIRED` 대기열에 없거나 입장 시간 만료

### `POST /api/performances/{performanceId}/queue/verify` 인증번호 확인
성공하면 세션에 예매 입장 권한을 15분간 저장합니다. 한 번 확인하면 코드는 폐기됩니다.
- 경로: `performanceId` number 필수
- 요청: `{ "authCode": string }`
- 성공: `200` `{ "verified": boolean }` (불일치는 오류가 아니라 false)
- 오류: `400 BAD_REQUEST` 빈 값 · `409 CONFLICT` 입장 차례 아님 · `403 ENTRY_REQUIRED` 입장 시간 만료

## CanceledTicketScheduleController

### `GET /api/performances/{performanceId}/canceled-ticket-schedules` 취소표 일정 조회

- 인증: 로그인 필요
- 경로 변수: `performanceId` (공연 ID)
- 조회 범위: 로그인한 회원이 등록한 공연의 일정만 반환합니다. 지난 일정도 포함하며, 조회 결과가 없으면 빈 배열을 반환합니다.
- 응답 `200 OK`: `scheduleId`는 취소표 일정 ID, `openAt`은 재오픈 일시(유닉스 밀리초)입니다.

```json
[
  {
    "scheduleId": 18,
    "openAt": 1796177760000
  }
]
```
## NotificationController

### `GET /api/notifications` 인앱 알림 목록 조회
로그인한 회원의 발송 완료 알림(`SEND_STATUS = 'Y'`)을 등록일 최신순으로 조회합니다.
- 요청: 없음
- 성공: `200` [NotificationResponse](#notificationresponse) 배열 (알림이 없으면 `[]`)
	- `notificationType`: `BOOKING_OPEN`(일반예매 오픈), `PRESALE_OPEN`(선예매 오픈), `CANCEL`(취소표 재오픈)
- 오류: `401 AUTH_REQUIRED` 로그인 안 함·세션 만료

---

## PresaleCodeController

### `POST /api/performances/{performanceId}/presale/verify` 선예매 코드 인증

해당 공연의 선예매 코드를 검증하고 로그인 회원의 인증 기록을 저장합니다. 유효한 인증 기록이 이미 있으면 기존 기록을 사용합니다.

- 경로·쿼리: `performanceId` number 필수 (공연 ID)
- 요청: `{ "codeValue": string }` 필수
- 성공: `204` 응답 본문 없음
- 오류: `400 BAD_REQUEST` 코드가 비어 있거나 유효하지 않거나 만료됨 · `401 AUTH_REQUIRED` 로그인 안 함

### `GET /api/performances/{performanceId}/presale/status` 선예매 기간 및 인증 상태 조회

공연 상세 화면에서 선예매 기간과 로그인 회원의 유효한 인증 여부를 조회합니다. 비로그인 사용자도 조회할 수 있으며, 이 경우 `verified`는 `false`입니다.

- 경로·쿼리: `performanceId` number 필수 (공연 ID)
- 요청: 없음
- 성공: `200` `{ periods: { startAt: number, endAt: number }[], verified: boolean }`
  - `periods`의 `startAt`과 `endAt`은 밀리초 타임스탬프입니다. 선예매 기간이 없으면 빈 배열을 반환합니다.
  - `verified`는 해당 공연에 유효한 인증 기록이 있을 때 `true`입니다. 인증 기록이 없거나 만료되었으면 `false`입니다.

## AdminPerformanceController

클래스 전체가 관리자 전용입니다. 비로그인은 `401 AUTH_REQUIRED`, 일반 회원은 `403 FORBIDDEN`.

### `GET /api/admin/performances` 심사 대기 공연 목록

심사 중(`P`) 공연만, 먼저 신청한 순으로 줍니다.

- 요청: 없음
- 성공: `200` [Performance](#performance) 배열 (0건이면 빈 배열)

### `GET /api/admin/performances/{performanceId}` 심사 상세

- 경로·쿼리: `performanceId` number 필수
- 성공: `200 { "performance": Performance, "rentalProof": { proofId, performanceId, filePath, originalFileName, rentalStartAt, rentalEndAt, submittedAt } | null }` · 날짜는 유닉스 밀리초. `filePath`는 서버 저장 경로이므로 화면에서 쓰지 않고 아래 `/proof`로 엽니다
- 오류: `404 NOT_FOUND` 없는 공연

### `GET /api/admin/performances/{performanceId}/proof` 대관 증빙 파일 열기

- 경로·쿼리: `performanceId` number 필수
- 성공: `200` 파일 본문 (`pdf`·`jpg`·`png`, 브라우저에서 바로 열리는 `inline`)
- 오류: `404 NOT_FOUND` 없는 공연·증빙 없음·파일이 서버에 없음

### `POST /api/admin/performances/{performanceId}/approve` 공연 승인

심사 중(`P`) 공연을 승인(`A`)으로 바꿔 공개합니다. 심사한 관리자(`MANAGER_ID`)는 세션에서 꺼냅니다.

- 경로·쿼리: `performanceId` number 필수
- 요청: 없음
- 성공: `204`
- 오류: `404 NOT_FOUND` 없는 공연 · `409 CONFLICT` 이미 심사가 끝난 공연

### `POST /api/admin/performances/{performanceId}/reject` 공연 반려

심사 중(`P`) 공연을 반려(`R`)로 바꾸고 사유를 저장합니다. 등록자는 공연을 수정해 다시 신청할 수 있습니다(M10).

- 경로·쿼리: `performanceId` number 필수
- 요청: `{ "rejectReason": string }` 필수 · 앞뒤 공백 제거 후 1자 이상, 500바이트 이하(한글 약 160자)
- 성공: `204`
- 오류: `400 BAD_REQUEST` 사유 없음·너무 김 · `404 NOT_FOUND` 없는 공연 · `409 CONFLICT` 이미 심사가 끝난 공연

## 응답 객체

### LoginMember

```ts
{
  memberId: number
  loginId: string
  memberName: string      // 중복 가능, 표시용
  role: "USER" | "ADMIN"
  admin: boolean          // role이 ADMIN이면 true
}
```
### WishlistItem
```ts
{
  wishlist: {
    wishlistId: number
    memberId: number
    performanceId: number
    sectorId: number | null
    priority: number | null
    createdAt: number       // 밀리초 타임스탬프
  }
  performanceTitle: string
  performanceDate: number | null   // 밀리초 타임스탬프
  sectorName: string | null
}
```

### Performance
날짜는 Jackson 기본값대로 epoch 밀리초 숫자입니다 (`new Date(showAt)`).
```ts
{
  performanceId: number
  registrantId: number         // 공연 등록자 MEMBER_ID
  managerId: number | null     // 심사한 관리자
  venueTemplateId: number | null
  performanceName: string
  genre: string                // 예: "CONCERT", "MUSICAL"
  castInfo: string
  description: string
  posterUrl: string | null
  runningTime: number          // 분
  showAt: number               // 공연 일시
  bookingOpenAt: number        // 예매 오픈 시각
  cancelDeadlineAt: number     // 취소 가능 기한
  maxTicketsPerMember: number
  venueName: string
  venueAddress: string
  approvalStatus: "P" | "A" | "R"   // 심사중 · 승인 · 반려
  approved: boolean            // approvalStatus가 "A"면 true
  rejectReason: string | null
  reviewedAt: number | null
  createdAt: number
}
```

### MyPerformanceSummary

```ts
{
  performance: Performance   // approvalStatus·rejectReason으로 심사 상태 표시
  totalSeats: number         // 이 공연 전체 좌석 수 (좌석 배치가 없으면 0)
  availableSeats: number     // 예매 가능(A) 좌석 수
}
```

### VenueTemplateSummary
```ts
{
  venueId: number
  venueName: string
  venueAddress: string | null
  venueCapacity: number
  seatLayoutId: number        // 상세 조회, M9 sourceLayoutId에 사용
  seatLayoutName: string
}
```

### VenueTemplate
```ts
{
  venueId: number
  venueName: string
  venueAddress: string | null
  venueCapacity: number
  seatLayoutId: number
  seatLayoutName: string
  sectors: [                  // 섹터 id 순
    {
      sectorName: string
      seats: [                // 행·열 순
        { rowNum: string, columnNum: number, seatNumber: string }
      ]
    }
  ]
}
```

### BookingResponse
날짜는 epoch 밀리초 숫자입니다.
```ts
{
  bookingId: number
  memberId: number
  performanceId: number
  performanceName: string
  bookingStatus: string        // C 확정 · W 결제 대기 · X 취소 (BookingStatus 코드)
  createdAt: number            // 예매 시각
  refundAccount: string | null
  seats: {
    seatId: number
    seatNumber: string
    rowNum: string
    columnNum: number
    sectorName: string
    gradeName: string
    priceAtBooking: number     // 예매 당시 좌석 가격 (원)
  }[]
}
```

---

### BookingHoldResponse

```ts
{
  bookingId: number
  performanceId: number
  seatIds: number[]
  holdExpiresAt: number    // 만료 시각 (Unix epoch milliseconds)
  remainingSeconds: number // 남은 선점 시간 (초)
}
```

---


### PaymentResponse

```ts
{
  bookingId: number
  performanceId: number
  paymentAmount: number  // 실제 결제된 금액 (원, 좌석 가격 합)
  paymentMethod: string  // CARD | BANK_TRANSFER
}
```

---

### QueueStatus
```ts
{
  status: "WAITING" | "ADMITTED" | "EXPIRED"
  position: number      // 대기 중일 때 내 순번(1부터), 아니면 0
  totalWaiting: number  // 전체 대기자 수
  verified: boolean     // ADMITTED이고 보안문자를 이미 통과했으면 true (이때는 인증 없이 좌석 화면으로 이동)
}
```

### SeatGrade
```ts
{
  gradeId: number
  performanceId: number
  gradeName: string     // 예: "R석"
  price: number         // 원
}
```

### SectorAvailability
```ts
{
  sectorId: number
  sectorName: string
  gradeId: number         // 이 구역의 좌석 등급. 공연 상세 gradeList의 gradeId와 같음 (등급명·가격 조회용)
  totalSeats: number      // 구역 전체 좌석 수
  availableSeats: number  // 예매가능(A) 좌석 수
}
```

### Seat
```ts
{
  seatId: number
  seatLayoutId: number
  sectorId: number
  rowNum: string          // 행 (예: "A")
  columnNum: number       // 열
  seatNumber: string      // 화면 표시용 번호 (예: "A12")
  seatStatus: "A" | "H" | "B" | "C"  // 예매가능 / 선점중 / 예매완료 / 취소대기
}
```

### NotificationResponse
```ts
{
  notificationId: number
  notificationType: string
}
```

## 요청 객체

### PerformanceRegisterRequest

```ts
{
  venueTemplateId: number | null   // 템플릿 공연장을 불러왔으면 venue id, 직접 그렸으면 null
  performanceName: string          // 1~200자
  genre: string                    // 필수
  castInfo: string
  description: string
  runningTime: number              // 분, 1~9999
  maxTicketsPerMember: number      // 1~99
  presale?: {                      // 선예매를 설정할 때만 보냄
  codeValue: string                // 선예매 인증 코드
  startAt: number                  // 선예매 시작 시각, epoch 밀리초
  endAt: number                    // 선예매 종료 시각, epoch 밀리초
  seatLimit?: number              // 선예매 1인 최대 매수. 생략 시 maxTicketsPerMember
  }
  showAt: string                   // 공연 일시. ISO 8601 + 오프셋, 예: "2026-12-25T19:00:00+09:00" (오프셋 없으면 UTC로 해석됨)
  bookingOpenAt: string            // showAt과 같은 형식, showAt보다 앞서야 함
  cancelDeadlineAt: string         // showAt과 같은 형식, showAt 이전(같아도 됨)
  venueName: string                // 필수, 100자 이하
  venueAddress: string | null      // 255자 이하
  grades: [                        // 1개 이상
    {
      gradeId: number | null       // 수정(M10)에서만 사용: 기존 등급 번호. 등록(M9)에서는 보내지 않음
      gradeKey: string             // 등록(M9)에서만 사용: 요청 안에서만 쓰는 임시 키, 등급마다 고유
      gradeName: string            // 1~20자
      price: number                // 0~99,999,999
    }
  ]
  rental: {
    rentalStartAt: string          // showAt과 같은 형식, 대관 기간이 showAt을 포함해야 함
    rentalEndAt: string            // showAt과 같은 형식
  }
  layout: {
    seatLayoutName: string         // 1~50자
    sourceLayoutId: number | null  // 템플릿에서 시작했으면 원본 layout id (이때 venueTemplateId 필수)
    shareAsTemplate: boolean       // 이 배치를 템플릿으로 공유할지
    sectors: [                     // 1개 이상
      {
        sectorName: string         // 1~50자
        gradeKey: string           // 등록(M9): grades의 gradeKey 중 하나 (없으면 400)
        seats: [                   // 1개 이상
          {
            rowNum: string         // 1~10자
            columnNum: number
            seatNumber: string     // 1~20자
          }
        ]
      }
    ]
  }
}
```

- 같은 배치 안에서 `(rowNum, columnNum)`은 구역이 달라도 중복될 수 없습니다.
- 등급(`grades`)을 먼저 정의해야 구역이 `gradeKey`로 참조할 수 있습니다. (수정 M10은 `gradeId`)

### SeatLayoutUpdateRequest

```ts
{
  sectors: [                       // 1개 이상
    {
      sectorName: string           // 1~50자
      gradeId: number              // 이 공연의 기존 등급 번호 (공연 상세 gradeList의 gradeId)
      seats: [                     // 1개 이상
        {
          rowNum: string           // 1~10자
          columnNum: number
          seatNumber: string       // 1~20자
        }
      ]
    }
  ]
}
```

- 같은 배치 안에서 `(rowNum, columnNum)`은 구역이 달라도 중복될 수 없습니다.

---

## 작성 틀

````markdown
### `METHOD /api/...` 기능 이름
(필요하면 한 줄 설명)
- 경로·쿼리: `performanceId` number 필수 · `page` number 선택(기본 1)
- 요청: `{ "필드": 타입 }` 또는 없음
- 성공: `200` 응답 설명 또는 [객체](#응답-객체) 링크
- 오류: `상태 CODE` 언제 · `상태 CODE` 언제
````
