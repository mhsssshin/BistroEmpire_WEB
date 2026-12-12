# PRD v1.1 — Bistro Empire: Street to Skyline

> 원본: [`PRD.md`](PRD.md) (v1.0, 변경 금지) · 분석: [`PRD_ANALYSIS.md`](PRD_ANALYSIS.md)
> 표기: **〔v1.1: ID〕** = 원본 대비 바뀐 부분(ID는 분석 문서 항목). **OPEN** = 사용자 결정 대기, 적힌 값은 권장 기본값.
> 숫자 중 `(tune)`이 붙은 값은 밸런스 시뮬레이션(`docs/BALANCE.md`)으로 확정하는 시작값입니다. 이 문서와 BALANCE.md가 다르면 BALANCE.md의 최신 표가 우선합니다.

**목적:** CrazyGames에서 평균 플레이 시간, D1 리텐션, 자발적 보상형 광고 참여가 높은 액티브-투-아이들 하이브리드 레스토랑 타이쿤.
**플랫폼:** CrazyGames (데스크톱 웹 + 모바일 웹, 가로 16:9, 반응형) 〔v1.1: G19 — 가로 전용으로 제출〕
**등급:** PEGI 12
**기술:** TypeScript + Vite + HTML5 Canvas 2D(2.5D 탑다운) + DOM HUD/모달 + Web Audio API + CrazyGames HTML5 SDK v3. 게임 프레임워크 없음.

---

## 1. 제품 개요

### 1.1 한 줄 컨셉 (원본 유지)
"작은 길거리 푸드 카트에서 직접 요리하고 서빙하며 시작해, 직원을 고용하고 병목(조리·배달·결제)을 최적화하며 루프탑·스카이라인 파인다이닝 프랜차이즈 제국으로 키워내는 액티브-투-아이들 레스토랑 타이쿤."

### 1.2 지표 목표 〔v1.1: X9, X10〕
CrazyGames 공식 자료 기준 시뮬레이션 장르 평균은 플레이 14분, D1 7.4%, 플레이당 광고 7.9회(보상형 3.3회)입니다.

| 지표 | 목표 | 근거 |
|---|---|---|
| 평균 플레이 시간 | 12분 이상 | Basic Launch 성공작 10분+ |
| D1 리텐션 | 10% 이상 | Basic Launch "강한 게임" 10~15% |
| Conversion (1분 이상 플레이) | 85% 이상 | 상위작 80%+ |
| 로딩 → 첫 조작 | 5초 이내(일반 회선) | 상위작 10초 미만 |
| 초기 다운로드 | 5MB 이하(한도 20MB) | 모바일 홈 노출 조건 20MB |
| 플레이당 보상형 광고 | 3~5회 | 시뮬레이션 평균 3.3회 |
| 플레이당 미드게임 | 0~2회 | 미드코어는 최소화 권장 |
| CTR | 카테고리 상위 20% | 2026-11-23부터 Basic Launch 지표 |

"QA 반려 0%" 대신: CrazyGames 요구사항을 [`QA_CHECKLIST.md`](QA_CHECKLIST.md)로 추적하고 자동 테스트로 검증합니다.

---

## 2. 코어 루프와 온보딩

