# 프로젝트 개요

**프로젝트명**: 서울산전 거래처 납품계획 포털  
**DB명**: bizerp_서울산전  
**업체 소개**: 서울산전 — 스위치 등 전기/산업용 부품 판매 업체  
**목적**: 기존 ERP를 사용하는 거래처들이 웹을 통해 납품계획을 등록하고 현황을 조회할 수 있는 포털

---

# 기술 스택

- **Frontend**: HTML / CSS / JavaScript
- **Backend**: Node.js + Express
- **Database**: MSSQL (기존 ERP DB: bizerp_서울산전)
- **웹서버**: Windows Server + IIS (reverse proxy → Node.js)
- **형상관리**: GitHub
- **주요 패키지**: mssql, express, express-session, multer

---

# DB 접속정보

user: "SEO",
password: "SEO197$",
server: "bizerp.ktns.kr",
port: 2433,
database: "bizerp_서울산전"


# 메뉴 구성

1. **로그인 화면** — 거래처 아이디/비밀번호 입력
2. **공지사항** — 로그인 후 메인에 표시 (PDF/이미지 첨부 가능, 브라우저 인라인 표시)
3. **납품계획등록** — 품목 선택 및 납품계획 입력 (메인 기능)
4. **납품계획현황** — 등록된 납품계획 조회

---

# 공통 UI 요구사항

- 디자인 콘셉트: 산업용 부품 업체(서울산전) 이미지에 맞는 신뢰감 있고 깔끔한 UI
- 우측 상단: 로그인한 **아이디 + 거래처명** 표시, **로그아웃 버튼**
- 모든 데이터는 **로그인한 거래처의 데이터만** 표시 (타 거래처 데이터 접근 불가)

---

# 업무 흐름

1. 거래처 담당자가 아이디/비밀번호로 로그인
   - SC_Customer.Deal_Com_Id / Deal_Com_Pwd 로 인증
   - 로그인 성공 시 세션에 Code(거래처코드), Company_Han(거래처명), Deal_Com_Id 저장
2. 로그인 성공 시 공지사항 표시 (WEB_Notice 테이블)
3. 납품계획등록 화면에서 품목 선택
   - ST_Item 테이블에서 품목 목록 조회 (Item_Code, Item_Name, Model)
4. 품목 선택 시 ST_Deal_Com_By_Price 에서 해당 거래처+품목의 단가 자동 바인딩
   - Deal_Com_Code = 로그인 거래처 Code
   - Sales_Purch_Or = '10' (판매단가 기준 — ERP 실제값 확인 필요)
   - 단가: Intnal_Price 사용
5. 수량 입력 시 금액 자동계산 (단가 × 수량)
6. 납품계획 저장 → BN_Dgoods_Plan 테이블에 INSERT
7. ERP 담당자가 승인/반려 처리 (ERP에서 직접 처리)
8. 승인 → 녹색 표시 (수정/삭제 불가)
9. 반려 → 붉은색 표시 (수정/삭제 가능)
10. 수정 후 재저장 → 주황색 표시 (재승인 대상)

---

# 납품계획 그리드 컬럼

| 컬럼 | DB 컬럼 | 설명 |
|------|---------|------|
| 선택 | - | 체크박스 |
| 납품계획일자 | Dgoods_Plan_No_Date | 날짜 입력 (yyyyMMdd) |
| 품목코드 | Item_Code | 품목 선택 팝업 |
| 품명 | ST_Item.Item_Name | 자동 바인딩 |
| 규격 | ST_Item.Model | 자동 바인딩 |
| 수량 | Dgoods_Plan_Qty | 직접 입력 |
| 단가 | Dgoods_Plan_Price | 단가테이블 자동 바인딩 |
| 금액 | Dgoods_Plan_Amt | 단가 × 수량 자동계산 |
| 납기일 | Delivr_Date | 날짜 입력 (yyyyMMdd) |
| 비고 | Special_Data | 자유 입력 |

---

# 상태값 정의

BN_Dgoods_Plan 에 웹용 상태 컬럼 추가 필요 (ERP 담당자와 협의 후 결정)

