# 김경옥 선생님 온라인 롤링페이퍼

신도중학교 김경옥 선생님의 새로운 출발을 응원하는 **칠판 & 포스트잇형** 온라인 롤링페이퍼입니다.

- 라이브 주소: https://rolling-paper-kim-kyungok.vercel.app/
- 대상: 선생님·교직원 12분이 링크를 열어 포스트잇을 남기는 공개 페이지
- 관리자(총괄) PIN: `1234`

![완성 미리보기](screenshots/rolling-paper-sample.png)

## 기능

- 칠판 헤더 `★ 선생님의 새로운 출발을 응원합니다 ★` / `To. 김경옥 선생님 | 신도중학교` / `현재 N / 12개의 마음이 모였어요`
- 12칸 포스트잇 보드 — 빈 자리는 점선 자리 표시로 보이고, 클릭하거나 `＋ 포스트잇 남기기` 버튼으로 작성
- 파스텔 6색(노랑·분홍·하늘·민트·살구·연보라), 위쪽 반투명 테이프, 살짝 기울어진 각도
- 작성자 / 응원 메시지 / 색상 / 선택 4자리 비밀번호로 글 남기기
- 내 글이나 관리자 PIN(`1234`)으로 수정·삭제 (이 기기에서 남긴 글은 기기 기억으로 바로 수정 가능)
- 5초마다 자동 새로고침으로 다른 사람이 남긴 글도 실시간에 가깝게 반영
- `🖨️ 인쇄 / PDF 저장` — A4 가로 한 장에 칠판이 꽉 차게 인쇄 (`screenshots/rolling-paper-print-sample.pdf`)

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
screenshots/         완성 화면 · 인쇄 PDF 예시
vercel.json
```

## Supabase

프로젝트 `fvblpwccgmsojycfdwqs` (기존 `sports-festival-scoreboard` 프로젝트) 의 `public` 스키마에
`rolling_paper_notes` 테이블, `rolling_paper_notes_public` 뷰, `rp_create_note` / `rp_update_note` /
`rp_delete_note` 함수를 만듭니다. PIN은 뷰에 노출되지 않고 RPC에서만 검증합니다.

## 로컬 미리보기

```bash
python3 -m http.server 5173 --directory public
```