### 2.1 액티브 → 자동화 → 프랜차이즈
1. **Stage A — 액티브 시작 (0~2분):** 사장님 캐릭터를 움직여 그릴에서 완성된 요리를 집고(접근 시 자동), 손님 테이블에 내려놓고(자동), 테이블 위 지폐를 밟아 회수합니다. 빛나는 건설 패드 위에 서 있으면 지폐가 빨려 들어가며 테이블·조리대·직원이 해금됩니다.
2. **Stage B — 병목 최적화와 러시 (2~12분):** Chef(조리), Runner(배달), Cashier(결제·테이블 정리)를 고용·강화합니다. 〔v1.1: X3〕
   - 손님 흐름: 입장 → 빈 깨끗한 테이블 착석 → 주문(머리 위 메뉴 아이콘) → Chef가 조리 → 완성품이 카운터에 놓임 → Runner(또는 플레이어)가 배달 → 식사 → **테이블에 지폐(+팁) 남기고 퇴장** → Cashier(또는 플레이어)가 지폐 회수 + 테이블 정리 → 테이블 재사용 가능.
   - 따라서 병목은 3곳: 조리 속도, 배달 속도/운반량, 결제(테이블 회전).
   - **Bottleneck Hint** 〔v1.1: G10〕: 2초마다 가장 막힌 구간을 계산해 그 위에 작은 라벨(🔥 Kitchen busy / 🍽 Waiting for food / 🧾 Tables to clear / 🪑 Need more tables)을 띄우고, 해결하는 하단 탭에 점을 표시합니다.
   - **러시 이벤트:** 3분마다(첫 러시는 세션 4분 이후) 30초간 `Lunch Rush`(손님 유입 2×) 또는 `VIP Food Critic`(특별 손님 1명: 60초 안에 서빙하면 팁 2× + 별 진행도 보너스) 중 하나. 광고와 무관.
   - **손님 인내심** 〔v1.1: G9〕: 관대한 인내심 게이지(시작 60초, 데이터화). 초과하면 슬픈 이모트와 함께 떠나고 그 매출만 놓침. 벌점·별 감소 없음.
3. **Stage C — 프랜차이즈 (12분+):** 지점 별 5개 + 프랜차이즈 비용을 내면 다음 지점(Venue 2~5)을 엽니다.

### 2.2 0클릭 진입 온보딩 〔v1.1: X8, P1〕
- 로딩이 끝나면 지점 1(Sunny Street Cart)이 곧바로 조작 가능 상태로 뜨고 `gameplayStart`를 보냅니다. 월드 안 간판 `OPEN SHOP`은 연출이며, 첫 입력(이동 키, 드래그, 탭)이 곧 시작입니다.
- 첫 15초: 바닥의 노란 화살표가 **그릴 → 손님 테이블 → 지폐 회수 → 테이블 2 해금 패드(`$30`)** 순서로 안내합니다. 텍스트 팝업 없음. 스킵: 아무 패널을 열거나 안내를 벗어나 3단계 이상 진행하면 자동 종료.
- 목표 타이밍: 첫 서빙 ≤ 10초, 첫 패드 해금 ≤ 25초, 첫 직원(Chef) 고용 1:30~2:30.
- 별점 바 아래에 항상 "다음 목표" 한 줄(P3).

### 2.3 조작 〔v1.1: X1, X2, R2〕

| 입력 | 이동 | 상호작용 | 패널 | 일시정지 | 음소거 |
|---|---|---|---|---|---|
| 데스크톱 | `WASD`/방향키(물리 키 `event.code` 기준 → AZERTY에서 ZQSD 자동), 또는 마우스 드래그 | 접근 시 자동 | 하단 탭 클릭 또는 `1` UPGRADES · `2` STAFF · `3` CARDS · `4` BOOST · `5` VENUES, `U` = UPGRADES | `P` 또는 상단 `‖` | `M` 또는 상단 버튼 |
| 모바일/태블릿 | 화면 어디서나 플로팅 가상 조이스틱 | 접근 시 자동 | 하단 대형 탭 | 상단 `‖` | 상단 버튼 |

- `Esc`는 바인딩하지 않습니다(풀스크린 해제 키). 열린 패널은 바깥 탭/클릭 또는 패널의 `✕`로 닫습니다.
- 모바일 UI 표시는 `SDK.user.systemInfo.device.type`(`mobile`/`tablet`)로 결정하고 터치 감지에 의존하지 않습니다. 데스크톱에서도 실제 터치 이벤트가 들어오면 조이스틱을 허용합니다.
- 방향키·Space 스크롤 방지(`preventDefault`), `touch-action: none`, `user-select: none`, 컨텍스트 메뉴·핀치·더블탭 확대 방지.
- 창 포커스를 잃거나 탭이 숨겨지면 시뮬레이션 일시정지(CrazyGames가 포커스 이동은 자체 처리하므로 `gameplayStop`은 보내지 않음).

---

## 3. 경제

