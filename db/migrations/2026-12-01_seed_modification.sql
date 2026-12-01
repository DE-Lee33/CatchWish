-- DB 반영 완료. 재실행 금지
-- =========================================================
-- 재원 seed 패치 (이미 들어간 데이터에 UPDATE / INSERT만 수행, 삭제 없음)
--   PART A. UPDATE : 'DAO - ...' 4개 공연 배치의 구역별 행 겹침 해소
--                    구역 문자 순서대로 A 1~2행, B 3~4행, C 5~6행 ... / 좌석번호도 전체 행 기준으로 변경
--                    * 'A구역(...)' 형식의 구역만 대상 (대형 공연장 구역은 건드리지 않음)
--                    * 여러 번 실행해도 결과 동일 (행 순위를 다시 계산해서 덮어씀)
--                    * A구역은 행이 안 바뀌므로 M21로 바꾼 'A-01-01'은 그대로 유지
--   PART B. INSERT : 대형 공연장 3개 (위시 스타디움 / 위시 대극장 / 위시 돔 아레나)
--                    * 이미 있으면 건너뜀 (재실행 안전)
--                    * 배치 이름은 seed.sql과 같은 'DAO - ' / 'DAO TPL - ' 접두어 사용
--                    * 연결 공연: 락 페스티벌 리턴즈, 뮤지컬 시간의 정거장, 새해 카운트다운 콘서트
--   PART C. CHECK  : 겹침 0건 / 대형 공연장 구역·좌석 수 확인
--   PART D. UPDATE : 대형 공연장 3개 공연의 공연장 이름/주소 + 대관 증빙 파일명 정리
--                    * seed.sql에서 바뀐 값을 이미 들어간 DB에 반영 (PART A, B는 반영 완료, 이 파트만 실행)
--                    * 공연 이름 기준으로 덮어쓰므로 여러 번 실행해도 결과 동일
-- 선행: 현지 seed(공연·등급), 기존 재원 seed(공연장·배치·구역·좌석)가 들어가 있어야 함
-- =========================================================


-- =========================================================
-- PART A. UPDATE : 구역별 행 겹침 해소
-- 대상: 'DAO - ...' (또는 예전 이름 'DAO 테스트 - ...') 공연 배치 중 'A구역(...)' 형식 구역
--       (페스티벌 / 윈터 투어 / 별빛 어쿠스틱 나이트 / 별빛 정원)
-- =========================================================
MERGE INTO SEAT S
USING (
    SELECT V.SEAT_ID,
           V.LETTER || '-' || V.NEW_ROW || '-' || V.COLUMN_NUM AS NEW_SEAT_NUMBER,
           V.NEW_ROW
    FROM (
        SELECT ST.SEAT_ID, ST.COLUMN_NUM,
               SUBSTR(SC.SECTOR_NAME, 1, 1) AS LETTER,
               (ASCII(SUBSTR(SC.SECTOR_NAME, 1, 1)) - 65) * 2
                 + DENSE_RANK() OVER (PARTITION BY ST.SECTOR_ID ORDER BY TO_NUMBER(ST.ROW_NUM)) AS NEW_ROW
        FROM SEAT ST
        JOIN SECTOR SC ON SC.SECTOR_ID = ST.SECTOR_ID
        WHERE REGEXP_LIKE(SC.SECTOR_NAME, '^[A-Z]구역')
          AND SC.SEAT_LAYOUT_ID IN (
              SELECT SL.SEAT_LAYOUT_ID
              FROM SEAT_LAYOUT SL
              WHERE SL.IS_TEMPLATE = 'N'
                AND (SL.SEAT_LAYOUT_NAME LIKE 'DAO - %' OR SL.SEAT_LAYOUT_NAME LIKE 'DAO 테스트 - %')
          )
    ) V
) X
ON (S.SEAT_ID = X.SEAT_ID)
WHEN MATCHED THEN UPDATE
    SET S.ROW_NUM     = TO_CHAR(X.NEW_ROW),
        S.SEAT_NUMBER = X.NEW_SEAT_NUMBER
    WHERE TO_NUMBER(S.ROW_NUM) <> X.NEW_ROW;

