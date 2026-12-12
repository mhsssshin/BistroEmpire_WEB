# Product Requirements Document (PRD): Bistro Empire — Street to Skyline

**Document Purpose:** 크레이지게임즈(CrazyGames) 공식 수익화 데이터에서 최상위 평균 플레이 시간(14~17분), 높은 D1 리텐션(7.4~7.5%), 최다 자발적 보상형 광고 노출을 기록하는 **액티브-투-아이들 하이브리드 타이쿤·경영 시뮬레이션** 장르의 고퀄리티 캐시카우(Cash Cow) 게임 상세 기획서입니다.  
**Target Platform:** CrazyGames (Desktop Web & Mobile Web, 16:9 Responsive)  
**Target Rating:** PEGI 12  
**Target Tech Stack:** TypeScript + Vite + HTML5 Canvas 2D (Crisp 2.5D Top-Down Vector/Tile Renderer) + Web Audio API + CrazyGames HTML5 SDK v3  

## 1. 제품 개요 및 캐시카우 수익화 전략

### 1.1 한 줄 컨셉 (High-Concept Pitch)
**"작은 길거리 푸드 카트에서 직접 요리하고 서빙하며 시작해, 직원을 고용하고 병목(조리·배달·결제)을 최적화하며 루프탑·스카이라인 파인다이닝 프랜차이즈 제국으로 키워내는 액티브-투-아이들 레스토랑 타이쿤."**