### 3.1 재화
- **Cash `$`:** 서빙·팁·오프라인·로열티로 획득. 조리대 레벨, 패드, 직원 고용/강화, 프랜차이즈 비용에 사용. 표기 `K, M, B, T, Qa, Qi`, 그 이상은 `1.23e21`.
- **Gems `◆`:** 일일 미션, 별 달성, 업적, 7일 출석, 일일 보상형 광고(+25, 하루 5회). 부스트·Investor·상자·미슐랭 업그레이드에 사용. **현금 판매 없음.** 〔v1.1: G7, R16〕
  - 비광고 젬 수입 목표: 플레이 1시간당 약 60젬 이상(tune).

### 3.2 지점 (원본 유지 + 정의 추가)

| 지점 | 팔레트 | 메뉴 4종 | 단가 배율 |
|---|---|---|---|
| 1. Sunny Street Cart | 따뜻한 우드 + 머스타드 옐로 | Skewers, Tacos, Lemonade, Churros | 1× |
| 2. Cozy Corner Diner | 크림 타일 + 체리 레드 | Smash Burger, Fries, Milkshake, Apple Pie | 4× |
| 3. Neon Night Market | 딥 인디고 + 앰버 랜턴 | Ramen, Dumplings, Takoyaki, Matcha Boba | 16× |
| 4. Harbor Sushi Bar | 아쿠아 슬레이트 + 코랄 | Salmon Nigiri, Tempura, Udon, Mochi | 65× |
| 5. Skyline Grand Bistro | 대리석 화이트 + 샴페인 골드 | Truffle Steak, Lobster, Vintage Mocktail, Soufflé | 250× |

- **이동 방식 (OPEN Q1):** 순차 이동. 다음 지점을 열면 Cash는 그 지점의 시작 자금으로 리셋, Gems·카드·Golden Star·미슐랭 업그레이드는 유지. 이전 지점은 **프랜차이즈 로열티**로 마지막 자동화 수익의 5%(tune)를 계속 지급(오프라인 포함). VENUES 탭에서 이전 지점을 다시 방문할 수 있으나 진행은 현재 지점에서만. 〔v1.1: G4〕
- **별점 (5개)** 〔v1.1: G1〕: 지점마다 데이터로 정의된 목표 5개. 예(지점 1): ★1 조리대 2개 해금, ★2 직원 2명 고용, ★3 조리대 4개 해금 + Runner 1명, ★4 모든 조리대 Lv.10, ★5 모든 조리대 Lv.25 + 지점 누적 매출 목표. 별을 얻을 때마다 **Star Review** 화면(§4.2).
- **Golden Stars** 〔v1.1: G3〕: 별 1개 획득 = GS 1개(최대 25). 전역 수익 배율 `×(1 + 0.10 × GS)`(tune).
- **프랜차이즈 비용** 〔v1.1: G2〕: 별 5개 이후 VENUES 탭에서 지불(tune).
- 단가 배율은 비용에도 같은 배율로 적용되어 체감 숫자를 키우는 용도이며, 실질 가속은 GS·카드·미슐랭에서 나옵니다(분석 §6).

### 3.3 업그레이드 공식 〔v1.1: X4〕
- 조리대 레벨업 비용: `Cost(Lv) = BaseCost × 1.15^Lv` (BaseCost는 tune; 간이 모델상 원본 비율보다 약 4배 필요)
- 메뉴 단가: `Price(Lv) = BasePrice × (1 + 0.25·Lv) × 2^(달성한 마일스톤 수)`, 마일스톤 Lv.10/25/50/100, 최대 Lv.100. 마일스톤마다 외형 단계 + 팡파르.
- 조리 시간: 조리대 기본값 / (1 + Chef 레벨 보너스). 조리대당 Chef 1명.
- 직원 (OPEN Q2) 〔v1.1: X7〕: Chef 최대 4(조리대당 1), Runner 최대 6, Cashier 최대 3. 강화: 이동 속도(Lv.10), 운반량 1→5(Runner), 조리 속도(Chef, Lv.10), 정리 속도(Cashier, Lv.10).
- **구매 리듬 목표:** 첫 30분 동안 의미 있는 구매(패드, 고용, 직원 강화, 마일스톤 도달 레벨업) 간격 중앙값 20~40초, 그리고 어떤 순간이든 40초 안에 살 수 있는 것이 하나 이상.
- **매니저 & 장비 카드** 〔v1.1: G11〕: 12종(Common 4 / Rare 5 / Epic 3), 상자 확률 70/25/5%(화면 표기), 중복으로 Lv.1→5 합성(필요 중복 1/2/3/4장), 전 지점 영구 패시브. 목록은 `docs/DATA_SCHEMAS.md`.
- **미슐랭 업그레이드** 〔v1.1: G13〕: 젬으로 사는 영구 전역 +10% × 5단계(100/200/400/800/1600 젬, tune).