COMMIT;


-- =========================================================
-- PART B. INSERT : 대형 공연장 3개
--   SECTOR.GRADE_ID, PERFORMANCE_ID가 NOT NULL이라 템플릿('Y') 배치에는 구역을 두지 않고,
--   구역/좌석은 공연 배치('N')에 공연 등급을 연결해서 생성
--   1) 위시 스타디움  <- 락 페스티벌 리턴즈       : 8구역 / 4,800석
--   2) 위시 대극장    <- 뮤지컬 시간의 정거장      : 7구역 / 1,432석
--   3) 위시 돔 아레나 <- 새해 카운트다운 콘서트    : 11구역 / 3,160석
-- =========================================================
DECLARE
    -- 공연장 + 템플릿 배치('Y') + 공연 배치('N', 템플릿에서 복사)
    PROCEDURE add_layout(p_venue VARCHAR2, p_addr VARCHAR2, p_cap NUMBER, p_perf VARCHAR2) IS
    BEGIN
        INSERT INTO VENUE (VENUE_ID, VENUE_NAME, VENUE_ADDRESS, VENUE_CAPACITY)
        SELECT SEQ_VENUE.NEXTVAL, p_venue, p_addr, p_cap
        FROM DUAL
        WHERE NOT EXISTS (SELECT 1 FROM VENUE V WHERE V.VENUE_NAME = p_venue);

        INSERT INTO SEAT_LAYOUT (SEAT_LAYOUT_ID, SEAT_LAYOUT_NAME, IS_TEMPLATE, VENUE_ID, SOURCE_LAYOUT_ID)
        SELECT SEQ_SEAT_LAYOUT.NEXTVAL, 'DAO TPL - ' || p_venue, 'Y', V.VENUE_ID, NULL
        FROM VENUE V
        WHERE V.VENUE_NAME = p_venue
          AND NOT EXISTS (SELECT 1 FROM SEAT_LAYOUT X
                          WHERE X.SEAT_LAYOUT_NAME = 'DAO TPL - ' || p_venue);

        INSERT INTO SEAT_LAYOUT (SEAT_LAYOUT_ID, SEAT_LAYOUT_NAME, IS_TEMPLATE, VENUE_ID, SOURCE_LAYOUT_ID)
        SELECT SEQ_SEAT_LAYOUT.NEXTVAL, 'DAO - ' || p_perf, 'N', V.VENUE_ID, TPL.SEAT_LAYOUT_ID
        FROM VENUE V
        JOIN SEAT_LAYOUT TPL ON TPL.VENUE_ID = V.VENUE_ID AND TPL.IS_TEMPLATE = 'Y'
                            AND TPL.SEAT_LAYOUT_NAME = 'DAO TPL - ' || p_venue
        WHERE V.VENUE_NAME = p_venue
          AND NOT EXISTS (SELECT 1 FROM SEAT_LAYOUT X
                          WHERE X.SEAT_LAYOUT_NAME = 'DAO - ' || p_perf);
    END;

    -- 구역 1개 + 좌석(p_rows x p_cols). 행 번호는 이 배치도의 마지막 행 다음부터 이어 붙임
    PROCEDURE add_sector(p_perf VARCHAR2, p_grade VARCHAR2, p_sector VARCHAR2, p_code VARCHAR2,
                         p_rows NUMBER, p_cols NUMBER) IS
        v_layout NUMBER;
        v_perf   NUMBER;
        v_grade  NUMBER;
        v_sector NUMBER;
        v_off    NUMBER;
        v_cnt    NUMBER;
    BEGIN
        SELECT SEAT_LAYOUT_ID INTO v_layout
        FROM SEAT_LAYOUT WHERE SEAT_LAYOUT_NAME = 'DAO - ' || p_perf;
        SELECT PERFORMANCE_ID INTO v_perf FROM PERFORMANCE WHERE PERFORMANCE_NAME = p_perf;
        SELECT GRADE_ID INTO v_grade FROM SEAT_GRADE
        WHERE PERFORMANCE_ID = v_perf AND GRADE_NAME = p_grade;

        SELECT COUNT(*) INTO v_cnt
        FROM SECTOR WHERE SEAT_LAYOUT_ID = v_layout AND SECTOR_NAME = p_sector;
        IF v_cnt > 0 THEN
            RETURN;
        END IF;

        SELECT NVL(MAX(TO_NUMBER(ROW_NUM)), 0) INTO v_off
        FROM SEAT WHERE SEAT_LAYOUT_ID = v_layout;

        SELECT SEQ_SECTOR.NEXTVAL INTO v_sector FROM DUAL;
        INSERT INTO SECTOR (SECTOR_ID, SECTOR_NAME, GRADE_ID, PERFORMANCE_ID, SEAT_LAYOUT_ID)
        VALUES (v_sector, p_sector, v_grade, v_perf, v_layout);

        INSERT INTO SEAT (SEAT_ID, SEAT_LAYOUT_ID, ROW_NUM, COLUMN_NUM, SEAT_NUMBER, SEAT_STATUS, SECTOR_ID)
        SELECT SEQ_SEAT.NEXTVAL, v_layout,
               TO_CHAR(v_off + RW.LVL), CL.LVL,
               p_code || '-' || (v_off + RW.LVL) || '-' || CL.LVL,
               'A', v_sector
        FROM (SELECT LEVEL AS LVL FROM DUAL CONNECT BY LEVEL <= p_rows) RW
        CROSS JOIN (SELECT LEVEL AS LVL FROM DUAL CONNECT BY LEVEL <= p_cols) CL;
    END;
