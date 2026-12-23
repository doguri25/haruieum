# 하루이음 (스마트 전자칠판)

교실 전자칠판용 시간표·종·판서·알림장 앱입니다. Tauri 2 + Vite + TypeScript (일렉트론 v1.6.11 에서 옮겨 옴).
3.0.0 부터 저장소는 https://github.com/doguri25/haruieum 입니다 (2.x 까지는 doguri25/smartboard-v2).

## 현재 상태: v3.0.0 — 하루이음 Aurora (새 화면)
- 1단계: Tauri 창에서 기존 앱 실행
- 2단계:
  - 인라인 스크립트 → `src/legacy-app.js` 로 분리 (기능 변경 없음)
  - 두 번 정의돼 있던 함수 8개 정리, 일렉트론 전용 코드 제거
  - Tailwind·아이콘을 CDN 대신 앱에 포함 → 인터넷 없이도 화면이 뜸 (폰트는 아직 CDN)
  - 창 크기에 따라 앱 전체가 같은 비율로 줄어들도록 배율 적용 (`src/responsive.css`)
  - '항상 위' 버튼을 Tauri 창 API로 연결
  - 깃허브 액션으로 윈도우 설치 파일(exe) 자동 빌드 (`.github/workflows/build-windows.yml`)
  - 떠 있는 팝업(팝업 노트·타이머·소음 측정기·학습 약속) 드래그 이동, 오른쪽 아래 손잡이로 크기 조절,
    위치·크기 기억 (`src/floating.ts`, `src/floating.css`)
- 3단계:
  - 저장을 localStorage 에서 **파일**로 교체 (`src/storage.ts` ↔ Rust `save_store`)
    - 종류별로 파일을 나눔: settings / board / notice / saved-boards / popup-note
    - 입력 후 0.4초 멈추면 저장, 임시 파일에 쓴 뒤 교체(원자적), 직전 내용은 `.bak` 으로 보관
    - 파일이 깨져 있으면 `.bak` 에서 자동 복구, 창을 닫을 때 저장 안 된 것을 먼저 씀
    - 처음 실행 시 v1(일렉트론) 저장 파일이 있으면 자동으로 가져옴
  - 알림 모드에서 사진·글자 크기·지우기 조작 시 판서가 덮어써지던 버그 수정
  - 알람 소리: 'MP3 찾기' 버튼으로 파일 선택 → 앱 데이터 폴더로 복사 → 기본음/사용자 소리 재생 (`src/alarm-audio.ts`)
- 4단계: 판서 편집기를 TipTap 으로 교체 (`src/board-editor.ts`, `src/board-editor.css`)
  - 글꼴·크기·색이 **선택한 글자에만** 적용됨 (선택이 없으면 판서 전체의 기본 글꼴·크기 변경)
  - 사진: 모서리 손잡이로 크기 조절, 정렬(왼쪽/가운데/오른쪽), ±10%, 드래그 앤 드롭·붙여넣기 삽입
  - 글꼴 파일을 앱에 포함 (주아·나눔고딕·나눔명조·손글씨·감자꽃) → 오프라인에서도 같은 모양
  - 메이플스토리체 추가: 넥슨 배포 파일 2개를 `public/fonts/` 에 넣으면 적용 (README.txt 참고)
  - 되돌리기(Ctrl+Z), 굵게(Ctrl+B), 기울임(Ctrl+I), 밑줄(Ctrl+U), 표(열 너비 드래그 조절), 목록("1. ", "- " 입력)
- 5단계:
  - 날씨를 **기상청 단기예보 + 에어코리아**(공공데이터포털, 국내 서버)로 교체 (`src/weather.ts`, `src/regions.ts`)
    - 지역은 시/도 → 시/군/구 선택(전국 229곳 내장), 기상청 격자 좌표는 자동 계산
    - 날씨 창 ⚙ 에 공공데이터포털 인증키를 한 번 넣으면 됨 (아래 "API 키 준비" 참고)
  - 유튜브 **앱 안 검색 + 바로 재생** (`src/youtube.ts`): 검색 결과 12개를 썸네일로 보여주고 누르면 재생.
    주소 붙여넣기는 키 없이 재생. 검색은 유튜브 창 🔑 에 YouTube Data API 키 필요
  - 외부 API 는 Tauri http 플러그인으로 호출(브라우저 CORS 제약 없음). 허용 주소는 `src-tauri/capabilities/default.json`
- 6단계:
  - 앱이 다른 창 밑에 있거나 최소화돼도 타이머·알람이 정확히 울림 (`src/host.ts`, `src-tauri/src/lib.rs`)
    - 웹뷰의 setInterval 은 창이 가려지면 브라우저가 느리게 돌려서 생기던 문제. 시계를 Rust 스레드가 1초마다 보내는 이벤트로 돌림
    - 타이머는 남은 초를 세지 않고 '종료 시각'에서 계산 → tick 이 늦어도 실제 시간과 일치
    - 절전 등으로 몇 분이 통째로 빠져도, 그 사이 시각의 알람을 순서대로 울림(최대 10분)
    - 알람 팝업이 뜰 때 창을 앞으로 가져옴
  - 가로 메뉴에 팅커벨·아이스크림 버튼 추가. 누르면 기본 브라우저가 아닌 **앱 자체 창(최대화)** 으로 열림
    (사이트가 iframe 삽입을 막는 경우가 많아 별도 창을 씀. 로그인은 앱과 같은 프로필에 유지됨). 도구 설정에서 숨길 수 있음
- v2.1.0:
  - **디자인 테마 5종** (`src/skins.css`, `src/skins.ts`): 밝은 기본·다크·칠판·파스텔·종이 노트. 환경설정 → 디자인 테마.
    회색 계열 색·모서리·그림자를 전부 CSS 변수로 묶고 `tailwind.config.js` 에서 연결. 강조색·바탕색·판넬색 설정은 그 위에 덧입혀짐
  - **가로 도구 메뉴 자동 맞춤** (`src/fit.ts`): 버튼 전체 너비가 남은 공간보다 크면 비율로 줄이고, 여유가 있으면 1.25배까지 키움
  - **자동 업데이트** (`src/updater.ts`, Rust `check_update`/`install_update`): 아래 "자동 업데이트 운영" 참고
  - **버전 정보 자동화** (`src/version.ts`, `src/changelog.json`): 로고를 누르면 현재 버전과 변경 이력이 자동 표시.
    새 버전은 `node scripts/bump.mjs 2.3.0 "제목" "변경1" "변경2"` 로 올림 (package.json·tauri.conf.json·Cargo.toml·changelog 동시 갱신)
- v2.2.0:
  - 학습 약속 팝업도 크기 조절 (`src/floating.ts` — scale 모드)
  - 열고 닫는 효과·클릭 효과 (`src/motion.ts`, `src/motion.css`): 모달·떠 있는 창이 살짝 커지며 열리고 작아지며 닫힘.
    기존 코드가 `.active/.hidden` 을 바로 바꾸므로 MutationObserver 로 닫히는 순간을 잡아 `.closing` 을 잠깐 붙임. 버튼은 눌림(scale)+물결(ripple)
  - 디자인 다듬기 (`src/polish.css`): 유리 느낌 머리글, 도구 버튼 하이라이트, 시간표 현재 교시 강조, 떠 있는 창 손잡이 표시, 입력칸 초점 링
  - 판서 글꼴 변경 버그: 드래그 선택 뒤 글꼴 상자를 누르면 브라우저가 선택을 푸는 경우가 있어, 마지막 선택 범위를 기억해 두었다가 적용 (`src/board-editor.ts` lastRange)
- v2.2.1:
  - **창 닫기 버그 수정**: 닫기 전에 저장을 마치려고 close 를 가로챈 뒤 `destroy()` 로 닫는데, `core:window:allow-destroy` 권한이 빠져 있어
    X 버튼이 듣지 않았음 (`src-tauri/capabilities/default.json`, `src/main.ts`). 저장이 3초 넘게 걸려도 닫히도록 함
  - 학습 약속 묶음 상자의 테두리·그림자 제거 (안의 알약에만 적용)
  - 머리글 테마 연동: `--sk-header-*` 변수 (`src/skins.css`) 를 `src/polish.css` 에서 사용
  - 테마 추가: 오션(진한 바다색 다크), 모노(흑백 미니멀·평면 버튼), 라벤더(연보라), 그라파이트(흑연색 다크) — 총 9종
- v2.2.2:
  - 판서 도구 모음 둘레의 검정/흰 선 제거: 색 없이 `border` 만 쓴 곳의 기본 테두리색(DEFAULT)이 테마 매핑에서 빠져
    currentColor 로 그려지던 것 (`tailwind.config.js` borderColor.DEFAULT → `--sk-line`)
  - 테마 추가: 선셋(복숭아·코랄 그라데이션) — 총 10종
- v2.2.3: 학습 약속 팝업은 아래·왼쪽이 고정된 채 위로 자라므로 손잡이를 오른쪽 위로 옮기고, 가로·세로 끈 거리의 평균으로 배율 계산 (`src/floating.ts`)
- v2.3.0:
  - 급식 알레르기 표시 (`src/lunch.ts`): NEIS 식단의 "(1.2.5.)" 번호를 읽어, 급식 창 ⚠ 에서 체크한 재료가 든 메뉴를 붉게 + 재료 배지로 표시.
    체크하지 않은 번호는 숨김. 저장 키 `smartBoardAllergens`
  - 급식·학교 검색을 Tauri http 플러그인 경유로 전환 (허용 주소에 open.neis.go.kr 추가)
  - 시간표 제목 `whitespace-nowrap` + 볼륨 슬라이더가 줄어들 수 있게, 교시/시간/과목 글자 한 단계 키움
- v2.4.0:
  - 날씨 3일 예보 (`src/weather.ts` daily): 단기예보에서 날짜별 TMX/TMN·대표 하늘·가장 심한 강수형태·최대 강수확률
  - 유튜브를 모달에서 떠 있는 창(`#floating-youtube`, box 모드)으로 전환. 처음엔 화면 가운데(`centerFirst`), 이후 위치·크기 기억
  - 판서 ↔ 알림 전환 효과(`sb-mode-out/in`) + 모드별 스크롤 위치 저장(`smartBoardScroll_board/notice`), 포커스는 스크롤 없이(`focusNoScroll`)
  - 도구 메뉴 컨테이너 `overflow-hidden`, 최소 배율 0.3, 여유 8px — 가로 스크롤바가 생기지 않음
  - 버전 이력 최근 5개 + 더보기 (`src/version.ts`)
  - 버그 수정: 떠 있는 창 감시자 안에서 class 를 매번 건드려 무한 반복(CPU 100%)에 빠지던 문제 — 감시 전에 한 번만 정리