### 1.2 왜 이 장르가 크레이지게임즈 최강 캐시카우인가?
[CrazyGames Midcore/Simulation 수익화 가이드](https://docs.crazygames.com/resources/monetizing-midcore-idle/) 데이터에 따르면, 깊은 경제·성장 루프를 가진 시뮬레이션·전략·타이쿤 장르는 평균 플레이 시간 **14~17분**, D1 리텐션 **7.4~7.5%**(플랫폼 평균 6.7% 상회)를 기록하며, 상위 타이틀은 플레이당 **8~21회**의 광고 노출(이 중 상당수가 자발적 보상형 광고)을 달성합니다.
- **초반 1분 전환율(Conversion) 극대화:** 정적인 숫자만 누르는 구식 클리커가 아니라, 처음 2분간 플레이어가 직접 캐릭터를 조종해 음식을 나르고 지폐 더미를 줍는 **액티브 아케이드 손맛**으로 이탈을 방지합니다.
- **자연스러운 자동화 및 병목 경영:** 2분 이후 셰프·서빙 로봇/직원·캐셔를 고용하면 자동으로 수익이 쌓이며, 플레이어는 "어디가 막혀서 돈이 덜 벌리는가(조리 속도 vs 테이블 수 vs 서빙 속도)"를 해결하는 중독성 높은 경영 루프에 빠집니다.
- **장기 리텐션(D1/D7) 장치:** 5단계 매장 확장(프랜차이즈 프레스티지), 매니저 카드 수집, **오프라인 수익(Offline Earnings)**을 통해 다음 날 다시 접속하게 만듭니다.

## 2. 핵심 게임플레이 루프 및 온보딩

### 2.1 액티브 → 자동화 → 프랜차이즈 3단계 루프
1. **Stage A — 액티브 시작 (0~2분):**
   - 플레이어(사장님 캐릭터)를 이동해 그릴에서 완성된 요리를 집어 손님 테이블로 서빙하고, 테이블 위에 쌓인 지폐를 밟아 즉시 회수합니다.
   - 바닥의 빛나는 건설 패드(Unlock Pad, 예: `$50`) 위에 서 있으면 지폐가 주르륵 빨려 들어가며 새 테이블, 새 조리대, 직원이 실시간으로 해금됩니다.
2. **Stage B — 병목 최적화 및 러시 타임 (2~12분):**
   - **Chef(조리)**, **Runner(서빙)**, **Cashier(결제)** 직원을 고용·강화해 완전 자동화 매장을 구축합니다.
   - 3분마다 **VIP Food Critic / Lunch Rush** 이벤트가 발생해 30초간 손님 유입과 팁이 2배로 증가합니다.
3. **Stage C — 프랜차이즈 확장 & 프레스티지 (12분+):**
   - 매장 별점 5개와 목표 매출 달성 시 다음 지점(Venue 2~5)을 오픈합니다. 매장을 열 때마다 영구 **Golden Star 배율**이 누적되고 신규 메뉴·인테리어가 해금됩니다.

### 2.2 1클릭 즉시 진입 온보딩 (Zero-Friction)
- 타이틀 화면 자체가 첫 번째 길거리 매장(Venue 1: Street Cart)이며, 중앙 `OPEN SHOP` 버튼 1클릭(또는 이동 키 입력 즉시)으로 플레이가 시작됩니다.
- 첫 15초 동안 바닥에 노란 유도 화살표가 **그릴 → 손님 테이블 → 지폐 회수 → 테이블 2 해금 패드(`$30`)** 순서로 자연스럽게 안내하며, 장문 튜토리얼 팝업을 배제합니다.

### 2.3 조작 체계 (Desktop & Mobile)

| 입력 장치 | 사장님 이동 | 상호작용 (집기/서빙/건설) | 매장 관리 / 업그레이드 패널 | 일시정지 |
| :--- | :--- | :--- | :--- | :--- |
| 데스크톱 | `W A S D` / 방향키 또는 마우스 드래그 | 해당 구역 접근 시 **완전 자동 수행** | 하단 탭 클릭 또는 `U`(업그레이드), `S`(직원) | `P` / `Esc` |
| 모바일 터치 | 화면 어디서나 플로팅 가상 조이스틱 | 접근 시 **완전 자동 수행** | 하단 대형 탭 아이콘 탭 | 상단 `\|\|` |

- **필수 처리:** 방향키/`Space` 스크롤 방지(`e.preventDefault()`), 모바일 `touch-action: none`.

## 3. 경제 시스템, 5단계 매장 및 성장 설계

### 3.1 이중 재화 구조 (Soft & Premium Economy)
- **Cash (`$`, 소프트 재화):** 손님 서빙, 팁, 오프라인 수익으로 획득. 조리대 레벨업, 테이블 확장, 직원 고용에 사용. 지수 스케일링(`1K, 1M, 1B, 1T`) 포맷 적용.
- **Gems (`◆`, 프리미엄 재화):** 일일 미션, 매장 별점 달성, 마일스톤 업적, 일일 제한 보상형 광고(최대 5회/일)로 획득. 매니저 카드 상자, 영구 글로벌 배율, 부스트 구매에 사용(**보상형 광고의 완전한 인게임 대안** 역할).

### 3.2 5단계 프랜차이즈 매장 (Venues)

| 지점명 | 테마 팔레트 | 해금 메뉴 (4슬롯) | 기본 수익 배율 |
| :--- | :--- | :--- | :--- |
| **1. Sunny Street Cart** | 따뜻한 우드 + 머스타드 옐로우 | Skewers, Tacos, Lemonade, Churros | `1×` |
| **2. Cozy Corner Diner** | 크림 타일 + 체리 레드 | Smash Burger, Fries, Milkshake, Apple Pie | `4×` |
| **3. Neon Night Market** | 딥 인디고 + 앰버 랜턴 | Ramen, Dumplings, Takoyaki, Matcha Boba | `16×` |
| **4. Harbor Sushi Bar** | 아쿠아 슬레이트 + 코랄 | Salmon Nigiri, Tempura, Udon, Mochi | `65×` |
| **5. Skyline Grand Bistro** | 대리석 화이트 + 샴페인 골드 | Truffle Steak, Lobster, Vintage Mocktail, Soufflé | `250×` |

### 3.3 업그레이드 및 병목 밸런싱 공식
플레이어가 매 20~40초마다 의미 있는 업그레이드를 누를 수 있도록 비용과 수익 곡선을 설계합니다.
- **조리대 레벨업 비용:** `Cost(Lv) = BaseCost * 1.15^Lv`
- **조리대 메뉴 단가:** `Price(Lv) = BasePrice * (1 + 0.25 * Lv) * MilestoneMultiplier` (Lv.10, 25, 50, 100 도달 시 수익 `2×` 점프 및 조리대 외형 업그레이드!)
- **직원 업그레이드:** 고용 인원(최대 6명/매장), 이동 속도(Lv.10), 동시 운반량(`1 → 5개`), 조리 속도(Lv.10).
- **매니저 & 장비 카드(Supply Crate):** Common / Rare / Epic 등급 12종 카드. 중복 획득 시 합성(Lv.1 → Lv.5)해 전 지점 영구 패시브 보너스 제공(예: 팁 확률 +15%, 즉시 조리 확률 +10%).

### 3.4 오프라인 수익 (Offline Earnings — 리텐션 핵심)
- 마지막 저장 시각(`lastSavedAt`)과 현재 시각의 차이를 계산(최소 5분 이상 경과, 최대 8시간 캡)해 부재중 누적 수익을 계산합니다.
- 재접속 시 모달을 띄워 **기본 1× 즉시 수령** 또는 **보상형 광고 시청으로 2× 수령**을 선택하게 합니다.

## 4. 캐시카우 수익화 및 크레이지게임즈 광고 QA 완벽 준수 규격

크레이지게임즈 [Advertisement Requirements](https://docs.crazygames.com/requirements/ads/)와 [Midcore/Idle 수익화 모범 사례](https://docs.crazygames.com/resources/monetizing-midcore-idle/)를 결합해, **QA 반려 위험 0%**로 최대 RPM(1,000플레이당 수익)을 끌어냅니다.

### 4.1 동적 스케일링 보상형 광고 5종 (Voluntary High-RPM Placements)

| 보상형 광고 항목 | 노출 위치 (전투/활성 화면 차단 금지) | 동적 스케일링 보상 공식 | 쿨타임 / 일일 캡 | 비광고 대안 (필수) |
| :--- | :--- | :--- | :--- | :--- |
| **1. 2× Profit & Speed Boost** | 하단 `BOOST` 드로어 내부 | 5분간 매장 전체 수익·이동 속도 `2×` (최대 15분 누적 가능) | 상시(누적 15분 캡) | `15 Gems`로 동일 5분 부스트 구매 |
| **2. Cash Investor Drop** | 우측 상단 알림 아이콘 클릭 시 열리는 모달 | **현재 분당 수익 × 8분치 Cash** (레벨 1~50 전 구간 체감 가치 유지) | 4분 쿨타임 (타이머 표기) | `20 Gems`로 즉시 투자 유치 또는 동일 스타일 `DECLINE` |
| **3. 2× Offline Earnings** | 5분 이상 부재 후 재접속 모달 | 오프라인 누적 Cash `2×` | 재접속 시 1회 | 동일 크기·색상의 `CLAIM 1×` 버튼 |
| **4. Daily Free Gems** | 상점(`SHOP`) 탭 내부 | `+25 Gems` 지급 | 일일 최대 5회 (`3/5` 표기) | 일일 미션/업적으로 무료 획득 가능 |
| **5. Manager Supply Crate** | 매니저(`CARDS`) 탭 내부 | 매니저/장비 카드 1회 뽑기 | 2시간 쿨타임 (무료 1회/4시간) | `30 Gems`로 동일 상자 개봉 |

### 4.2 Midgame 광고 배치
- **호출 시점:** 새로운 프랜차이즈 지점 오픈(Venue Transition) 또는 하루 영업 결산(Day Milestone Summary)에서 `CONTINUE` 클릭 시에만 호출(SDK가 최대 3분당 1회 자동 페이싱).
- **절대 금지:** 조리대 업그레이드, 직원 고용, 설정/상점 탭 클릭, 캐릭터 이동 중 Midgame 광고 호출 금지.

### 4.3 QA 반려 방지 6대 안전장치
1. **동등한 거절 버튼:** 모든 보상형 광고 모달에서 `CLAIM 1×`, `DECLINE`, `CLOSE` 버튼은 광고 시청 버튼과 **동일한 크기·폰트·색상 대비**로 지연 없이 즉시 클릭 가능해야 합니다.
2. **명확한 광고 아이콘:** 모든 보상형 버튼에 비디오 아이콘 + `Ad` 텍스트를 명시합니다.
3. **활성 화면 클린 유지:** 플레이어가 캐릭터를 조종하는 메인 캔버스 위에는 광고 버튼이나 배너를 띄우지 않고, 반드시 일시정지된 모달/드로어 안에서만 제안합니다.
4. **연속 광고 금지:** 단일 보상에 광고 2회 시청 요구 금지, Rewarded 광고 직후 Midgame 광고 연달아 호출 금지.
5. **AdBlock & Basic Launch 대응:** 광고가 비활성화되었거나 `adError`가 발생해도 게임이 절대 멈추지 않으며, 먹통 광고 버튼이 남지 않도록 `Ad unavailable — try again later` 안내와 Gems 대안 버튼만 깔끔하게 유지합니다.
6. **광고 요청 중 입력 잠금:** `requestAd()` 호출부터 `adFinished`/`adError`까지 입력 차단 스피너 표시, `adStarted`에서 오디오 음소거 및 시뮬레이션 정지, 종료 시 복구.

## 5. 타격감 및 시청각 연출("Game Juice")

타이쿤 게임의 완성도는 "돈이 쌓이고 매장이 살아 움직이는 쾌감"에서 결정됩니다.
1. **물리적 지폐 스택 & 자석 회수:** 손님이 결제를 마치면 테이블 옆에 초록 지폐 다발이 물리적으로 쌓이고, 플레이어가 지나가면 포물선을 그리며 캐릭터에게 빨려 들어가면서 경쾌한 캐시 레지스터/코인 피치 상승 효과음이 울립니다.
2. **요리·손님 마이크로 애니메이션:** 조리대 위의 김(Steam) 파티클, 손님 머리 위의 직관적 메뉴 아이콘 말풍선, 만족 시 하트/별 이펙트, 건설 패드 완료 시 탄성 팝업(`Overshoot Spring Scale`) 애니메이션.
3. **마일스톤 팡파르:** 조리대 Lv.10/25/50 달성 시 황금빛 리본 이펙트 + 업그레이드 외형 변화 + 경쾌한 차임벨, 새 프랜차이즈 오픈 시 `SDK.game.happytime()` 호출.

## 6. UI/UX, 반응형 레이아웃 및 현지화 규격

- **논리 해상도:** `1280 × 720` (16:9). 데스크톱 비전체화면(`821×462`, `907×510`), 전체화면(`1920×1080`), 모바일(`800×450`) 및 `devicePixelRatio: 1`에서 숫자와 아이콘이 뭉개지지 않도록 굵은 라운드 산세리프 폰트(본문 `18px+`, 재화 수치 `22px+`)를 사용합니다.
- **HUD 배치:**
  - 상단 좌측: 보유 Cash(`$12.4K`), 보유 Gems(`◆ 85`), 초당 수익(`$420/s`), 현재 지점 별점 진행 바.
  - 상단 우측: 미션 배지, **음소거 토글 버튼(필수)**, 설정/일시정지 버튼.
  - 하단 바: `UPGRADES`, `STAFF`, `CARDS`, `BOOST`, `VENUES` 5개 깔끔한 아이콘 탭(열려 있을 때 게임 일시정지 또는 반투명 사이드 패널).
- **금지 요소:** 커스텀 풀스크린 버튼 금지, 외부 게임 홍보 및 앱스토어 링크 금지.
- **언어 및 등급:** 영어(English) 기본 필수(`SDK.user.systemInfo.locale` 기반 로케일 감지 및 영어 폴백), 전 연령 친화적 요리·경영 테마로 **PEGI 12** 완벽 준수.

## 7. 기술 아키텍처 및 프로젝트 구조

### 7.1 주사율 독립 시뮬레이션 & 안정적 빅넘버 처리
- **고정 타임스텝:** `FIXED_DT = 1 / 60`, `MAX_FRAME_DT = 0.05s`. 60Hz, 144Hz, 165Hz 환경에서 직원 이동 속도, 조리 시간, 손님 스폰 간격, 부스트 타이머가 100% 동일하게 동작합니다.
- **경량 AI 상태 머신 (`AgentAI.ts`):**
  - `Chef`: 주문 대기 → 조리 진행 바 → 카운터 배치.
  - `Runner`: 완성 요리 픽업 → 빈 손님 테이블 배달 → 테이블 지폐 회수.
  - `Customer`: 입장 → 빈 좌석 착석 → 주문 → 식사 → 지폐/팁 드롭 후 퇴장.
- **숫자 포맷터:** IEEE 754 `number` 범위(최대 `1e308`)를 안전하게 활용하며, UI 표시는 `K, M, B, T, Qa, Qi` 단위로 간결하게 반올림 포맷합니다.

### 7.2 프로젝트 디렉토리 구조
```text
bistro-empire-tycoon/
├── index.html                   # CrazyGames SDK v3 <script> 최상단 로드
├── package.json
├── tsconfig.json
├── vite.config.ts               # base: './' 상대 경로 빌드 필수
├── README.md
├── .gitignore
└── src/
    ├── main.ts                  # SDK.init() -> SaveManager.load() -> OfflineCalc -> Engine.start()
    ├── core/
    │   ├── Engine.ts            # 60Hz Fixed-Timestep + 16:9 ResizeObserver + Camera Pan
    │   ├── InputManager.ts      # 키보드 + 마우스 드래그 + 모바일 가상 조이스틱
    │   ├── AudioManager.ts      # Web Audio 지글거림/코인/차임/팝업 신스 + 음소거 연동
    │   └── SaveManager.ts       # CrazyGames SDK.data 자동저장(15초 주기) + Offline Timestamp
    ├── sdk/
    │   └── CrazyGamesAdapter.ts # SDK v3 래퍼 (local / crazygames / disabled / AdBlock)
    ├── game/
    │   ├── EconomyEngine.ts     # 지수 비용/수익, 동적 스케일링 보상, 오프라인 수익 계산
    │   ├── BistroWorld.ts       # 조리대, 테이블, 건설 패드, 지폐 스택, VIP 러시 이벤트
    │   ├── AgentAI.ts           # 플레이어, Chef, Runner, Cashier, Customer 상태 머신
    │   └── data/                # venues.ts, stations.ts, cards.ts, missions.ts, locales.ts
    └── ui/
        ├── BistroRenderer.ts    # 2.5D 탑다운 벡터 매장, 말풍선, 지폐 파티클, 진행 바
        └── TycoonModals.ts      # 업그레이드/직원/카드/부스트/오프라인 정산/광고 스피너
```

## 8. CrazyGames HTML5 SDK v3 연동 명세

[CrazyGames SDK v3 공식 문서](https://docs.crazygames.com/sdk/intro/) 규격을 따릅니다.
1. **초기화:** `<head>` 최상단에 `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>` 삽입 후 `await window.CrazyGames.SDK.init()` 완료 대기.
2. **라이프사이클:** 로딩 구간 `loadingStart()` / `loadingStop()`, 매장 액티브 플레이 중 `gameplayStart()`, 모달/상점/오프라인 정산/일시정지 시 `gameplayStop()`, 신규 지점 오픈 및 별점 5개 달성 시 `happytime()` 호출.
3. **광고 처리:** `SDK.ad.requestAd("midgame" | "rewarded", callbacks)` 호출 즉시 입력 차단 스피너 표시, `adStarted`에서 오디오 음소거 및 시뮬레이션 정지, `adFinished` 및 `adError`에서 해제·복구.
4. **클라우드 세이브:** 키 `bistro_empire_save_v1`에 현재 지점, Cash, Gems, 조리대·직원 레벨, 매니저 카드, 일일 광고 카운터, `lastSavedAt` 타임스탬프, 음소거 설정을 JSON으로 `SDK.data.setItem()` / `getItem()`에 15초마다 자동 저장(및 업그레이드/지점 전환 시 즉시 저장).

## 9. 개발 마일스톤 및 CrazyGames QA 체크리스트

### 9.1 에이전트 구현 마일스톤
1. **Milestone 1 (Active Kitchen Core):** Vite + TS 세팅, 60Hz 고정 타임스텝, 사장님 이동, 그릴 조리·서빙·지폐 스택 회수, 건설 패드 해금 루프 구현.
2. **Milestone 2 (Automation & Economy):** Chef/Runner/Cashier AI 상태 머신, 4종 메뉴 조리대 및 Lv.10/25/50 마일스톤 배율, VIP Rush 이벤트, Web Audio 효과음 및 파티클 연출 구현.
3. **Milestone 3 (5 Venues, Cards & Offline):** 5개 프랜차이즈 지점 전환, 매니저 카드 상자 & 합성, 일일 미션, 오프라인 수익 계산, 영어/로케일 시스템, 모바일 터치 조이스틱 구현.
4. **Milestone 4 (SDK v3 & Monetization Hardening):** `CrazyGamesAdapter.ts` 통합, 동적 스케일링 보상형 광고 5종 및 AdBlock/Basic Launch 폴백 테스트, `144Hz` 속도 검증, `821×462` UI 가독성 검증, `dist/` ZIP 패키징.

### 9.2 최종 QA 통과 체크리스트
- [ ] 초기 다운로드 20MB 이하, 전체 250MB 이하, 파일 수 1,500개 이하, 모든 에셋이 상대 경로(`./`)인가?
- [ ] `60Hz`와 `144Hz` 환경에서 캐릭터·직원 이동, 조리 시간, 수익 증가 속도가 완전히 동일한가?
- [ ] `821×462`, `907×510`, `1920×1080`, `800×450` 화면에서 하단 탭·재화 HUD·모달이 겹치거나 잘리지 않는가?
- [ ] 1클릭 진입 후 10초 이내에 첫 서빙과 지폐 회수의 즉각적인 재미를 제공하는가?
- [ ] 커스텀 풀스크린 버튼, 외부 게임 링크, 앱스토어 링크가 완전히 없는가?
- [ ] 영어 UI가 기본 적용되며 PEGI 12 기준을 충족하는가?
- [ ] AdBlock 활성화 및 Basic Launch(광고 비활성화) 상태에서 게임 멈춤이나 먹통 보상형 버튼이 없는가?
- [ ] 모든 보상형 광고 모달에서 `CLAIM 1×`, `DECLINE` 버튼이 광고 버튼과 동등한 크기·스타일로 즉시 노출되는가?
- [ ] CrazyGames Preview Tool에서 `loadingStart/Stop`, `gameplayStart/Stop`, `requestAd`, `SDK.data` 클라우드 세이브가 에러 없이 동작하는가?