BEGIN
    -- 1) 위시 스타디움 (4,800석) <- 락 페스티벌 리턴즈 (스탠딩 / 지정석)
    add_layout('위시 스타디움', '서울특별시 가상구 스타디움로 100', 4800, '락 페스티벌 리턴즈');
    add_sector('락 페스티벌 리턴즈', '스탠딩', '플로어 A', 'FA', 10, 30);
    add_sector('락 페스티벌 리턴즈', '스탠딩', '플로어 B', 'FB', 10, 30);
    add_sector('락 페스티벌 리턴즈', '지정석', '1층 동',   'E1', 15, 40);
    add_sector('락 페스티벌 리턴즈', '지정석', '1층 서',   'W1', 15, 40);
    add_sector('락 페스티벌 리턴즈', '지정석', '1층 남',   'S1', 10, 50);
    add_sector('락 페스티벌 리턴즈', '지정석', '1층 북',   'N1', 10, 50);
    add_sector('락 페스티벌 리턴즈', '지정석', '2층 동',   'E2', 20, 50);
    add_sector('락 페스티벌 리턴즈', '지정석', '2층 서',   'W2', 20, 50);

    -- 2) 위시 대극장 (1,432석) <- 뮤지컬 시간의 정거장 (R / S)
    add_layout('위시 대극장', '서울특별시 가상구 무대로 50', 1432, '뮤지컬 시간의 정거장');
    add_sector('뮤지컬 시간의 정거장', 'R', '1층 앞',   'F1', 15, 20);
    add_sector('뮤지컬 시간의 정거장', 'R', '1층 중앙', 'M1', 15, 24);
    add_sector('뮤지컬 시간의 정거장', 'S', '1층 뒤',   'B1', 10, 24);
    add_sector('뮤지컬 시간의 정거장', 'S', '2층 좌',   'L2',  8, 12);
    add_sector('뮤지컬 시간의 정거장', 'S', '2층 중앙', 'C2',  8, 20);
    add_sector('뮤지컬 시간의 정거장', 'S', '2층 우',   'R2',  8, 12);
    add_sector('뮤지컬 시간의 정거장', 'S', '3층',      'T3',  6, 30);

    -- 3) 위시 돔 아레나 (3,160석) <- 새해 카운트다운 콘서트 (VIP / R)
    add_layout('위시 돔 아레나', '서울특별시 가상구 돔로 1', 3160, '새해 카운트다운 콘서트');
    add_sector('새해 카운트다운 콘서트', 'VIP', '플로어 A',   'FA', 12, 20);
    add_sector('새해 카운트다운 콘서트', 'VIP', '플로어 B',   'FB', 12, 20);
    add_sector('새해 카운트다운 콘서트', 'VIP', '플로어 C',   'FC', 12, 20);
    add_sector('새해 카운트다운 콘서트', 'R',   '100번대 동', 'E1', 10, 25);
    add_sector('새해 카운트다운 콘서트', 'R',   '100번대 서', 'W1', 10, 25);
    add_sector('새해 카운트다운 콘서트', 'R',   '100번대 남', 'S1', 10, 25);
    add_sector('새해 카운트다운 콘서트', 'R',   '100번대 북', 'N1', 10, 25);
    add_sector('새해 카운트다운 콘서트', 'R',   '200번대 동', 'E2', 12, 30);
    add_sector('새해 카운트다운 콘서트', 'R',   '200번대 서', 'W2', 12, 30);
    add_sector('새해 카운트다운 콘서트', 'R',   '200번대 남', 'S2', 12, 30);
    add_sector('새해 카운트다운 콘서트', 'R',   '200번대 북', 'N2', 12, 30);

    COMMIT;
