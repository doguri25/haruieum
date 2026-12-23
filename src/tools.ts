// ============================================================
// 도구 목록 (3.11.0 에 shell.ts 에서 떼어 냄): '모든 도구' 화면과 아래 도구 모음(Dock)이 함께 씀
//  - 새 도구를 만들면 여기에 한 줄. group 은 '모든 도구'에서 묶이는 칸, short 는 Dock 에 쓸 짧은 이름
//  - dock: Dock 에서 눌렀을 때의 동작이 다르면 (떠 있는 창은 한 번 더 누르면 닫힘)
// ============================================================
const W = window as any;
const $ = (id: string) => document.getElementById(id);
const call = (name: string, ...args: unknown[]) => { const f = W[name]; if (typeof f === "function") return f(...args); console.warn(`${name} 함수가 없습니다`); };

export type Group = "class" | "ours" | "play" | "info" | "set";
export interface Tool { key: string; group: Group; label: string; short?: string; icon: string; tone: string; words: string; run: () => void; dock?: () => void }
export const GROUPS: { id: Group; name: string }[] = [
  { id: "class", name: "수업" },
  { id: "ours", name: "우리 반" },
  { id: "play", name: "놀이" },
  { id: "info", name: "보기와 기록" },
  { id: "set", name: "화면과 설정" },
];

/** 환경 설정을 열고 그 항목이 있는 탭으로 */
const openSettingsAt = (id: string) => { call("openSettingsModal"); W.shell?.settingsTab?.(id); };
const openToolsAt = (id: string) => { call("openToolSettings"); requestAnimationFrame(() => $("tools-" + id)?.scrollIntoView({ block: "start" })); };
// 3.1.1: 모아 보기에선 떠 있는 창이 가려져 열려 있는지 안 보이므로, 누르면 '열기'만 (예전엔 열려 있던 타이머·노트를 닫아 버렸음)
const openOnly = (elId: string, fn: string) => () => { if ($(elId)?.classList.contains("hidden") ?? true) call(fn); else W.raiseFloating?.(elId); };