- v2.5.0:
  - 유튜브 검색 결과 제목이 잘리던 문제 (`src/youtube.ts`): 결과 그리드가 높이가 정해진 상자 안에 바로 들어 있어
    CSS 그리드가 행을 상자 높이에 맞춰 눌렀고, 카드가 `overflow-hidden` 이라 썸네일 아래 제목이 잘렸음.
    스크롤 상자 안에 별도 그리드(`#youtube-results-grid`)를 두고 카드를 `<div role="button">` 으로 바꿔 내용 높이대로 표시
  - 커서 물결 (`src/motion.ts` cursorRipple, `src/motion.css` `.sb-cursor-ripple`): 버튼이 아니어도 화면 어디를 누르든
    누른 지점에 테마 강조색 원이 퍼짐. 맨 위 고정 층(`#sb-click-fx`, pointer-events 없음)에 그리므로 어떤 창 위에서도 보임. 터치는 조금 더 크게
  - **로그인 기억** (`src-tauri/src/lib.rs` enable_login_memory):
    - 메인 창과 사이트 창(팅커벨·아이스크림·유튜브)은 같은 WebView2 프로필(`%LOCALAPPDATA%\com.doguri.smartboard\EBWebView`)을 쓰므로
      쿠키(로그인 상태)가 앱을 껐다 켜도 남음. 사이트에서 "로그인 유지/자동 로그인"을 켜면 다음 실행 때 바로 로그인된 상태
    - WebView2 의 비밀번호 저장·자동 채우기(`IsPasswordAutosaveEnabled`, `IsGeneralAutofillEnabled`)는 기본이 꺼져 있어 켜 줌.
      엣지처럼 로그인할 때 "비밀번호 저장" 안내가 뜨고, 다음에는 아이디·비밀번호가 자동으로 채워짐 (Windows DPAPI 로 암호화 저장, 앱은 비밀번호를 보관하지 않음)
    - 유튜브 플레이어 머리글에 '유튜브 로그인' 버튼: youtube.com 을 앱 창으로 열어 로그인하면 같은 프로필이라 플레이어(임베드)에도 적용
    - Windows 전용 의존성 `webview2-com`, `windows-core` (`src-tauri/Cargo.toml`, tauri 와 같은 버전)
- v2.5.1: 학습 약속 팝업의 크기 조절 손잡이를 다른 창처럼 오른쪽 아래로 (`src/floating.ts` attachResize).
  이 창은 아래·왼쪽 기준으로 놓이므로, 조절하는 동안만 위·왼쪽 고정(`top`/`transform-origin: top left`)으로 바꿔 끄는 방향으로 커지게 하고,
  놓으면 보이는 위치 그대로 `bottom` 값으로 환산해 저장 (`.sb-resize-grip-top` 제거)
- v2.5.2: 깃허브 자동 업데이트 연결 — 저장소 https://github.com/doguri25/smartboard-v2
  - 앱의 업데이트 주소 기본값을 `https://github.com/doguri25/smartboard-v2/releases/latest/download/latest.json` 으로 내장 (`src/updater.ts` DEFAULT_UPDATE_URL).
    환경설정의 주소 칸은 비워 두면 기본값을 씀
  - `.github/workflows/build-windows.yml`: main 에 push 된 버전의 릴리스가 없으면 윈도우 러너에서 빌드 → 릴리스 생성 → setup.exe / .sig / latest.json 게시 (tauri-action).
    릴리스 본문은 `scripts/release-notes.mjs` 가 changelog 에서 만듦
- v2.5.3: 판서·알림 사진 넣기 수정
  - 윈도우 앱에서 사진을 끌어다 놓아도 반응이 없던 문제: Tauri 2 는 창 설정 `dragDropEnabled` 기본값이 true 라 파일 놓기를 Tauri 가 가로채고,
    윈도우(WebView2)에서는 웹 화면에 HTML5 `drop` 이벤트가 오지 않음. 메인 창에 `"dragDropEnabled": false` (`src-tauri/tauri.conf.json`)
  - 그 대신 편집 영역 밖에 파일을 놓으면 웹뷰가 그 파일을 열어 앱 화면이 사라지므로, 창 전체의 파일 dragover/drop 기본 동작을 막음.
    편집 영역(`#notepad-editor`)은 글자 영역 바깥 여백에 놓아도 사진이 들어감 (`src/board-editor.ts` insertDroppedFiles)
  - 열 수 없는 사진(아이폰 HEIC, 손상된 파일)은 `img.onload` 가 오지 않아 조용히 끝났음 → `onerror` 에서 이유를 안내.
    윈도우에 HEIF 확장이 없으면 .heic 의 형식(type)이 비어 오므로 확장자로도 사진 여부를 판단
- v2.6.0: 사진 기능 강화
  - **사진을 파일로 저장** (`src/board-images.ts`, Rust `save_image`/`read_image`/`cleanup_images`/`snapshot_store_once`, `sbimg` 프로토콜):
    - 사진은 `data/images/<내용 SHA-256 앞 32자>.<jpg|png|gif|webp>` 에 한 번만 저장 (같은 사진은 같은 이름 → 한 장). 바이트는 invoke 원시 본문 + `x-image-name` 머리글로 보냄
    - HTML 에는 `<img src="sbimg 주소" data-file="이름">`. 주소는 `convertFileSrc(이름, "sbimg")` — 윈도우 `https://sbimg.localhost/…`(useHttpsScheme), macOS·리눅스 `sbimg://localhost/…`.
      운영체제마다 다르므로 읽을 때 `data-file` 로 다시 만듦 (`BoardImage` 의 src parseHTML, 보관 기록 보기는 `resolveImagesIn`)
    - 시작할 때 판서·알림·보관 목록의 예전 base64 사진을 파일로 옮김. 옮기기 전 원본은 `<저장소>.before-images.json` 으로 한 번 보관
    - 시작 30초 뒤, 어떤 저장 내용에도 없는 사진 파일 중 7일 지난 것을 지움 (규칙에 맞는 이름만)
    - 브라우저(`npm run dev`)에서는 예전처럼 data URL
  - **아이폰 사진(HEIC) 자동 변환**: `heic-to`(libheif wasm, LGPL-3.0, 약 3MB)를 처음 필요할 때만 불러옴(별도 청크). 이름이 .jpg 여도 파일 머리(ftyp)가 HEIC 면 변환
  - **투명 PNG 유지**: 그린 뒤 투명 픽셀이 있으면 PNG, 없으면 JPEG 0.8 (예전엔 모두 JPEG 라 투명한 곳이 검게 변했음)
  - **사진 90° 돌리기·크게 보기** (`src/image-viewer.ts`): 돌리기는 원본 바이트(`read_image`)를 캔버스에서 돌려 새 파일로 저장(되돌리기 가능).
    크게 보기는 사진 도구 버튼 또는 사진 두 번 누르기(판서·알림·보관 기록 보기), 누르거나 ESC 로 닫힘
  - **±10% 버튼 버그**: TipTap 크기 조절 노드뷰는 처음 그릴 때만 width/height 를 화면에 적용해서, 속성이 바뀌어도 화면 크기는 그대로였음 →
    `BoardImage.addNodeView` 에서 update 때마다 맞춤
- v2.7.0: 버그 9건 수정 + 창 위치 기억 + 학사일정·휴일 무음 + 급식 날짜 이동 + 기록 불러오기 + 알림장 자동 보관 + 백업·복원
  - 버그 수정
    - **되돌리기 덮어쓰기**: `setHTML`(시작·판서↔알림 전환)이 되돌리기 기록에 남아, 알림으로 바꾼 뒤 Ctrl+Z 한 번에 판서 내용이 돌아와
      알림장으로 저장됐음 → 내용을 바꿀 때 `EditorState.create` 로 기록을 비움 (`src/board-editor.ts`)
    - **도구 메뉴 무한 반복**: `fit.ts` 가 바꾼 style 을 자기 MutationObserver 가 다시 잡아 매 프레임 재계산 → 계산 끝에 `takeRecords()` 로 버림
    - 점심 시작에 "수업이 시작되었습니다" 대신 점심 안내, 수업이 하나도 없는 날(주말)엔 점심 칸만으로 종이 울리지 않음 (`checkAlarms`)
    - '내 MP3' + 파일 없음(기본음) → 경고창 대신 `public/alarm.mp3` 재생
    - 판서 배경색: 시작할 때 모드별 키(`smartBoardNotepadBg_board`)를 읽음
    - 날짜가 바뀌면(`updateClock` 의 `onDayChanged`) 시간표 다시 그리기·알림장 자동 보관·학사일정 새로 받기
    - 교시 칸 종 끄기/켜기 전에 확인, 보관 기록 삭제 버튼을 hover 없이도 표시
    - 미세먼지: PM2.5 는 자체 기준(15/35/75)으로, 머리글은 PM10·PM2.5 중 나쁜 쪽 (`src/weather.ts` worstDustGrade)
  - **창 위치·크기 기억** (`tauri-plugin-window-state`, main 창만): 위치·크기·최대화를 `<설정 폴더>/.window-state.json` 에.
    저장된 위치가 지금 연결된 모니터에 걸치지 않으면(모니터를 뺀 경우) 위치는 되살리지 않음.
    창은 `visible:false` 로 만들고 플러그인이 위치를 되살린 뒤 보여 줌(깜빡임 없음). JS 가 시작하자마자 숨겨져 있으면 보이게(안전장치),
    옮기거나 크기를 바꾸면 1.5초 뒤 저장(앱을 닫지 않고 PC 를 꺼도 남음, 권한 `window-state:allow-save-window-state`)
  - **NEIS 공용** (`src/neis.ts`): 인증키(선택, `smartBoardNeisKey`)가 있으면 KEY·pSize=1000. 급식 창 학교 검색 아래에서 입력
  - **학사일정·휴일 자동 무음** (`src/school-calendar.ts`): SchoolSchedule 을 월 단위로 받아(키가 없으면 평일 주 단위 + 오늘 하루 따로) 저장(12시간 캐시).
    수업공제일 구분이 휴업일·공휴일이면 `checkAlarms` 가 수업 종·퇴근 알람을 건너뛰고 시간표에 '오늘은 쉬는 날' 표시.
    '오늘은 종 울리기'로 그날만 해제(`smartBoardHolidayOverride`). 달력 창은 날짜 칸에 일정, 아래에 이달 일정 목록 (토요휴업일은 숨김)
  - **급식 날짜 이동** (`src/lunch.ts`): ◀ ▶(주말 건너뜀)·오늘·하루/이번 주(월~금, 중식 `MMEAL_SC_CODE=2`). 하루 보기도 중식을 골라 표시
  - **기록 불러와서 고치기** (`loadViewedBoard`): [판서]→판서, [알림]→알림, 그 밖은 지금 화면으로. 지금 내용이 있으면 확인 후 목록에 자동 보관하고 바꿈
  - **알림장 날짜별 자동 보관** (`autoArchiveNotice`): 날짜가 바뀌면 전날 알림장을 "[알림] 날짜 (자동 보관)"으로. 내용은 그대로 두고, 같은 내용은 다시 보관하지 않음(해시).
    기록 목록 창에서 끄기(`smartBoardNoticeAutoArchive`). 시작 때 호출은 `currentBoardMode` 선언 뒤에 실행되도록 setTimeout
  - **데이터 백업·복원** (`src/backup.ts`, Rust `export_backup`/`import_backup`, `zip` 크레이트): 저장 파일 json·images·alarm 을 zip 하나로.
    복원은 백업 안의 json 을 먼저 모두 검사한 뒤, 지금 데이터를 `<앱 데이터>/backups/before-restore-<시각>.zip` 으로 남기고 교체 → 화면 다시 읽기.
    교체 중에는 `storage.suspend()` 로 메모리의 옛 내용이 파일을 덮어쓰지 않게 함. 창 위치·로그인 정보는 넣지 않음