END;
/


-- =========================================================
-- PART C. CHECK
-- =========================================================
-- 1) 배치도 전체 (행, 열) 중복 (결과 0건이 정상)
SELECT SEAT_LAYOUT_ID, ROW_NUM, COLUMN_NUM, COUNT(*) AS DUP_COUNT
FROM SEAT
WHERE SEAT_LAYOUT_ID IN (SELECT SEAT_LAYOUT_ID FROM SEAT_LAYOUT WHERE SEAT_LAYOUT_NAME LIKE 'DAO%')
GROUP BY SEAT_LAYOUT_ID, ROW_NUM, COLUMN_NUM
HAVING COUNT(*) > 1;

-- 2) 구역별 행 범위 (예상: 4개 공연은 구역 순서대로 1~2행, 3~4행, 5~6행 ... / 대형 공연장은 구역별로 이어서)
SELECT SL.SEAT_LAYOUT_NAME, SC.SECTOR_NAME,
       MIN(TO_NUMBER(ST.ROW_NUM)) AS MIN_ROW, MAX(TO_NUMBER(ST.ROW_NUM)) AS MAX_ROW,
       MIN(ST.COLUMN_NUM) AS MIN_COL, MAX(ST.COLUMN_NUM) AS MAX_COL,
       COUNT(*) AS SEATS
FROM SEAT_LAYOUT SL
JOIN SECTOR SC ON SC.SEAT_LAYOUT_ID = SL.SEAT_LAYOUT_ID
JOIN SEAT ST   ON ST.SECTOR_ID = SC.SECTOR_ID
WHERE SL.SEAT_LAYOUT_NAME LIKE 'DAO - %' OR SL.SEAT_LAYOUT_NAME LIKE 'DAO 테스트 - %'
GROUP BY SL.SEAT_LAYOUT_ID, SL.SEAT_LAYOUT_NAME, SC.SECTOR_ID, SC.SECTOR_NAME
ORDER BY SL.SEAT_LAYOUT_ID, SC.SECTOR_ID;

-- 3) 대형 공연장 (예상: 스타디움 8구역 4800석 110행, 대극장 7구역 1432석 70행, 돔 아레나 11구역 3160석 124행)
SELECT V.VENUE_NAME, V.VENUE_CAPACITY, SL.SEAT_LAYOUT_NAME,
       COUNT(DISTINCT SC.SECTOR_ID) AS SECTOR_COUNT,
       COUNT(ST.SEAT_ID) AS SEAT_COUNT,
       MAX(TO_NUMBER(ST.ROW_NUM)) AS TOTAL_ROWS
