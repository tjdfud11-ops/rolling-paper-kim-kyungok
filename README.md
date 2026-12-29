# 김경옥 선생님 온라인 롤링페이퍼

신도중학교 김경옥 선생님의 새로운 출발을 응원하는 **칠판 & 포스트잇형** 온라인 롤링페이퍼입니다.

- 라이브 주소: https://rolling-paper-kim-kyungok.vercel.app/
- 대상: 선생님·교직원 12분이 링크를 열어 포스트잇을 남기는 공개 페이지
- 관리자(총괄) PIN: `1234`

![완성 미리보기](screenshots/rolling-paper-sample.png)

## 기능

- 칠판 헤더 `★ 선생님의 새로운 출발을 응원합니다 ★` / `To. 김경옥 선생님 | 신도중학교` / `현재 N / 12개의 마음이 모였어요`
- 12칸 포스트잇 보드 — 빈 자리는 번호가 붙은 점선 자리 표시로 보이고, **원하는 번호 칸을 누르면 그 자리에 바로 붙습니다**(1~12번 자리 지정). `＋ 포스트잇 남기기` 버튼은 첫 번째 빈 자리를 기본으로 열고, 작성 창에서 다른 빈 자리로 바꿀 수도 있습니다. 12칸이 다 차면 다음 빈 번호로 이어집니다.
- 자리 번호는 DB(`slot_index`)에 저장되어, 중간 자리가 비어 있어도 새로고침 후에도 각 포스트잇이 원래 자리에 그대로 남습니다. 수정할 때 빈 자리로 옮길 수도 있습니다.
- 파스텔 6색(노랑·분홍·하늘·민트·살구·연보라), 위쪽 반투명 테이프, 살짝 기울어진 각도
- 작성자 / 응원 메시지 / 색상 / 선택 4자리 비밀번호로 글 남기기
- 내 글이나 관리자 PIN(`1234`)으로 수정·삭제 (이 기기에서 남긴 글은 기기 기억으로 바로 수정 가능)
- 5초마다 자동 새로고침으로 다른 사람이 남긴 글도 실시간에 가깝게 반영
- `🖨️ 인쇄 / PDF 저장` — A4 가로 한 장에 칠판이 꽉 차게 인쇄 (`screenshots/rolling-paper-print-fixed.pdf`)
  - A4 가로(297×210mm)의 아래 여백 없이 칠판이 페이지 끝까지 차고, 3행 포스트잇이 남는 높이를 똑같이 나눠 채웁니다. 인쇄용 글씨도 크게(긴 글 9.2pt·중간 글 11.8pt·짧은 글 13.5pt) 조판됩니다.
  - 포스트잇 높이는 고정하지 않아 긴 글도 잘리지 않고 끝까지 보입니다(내용에 맞춰 카드가 늘어남). 한 장에 다 들어가지 않을 만큼 길면 포스트잇 단위로 다음 장에 자연스럽게 이어집니다.

## 구조

```
public/
  index.html
  config.js        Supabase 주소·공개(anon) 키
  css/style.css
  js/api.js        REST/RPC 데이터 레이어
  js/app.js        UI 로직
supabase/
  rolling_paper.sql   테이블·공개 뷰·PIN 검증 RPC (SQL Editor에서 실행)
screenshots/         완성 화면 · 인쇄 PDF/PNG 예시 (12개 글이 다 찬 인쇄 결과)
vercel.json
```

## Supabase

프로젝트 `fvblpwccgmsojycfdwqs` (기존 `sports-festival-scoreboard` 프로젝트) 의 `public` 스키마에
`rolling_paper_notes` 테이블(`slot_index` 자리 번호, `slot_index` 부분 유니크 인덱스 포함), `rolling_paper_notes_public` 뷰,
`rp_create_note` / `rp_update_note` / `rp_delete_note` 함수를 만듭니다. PIN은 뷰에 노출되지 않고 RPC에서만 검증합니다.
`rp_create_note`는 지정한 `p_slot_index`가 비어 있으면 그 자리에, 이미 찼거나 비어 있으면 가장 낮은 빈 번호(1, 2, 3…)에 저장합니다.

## 로컬 미리보기

```bash
python3 -m http.server 5173 --directory public
```