- v2.8.0: PC 켜면 자동 실행 · 타이머 미리 알림 · QR 코드 · 작은 수정
  - **자동 실행** (`src/autostart.ts`, `tauri-plugin-autostart`, 권한 `autostart:default`): 환경설정 → 앱 시작 체크. 누르는 즉시 등록/해제
    (윈도우: HKCU Run, 리눅스: ~/.config/autostart/SmartBoard.desktop). 처음엔 꺼짐
  - **타이머**: 진행 막대(`#timer-progress`, 남은 비율 = 남은 시간 / 전체 시간, 시간을 더하면 전체도 늘어남),
    미리 알림 5·3·1분 전(`checkTimerWarnings`) — 그 분을 지나는 순간 한 번 종 + "N분 남았습니다", 그 분보다 짧은 타이머는 안 울림,
    시간을 더해 다시 위로 올라가면 다시 울릴 수 있음. 체크 상태는 `smartBoardTimerWarn`
  - **QR 코드** (`src/qr.ts`, qrcode-generator MIT): 도구 메뉴 'QR'(도구 설정에서 숨김 가능). UTF-8 로 넣어 한글도 됨.
    크게 보기는 PNG 를 이미지 보기 창으로, 판서에 넣기는 `boardEditor.insertPreparedImage` 로 다시 압축하지 않고 PNG 그대로
  - 선생님 입력(과목·명렬표·뽑기 결과·보관 기록 제목)을 HTML 에 넣을 때 escape (`escHtml`), 날씨 오류 문구 escape
  - GIF 는 10MB 이하면 원본 그대로 저장(움직임 유지). 회전하면 PNG 로 (첫 장면)
- v2.8.1: 여러 에이전트(영역별 5명 + 영역별 반박 검증 5명)로 점검해 확인된 버그 28건 수정. 수정마다 회귀 검사를 두고, 수정 전 코드에서 실패하는 것도 확인
  - 저장·백엔드 (`src-tauri/src/lib.rs`, `src/storage.ts`, `src/backup.ts`)
    - **두 번 실행 방지** `tauri-plugin-single-instance`(첫 플러그인): 두 번째 실행은 기존 창을 앞으로 가져오고 끝남
    - `load_store`: 파일 없음만 빈 문자열, 그 밖의 읽기 오류는 오류로. JS 는 '읽지 못함'이면 .bak → 그래도 안 되면 그 저장소는 이번 실행에서 저장 안 함(`blocked`),
      '내용 깨짐'이면 .bak → 없으면 `<이름>.corrupt.json` 으로 남기고 빈 상태로. 문제가 있었으면 '처음 실행' 가져오기를 하지 않음. .bak 에서 복구한 것은 바로 다시 씀
    - `save_store`: 본 파일이 정상 JSON 일 때만 .bak 으로 복사 (깨진 본 파일이 멀쩡한 .bak 을 덮지 않게)
    - `check_file_name` 에서 ':' 금지 (윈도우 'C:이름' 은 join 하면 데이터 폴더를 벗어남) + 복원 시 대상 폴더 확인
    - 복원: 새 저장 파일을 모두 `.restore.tmp` 로 쓴 뒤에야 지금 파일을 지우고 교체. JS 는 실패하면 `storage.resume(true)` 로 메모리 내용을 다시 씀
  - 편집기 (`src/board-editor.ts`): 내용 교체 때 기억한 선택 범위(`lastRange`) 초기화, 붙여넣기에 글자가 있는 HTML 이 있으면 그림 대신 HTML(엑셀 표),
    사진 처리 중 판서↔알림이 바뀌면 넣지 않음(`docGen`), 빈 표·목록도 저장(`getHTML`), 기록 보기에 `.sb-rich`, 팝업노트 보관 시 escape
  - 시간·알람 (`src/legacy-app.js`): 점심 순서 선택은 설정 창 미리보기만(입력 칸 유지, 저장 때 적용), 놓친 분 확인 기준 60초, 종이 울리는 중엔 타이머 미리 알림 소리 없음,
    알람 창을 바깥 클릭으로 닫아도 `closeAlarm`, 소음 규칙 저장(없는 3번째 칸), 소음 측정기 시작 중 중복·닫힘 처리, 내 MP3 미리듣기는 창에서 고른 파일(파일 선택만으로는 저장 안 함),
    달력 달 이동은 1일 기준, 학습 약속 메뉴를 펴면 화면 안으로(`refitFloating`)
  - 학사일정·급식·날씨·유튜브: 캐시는 이번 달에서 먼 달부터 버림(이번 달·방금 받은 달 유지), 받는 동안 학교가 바뀌면 버림,
    학교 선택·인증키 저장 뒤 시간표 다시 그림, 급식은 받기 시작할 때 이전 식단을 비우고 늦은 실패 응답 무시,
    한 글자 구 이름(중구·동구…)은 측정소 이름이 정확히 같을 때만, 유튜브 검색 순번으로 늦은 결과 무시
  - 떠 있는 창 (`src/floating.ts`): pointerdown 마다 '끌었음' 표시 초기화(터치), z-index 119 에서 순서대로 다시 매김