| 상태 | 값 | 색상 | 수정/삭제 |
|------|-----|------|-----------|
| 대기(미승인) | '0' | 기본(흰색) | 가능 |
| 승인 | '1' | 녹색 | 불가 |
| 반려 | '2' | 붉은색 | 가능 |
| 수정됨(재승인대상) | '3' | 주황색 | 가능 |

> ※ ERP 담당자와 협의 필요: BN_Dgoods_Plan 의 어떤 컬럼으로 승인상태 구분할지 확인
> 후보1: Hold_Yn 기존 컬럼 활용
> 후보2: 별도 웹 상태 관리 컬럼/테이블 추가

---

# 테이블 정의

## 1. SC_Customer — 거래처 (로그인 인증)
```
테이블명: dbo.SC_Customer
PK: Code

사용 컬럼:
- Code          varchar(15)  거래처코드 (세션 저장, 모든 데이터 격리 기준)
- Company_Han   varchar(50)  거래처명 한글 (헤더 표시)
- Deal_Com_Id   varchar(10)  로그인 아이디
- Deal_Com_Pwd  varchar(10)  로그인 비밀번호
- Deal_End_date char(8)      거래종료일 (로그인 제한 조건으로 활용 가능)
```

## 2. ST_Item — 품목
```
테이블명: dbo.ST_Item
PK: Item_Code

사용 컬럼:
- Item_Code   varchar(15)   품목코드
- Item_Name   varchar(100)  품목명
- Model       varchar(60)   규격
- Base_Unit   varchar(5)    기준단위
- End_Date    char(8)       종료일자 (활성 품목 필터 조건)
```

## 3. ST_Deal_Com_By_Price — 거래처별 단가
```
테이블명: dbo.ST_Deal_Com_By_Price
PK: Deal_Com_Code + Item_Code + Curr_Code + Sales_Purch_Or

사용 컬럼:
- Deal_Com_Code    varchar(15)    거래처코드
- Item_Code        varchar(15)    품목코드
- Curr_Code        char(3)        화폐코드 (보통 'KRW')
- Sales_Purch_Or   char(2)        단가유형 ('10' = 판매단가 — ERP 확인 필요)
- Intnal_Price     numeric(19,6)  기준단가 (웹에서 사용)
- Price_Apply_Date char(8)        단가적용일
```

## 4. BN_Dgoods_Plan — 납품계획 (저장 대상)
```
테이블명: dbo.BN_Dgoods_Plan
PK: Busns_Place_Code + Dgoods_Plan_No_Date + Dgoods_Plan_No_Seq + Dgoods_Plan_Row_Seq

사용 컬럼:
- Busns_Place_Code    varchar(2)     사업장코드 (고정값 — ERP에서 확인 필요, 예: '01')
- Dgoods_Plan_No_Date char(8)        납계번호 일자부 (yyyyMMdd)
- Dgoods_Plan_No_Seq  varchar(5)     납계번호 일련번호 (예: '00001', 당일 Max+1)
- Dgoods_Plan_Row_Seq numeric(5,0)   행번호 (1부터 시작)
- Deal_Com_Code       varchar(15)    거래처코드
- Item_Code           varchar(15)    품목코드
- Dgoods_Plan_Qty     numeric(13,2)  납계수량
- Dgoods_Plan_Price   numeric(19,6)  납계단가
- Dgoods_Plan_Amt     numeric(19,6)  납계금액 (단가 × 수량)
- Delivr_Date         char(8)        납기일자 (yyyyMMdd)
- Special_Data        varchar(800)   비고
- Ins_Emp_No          varchar(10)    등록자 ID (로그인 Deal_Com_Id 저장)
- Ins_Date_Time       datetime       등록일시
- Upd_Emp_No          varchar(10)    수정자 ID
- Upd_Date_Time       datetime       수정일시


```