### 3.4 오프라인 수익 〔v1.1: G6〕
- `away = clamp(now − lastSavedAt, 0, 8h)`, 5분 미만이면 없음.
- `offline = autoIncomePerSec × offlineRate(0.10, tune) × away + 로열티 × away`. `autoIncomePerSec`는 직원만으로 나오는 수익(플레이어 직접 서빙·부스트 제외), 저장 시점에 계산해 세이브에 기록.
- 시계 역행(`now < lastSavedAt`)이면 0, 그리고 `lastSavedAt = now`로 갱신.
- 복귀 모달: **[CLAIM 1×]** 와 **[▶ Ad · CLAIM 2×]** 동일 크기·폰트·색 대비, 즉시 클릭 가능. "지금 살 수 있는 업그레이드 N개" 표시(P6).

### 3.5 리텐션 장치 〔v1.1: P4〕
- 일일 미션 3개(로컬 날짜 기준 리셋, 풀 20개), 7일 출석 보상(젬·무료 상자·부스트 시간), 무료 상자 4시간마다, 오프라인 수익.
- 엔드게임(OPEN Q6): 출시 후 1차 업데이트로 "Grand Re-Opening" 시즌 프레스티지. v1은 세이브 스키마에 필드만 예약.

---

## 4. 수익화 (CrazyGames 광고 규정 준수)