export const TOOLS: Tool[] = [
  // 수업
  { key: "picker", group: "class", label: "뽑기", icon: "dices", tone: "plum", words: "뽑기 랜덤 학생 번호 이름 발표 순서 추첨 중복 없이", run: () => call("pickRandomNumber") },
  { key: "timer", group: "class", label: "타이머", icon: "timer", tone: "orange", words: "타이머 시간 초시계 스톱워치 미리 알림", run: openOnly("floating-timer", "toggleTimerPopup") },
  { key: "talk", group: "class", label: "발표 순서·시간", short: "발표", icon: "presentation", tone: "rose", words: "발표 순서 시간 모둠 발표 제비뽑기 차례 정하기 질문 무대 종 타이머", run: () => W.talk?.open?.() },
  { key: "noise", group: "class", label: "소음 측정", icon: "audio-lines", tone: "teal", words: "소음 측정 조용 소리 마이크 시끄러움", run: openOnly("floating-noise-meter", "toggleNoiseMeter") },
  { key: "nap", group: "class", label: "조용히 지키기", short: "조용히", icon: "moon-star", tone: "violet", words: "조용히 지키기 소음 조용한 시간 잠자는 동물 쉿 아침 독서 온도계 마이크", run: () => W.nap?.toggle?.(true), dock: () => W.nap?.toggle?.() },
  { key: "signal", group: "class", label: "다 했어요 신호등", short: "신호등", icon: "hand", tone: "green", words: "다 했어요 신호등 하는 중 도와주세요 이해도 이해했어요 과제 활동 진행 손들기 큐알 qr", run: () => W.signal?.open?.() },
  { key: "attention", group: "class", label: "주목!", icon: "megaphone", tone: "amber", words: "주목 집중 박수 신호 종", run: () => call("playAttentionBell") },
  { key: "council", group: "class", label: "학급 회의", short: "회의", icon: "gavel", tone: "green", words: "학급 회의 진행판 안건 의견 결정 회의록 사회자 기록자 다수결 자치 어린이회 의사봉", run: () => W.council?.open?.() },
  { key: "remote", group: "class", label: "휴대폰 리모컨", short: "리모컨", icon: "smartphone", tone: "sky", words: "휴대폰 핸드폰 스마트폰 리모컨 원격 조종 선생님 폰 QR 연결 교실 뒤", run: () => W.remote?.open?.() },
  { key: "works", group: "class", label: "작품 사진", icon: "image", tone: "green", words: "작품 사진 띄우기 학생 작품 전시 갤러리 나란히 비교 그림 공책 휴대폰 카메라 실물화상기", run: () => W.works?.open?.() },
  { key: "poll", group: "class", label: "투표·의견", short: "투표", icon: "chart-bar", tone: "violet", words: "투표 의견 모으기 설문 qr 학급 회의 다수결 찬성 반대 이해도 거수 손들기 선거", run: () => W.poll?.open?.() },
  { key: "qr", group: "class", label: "QR 코드", short: "QR", icon: "qr-code", tone: "slate", words: "qr 큐알 코드 링크 주소", run: () => W.qr?.open?.() },
  { key: "youtube", group: "class", label: "유튜브", icon: "youtube", tone: "red", words: "유튜브 영상 동영상 노래 youtube", run: () => call("openYouTube") },
  { key: "tinkerbell", group: "class", label: "팅커벨", icon: "sparkles", tone: "violet", words: "팅커벨 사이트 학습 퀴즈", run: () => call("openExternalSite", "tinkerbell") },
  { key: "iscream", group: "class", label: "아이스크림", icon: "ice-cream-cone", tone: "pink", words: "아이스크림 사이트 학습 수업자료", run: () => call("openExternalSite", "iscream") },
  // 우리 반
  { key: "score", group: "ours", label: "점수판", icon: "trophy", tone: "rose", words: "점수판 모둠 점수 개인 점수 칭찬 상점 벌점", run: () => W.score?.toggle?.(true) },
  { key: "handin", group: "ours", label: "제출물 확인", short: "제출물", icon: "inbox", tone: "green", words: "제출물 확인 숙제 과제 검사 가정통신문 회신서 걷기 안 낸 학생 일기장 독서록", run: () => W.handin?.toggle?.(true), dock: () => W.handin?.toggle?.() },
  { key: "mood", group: "ours", label: "기분 출석", icon: "smile-plus", tone: "pink", words: "기분 출석 마음 날씨 감정 결석 등교 출석부 아침 상담 살피기", run: () => W.mood?.toggle?.(true), dock: () => W.mood?.toggle?.() },
  { key: "student", group: "ours", label: "학생별 모아 보기", short: "모아 보기", icon: "id-card", tone: "plum", words: "학생별 모아 보기 상담 통지표 기록 생활기록부 누적 개인 점수 사유 제출물 출석 학기 말", run: () => W.studentCard?.open?.() },
  { key: "grow", group: "ours", label: "캐릭터 키우기", short: "캐릭터", icon: "shirt", tone: "pink", words: "캐릭터 키우기 꾸미기 꾸미개 모자 망토 옷장 아바타 개인 점수 모으기 보상 동물", run: () => W.grow?.open?.() },
  { key: "goal", group: "ours", label: "우리 반 목표", short: "목표", icon: "thermometer", tone: "red", words: "우리 반 목표 온도계 보상 학급 온도계 칭찬 모으기 점수", run: () => W.goal?.open?.() },
  { key: "groups", group: "ours", label: "모둠 짜기", short: "모둠·자리", icon: "users", tone: "aubergine", words: "모둠 짜기 조 편성 팀 나누기 섞기", run: () => W.classGroups?.open?.("group") },
  { key: "seats", group: "ours", label: "자리 바꾸기", icon: "armchair", tone: "aubergine", words: "자리 바꾸기 배치 좌석 짝 책상 섞기", run: () => W.classGroups?.open?.("seat") },
  { key: "duty", group: "ours", label: "당번·1인 1역", short: "당번", icon: "clipboard-list", tone: "teal", words: "당번 1인 1역 일인일역 역할 급식 칠판 우유", run: () => W.duty?.open?.() },
  { key: "dday", group: "ours", label: "D-day", icon: "calendar-heart", tone: "plum", words: "d-day 디데이 남은 날 방학 현장학습 시험", run: () => W.dday?.open?.() },
  { key: "morning", group: "ours", label: "아침 활동", icon: "sunrise", tone: "amber", words: "아침 활동 할 일 자습 책 읽기 우유 등교 1교시 전", run: () => W.morning?.open?.() },
  { key: "birthday", group: "ours", label: "생일", icon: "cake", tone: "rose", words: "생일 생년월일 축하 케이크 이번 달 생일 파티 노래", run: () => W.birthday?.open?.() },
  { key: "recess", group: "ours", label: "쉬는 시간 화면", short: "쉬는 시간", icon: "hourglass", tone: "orange", words: "쉬는 시간 화면 준비물 다음 교시 다음 시간 과목 교과서 남은 시간 점심시간", run: () => W.recess?.open?.() },
  { key: "classes", group: "ours", label: "전담 모드", short: "반 바꾸기", icon: "door-open", tone: "teal", words: "전담 교사 모드 반 바꾸기 여러 반 전담교사 교과 교환 수업 진도 5-1 5-2 다른 반 명단", run: () => W.classes?.open?.() },
  { key: "roster", group: "ours", label: "학생 명렬표", short: "명렬표", icon: "contact-round", tone: "rose", words: "학생 명렬표 이름 명단 번호 전학 반 아이들 엑셀 붙여넣기", run: () => openToolsAt("roster") },
  // 놀이
  { key: "race", group: "play", label: "달리기 시합", short: "달리기", icon: "flag", tone: "orange", words: "달리기 시합 게임 순위 정하기 장애물 캐릭터 운동회 경주 개인 점수", run: () => W.race?.open?.() },
  { key: "ox", group: "play", label: "OX 퀴즈", icon: "circle-question-mark", tone: "sky", words: "ox 오엑스 퀴즈 게임 문제 골든벨 정리 살아남기 패자부활", run: () => W.ox?.open?.() },
  { key: "tug", group: "play", label: "줄다리기", icon: "hand-grab", tone: "teal", words: "줄다리기 게임 청군 백군 운동회 모둠 대항 편", run: () => W.tug?.open?.() },
  { key: "math", group: "play", label: "연산 대결", icon: "calculator", tone: "green", words: "연산 대결 구구단 덧셈 뺄셈 곱셈 나눗셈 더하기 빼기 곱하기 나누기 수학 계산 게임 암산 받아올림", run: () => W.math?.open?.() },
  { key: "cho", group: "play", label: "초성·낱말 퀴즈", short: "초성 퀴즈", icon: "spell-check", tone: "gold", words: "초성 낱말 퀴즈 게임 단어 맞히기 글자 섞기 빈칸 속담 어휘 국어 정리", run: () => W.cho?.open?.() },
  // 보기와 기록
  { key: "lunch", group: "info", label: "급식", icon: "utensils", tone: "green", words: "급식 점심 식단 메뉴 알레르기 칼로리 학교", run: () => call("openLunchModal") },
  { key: "weather", group: "info", label: "날씨", icon: "sun", tone: "sky", words: "날씨 미세먼지 기온 비 눈 지역", run: () => call("openWeather") },
  { key: "calendar", group: "info", label: "학사일정", icon: "calendar-days", tone: "rose", words: "학사일정 달력 휴일 방학 행사 쉬는 날", run: () => call("openCalendar") },
  { key: "popupnote", group: "info", label: "팝업 노트", icon: "sticky-note", tone: "gold", words: "팝업 노트 메모 쪽지", run: openOnly("floating-popup-note", "togglePopupNote") },
  { key: "saved", group: "info", label: "지난 기록", short: "기록", icon: "folder-open", tone: "aubergine", words: "지난 기록 보관 판서 알림장 불러오기 목록", run: () => call("openSavedBoards") },
  { key: "save", group: "info", label: "지금 보관", short: "보관", icon: "archive", tone: "aubergine", words: "보관 저장 기록 남기기", run: () => call("saveBoard") },
  // 화면과 설정
  { key: "focus", group: "set", label: "집중 모드", icon: "maximize-2", tone: "ink", words: "집중 모드 크게 전체 판서만", run: () => W.shell?.toggleFocus?.(true) },
  { key: "widgets", group: "set", label: "위젯 편집", icon: "layout-panel-left", tone: "plum", words: "위젯 편집 첫 화면 오른쪽 칸 고르기 순서 메모", run: () => W.widgets?.openEditor?.() },
  { key: "theme", group: "set", label: "디자인 테마", icon: "palette", tone: "orange", words: "디자인 테마 스킨 색 배경 오로라 다크 칠판", run: () => openSettingsAt("settings-theme") },
  { key: "bells", group: "set", label: "교시 알람", icon: "bell-ring", tone: "orange", words: "교시 알람 종소리 수업 종 쉬는 시간 멜로디", run: () => call("openAlarmSettingsModal") },
  { key: "time", group: "set", label: "시간·지정 알람", short: "지정 알람", icon: "alarm-clock", tone: "orange", words: "시간 지정 알람 시계 24시간 퇴근", run: () => call("openTimeSettingsModal") },
  { key: "tools", group: "set", label: "도구 설정", icon: "settings-2", tone: "graphite", words: "도구 설정 dock 숨기기 학생 명렬표 뽑기 번호 위치", run: () => call("openToolSettings") },
  { key: "settings", group: "set", label: "환경 설정", icon: "settings", tone: "graphite", words: "환경 설정 시간표 과목 학교 업데이트", run: () => call("openSettingsModal") },
  { key: "backup", group: "set", label: "데이터 백업", icon: "database", tone: "graphite", words: "데이터 백업 복원 저장 옮기기 새 pc", run: () => openSettingsAt("settings-backup") },
  { key: "about", group: "set", label: "버전 정보", icon: "info", tone: "slate", words: "버전 정보 업데이트 만든 사람", run: () => call("showVersionInfo") },
];
export const toolOf = (key: string) => TOOLS.find((t) => t.key === key);