## 4. BN_Goods_Dgoods — 납품 (납품량 가져오는용도.)
```
테이블명: dbo.BN_Goods_Dgoods
PK: Busns_Place_Code + Dgoods_No_Date + Dgoods_No_Seq + Dgoods_Row_Seq

사용 컬럼:
- Busns_Place_Code                    varchar(2)      사업장코드
- Dgoods_No_Date                      char(8)         납품/반품 번호 일자부 (yyyyMMdd)
- Dgoods_No_Seq                       varchar(5)      납품/반품 번호 일련번호
- Dgoods_Row_Seq                      numeric(5,0)    납품/반품 행번
- Dgoods_Disp_Seq                     numeric(5,0)    표시순서 (기본값 0)
- Busns_Dept_Code                     varchar(2)      사업부코드
- Dgoods_Class_Code                   char(1)         납품분류코드 (1:출하납품, 2:납계납품, 9:납품반품)
- Dgoods_Div_Code                     char(2)         납품/반품 구분코드
- Deal_Com_Code                       varchar(15)     거래처코드
- Dgoods_Com_Code                     varchar(15)     납품처/반품처코드
- In_Out_Div_Code                     char(2)         내/외구분코드
- Account_cd                          varchar(7)      계정과목코드
- Curr_Code                           char(3)         화폐코드
- Ex_Rate                             numeric(8,4)    환율
- Item_Code                           varchar(15)     품목코드
- Dgoods_Qty                          numeric(13,2)   납품/반품량 (기본값 0)
- Dgoods_Price                        numeric(13,2)   납품/반품 단가 (기본값 0)
- Dgoods_Amt                          numeric(13,0)   납품/반품 금액 (기본값 0)
- Dgoods_Vat_Amt                      numeric(13,0)   납품/반품 부가세액 (기본값 0)
- Dgoods_FPrice                       numeric(16,5)   납품/반품 외화단가 (기본값 0)
- Dgoods_FAmt                         numeric(18,5)   납품/반품 외화금액 (기본값 0)
- Stock_Loc_Code                      char(2)         재고처코드
- Loc_Code                            varchar(5)      Location코드
- Tax_Class_Code                      varchar(2)      세금구분 (매출계열)
- Bill_Class_Code                     varchar(2)      계산서구분 (BB계열)
- Discount_Rate                       numeric(5,2)    할인율
- Busns_Charge_Man_Code               varchar(10)     영업담당자코드
- Busns_Charge_Man_Busns_Place_Code   varchar(2)      영업담당자 사업장코드
- Busns_Charge_Man_Dept_Code          varchar(10)     영업담당자 부서코드
- Sale_Tax_Issue_Or                   char(1)         매출세금계산서 발행여부 ('1'/'0', 기본값 '0')
- Rorder_Busns_Place_Code             varchar(2)      수주번호 사업장코드 (참조용)
- Rorder_No_Date                      char(8)         수주번호 일자부 (참조용)
- Rorder_No_Seq                       varchar(5)      수주번호 일련번호 (참조용)
- Rorder_Row_Seq                      numeric(5,0)    수주행번 (참조용)
- Dgoods_Plan_Busns_Place_Code        varchar(2)      납계번호 사업장코드 (참조용)
- Dgoods_Plan_No_Date                 char(8)         납계번호 일자부 (참조용)
- Dgoods_Plan_No_Seq                  varchar(5)      납계번호 일련번호 (참조용)
- Dgoods_Plan_Row_Seq                 numeric(5,0)    납계행번 (참조용)
- Outwhs_Busns_Place_Code             varchar(2)      출하번호 사업장코드 (참조용)
- Outwhs_No_Date                      char(8)         출하번호 일자부 (참조용)
- Outwhs_No_Seq                       varchar(5)      출하번호 일련번호 (참조용)
- Outwhs_Row_Seq                      numeric(5,0)    출하행번 (참조용)
- Self_Ref_Dgoods_Busns_Place_Code    varchar(2)      자기참조 납품/반품 사업장코드 (참조용)
- Self_Ref_Dgoods_No_Date             char(8)         자기참조 납품/반품 일자부 (참조용)
- Self_Ref_Dgoods_No_Seq              varchar(5)      자기참조 납품/반품 일련번호 (참조용)
- Self_Ref_Dgoods_Row_Seq             numeric(5,0)    자기참조 납품/반품 행번 (참조용)
- Ins_Emp_No                          varchar(10)     레코드 생성자 ID (기본값 '')
- Ins_Date_Time                       datetime        레코드 생성일시
- Upd_Emp_No                          varchar(10)     레코드 수정자 ID (기본값 '')
- Upd_Date_Time                       datetime        레코드 수정일시
- Prodt_Lot_No                        varchar(15)     생산 Lot No
- Rmk                                 varchar(200)    적요
- Dgoods_Weight                       numeric(14,5)   중량
- GR_NO                               varchar(16)     GR번호
- GR_NO_SEQ                           varchar(6)      GR번호 순번
- Vehicle_Number                      varchar(20)     차량번호
- Vehicle_Time                        varchar(20)     차량시간
- Sup_Receive_Date                    varchar(8)      수신일자
- Sup_Receive_Time                    varchar(6)      수신시간
- Project_Code                        varchar(15)     프로젝트번호
- Site_Code                           varchar(15)     현장정보
- Origin_No                           varchar(30)     원본번호
- Service_Busns_Place_Code            varchar(2)      서비스번호 사업장코드 (참조용)
- Service_No_Date                     char(8)         서비스번호 일자부 (참조용)
- Service_No_Seq                      varchar(5)      서비스번호 일련번호 (참조용)
- Pay_Div_Code                        char(2)         유/무상 구분코드
- Account_Cd1                         varchar(7)      계정과목코드1
- Dgoods_Conv_Qty                     numeric(13,2)   납품량 (환산단가)
- Team_Code                           varchar(10)     팀코드
- Busns_Charge_Man_Team_Code          varchar(10)     영업담당자 팀코드
- Indi_Com_Code                       varchar(15)     간납처
- Indi_Man_Code                       varchar(10)     간납처 담당자
- Indi_Man_Place_Code                 varchar(2)      간납처 담당자 사업장코드
- Indi_Man_Dept_Code                  varchar(2)      간납처 담당자 부서코드
- Indi_Man_Team_Code                  varchar(10)     간납처 담당자 팀코드
- Rmk2                                varchar(200)    비고2
- PO_NO                               varchar(100)    고객 PO번호
- Request_Busns_Place_Code            varchar(2)      의뢰번호 사업장코드 (참조용)
- Request_No_Date                     char(8)         의뢰번호 일자부 (참조용)
- Request_No_Seq                      varchar(5)      의뢰번호 일련번호 (참조용)
- Request_Row_Seq                     numeric(5,0)    의뢰번호 행번 (참조용)
- Brfwd_Or                            varchar(1)      이월여부
- Item_Thickness                      numeric(15,3)   두께
- Item_Length                         numeric(15,3)   길이
- Item_Weight                         numeric(15,9)   중량


```