근거: [Advertisement requirements](https://docs.crazygames.com/requirements/ads/), [Midcore/Idle](https://docs.crazygames.com/resources/monetizing-midcore-idle/), [Video ads SDK](https://docs.crazygames.com/sdk/video-ads/).

### 4.1 보상형 광고 5종 〔v1.1: R3, R4, R13, X6〕

| # | 항목 | 위치 (활성 게임 화면 금지) | 보상 | 빈도 | 비광고 대안 (같은 크기) |
|---|---|---|---|---|---|
| 1 | 2× Profit & Speed Boost | 하단 BOOST 드로어(열면 게임 정지) | 5분간 수익·이동속도 2× | 남은 부스트 ≤ 10분일 때만 활성(최대 15분), 아니면 타이머와 함께 비활성 | `◆15`로 같은 5분 |
| 2 | Cash Investor | HUD 배지(비디오 아이콘 없음, 준비 시에만 표시) → 멈춘 모달 (OPEN Q3) | **부스트 제외** 기본 분당 수익 × 5분(tune) | 5분 쿨타임(tune), 배지에 남은 시간 표시 안 함(숨김 방식) | `◆20` 또는 `No thanks` |
| 3 | 2× Offline Earnings | 복귀 모달 | 오프라인 수익 2× | 복귀 시 1회 | `CLAIM 1×` |
| 4 | Daily Free Gems | SHOP 섹션(BOOST 드로어 안) | +25 젬 | 하루 5회, `3/5` 표기 | 미션·출석·별로 획득 |
| 5 | Manager Supply Crate | CARDS 탭 | 상자 1개 | 광고 2시간 쿨타임(타이머 표기), 무료 상자 4시간마다 별도 | `◆30` |

공통 규칙:
- 버튼 문구에 비디오 아이콘 + `Ad` + 구체적 보상(예: `▶ Ad · +$42.3K`).
- 거절/대안 버튼은 광고 버튼과 같은 크기·폰트·색 대비, 지연 없이 표시. 광고 버튼을 더 크게·더 밝게 만들지 않음.
- 보상은 `adFinished`에서만 지급하고 지급 연출(토스트/파티클). `adError`면 지급하지 않음.
- 첫 세션의 튜토리얼이 끝나기 전(약 2분)에는 보상형 제안 자체를 표시하지 않음. 단, 재방문 시 오프라인 수익 2× 제안은 예외(튜토리얼을 이미 마친 유저에게만 뜸).
- 오프라인 모드 앱(`isOfflineMode`)과 광고 불가 상태에서는 광고 버튼 비활성 + 인라인 문구 `Ad unavailable — try again later`. 팝업 금지. 젬 대안과 거절은 그대로.

### 4.2 미드게임 〔v1.1: X5, R9, R15, P10〕
- 요청 시점: ① 새 지점 오픈 연출 후 `CONTINUE`, ② **Star Review**(별 2~5개 달성 시 뜨는 결산 화면: 이번 별까지 걸린 시간, 수익, 다음 목표) `CONTINUE`.
- 다음 경우 요청 자체를 하지 않음: 세션 첫 3분, 튜토리얼 완료 전, 보상형 광고 종료 후 30초 이내.
- 그 외 빈도는 SDK에 맡김(최대 3분당 1회, `adCooldown` 오류는 정상 흐름으로 처리).
- 금지: 업그레이드·고용·탭 열기·설정·상점 클릭·이동 중 요청. Star Review/지점 전환 화면에는 보상형 제안 없음.

### 4.3 광고 안전장치 (원본 6개 유지 + 보강)
1. 동등한 거절 버튼 (위 공통 규칙)
2. 비디오 아이콘 + `Ad` 텍스트
3. 활성 화면 클린: 메인 캔버스에 광고 버튼·배너 없음. HUD Investor 배지는 광고 버튼이 아님(R3)
4. 연속 광고 금지: 보상 1개에 광고 1회, 보상형 직후 미드게임 금지(30초)
5. AdBlock·Basic Launch: 게임 절대 멈추지 않음, 효과 없는 광고 버튼 없음, 팝업 안내 금지
6. 입력 잠금: `requestAd()`부터 `adFinished`/`adError`까지 입력 차단 스피너, 시뮬레이션 정지 + `gameplayStop`, **음소거는 `adStarted`에서만**, 종료 시 복구 + `gameplayStart`. 60초 무응답 가드 타임아웃.
7. 〔v1.1〕 배너 광고는 v1에 없음(OPEN Q8).

---

## 5. 연출 (원본 유지 + 보강)
1. 지폐 스택 & 자석 회수: 테이블 옆에 지폐가 단계형으로 쌓이고 지나가면 포물선으로 빨려 들어오며 코인 피치가 연속 상승.
2. 마이크로 애니메이션: 김 파티클, 메뉴 아이콘 말풍선, 하트/별, 패드 완료 시 Overshoot Spring 팝업.
3. 마일스톤 팡파르: 조리대 Lv.10/25/50/100에 리본 + 외형 변화 + 차임. `happytime()`은 **새 지점 오픈 시에만**(문서: 아껴 쓸 것). 〔v1.1〕
4. 〔v1.1: G17〕 Web Audio 생성형 BGM(지점별 키·템포), 러시 중 템포 상승. SFX와 BGM 개별 볼륨은 범위 밖, 음소거 1개.
5. 파티클 상한 300, 화면 흔들림 최소(정보 가독성 우선).

---

## 6. UI/UX 〔v1.1: R11, R12〕
- 논리 해상도 1280×720(16:9), 레터박스. DPR 상한 2.
- 가독성 검증 크기(CrazyGames 문서 10종): 907×510, 1216×684, 1077×606, 821×462, 1366×768, 1920×1080, 1536×864, 1280×720, 800×450, 1080×607 — 모두 DPR 1에서 본문 18px+, 재화 22px+ 상당.
- HUD: 좌상 Cash, Gems, `$/s`, 별점 바 + 다음 목표 / 우상 미션 배지, Investor 배지(준비 시), 음소거, 설정/일시정지 / 하단 5탭 `UPGRADES · STAFF · CARDS · BOOST · VENUES`. 탭이 열리면 게임 정지 + `gameplayStop`, 닫으면 `gameplayStart`.
- 앱(`applicationType` = `google_play_store`/`apple_store`)에서는 HUD에 `--safe-area-inset-*` 패딩.
- 금지: 커스텀 풀스크린 버튼, 외부 링크, 교차 홍보, 앱스토어 링크, 로그인 버튼(필요 없음).
- 언어 (OPEN Q5): 영어 기본 + 한국어. `systemInfo.locale`로 선택, 미지원 로케일은 영어. 설정에서 수동 전환.

---

## 7. 기술 아키텍처
상세는 [`ARCHITECTURE.md`](ARCHITECTURE.md). 요약:
- 고정 스텝 60Hz(`FIXED_DT = 1/60`, 프레임당 최대 누적 0.25초 → 최대 15스텝), 렌더 보간. 30/60/144/165/240Hz와 지터에서 틱 단위 동일 결과.
- 시뮬레이션은 DOM이 없는 순수 모듈(Node에서 실행 가능) → 밸런스 봇·결정론 테스트·미리보기 녹화에 재사용.
- 랜덤은 시드 PRNG만, 시뮬레이션 안에서 `Date.now()`/`Math.random()` 금지. 벽시계는 주입된 `Clock`으로만.
- 세이브: `bistro_empire_save_v1` 키 하나, JSON, 스키마 버전 `v`와 마이그레이션, 15초마다 + 중요 이벤트 + `visibilitychange`/`pagehide` 시 저장. 크기 1MB 한도 대비 목표 30KB 이하.

## 8. CrazyGames SDK v3 연동 〔v1.1: R7, R10, P8〕
1. `<head>` 최상단 `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>`, `await SDK.init()`(9초 타임아웃 가드). 환경 `crazygames`/`local`이면 실제 SDK, 그 외(`disabled`, 스크립트 차단)는 스텁.
2. `loadingStart()` → 세이브 로드·에셋 준비 → `loadingStop()` → 조작 가능 시 `gameplayStart()`. 모달·탭·일시정지·광고·지점 전환·Star Review에서 `gameplayStop()`.
3. 광고: §4.
4. `game.settings.muteAudio` 존중 + `addSettingsChangeListener`.
5. Data 모듈: `SDK.data.getItem/setItem`(SDK 자체 디바운스 1초~30초). 실제 SDK 환경에서는 Data 모듈만 사용, 스텁 환경에서만 localStorage. 제출 시 "Progress save: Data module" 선택 필수.
6. `reportGameCompletedPercentage(지점 진행도)`, `setGameContext({venue, stars, cashLog10})`.
7. `systemInfo.locale`, `systemInfo.device.type`, `systemInfo.applicationType`, `game.isOfflineMode`.

## 9. 마일스톤과 QA
- 마일스톤과 작업 카드: [`MILESTONES.md`](MILESTONES.md), [`tasks/`](tasks/)
- QA 체크리스트: [`QA_CHECKLIST.md`](QA_CHECKLIST.md) / 테스트 계획: [`TEST_PLAN.md`](TEST_PLAN.md) / 스토어 에셋: [`STORE_ASSETS_PLAN.md`](STORE_ASSETS_PLAN.md)

## 10. OPEN 항목 요약
| # | 항목 | 기본값 |
|---|---|---|
| Q1 | 지점 이동 방식 | 순차 이동 + 로열티 5% |
| Q2 | 직원 상한 | Chef 4 / Runner 6 / Cashier 3 |
| Q3 | Investor 진입점 | HUD 배지 → 멈춘 모달 |
| Q4 | 아트 방식 | 혼합(캐릭터·음식 아틀라스 + 환경 코드 드로잉) |
| Q5 | 언어 | EN + KO |
| Q6 | 엔드게임 | 출시 후 시즌 프레스티지 |
| Q7 | 일일 젬 광고 점감 | 고정 25 × 5 |
| Q8 | 배너 광고 | v1 없음 |