FROM SEAT_LAYOUT SL
JOIN VENUE V   ON V.VENUE_ID = SL.VENUE_ID
JOIN SECTOR SC ON SC.SEAT_LAYOUT_ID = SL.SEAT_LAYOUT_ID
LEFT JOIN SEAT ST ON ST.SECTOR_ID = SC.SECTOR_ID
WHERE SL.IS_TEMPLATE = 'N'
  AND V.VENUE_NAME IN ('위시 스타디움', '위시 대극장', '위시 돔 아레나')
GROUP BY V.VENUE_NAME, V.VENUE_CAPACITY, SL.SEAT_LAYOUT_NAME
ORDER BY V.VENUE_NAME;

-- =========================================================
-- PART D. UPDATE : 대형 공연장 3개 공연의 공연장 이름/주소 + 대관 증빙 파일명 정리
--   seed.sql에서 바뀐 값을 이미 들어간 DB에 반영 (PART A, B는 반영 완료, 이 파트만 실행)
--   공연 이름 기준으로 덮어쓰므로 여러 번 실행해도 결과 동일
-- =========================================================
MERGE INTO PERFORMANCE P
USING (
    SELECT '락 페스티벌 리턴즈' AS PNAME, '위시 스타디움' AS VNAME,
           '서울특별시 가상구 스타디움로 100' AS VADDR FROM DUAL
    UNION ALL
    SELECT '새해 카운트다운 콘서트', '위시 돔 아레나', '서울특별시 가상구 돔로 1' FROM DUAL
    UNION ALL
    SELECT '뮤지컬 시간의 정거장', '위시 대극장', '서울특별시 가상구 무대로 50' FROM DUAL
) T
ON (P.PERFORMANCE_NAME = T.PNAME
    AND P.REGISTRANT_ID IN (SELECT MEMBER_ID FROM MEMBER WHERE LOGIN_ID LIKE 'seed\_%' ESCAPE '\'))
WHEN MATCHED THEN UPDATE
    SET P.VENUE_NAME    = T.VNAME,
        P.VENUE_ADDRESS = T.VADDR;

MERGE INTO VENUE_RENTAL_PROOF R
USING (
    SELECT P.PERFORMANCE_ID, T.FNAME
    FROM PERFORMANCE P
    JOIN (
        SELECT '락 페스티벌 리턴즈' AS PNAME, '대관확인서_위시스타디움.pdf' AS FNAME FROM DUAL
        UNION ALL
        SELECT '새해 카운트다운 콘서트', '대관확인서_위시돔아레나.pdf' FROM DUAL
        UNION ALL
        SELECT '뮤지컬 시간의 정거장', '대관확인서_위시대극장.pdf' FROM DUAL
    ) T ON T.PNAME = P.PERFORMANCE_NAME
    WHERE P.REGISTRANT_ID IN (SELECT MEMBER_ID FROM MEMBER WHERE LOGIN_ID LIKE 'seed\_%' ESCAPE '\')
) X
ON (R.PERFORMANCE_ID = X.PERFORMANCE_ID)
WHEN MATCHED THEN UPDATE
    SET R.ORIGINAL_FILE_NAME = X.FNAME;

COMMIT;

-- 확인 (예상: 공연장 이름이 VENUE 이름과 모두 일치, 3건)
SELECT P.PERFORMANCE_NAME, P.VENUE_NAME, P.VENUE_ADDRESS, R.ORIGINAL_FILE_NAME,
       CASE WHEN EXISTS (SELECT 1 FROM VENUE V WHERE V.VENUE_NAME = P.VENUE_NAME
                           AND V.VENUE_ADDRESS = P.VENUE_ADDRESS) THEN 'Y' ELSE 'N' END AS VENUE_MATCH
FROM PERFORMANCE P
LEFT JOIN VENUE_RENTAL_PROOF R ON R.PERFORMANCE_ID = P.PERFORMANCE_ID
WHERE P.PERFORMANCE_NAME IN ('락 페스티벌 리턴즈', '새해 카운트다운 콘서트', '뮤지컬 시간의 정거장');