## 5. SC_Employee — 납품계획 (저장 대상)
```
테이블명: dbo.SC_Employee
PK: Emp_No

사용 컬럼:
- Emp_No    varchar(10)     사용자ID
- Emp_Name  varchar(30)         사용자명
- admin_or char(1)           관리자여부
- Operation_Code varchar(2)  담당부서(88의 값으로 SCM 거래처 라고 추가해둠.)
- password varchar(10)   
- Ins_Emp_No          varchar(10)    등록자 ID (로그인 Deal_Com_Id 저장)
- Ins_Date_Time       datetime       등록일시
- Upd_Emp_No          varchar(10)    수정자 ID
- Upd_Date_Time       datetime       수정일시


```

## 6. WEB_Notice — 공지사항 (신규 생성 테이블)
```sql
-- MSSQL에서 아래 스크립트로 테이블 생성 필요
CREATE TABLE [dbo].[WEB_Notice](
    [Notice_Seq]      int            IDENTITY(1,1) NOT NULL,
    [Notice_Title]    nvarchar(200)  NOT NULL,
    [Notice_Content]  nvarchar(MAX)  NULL,
    [File_Name]       nvarchar(200)  NULL,        -- 첨부파일 원본명
    [File_Path]       nvarchar(500)  NULL,        -- 서버 저장 경로
    [File_Type]       varchar(10)    NULL,         -- 확장자: pdf, jpg, png 등
    [Use_Yn]          char(1)        NOT NULL DEFAULT 'Y',
    [Ins_Emp_No]      varchar(10)    NULL,
    [Ins_Date_Time]   datetime       NULL DEFAULT GETDATE(),
    [Upd_Emp_No]      varchar(10)    NULL,
    [Upd_Date_Time]   datetime       NULL,
    CONSTRAINT [PK_WEB_Notice] PRIMARY KEY CLUSTERED ([Notice_Seq] ASC)
)
```
---