- v2.8.2: 2차 여러 에이전트 점검(영역을 새로 나눠 5명 + 반박 검증 5명) → 확인된 19건 + 불확실 2건 수정. 회귀 검사 18개는 2.8.1 코드에서 13개 실패하는 것 확인
  - Rust: 메인 창이 없어지면 `app.exit(0)` (사이트 창이 남아 창 없는 앱이 계속 돌던 문제), `check_file_name` 은 점으로만 된 이름만 금지('...' 허용),
    `import_alarm_mp3` 는 같은 이름의 다른 소리면 '이름 (2).mp3', 백업·복원 명령은 `#[tauri::command(async)]`,
    `read_text_or_empty` 는 깨진 UTF-8 을 '내용 깨짐'으로(손실 변환해 돌려줌 → JS 가 사본 남기고 계속 저장)
  - 저장: 깨진 저장소 사본은 `<이름>.corrupt-<시각>.json` (깨질 때마다), `storage.unsafeForCleanup`(읽기 문제·복원 중)이면 사진 정리 안 함,
    닫는 중 두 번째 close 요청은 무시
  - 편집기: 붙여넣기 '글자 있음'은 DOMParser 의 body 글자만 (워드 head 의 XML 때문에 그림이 file:/// 로 들어가던 문제)
  - `src/legacy-app.js`: `soundBusy()`(멜로디·대기 중·말하는 중) 동안 소음 경고 안 함, 타이머 종료는 미뤘다가(`timerEndPending`) 소리가 끝나면,
    음성만 있는 알람도 앞 알람 소리를 멈춤, 밝은 판서 배경은 글씨색 고정(#1e293b), 기본 시간표가 바뀐 경우에만 오늘 바꾼 과목 지움,
    `smartBoardAlarmDuration` 저장, 명렬표 붙여넣기 줄 단위(빈 줄 유지·마지막 칸), 판서 초기화 때 알림장도, 숨은 초기화 항목은 네 항목 모두 체크했을 때만,
    기록 목록은 id 를 HTML 에 넣지 않고 addEventListener, 기록 보기는 `sanitizeHtml`(위험 태그·on*·javascript: 제거)
  - 학사일정은 받기 실패 시 5분마다 재시도, 급식은 받기 순번(`loadSeq`)으로 학교가 바뀐 경우도 늦은 응답 무시
  - 주의: 시작할 때(onReady) 바로 실행되는 코드가 쓰는 `let` 변수는 startLegacyApp 위쪽에 선언해야 함 — 아래쪽에 두면 선언 전 접근 오류가
    try/catch 에 묻혀 시작이 중간에 멈춤(이번에 색 팔레트가 비는 것을 회귀 검사로 잡음)

- v3.0.0: **하루이음 Aurora** — 유리 판·아래쪽 Dock·위쪽 상태 바를 갖춘 새 화면. 기능 코드(`src/legacy-app.js`)의 id·onclick 은 그대로 두고 화면 뼈대만 바꿈
  - 뼈대 `index.html`, 동작 `src/shell.ts`, 모양 `src/aurora.css` (모든 테마 변수 `--sk-*`·`--brand-*` 를 써서 11개 테마 어디서나 맞게)
  - 상단 바: 왼쪽 '모든 도구', 가운데 **지금 수업 상태**(몇 교시·몇 분 남음·진행 고리 — 시간표 칸을 읽어 계산, 휴업일·주말·쉬는 시간·수업 전·방과 후),
    오른쪽 날씨·미세먼지, **빠른 설정**(음량·수업 종·항상 위·전체 화면·PC 켜면 실행·디자인 테마), 환경 설정
  - 왼쪽 사이드바: 큰 시계 '지금' 카드(오전/오후는 작게) + 오늘의 시간표
  - 판서 창: 머리줄(보관·기록 | 판서/알림장 전환 버튼 | 배경·지우기·집중 모드) + 판 아래쪽에 떠 있는 판서 도구
  - **Dock**: 도구를 아래쪽 유리 막대로, 손을 올리면 커지고 이웃도 살짝, 열려 있는 도구 아래 점. 도구 설정에서 위/아래 선택
  - **모든 도구 모아 보기**: 열린 화면(판서·알림장 미리보기, 지난 기록) + 도구·설정 22개 + 검색(Enter 로 첫 번째 실행, Esc)
  - **집중 모드**: 판서만 크게 (사이드바·위젯·Dock 숨김, '도구 모음' 버튼으로 잠깐 꺼냄, Esc 로 나감)
  - 오른쪽 위젯: 오늘 급식(우리 반 알레르기 표시, 주말이면 다음 월요일) · 2주 안 학사일정 (3.1.0 부터 고를 수 있음)
  - **오로라 테마**(새 기본): 해 뜨는 언덕 배경(앱에 내장된 SVG), 유리 판, 노을 주황(#EF6B3F)·자두(#7B2F55). 글꼴 Nunito(숫자·영문, `@fontsource/nunito`) + 나눔고딕 (3.0.1 에서 바꿈)
  - 3.0 으로 처음 켤 때 한 번(`sb.v3.aurora`): 오로라 테마·노을 주황·Dock 아래로 바꾸고 바탕색·판 색 지정은 테마 기본으로 (다시 고를 수 있음). 시간표·판서·기록은 그대로
  - 기능 코드에 추가: `getBoardMode/setBoardMode`, `isBellEnabled/setBellEnabled`, 도구 위치는 `.sb-dock-top`
  - **자동 업데이트 서명키를 새로 만듦** (3.0.0 부터, `tauri.conf.json` 의 pubkey 교체). 2.x 와 키가 달라 2.x → 3.0 은 설치 파일로 한 번 직접 설치. 새 비공개키는 haruieum 저장소 시크릿 `TAURI_SIGNING_PRIVATE_KEY` 와 선생님 PC 에만 보관
- v3.0.1: 디자인 다듬기 — 다른 운영체제와 '비슷한 느낌'만 남기고 하루이음만의 모습으로
  - 색: 하루이음 '노을 주황'(#EF6B3F)·'자두'(#7B2F55), 배경 언덕 색도 새로. 강조색 값 이름 `ubuntu` → `noeul` (3.0.0 사용자 자동 변환, CSS 는 둘 다 같은 색)
  - 숫자·시계 글꼴 Ubuntu → Nunito (둥근 모양, 숫자 폭이 같아 시계가 흔들리지 않음)
  - 왼쪽 위 버튼: '활동'(점 세 개) → '모든 도구'(격자 아이콘), 앱 안 문구에서 다른 회사·운영체제 이름 뺌
  - 검사: 기존 브라우저 회귀 검사 전부 + 새 화면 49개 + 위젯 9개(NEIS 가짜 응답) + 실제 앱(tauri-driver)
- v3.1.0: 첫 화면 위젯 고르기 · 새 창 모양
  - 오른쪽 칸 위젯을 고르고 순서를 바꿈: 급식 · 메모 · 타이머 · 학사일정 · 날씨 (기본 급식·메모·타이머). 저장 키 `sb.widgets`(켠 위젯 id 배열, 빈 배열이면 칸 숨김). 동작은 `src/widgets.ts`, 편집 창 `#modal-widgets`
  - 메모 위젯 내용은 `sb.widget.memo` → `popup-note.json`(글자 칠 때 설정 파일을 다시 쓰지 않게). 초기화의 '팝업노트·메모'로 함께 지움
  - 타이머 위젯은 기존 타이머를 그대로 씀(`getTimerState`, 토글 버튼 `data-state`) → 떠 있는 창과 늘 같은 시간. 날씨 위젯은 `window.weather.snapshot()` + `sb:weather` 이벤트
  - 위젯 칸이 보이는 최소 너비 1500px → 1100px (rem 이 창에 맞춰 줄어 비율은 같음 → 화면 배율 150% PC 에서도 보임)
  - 새 창 모양 `src/panels.css`: 모달 카드 `.sb-win` · 머리글 `.sb-win-head`(색 타일 `.sb-win-ico` + 제목 + 동그란 닫기 `.sb-win-x`) · 아래 버튼 줄 `.sb-win-foot` · 알림 상자 `.sb-dialog`. 떠 있는 도구 창은 `.sb-tool` (타이머·소음 측정기·팝업 노트 마크업 새로, id·onclick 은 그대로)
  - 모달이 열려 있으면 떠 있는 창은 z-index 45 로 (설정 창 버튼을 가리지 않게). 수업 종 알림(120)은 그대로 맨 위
  - 검사: 기존 브라우저 회귀 검사 전부 + 3.1.0 검사 39개(위젯 고르기·메모·타이머 동기화·날씨·새 창 19개·끌어 옮기기·다크 테마·1280×720) + 실제 앱
- v3.1.1: 타이머 창 다시 불투명하게 · 버그 수정 (여러 에이전트로 영역을 나눠 찾고 하나씩 확인해 고침)
  - 오로라 테마의 떠 있는 도구 창(`.sb-tool`, 유튜브, 학습 약속)은 유리 효과 없이 불투명. 짧은 버튼은 `white-space: nowrap`, 타이머 위젯 버튼 줄은 `auto 1fr`
  - 알람: 수업 종이 먼저이고 같은 분의 지정·퇴근 알람은 종 알림에 덧붙임(`checkAlarms`). 알람 설정 창을 닫을 때는 미리 듣기만 멈춤(`stopPreview`). 교시 경계 분은 그 시각에 시작하는 칸이 있으면 그 칸
  - 보안: 기록 보기는 깨끗하게 한 노드를 문자열로 되돌리지 않고 그대로 옮겨 넣음(`setSanitizedContent`, noscript·주석 제거). 저장 파일의 교시 시간은 `HH:MM` 만
  - 떠 있는 창(`floating.ts`): 화면보다 크게 못 키우고, 저장된 큰 크기는 화면에 맞게 줄임. 끄는 손가락 하나만 따라감(pointerId)
  - 어두운 테마(다크·바다·그래파이트)에서 진한 색 글씨를 밝은 색으로(`panels.css` 끝). html 최소 글자 크기 9px → 8px, 위젯 칸 최소 너비 1100px → 1040px (1080p 의 175%·200% 배율)
  - 저장: 0바이트 저장 파일은 `.bak` 에서 복구, 백업 복원은 새 파일을 바꿔 끼운 뒤 옛 파일을 지움. 날씨·업데이트 확인 실패 시 몇 분 뒤 재시도. `scripts/make-latest-json.mjs` 는 지금 버전의 설치 파일만 씀
  - 검사: 기존 브라우저 회귀 검사 전부 + 3.1.0 검사 39개 + 3.1.1 수정 확인 + 실제 앱
- v3.2.0: 전자칠판용 큰 글자 · 큰 시계
  - 시계 카드(`.sb-now`)는 날짜·시간만: 날짜 '주아'(`@fontsource/jua`), 시간 Nunito 900(`@fontsource/nunito/900.css`), 카드 너비(cqw)에 맞춤. 수업 상태 줄·막대·배지는 뺌(상단 알약 `#sb-live` 는 그대로)
  - 글자 크기 배율 `--sb-fs` (`src/font-scale.ts`, 저장 키 `sb.fontScale`: normal 1 · large 1.15(기본) · xlarge 1.3). `tailwind.config.js` 의 text-xs ~ text-4xl 과 aurora.css·panels.css·skins.css 의 rem 글자 크기(2.5rem 미만)가 곱해 씀. 판서 본문 px 크기·큰 숫자는 그대로
  - 빠른 설정 `.sb-qs-fs` · 환경 설정 `#settings-fontscale` 에서 고름(`[data-fs-set]`). 글자를 키우면 왼쪽 칸 너비 `max(25.5rem, 25.5rem × (배율 − 0.1))`
  - 검사: 기존 브라우저 회귀 검사 전부 + 3.2.0 검사 11개 + 크기 3가지 × 배율 3가지 줄바꿈·넘침 점검 + 실제 앱
- v3.3.0: 모양이 다른 새 테마 · 표 쉽게 지우기 · 버그 수정
  - 테마 모양: `<html data-shape="dock|magnet|sheet|rail">` + `data-tone="light|dark"` (`src/skins.ts` 의 `shape`·`dark`, 모양은 `src/themes.css`). 새 테마 id: `magnet` · `colorpaper` · `rail` · `rail-night`, 강조색 `chalkboard` · `cobalt` · `lake`. 칸마다 `--sk-*` 변수를 다시 정의해 그 안의 글씨·버튼이 따라 바뀜
  - 도구 막대 맞춤(`src/fit.ts`)은 테마의 `--dock-fit`(none·height)을 봄. 옆줄에서는 도구 위치 '아래/위' 가 '왼쪽/오른쪽'
  - 표: `src/table-tools.ts` — 바깥 테두리를 누르면(끌지 않고) 표 전체 선택, 표 바로 아래에서 Backspace 도 선택. 도구 `#table-action-toolbar`
  - 판서: `setContent` 에 `preserveWhitespace`, 커서 스크롤 여백(`scrollMargin`), 첫 펜은 '기본 색'(`unsetColor`). 크게 보기 z-index 119(알람 120 아래)
  - 알람: 겹친 알람도 각자의 음악·'직접 닫기' 설정을 지킴, 미리 울리는 종은 'N분 전' 문구. 점심 순서를 바꾸면 과목·시간 길이도 옮김
  - 검사를 저장소에 둠: `npx vite --port 1420` 뒤 `node tests/check.cjs`(브라우저 56개, 약 20초) · `npx tauri build --debug --no-bundle` 뒤 `dbus-run-session -- bash tests/app.sh`(리눅스 실제 앱 8개)
- v3.22.0 (지금): 내 캐릭터 키우기
  - 꾸미개 목록과 입은 모습을 적는 법은 `src/wear.ts`(자료만), 그림은 `src/wear-art.ts`, 모으고 입히는 것은 `src/grow.ts`, 화면 `#grow` 와 알림 `#grow-note` 는 `src/grow-ui.ts` · `src/grow.css`. 저장은 반마다 `sb.grow`
  - 모은 점수는 `sb:score` 를 듣고 받은 점수만 더함(되돌리면 그만큼 뺌). 빼기·초기화는 세지 않음. 처음 켤 때 `sb.scores` 와 `sb.scoreLog` 에서 시작값과 '몇 점마다' 를 정함
  - 캐릭터를 가리키는 글이 `"rabbit"` 또는 `"rabbit/67"`(꾸민 토끼). `Kid.char` 에 이 글이 들어가고 `race-art` 의 그림 함수가 모두 받으므로 놀이마다 고칠 것이 없음. 캐릭터 id 가 필요하면 `bare()`, 이름표 높이는 `topOf()`
  - 학생 기기: 규칙을 바꾸지 않으려고 `s.b` 의 소수 다섯째 자리 아래에 꾸민 모습을 얹음(`packLook` · `lookIn` · `baseOf`). `GameRoom.send` 가 한곳에서 얹음. 학생이 대기실에서 바꿔 입으면 `p.c` 뒤에 `x + 자리 + 차례` 를 붙여 부탁(`packAsk`). 방에는 이름·점수·몇 개 얻었는지를 보내지 않음
  - 새 꾸미개는 `WEARS` 맨 뒤에만 더하고 `CHARS` 의 차례는 바꾸지 않음(학생 기기가 그 번호로 읽음)
  - 검사: `node tests/check.cjs grow`, `node tests/wear.cjs`(칠판 1대 + 휴대폰 2대, 에뮬레이터)
- v3.21.1: 다 했어요 신호등·조용히 지키기 버그 수정
  - 마이크로 재는 곳(소음 측정기, 조용히 지키기)은 `soundBusy()` 대신 `appSound()` 를 봄: 종·안내에 더해 `playJingle` 효과음과 그 울림(0.6초)까지
  - `GameRoom` 에 `keep` 을 더함(신호등만 씀): 칠판이 끊기면 서버가 `s/p` 를 "end" 로 바꾸고, 다시 이어지면 마지막 상태를 다시 적음. 학생 화면은 "end" 를 '칠판을 기다리고 있어요' 로 보임. 보안 규칙은 그대로
  - `#floating-signal` 의 이름 칸은 화면에 들 만큼만 늘어나고 넘치면 밀어 봄. 반을 바꾸면 `signal.off()`
- v3.21.0: 다 했어요 신호등, 조용히 지키기
  - 다 했어요 신호등 (`src/signal.ts`, `src/signal.css`, `student/signal.ts`): 준비와 QR 은 큰 창 `#signal`, 그 뒤로는 떠 있는 창 `#floating-signal`. 방을 열자마자 모든 번호가 누를 수 있게 켜 둠. 누르지 않은 학생은 '하는 중'(이해도는 '아직'). 저장 `sb.signal`, 방 번호는 다른 놀이와 따로 `sb.signalRoom`. 신호는 `SIGNAL`(-400 · -401 · 대기 -499), 보안 규칙은 그대로
  - 칠판에는 인원수만 나오고 이름은 '누구인지' 를 확인해야 20초. 인터넷으로는 번호와 고른 것만 오감. 모두 다 했을 때 소리는 반 절반 넘게 들어왔을 때 한 번
  - `GameRoom` 에 `key`(방 번호를 적어 둘 곳), `empty`, `offline`, `lost` 를 더함
  - 조용히 지키기 (`src/nap.ts`, `src/nap.css`): 소음 측정기와 같은 셈과 민감도(80% 를 0.6초 넘으면 깸). 앱이 내는 소리가 나는 동안과 종 알림이 떠 있는 동안은 세지 않음. 마이크가 끊기면 멈춤. 다 지키면 `addGoal`. 저장 `sb.nap`. 녹음하거나 보내지 않음
  - 리모컨: 두 창과 도와 달라는 번호 (`REMOTE_VER` 6, `s.b` 71~83 칸, `CMD.SIGNAL` · `CMD.NAP`)
- v3.20.1: 저절로 뜨는 화면이 쓰던 것을 덮지 않게
  - `src/quiet.ts`: 아침·쉬는 시간 화면은 15초 동안 손을 대지 않고, 펴 둔 창이 없을 때만 저절로 뜸. 큰 화면이 뜰 때 판서의 커서와 글자 자리를 놓음 (`letGo`, 놀이 화면도)
  - 쉬는 시간: 과목이 빈 교시는 쉬는 시간으로 보지 않음
  - 연산 대결·OX 퀴즈: 준비 화면에 다녀와도 방을 닫지 않음 (`toSetup`). 방은 놀이를 닫을 때 닫힘
  - 생일: 같은 이름은 번호까지 맞는 학생의 것. 붙여넣은 줄의 월/일은 맨 나중에 찾음 (반 이름 5-2)
- v3.20.0: 쉬는 시간 화면, 연산 대결, 생일
  - 쉬는 시간 화면 (`src/recess.ts`, `src/recess.css`): 시간표로 쉬는 시간을 알고, 칠판을 15초 넘게 만지지 않으면 뜸. 다음 수업이 시작하면 닫힘. 점심시간은 고른 때만. 준비물은 과목마다 적어 둠. 저장 `sb.recess`. 소리와 말은 없음
  - 연산 대결 (`src/math.ts`, `src/math-sim.ts`, `student/math.ts`): 문제는 학생 기기에서 만들고 인터넷으로는 난이도 번호와 맞힌 개수만 오감 (`MATH`, `packHits`, `packCount`). 보안 규칙은 그대로. `LEVELS` 의 차례는 인터넷으로 오가므로 뒤에만 더함. 저장 `sb.math` (반마다 따로): 난이도, 지난 기록, 최고 기록
  - 생일 (`src/birthday.ts`): 월일만 저장(`sb.birthday`, 반마다 따로)하고 태어난 해는 저장하지 않음. 이 PC 밖으로 나가지 않음. 주말·휴업일 생일은 앞 수업일 아침에 함께 축하. 이름으로 찾아서 번호가 바뀌어도 따라감
  - 리모컨: 연산 대결과 쉬는 시간 화면 (`REMOTE_VER` 5). 18째 창부터는 `s.b` 70 칸의 비트
- v3.19.3: 긴 글자가 잘리던 곳 고치기
  - 과목: `fitSubjects` 가 설정 창 시간표 칸도 맞추고, 더 작은 글씨까지 줄임
  - 기분 출석·제출물: 이름 길이(`wide`)와 칸 너비로 글씨 크기를 정함
  - 위젯: 학사일정·D-day 이름은 두 줄까지, 당번 이름은 낱말 단위로 줄바꿈, 'D-1' 은 한 줄
  - 모든 도구: 지난 기록에 제목과 월/일. 빠른 설정의 테마 이름은 두 줄까지
  - Esc: 종 알림(`#modal-alarm`)이 떠 있으면 알림부터 닫음. 뒤에 가려진 단추는 엔터로 눌리지 않음
  - 학생 화면: '들어왔어요' 글자가 번호 칸 안에
- v3.19.2: 안내 멘트 켜고 끄기
  - 종이 하는 말은 '교시 알람 상세 설정'의 시작·종료·종례 멘트뿐. 멘트마다 스위치(`smartBoardStartMsgOn`·`EndMsgOn`·`ClosingMsgOn`), 켠 것만 시작·종료 정각에 읽음(직접 적은 문구도 정각). 음악이 아직 나오면 끝난 뒤에(`sayWhenFree`), 안내 창을 닫으면 그만
  - 'N분 전' 알람과 점심은 안내 창과 음악만. 정각 알람인데 읽을 멘트가 없으면 딩동. 바로 이어 시작하는 칸이 있으면 종료 멘트는 안 읽음. 퇴근·지정 시간 알람은 각자의 스위치대로
  - 테마 글꼴이 늦게 도착해도 시간표 과목 이름 크기를 다시 맞춤(`loadingdone`)
  - 알람 소리 파일 상자: 단추가 상자 밖으로 나가지 않게 아래 줄로. 검사 `say` 묶음 추가, `remote`·`send` 검사는 종이 울리는 분에 시작하지 않게
- v3.19.1: 수업 시작 전 멘트 없애기
  - 종: 시작 전 알람의 기본 말(`수업 시작 N분 전입니다`)도 뺌(`quiet`). 앞 교시 끝 종과 같은 분이면 끝 종의 말만 함. 점심·하교 안내와 직접 적은 문구는 그대로 읽음
- v3.19.0: 두드려서 달리기 · 공평한 줄다리기 · OX 문제 은행
  - 달리기(학생 기기): 빠르기는 `src/race-sim.ts` 의 `runSpeed(두드린 정도)`. 안 누르면 걷기(0.2), 빠르게 누를수록 1 에 가까워짐. 가장 빨라도 25초(`FASTEST`)보다 늦으므로 예전 칠판과도 맞음. 칠판 앞에서 하는 달리기는 그대로(저절로 달림). 장애물은 21개에서 17개로, 사이는 평균 1.28 에서 1.6 으로
  - 줄다리기: 힘 = 두드린 수 × 점수 힘(`boosts`, 최대 6%) ÷ 편의 인원. 화면에 보이는 '한 사람 힘 ±%' 는 `src/tug-sim.ts` 의 `edge`. 칠판 앞에서 할 때는 준비 화면의 '앞에 나온 사람' 수(`sb.tug` 의 `n`)로 나눔. 시작할 때 끊겨 있던 학생은 `b` 값의 끝자리 .02 로 알려 인원에서 뺌(예전 학생 화면과도 맞음)
  - 나가지는 것 막기: `student/stay.ts`. 전체 화면, 방문 기록 한 칸 더, 손가락 동작 먼저 받기, 아래 끝 띠(`--edge`). 기기의 홈 동작 자체는 웹 화면이 막을 수 없음
  - OX 문제 은행: `src/ox-questions.ts`(14분야 × 22문제, 분야마다 O·X 11개씩). `draw` 는 분야를 돌아가며 안 나온 문제부터, 나온 문제는 `sb.ox` 의 `bank.seen`. 문제 글은 여전히 인터넷으로 보내지 않음. 문제를 더할 때는 `RAW` 에 `O|문제|풀이` 한 줄(40자 안쪽, X 에는 풀이)
  - 종: 끝나기 전 알람의 기본 말(`수업이 끝나기 N분 전입니다`)을 뺌(`quiet`). 점심·하교 안내와 직접 적은 문구는 그대로 읽음
  - QR 대기실: 카드를 번호로 찾아 바꿔 끼움(예전에는 다시 그릴 때 같은 학생이 한 장 더 생겼음)
  - 보안 규칙은 그대로라 다시 게시하지 않아도 됨. 검사: `tests/check.cjs` 의 `lobby`·`quiz`·`bells2`, `tests/phone.cjs`, `tests/games.cjs`
- v3.18.0: 점수를 원하는 만큼 주고 빼기 · 멈춰 있는 줄다리기 화면
  - 점수는 한 번에 1~999점(`src/score-log.ts` 의 `points`, 신호는 `src/game-proto.ts` 의 `POINT_MAX`). 점수 창(`src/score.ts`)의 `sheet.amt` 는 그때만 쓰는 점수(0 = 사유대로), 사유마다의 점수는 `sb.scoreWhy`, 사유 없이·바로 줄 때의 점수는 `sb.scores` 의 `step`, 놀이가 끝나고 줄 점수는 `gift`(`giftBar`·`giftPoint` 를 줄다리기·OX·초성·발표가 함께 씀)
  - 리모컨 신호: `CMD.POINT`(36) 으로 점수를 먼저 보내고, 그 다음 `GIVE` 의 점수 칸이 `HUGE`(44) 면 그 점수를 씀. `REMOTE_VER` 4 부터. 그보다 예전 칠판이면 휴대폰에 '직접' 이 나오지 않음. 보안 규칙은 그대로
  - 숫자판 `src/numpad.ts`: `<input data-numpad inputmode="none">` 를 누르면 그 옆에 나옴. 자판이 꽂힌 교실 컴퓨터에서는 윈도우 화면 자판이 나오지 않아서 만듦. 진짜 자판으로 적는 것도 함께 됨
  - 줄다리기: 준비 화면과 아무도 당기지 않을 때는 그림이 한 점도 바뀌지 않음(검사로 확인). 떨림과 몸 기울기는 당기는 세기에 따라
- v3.17.0: 작품 사진 띄우기 · 휴대폰에서 글 보내기 · 여러 명 뽑기
  - **보안 규칙이 바뀜** (`rooms/{방}/up`, `rooms/{방}/mail` 추가, 있던 것은 그대로). 콘솔에 다시 게시해야 사진·글이 됨. 게시하기 전에는 휴대폰의 '보내기' 가 까닭을 알려 주고 나머지는 그대로 됨. 게시한 뒤 `node tests/rules.cjs live` 로 확인
  - 보내기: 휴대폰이 `CMD.MAIL` → 칠판이 `up` 에 그 휴대폰의 uid 를 적음(그 휴대폰만 `mail` 에 쓸 수 있음) → 휴대폰이 `mail` 에 올림(`net.postMail`, base64 를 6만 글자씩 16조각까지) → `CMD.SHOW` → 칠판(`src/remote.ts` 의 `receive`)이 받아 보여 주고 **바로 지움**. 올리다 만 것은 휴대폰의 연결이 끊기거나 2분이 지나면 지워짐. 읽는 것은 칠판만
  - 휴대폰 화면 `student/send.ts`: 긴 쪽 1800px, 약 670KB 아래로 다시 그려 보냄(찍은 곳 같은 사진 속 정보는 빠짐). 앨범에서 고른 것은 보내기 전에 한 번 보여 줌
  - 작품 사진 `src/works.ts`(창 `#works`, `src/works.css`): 메모리에만 12장까지, 저장하지 않음. 놀이·발표 위에 뜨고 닫으면 하던 화면으로
  - 여러 명 뽑기: `pickRandomNumber(몇 명)` · `drawPeople()`(겹치지 않게, 모두 나오면 처음부터). 함께 뽑힌 번호는 `s.b[65~69]`. 칠판 버전(`REMOTE_VER`)은 3
  - 고친 것: 칠판이 일을 하는 동안 방을 고치면 휴대폰에 '못 했다' 가 먼저 가던 것(`acting`)
  - 검사: `node tests/check.cjs many works`, `node tests/send.cjs`(에뮬레이터, 칠판 1대 + 휴대폰. 전송 끊김·그만두기·예전 규칙)
- v3.16.1: 시계가 어긋난 컴퓨터에서 QR 방 만들기
  - 방을 만든 때(`at`)는 서버가 적음(`serverTimestamp()`). 전에는 PC 시각으로 적었는데, 이어지기 전에는 서버와의 차이를 몰라 시계가 2초만 빨라도 켜고 나서 첫 방이 규칙(`at <= now`)에 막혔음. 다른 기기로 보내는 시각은 늘 `net.toServer()` 를 거칠 것
  - 검사: `phone.cjs` · `games.cjs` · `remote.cjs` 는 이제 칠판의 시계를 3분 20초 빠르게, 학생 기기는 1분 30초 늦게 두고 돌림
- v3.16.0: 휴대폰 리모컨 넓히기 · 전체 점검
  - 리모컨: 휴대폰 화면(`student/remote.ts`, `student/student.css` 의 `.rm*`)을 새로 짬. 칸 다섯(넘기기·타이머·뽑기·점수·화면) + 늘 있는 주목 종 + 지금 칠판에서 하는 일. 가로로 들어도 됨. 칠판 쪽은 `src/remote.ts` 의 `run()`
  - 명령은 `src/game-proto.ts` 의 `CMD`(33개), 여닫는 창은 `PANELS`, 놀이의 단추는 `LABELS`. **번호는 바꾸지 말고 뒤에만 더할 것** — 휴대폰 화면은 늘 최신이고 칠판은 예전 버전일 수 있음. 칠판이 `s.b[30]` 에 버전을 적지 않으면(3.15.0) 그때 있던 단추만 보여 줌
  - 놀이는 칠판에 나와 있는 단추(`data-do`)의 글이 `LABELS` 에 있으면 휴대폰에 그대로 나옴. 새 놀이 단추를 만들면 `LABELS` 뒤에 글을 더하면 됨. **보안 규칙은 이번에도 바꾸지 않음**
  - 자료 넘기기: `src-tauri/src/deck.rs`(윈도우만). 정해 둔 자판만 보낼 수 있고, 하루이음이 앞에 있으면 슬라이드 쇼나 바로 전에 쓰던 창을 앞으로 꺼낸 뒤 보냄. 릴리스할 때마다 윈도우에서 `rustc --test src/deck.rs` 로 자판 신호가 받아들여지는지 검사
  - 모둠 뽑기: 뽑기 창에서 `pickTeam()`. 여럿 점수·모둠 뽑기는 칠판에서도 같은 함수
  - 전체 점검에서 고친 것: 모둠·자리에 새 학생 저장, 모둠 이름 겹침, 제출물 점수 되돌리기, 반 이름과 명단 붙여넣기(성별·차례가 다른 칸), 점수로 순서 정하기·투표의 두 번 세기, 깨진 저장값으로도 켜짐, 모든 반의 판서 초기화, 타이머 안내, 시간표를 적는 중 끊김, 긴 과목 이름·긴 알림, 붙일 수 없는 그림, 학사일정이 잘린 주의 휴업일, 겹친 창에서 Esc·Enter
  - 검사: `node tests/check.cjs` 에 `fix1` · `fix2`(고친 것이 다시 나빠지지 않는지), `node tests/remote.cjs` 는 새 화면에 맞춤
- v3.15.0: 전담 모드 · 학급 회의 · 휴대폰 리모컨
  - 전담 모드: `src/classes.ts`(창 `#modal-classes`, 위 막대의 `#btn-class`, 물어보는 카드 `#class-card`). 저장은 `src/storage.ts` 의 `PER_CLASS`·`PER_BOARD` 에 든 항목만 반마다 `이름@반번호` 로 같은 파일에. **첫 반은 원래 이름 그대로**라 켜기 전의 자료가 첫 반이 되고, 끄면 돌아옴. 새 항목을 만들 때 반마다 달라야 하면 이 목록에 넣을 것
  - 반을 바꾸면 저장을 끝낸 뒤 화면을 새로 엶(상태가 섞이지 않게). 게임·발표·회의·타이머가 도는 동안과 방금 만진 직후에는 묻지 않음
  - 학급 회의: `src/council.ts`(창 `#council`, 저장 `sb.council`). 투표는 `src/poll.ts` 의 `askPoll()` 로 QR 투표를 빌려 쓰고 결과를 돌려받음
  - 휴대폰 리모컨: 칠판 `src/remote.ts`, 휴대폰 `student/remote.ts`, 신호를 담는 법은 `src/game-proto.ts`(`packRemote`·`packCmd`). **보안 규칙은 바꾸지 않음** — 달리기 방의 숫자 칸에 나누어 담음(`seed` ≤ -40000 이면 리모컨). 자리는 0번 하나뿐이고 칠판에서 숫자 네 개를 보고 허락한 기기의 명령만 들음. 명령에는 차례와 시각이 들어 있어 두 번 하거나 8초 넘게 늦은 것은 하지 않음. 이름과 점수는 보내지 않음
  - 짝지은 방은 `sb.remote` 에 남아 다시 켜면 저절로 이어지고, 5시간 동안 쓰지 않으면 쉼
  - 도구 모음의 너비와 자리는 판서를 따라감(`src/fit.ts`). 세로 도구 테마는 그대로
  - 검사: `node tests/check.cjs` 에 `classes` · `align` · `council` · `remote`, `node tests/remote.cjs`(칠판 1대 + 휴대폰 + 학생 기기, 에뮬레이터)
- v3.14.0: 발표 순서·시간
  - `src/talk.ts`(창 `#talk`, 작은 창 `#floating-talk`, 저장 `sb.talk`), 모양은 `src/talk.css`. 준비 → 순서 카드 → 무대(기다림 → 발표 → 질문) → 마침. 두 창이 같은 상태를 나누어 보이고 `paint()` 가 바뀐 글자와 막만 고침
  - 막은 `--shut`(0.13 열림 ~ 1 닫힘). 시작 전에는 닫혀 있고, 남은 시간만큼 닫히다가 끝나면 다 닫힘. 모둠원 캐릭터는 달리기에서 고른 것(`everyone()`), 모둠을 짜지 않았으면 마이크
  - 시계는 끝나는 시각 기준이고 `onTick`(Rust 1초 신호)도 함께 들어서, 발표 자료에 창이 가려져도 종이 울림. 시간이 다 돼도 저절로 넘어가지 않음
  - 순서와 어디까지 했는지는 14일 동안 간직(`run`). 그 사이 없어진 모둠·학생은 빠짐. 오늘 결석(기분 출석)은 처음부터 빠짐. '3교시에 맞추기' 는 `lessonNow()`(shell.ts)로 계산, 바뀌는 시간 20초씩을 더함
  - 게임 무대 `Stage` 에 `plain`(캔버스 없이) 추가. 검사는 `node tests/check.cjs talk`
- v3.13.0: 테마 색 새로 다듬기 · 강조 색 직접 고르기 · 더 빠르게
  - 색은 손으로 고르지 않고 계산함: `node scripts/palette.mjs` → `src/palette.css`(테마마다의 도구 색 15가지, 과목 색 `.sj-*`, 배경 그림). 계산식은 `src/oklch.ts`(OKLCH, 대비 4.5:1 보장). `src/palette.css` 는 손으로 고치지 말 것
  - 강조색: `src/accent.ts`. 준비된 색은 `index.html` 의 `[data-theme]`, 직접 고른 색은 `smartBoardTheme` 에 `#rrggbb` 로 저장하고 여덟 단계를 계산
  - 글꼴: 한글 글꼴을 조각 950개에서 파일 하나씩으로(`src/fonts.css`, `scripts/fonts.py`), 그림 문자는 코드에 나오는 것만(`vite.config.ts` 의 `virtual:used-icons`). 새 아이콘은 이름을 따옴표로 적기만 하면 들어감
  - **`backdrop-filter`(뒤 흐리기)를 쓰지 말 것** — 큰 화면에서 창을 끌거나 넘길 때마다 화면을 통째로 다시 흐림. 오로라의 유리 판은 미리 흐려 둔 그러데이션
  - 매초 하는 일(`updateClock`)은 글자가 바뀐 곳만 고침. 시작할 때 보이는지 재는 일은 한 번에(`initFloatingPanels`)
  - 검사: `node tests/check.cjs look`. 빌드한 앱으로도 돌릴 것: `npx vite build` 뒤 `dist` 를 띄우고 `SB_URL=http://localhost:포트/ node tests/check.cjs look`
- v3.12.0: 초성·낱말 퀴즈 · 기분 출석 · 학생별 모아 보기
  - 초성·낱말 퀴즈: `src/cho.ts`(창 `#cho`, 저장 `sb.cho`), 낱말 읽기와 문제 만들기는 `src/cho-bank.ts`. 한 줄에 낱말 하나, 힌트는 `낱말 | 힌트`. 점수는 점수판의 `addGroup`·`addPerson` 으로 주고 사유는 '초성 퀴즈'
  - 기분 출석: `src/mood.ts`(창 `#floating-mood`, 위젯 `mood`, 저장 `sb.mood` → 점수 기록과 같은 `score-log` 묶음, 260일 치). 번호판·위젯·아침 화면에는 왔는지만 보임. **고른 기분은 '마음 보기'(묻고 나서 열림)와 학생별 모아 보기 말고는 어디에도 그리지 말 것**. 인터넷으로 보내지 않고, 백업 파일에는 함께 들어감
  - 학생별 모아 보기: `src/student-card.ts`(창 `#modal-student`). 새로 저장하는 것 없이 `sb.scoreLog`·`sb.handin`·`sb.mood`·`sb.duty`·`sb.groups` 를 모음. 열 때마다 아무도 고르지 않은 채로 시작하고, 닫으면 내용을 지움. 학기는 3~7월 / 8~2월. 상담 내용을 적는 칸은 일부러 두지 않음
  - 창 모양은 `src/students.css`, 검사는 `cho` · `mood` · `student`
- v3.11.0: 도구 모음 고치기 · 설정 정리 · 버그 고침
  - 도구 목록은 `src/tools.ts` 한 곳(39개, 다섯 묶음), 도구 모음의 구성·순서는 `src/dock.ts`(저장 `sb.dock`, 16개까지). 저장한 것이 없으면 예전 `smartBoardToolVisibility`(숨긴 도구)를 따름
  - 묻는 창 `src/confirm.ts`(`await askConfirm(글, { title, ok, danger })`, `#modal-ask`): tauri-plugin-dialog 2.8 이 `window.confirm` 을 늘 참으로 보이는 Promise 로 바꿔서, 설치한 앱에서는 묻지 않고 지워졌음. **`confirm()` 은 쓰지 말 것**
  - 톡톡 두 번 막기 `src/tap-guard.ts`: 0.45초 안에 같은 자리에 다른 단추가 나타나 있으면 그 클릭은 버림. 스크립트의 `el.click()` 은 막지 않음
  - 아이콘(`src/main.ts` `lucideGlobal`)은 새것만 그림. 예전엔 부를 때마다 화면의 모든 아이콘을 갈아 끼워, 누르던 중이면 클릭이 사라졌음
  - 저장(`src/storage.ts`)은 실패하면 5초부터 60초까지 늘려 가며 다시 시도. 깨진 값은 `readJson()` 이 그 값만 기본으로
  - 날씨의 오늘 최고·최저는 02시 발표를 하루 한 번 따로 받음(`rangeOfToday`), 기상청의 '값 없음'(±900 이상)은 버림
  - 검사: `node tests/check.cjs` 에 `ask` · `bells2` · `tools` · `taps` · `kids`. 검사에서 같은 자리를 이어서 누를 때는 사이에 0.5초를 둘 것
- v3.10.0: 제출물 확인 · QR 투표 · 우리 반 목표 · 아침 활동
  - 제출물 확인: `src/handin.ts`(창 `#floating-handin`, 위젯 `handin`, 저장 `sb.handin`). 번호 칸은 손가락마다 따로 받아 여럿이 함께 눌러도 됨. 점수는 점수판의 `addPerson` 으로 주고 사유는 'OO 제출'
  - 투표·의견: `src/poll.ts`(창 `#poll`, 저장 `sb.poll`), 학생 화면 `student/poll.ts`. 신호는 `s.seed` 를 −30000 이하로 써서(단계·보기 묶음·여러 개·보기 수, `src/game-proto.ts`) 보안 규칙은 3.6.0 그대로. 질문과 직접 적은 보기 글은 보내지 않음(학생 기기에는 번호와 색만)
  - 우리 반 목표: `src/goal.ts`(위젯 `goal`, 창 `#modal-goal`, 축하 화면 `#goal-party`, 저장 `sb.goal`). 점수판이 바뀔 때마다 알리는 `sb:score` 이벤트를 듣고 더함. 뺀 점수는 세지 않고, 되돌리거나 지운 점수만 도로 뺌
  - 아침 활동: `src/morning.ts`(화면 `#morning`, 창 `#modal-morning`, 저장 `sb.morning`). 수업일에만 뜨고, 손으로 닫으면 그날은 다시 뜨지 않음
  - 제출물·목표·아침 활동의 모양은 `src/handin.css`, 투표와 축하 화면은 `src/games.css`
  - 검사: `node tests/check.cjs` 에 `handin` · `goal` · `morning` · `vote`, `node tests/games.cjs poll`(칠판 1대 + 학생 4대)
- v3.9.0: 점수 사유와 기록 · 새 테마 6개
  - 점수판(`src/score.ts`, 모양 `src/score.css`): 여럿 고르기(모둠·개인 한꺼번에), 사유 고르기, 기록 보기·하나 지우기·표로 복사. 되돌리기는 점수와 기록을 함께 되돌림(50번)
  - 기록 `src/score-log.ts`: 사유 목록 `sb.scoreWhy`, 기록 `sb.scoreLog`(파일 `score-log.json`, 가장 새 것 20,000개까지, 백업에 포함). 이 PC 밖으로 보내지 않음. OX 퀴즈·줄다리기 점수는 놀이 이름이 사유
  - 새 모양(`src/themes-more.css`, `data-shape`): `line` 노선도 · `pixel` 픽셀 모험 · `tray` 급식판 · `hanok` 한옥. 본문을 격자로 짜서 시간표·위젯·도구 자리까지 바꿈(집중 모드에서는 판서만). 한옥은 도구가 기본으로 위(처마 밑)
  - 색만 다른 테마 `grape` 청포도 · `cherry` 초코 체리, 강조색 `grape` · `cherry` · `dancheong`
  - 글꼴: Do Hyeon · Hahmlet(`@fontsource`), Galmuri11(`src/fonts/`, 라이선스 `Galmuri-LICENSE.txt`). 모두 SIL OFL 1.1
  - 검사: 테마 21개를 반씩 나눠 두 묶음(`themes` · `themes2`)이 함께 봄, 점수 사유는 `reasons`
- v3.8.0: OX 퀴즈 · 줄다리기
  - 함께 쓰는 틀: `src/game-room.ts` QR 대기실(달리기에서 떼어 냄, 열어 둔 방 번호 `sb.room`), `src/game-stage.ts` 화면 전체 창, 모양 `src/games.css`. 달리기 규칙·화면은 그대로
  - 통신: `src/game-proto.ts`. 달리기가 쓰던 칸을 그대로 쓰고 `s.seed` 가 음수면 다른 게임(−100번대 OX, −200번대 줄다리기) → 보안 규칙은 3.6.0 과 같아 다시 게시하지 않아도 됨
  - OX 퀴즈: `src/ox.ts`(창 `#ox`, 저장 `sb.ox`), 붙여 넣은 글에서 문제 찾기 `src/ox-bank.ts`. 문제 글은 인터넷으로 보내지 않고, 답은 공개할 때 O 인지 X 인지만 보냄
  - 줄다리기: `src/tug.ts`(창 `#tug`, 저장 `sb.tug`), 규칙 `src/tug-sim.ts`(편의 힘 = 한 사람 평균이라 인원이 달라도 공평), 그림 `src/tug-art.ts`(청군은 오른쪽, 백군은 왼쪽을 봄)
  - 학생 화면: `student/ox.ts` · `student/tug.ts`. 검사: `node tests/games.cjs`(에뮬레이터, `live` 를 붙이면 진짜 Firebase) · `node tests/check.cjs quiz`(인터넷 없이)
- v3.7.0: 학생 기기로 달리기를 켬
  - Firebase 프로젝트 `haruieum-c9a3b`(무료 Spark, Realtime Database 싱가포르, 익명 로그인). 규칙을 고치면 콘솔의 '규칙' 탭에 `firebase/database.rules.json` 을 다시 게시하고 `node tests/rules.cjs live` 로 확인
  - 학생 화면은 `.github/workflows/student-page.yml` 이 깃허브 Pages(`https://doguri25.github.io/haruieum/`)에 올림. 칠판 앱보다 먼저 바뀌므로 통신 모양(`race-net.ts`)과 규칙(`race-sim.ts`)은 옛 앱과도 맞아야 함
- v3.6.0: 점수 차이 최대 6% · 학생 기기로 달리기 바탕
  - 학생 기기로: 칠판이 방(`rooms/{방 번호}`)을 만들고 QR 을 띄움 → 학생은 `student/` 페이지에서 번호·캐릭터를 고르고 자기 기기에서 달림. 통신 `src/race-net.ts`(Firebase Realtime Database, 익명 로그인), 설정 `src/race-config.ts`(`FIREBASE` 가 비어 있으면 단추가 안 보임), 길 그림 `src/race-track.ts`(칠판·학생 함께 씀)
  - 이름과 점수는 보내지 않음(번호·캐릭터·위치·빠르기 배율만). 방은 칠판이 닫을 때 지우고, 앱이 갑자기 꺼져 남은 방은 다음에 열 때 지움(3.8.0 부터 `sb.room`)
  - 보안 규칙 `firebase/database.rules.json`: 기본 모두 거부, 방은 만든 칠판만 고침, 학생은 자기 자리·자기 기록만. 무료 요금제(Spark)는 동시에 100대까지
  - 검사: `npx firebase-tools@14 emulators:start --project demo-race` 와 `npx vite --port 1420` 을 켠 뒤 `node tests/rules.cjs`(규칙 깨 보기) · `node tests/phone.cjs`(칠판 1대 + 학생 3대로 한 판). 화면으로 볼 때는 브라우저에서 `localStorage["sb.emu"] = "1"`
  - 학생 화면 빌드: `npm run build:student` → `dist-student`
- v3.5.0: 개인 점수로 겨루는 달리기 시합
  - `src/race-sim.ts` 규칙(화면과 상관없는 계산, 점수 힘은 `POWER`, 3.6.0 부터 최대 6%), `src/race-art.ts` 캐릭터 12종·장애물·운동장 그림(캔버스, 그림 파일 없음), `src/race.ts` 준비·경주·순위 화면(`#race`, 저장 `sb.race`), 모양 `src/race.css`
- v3.4.0: 중복 없이 뽑기 · 모둠과 자리 · 점수판 · 당번 · D-day
  - 학생 목록은 모두 `getRoster()`(`src/legacy-app.js`) 하나를 씀: 명렬표에 이름이 있으면 이름 있는 번호만, 없으면 1번~인원수. 명렬표가 바뀌면 `sb:roster`, 모둠이 바뀌면 `sb:groups` 이벤트
  - 뽑기 `smartBoardPicked`(번호→그때 이름) · `smartBoardPickerNoRepeat`
  - `src/groups.ts` 모둠·자리(`sb.groups` · `sb.seats`), `src/score.ts` 점수판(`sb.scores`, 창 `#floating-score`), `src/duty.ts` 당번(`sb.duty`)·D-day(`sb.dday`), 모양 `src/classroom.css`
  - 당번은 수업일에만 넘어감(주말·`holidayOn` 제외). 쉬는 날에 정하면 `last` 를 비워 다음 수업일이 첫 차례

## 개발 PC 준비 (macOS, 한 번만)
```bash
xcode-select --install
curl --proto '=https' --tlsv1.2 https://sh.rustup.rs -sSf | sh   # 질문에는 Enter
```
Rust 설치 후 터미널을 껐다 켭니다. Node.js는 nodejs.org에서 LTS 설치.

## 실행
```bash
npm install
npm run tauri dev
```

## 자동 업데이트 운영 (깃허브 릴리스)
저장소: https://github.com/doguri25/haruieum (공개 — 앱이 로그인 없이 latest.json 을 받아야 함. 2.x 는 doguri25/smartboard-v2)

준비 (한 번만): 저장소 Settings → Secrets and variables → Actions → New repository secret →
이름 `TAURI_SIGNING_PRIVATE_KEY`, 값은 `src-tauri/updater.key` 파일 내용 전체. (키 파일은 절대 저장소에 올리지 말 것 — .gitignore 에 제외돼 있음)

새 버전 내는 순서:
```
node scripts/bump.mjs 2.6.0 "제목" "변경 사항 1" "변경 사항 2"
git add -A && git commit -m "v2.6.0" && git push
```
main 에 올라온 버전의 릴리스가 아직 없으면 워크플로가 알아서 빌드해 `v2.6.0` 릴리스를 만듭니다(이미 있는 버전이면 건너뜀).
몇 분 뒤 Releases 에 `SmartBoard_2.6.0_x64-setup.exe`, `.sig`, `latest.json` 이 올라가고,
설치된 앱은 시작할 때(그리고 6시간마다) 확인해 안내 띠를 띄움 → [지금 업데이트] → 내려받기 → 설치 → 재시작.
로고를 눌러 나오는 버전 창의 [업데이트 확인] 으로 바로 확인할 수도 있음.
Actions 탭에서 "Run workflow" 로 태그 없이 수동 실행도 가능(현재 package.json 버전으로 릴리스).

수동 배포(깃허브 액션 없이 직접 빌드한 경우): `node scripts/make-latest-json.mjs` 로 latest.json 을 만들고
setup.exe · .sig · latest.json 세 파일을 해당 버전 릴리스에 올리면 됨.

## 윈도우 설치 파일
- `SmartBoard_2.4.0_x64-setup.exe` — 설치 파일. 두 번 클릭 → 설치 → 시작 메뉴/바탕화면의 "SmartBoard" 실행.
  관리자 권한 없이 현재 사용자 계정에 설치됩니다. 처음 실행 때 v1(일렉트론)의 시간표·설정을 자동으로 가져옵니다.
- 서명이 없는 파일이라 Windows SmartScreen 경고("Windows의 PC 보호")가 뜰 수 있습니다.
  **추가 정보 → 실행** 을 누르면 됩니다.
- 이 파일은 리눅스에서 `x86_64-pc-windows-gnu` 타깃으로 크로스 컴파일해 만든 것입니다
  (`src-tauri/.cargo/config.toml`, `src-tauri/tauri.cross.conf.json` 이 그 설정). 일반 개발 PC 에서는 아래 깃허브 액션이 더 쉽습니다.

## 윈도우 설치 파일 만들기 (깃허브 액션)
맥에서는 윈도우 exe를 만들 수 없어서 깃허브 서버에서 빌드합니다.
1. 이 폴더에서 처음 한 번:
   ```bash
   git init
   git add .
   git commit -m "v2 2단계: Tauri 이전, 코드 분리, 반응형 배율"
   ```
2. github.com → New repository → 이름 `haruieum` (자동 업데이트를 쓰려면 Public) → Create
3. 화면에 나오는 안내대로:
   ```bash
   git remote add origin https://github.com/<내계정>/haruieum.git
   git branch -M main
   git push -u origin main
   ```
4. 저장소 → **Actions** 탭 → 왼쪽 "Windows 설치 파일 빌드" → **Run workflow**
5. 10~15분 뒤 완료되면 실행 페이지 하단 **Artifacts** 에서 `SmartBoard-windows-installer` 다운로드
   (압축을 풀면 `SmartBoard_2.0.0_x64-setup.exe` 가 나옵니다)

이후에는 코드를 고치고 `git add . && git commit -m "..." && git push` 한 뒤 4~5번만 반복하면 됩니다.

## API 키 준비 (한 번만)
**공공데이터포털 (날씨·미세먼지)** — data.go.kr
1. 회원가입 → 로그인
2. 검색창에 "기상청_단기예보" → `기상청_단기예보 ((구)_동네예보) 조회서비스` → 활용신청 (자동 승인)
3. 검색창에 "에어코리아 대기오염정보" → `한국환경공단_에어코리아_대기오염정보` → 활용신청
4. 마이페이지 → 인증키 발급현황 → **일반 인증키(Encoding 또는 Decoding, 아무거나)** 복사
5. 앱의 날씨 창 → ⚙ → 지역 선택 + 인증키 붙여넣기 → 저장
   (신청 직후에는 키가 아직 안 먹을 수 있어요. 최대 1시간 정도 걸립니다)

**YouTube Data API (검색용, 선택)** — console.cloud.google.com
1. 프로젝트 만들기 → "API 및 서비스" → 라이브러리 → `YouTube Data API v3` 사용 설정
2. 사용자 인증 정보 → 사용자 인증 정보 만들기 → API 키 → 복사
3. 앱의 유튜브 창 → 🔑 → 붙여넣기 → 저장
- 무료 할당량으로 하루 약 100회 검색. 주소 붙여넣기 재생은 키와 무관.

## 데이터 파일 위치
- Windows: `%APPDATA%\com.doguri.smartboard\data\`
- macOS: `~/Library/Application Support/com.doguri.smartboard/data/`
- 안에 `settings.json`, `board.json`, `notice.json`, `saved-boards.json`, `popup-note.json` 과 각각의 `.bak`,
  그리고 `alarm/` 폴더(선택한 알람 소리)가 생깁니다. 이 폴더를 통째로 복사하면 다른 PC로 옮길 수 있습니다.

## 알아둘 점
- 판서 안의 사진은 HTML 안에 base64(최대 1024px, JPEG) 로 들어갑니다. 파일 저장이라 용량 제한은 없습니다.
- v1 에서 만든 판서는 그대로 불러오지만, 예전 방식(`<font>` 태그)으로 넣은 글자색은 유지되지 않을 수 있습니다.
- `npm run dev` 로 브라우저에서만 열면 파일 대신 localStorage 를 씁니다(테스트용).
- 소음측정기(마이크)는 macOS에서 권한 설정을 추가로 해야 해서 아직 동작하지 않습니다.
- 로그인 기억은 사이트가 세션 쿠키만 쓰면(로그인 유지 옵션이 없으면) 앱을 껐다 켰을 때 다시 로그인해야 하지만,
  아이디·비밀번호는 자동으로 채워져 있으니 로그인 버튼만 누르면 됩니다. 저장된 비밀번호는 WebView2 프로필 폴더를 지우면 함께 지워집니다.
- `legacy/` 는 v1 원본 보관용입니다. 빌드에 포함되지 않습니다.

## 폴더
```
index.html               화면 (HTML만 남음)
src/main.ts              TypeScript 진입점: 아이콘, Tauri 창 API, 화면 배율
src/legacy-app.js        v1 기능 코드 전체 (다음 단계에서 모듈로 분리)
src/responsive.css       창 크기에 따른 배율 규칙
src/floating.ts/.css     떠 있는 팝업 드래그·크기조절·위치 기억
src/storage.ts           저장소 (메모리 캐시 + 파일 저장, 버킷 분리)
src/alarm-audio.ts       알람 소리 선택·재생
src/board-editor.ts/.css 판서 편집기 (TipTap): 선택 서식, 사진 크기·정렬, 표
src/weather.ts           기상청·에어코리아 날씨 (지역·인증키 설정 포함)
src/regions.ts           전국 시/군/구 좌표표 + 기상청 격자 변환
src/youtube.ts           유튜브 검색·재생
src/lunch.ts             급식 식단·학교 검색·알레르기 표시
src/net.ts               외부 API 호출 도우미 (Tauri http 플러그인)
src/host.ts              1초 tick·창 앞으로·사이트 창 열기 (Tauri 창 API)
src/skins.ts/.css        디자인 테마 (변수 정의·적용·설정 카드)
src/fit.ts               가로 도구 메뉴 너비 맞춤
src/updater.ts           자동 업데이트 확인·설치 UI
src/version.ts           버전 정보 창 (changelog.json)
src/motion.ts/.css       열고 닫는 효과·클릭 효과
src/polish.css           디자인 다듬기
scripts/bump.mjs         버전 올리기
scripts/make-latest-json.mjs  업데이트용 latest.json 만들기
public/fonts/            메이플스토리체 파일을 넣는 곳
src-tauri/src/lib.rs     Rust 명령: 파일 저장/읽기, MP3 가져오기, v1 데이터 가져오기
src/tailwind.css         Tailwind 진입 파일 (설정은 tailwind.config.js)
public/alarm.mp3         기본 알람음
legacy/                  v1 원본 보관
src-tauri/               Rust/Tauri 설정 (tauri.conf.json, 권한, 아이콘)
.github/workflows/       윈도우 exe 자동 빌드
app-icon.png             아이콘 원본 (1024x1024)
```
