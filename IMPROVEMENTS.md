# Improvements & Backlog

로롱(AI)이 게임 검수·트렌드 분석 중 발견한 버그, 품질 저하 요소, 타 게임 벤치마크 아이디어를 적립하는 파일입니다. Claude Code로 개발하거나 스토어를 갱신할 때 참고용으로 읽고, 항목을 처리하면 `✅ 반영 완료`로 옮겨 날짜와 커밋을 남깁니다.

- 형식: `- **[P1]** 한 줄 제목 — 증상·근거 → 원하는 결과. (발견 YYYY-MM-DD)`
- `P1` 심사 반려·이탈로 이어지는 것 / `P2` 체감 품질 / `P3` 있으면 좋은 것
- 확실한 근거가 있는 사실만 적고, 직접 확인하지 않은 추정은 "확인 필요"로 표시합니다. 같은 내용은 중복으로 적지 않습니다.

## 🐛 버그 / 품질 저하 (Bugs & Quality Issues)

- **[P1] 구현 착수 — 저장소에 게임 코드 0줄 (M0 미착수)** — 2026-12-13 검수 시점 `mhsssshin/BistroEmpire_WEB`의 추적 파일 53개가 전부 문서·에이전트 설정이고 `.claude/commands/`까지 갖춰졌지만 `src/`·`package.json`·`index.html`이 없어 소스·빌드·SDK·QA·스토어 에셋 검수를 할 대상이 없습니다. 기획 쪽은 이미 제출 준비 수준입니다: PRD v1.1(지표 목표·0클릭 온보딩·광고 5종·SDK v3 규약), ARCHITECTURE, BALANCE, QA_CHECKLIST, STORE_ASSETS_PLAN(커버 3종·15–20초 영상·listing 초안), 태스크 카드 T01–T30. → `AGENTS.md`를 읽고 T01–T03(M0)을 먼저 구현해 “빈 지점이 2초 이내에 뜨고 `gameplayStart`가 나가며 `npm test`·`test:e2e`(E01)·`release`가 초록”인 상태를 만들고, 이어 T04–T08(M1)로 첫 서빙 10초·첫 패드 25초·첫 직원 1:30–2:30을 만족하는 Stage A 슬라이스를 확보. (발견 2026-12-13)
- **[P2] 신작 5종 중 구현 순서 — 시뮬레이션 장르라 우선 착수 권장** — 2026-11-23 CTR 지표 도입 후 통과작 8종·`New games` 350개 분석에서 5만 플레이 돌파율이 Simulation 51% > Strategy 14% > Puzzle 7%였고, 이 게임은 `Bistro Empire`(액티브-투-아이들 레스토랑 타이쿤)로 그 상위 장르에 해당합니다. 대기열의 Orbital·Inkwarden은 이미 완성 단계라 이 저장소가 “다음 신작” 중 가장 빨리 포털에 올릴 수 있는 후보입니다. → Haulerang(액션 아케이드)·marbleworks·toy-hospital·blast-topple보다 먼저 M0–M1을 진행. (발견 2026-12-13)

## ✨ 재미·트렌드 아이디어 (Fun & Benchmark Ideas)

_아직 등록된 항목이 없습니다._

## 🎨 스토어 에셋 / QA 개선 (Store & QA Polish)

_아직 등록된 항목이 없습니다._

## ✅ 반영 완료 (Done)

_아직 등록된 항목이 없습니다._