## 7. 대분류,중분류,소분류 관련 쿼리


SIC_DAE.Item_Class_Name AS Dae_Class_Name, 
SIC_JUNG.Item_Class_Name AS Jung_Class_Name,
SIC_SO.Item_Class_Name AS So_Class_Name,

LEFT OUTER JOIN ST_Item_Class SIC_DAE ON 
SIC_DAE.Item_Div = SI.Item_Div AND 
SIC_DAE.Dae_Class_Code = SI.Dae_Class_Code AND 
SIC_DAE.Class_Level = '1' 
    

LEFT OUTER JOIN ST_Item_Class SIC_JUNG ON 
SIC_JUNG.Item_Div = SI.Item_Div AND 
SIC_JUNG.Dae_Class_Code = SI.Dae_Class_Code AND 
SIC_JUNG.Jung_Class_Code = SI.Jung_Class_Code AND
SIC_JUNG.Class_Level = '2'
        
LEFT OUTER JOIN ST_Item_Class SIC_SO ON 
SIC_SO.Item_Div = SI.Item_Div AND
SIC_SO.Dae_Class_Code = SI.Dae_Class_Code AND
SIC_SO.Jung_Class_Code = SI.Jung_Class_Code AND
SIC_SO.So_Class_Code = SI.So_Class_Code AND 
SIC_SO.Class_Level = '3' 
    

대분류 콤보 
중분류 콤보
소분류 콤보

# API 설계 (Node.js)

| Method | URL | 설명 |
|--------|-----|------|
| POST | /api/login | 로그인 |
| POST | /api/logout | 로그아웃 |
| GET | /api/notices | 공지사항 목록 |
| GET | /api/notices/:seq | 공지사항 상세 |
| POST | /api/notices | 공지사항 등록 (관리자) |
| GET | /api/items | 품목 목록 (검색) |
| GET | /api/items/:code/price | 거래처별 단가 조회 |
| GET | /api/plans | 납품계획 목록 (로그인 거래처 기준) |
| POST | /api/plans | 납품계획 저장 |
| PUT | /api/plans/:id | 납품계획 수정 |
| DELETE | /api/plans/:id | 납품계획 삭제 |

---

# 프로젝트 폴더 구조

```
project-root/
├── CONTEXT.md
├── package.json
├── server.js                  # Express 메인
├── config/
│   └── db.js                  # MSSQL 연결 설정
├── routes/
│   ├── auth.js                # 로그인/로그아웃
│   ├── notice.js              # 공지사항
│   ├── item.js                # 품목
│   └── plan.js                # 납품계획
├── middleware/
│   └── authCheck.js           # 세션 검증 미들웨어
├── uploads/
│   └── notice/                # 첨부파일 저장 폴더
└── public/
    ├── login.html
    ├── main.html              # 공지사항 메인
    ├── plan-register.html     # 납품계획등록
    ├── plan-status.html       # 납품계획현황
    └── assets/
        ├── css/
        └── js/
```

---

# Claude Code 활용 시 주의사항

- 이 파일을 항상 참고하여 코드 작성할 것
- 세션 검증: 모든 API에서 req.session.custCode 존재 여부 확인 필수
- 데이터 격리: 모든 쿼리에 `WHERE Deal_Com_Code = req.session.custCode` 필수
- SQL Injection 방지: mssql의 `request.input()` 파라미터 바인딩 사용
- 날짜 형식: DB 저장은 yyyyMMdd (char 8), 화면 표시는 yyyy-MM-dd 로 변환
- 납계번호 채번: 당일 Dgoods_Plan_No_Date 기준 Max(Dgoods_Plan_No_Seq) + 1
- Busns_Place_Code: ERP 담당자에게 사업장코드 실제값 확인 후 config에 고정값으로 설정
- Sales_Purch_Or: ERP 담당자에게 판매단가 구분값 확인 필요 (예: '10')
- 모든 질문과 답변 한글로 할것.!
- 모든 화면 모바일로 접속시에도 자동 리사이징 될것.