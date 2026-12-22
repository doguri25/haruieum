// 학생 기기 연결 설정 (3.6.0). Firebase 웹 설정값은 공개돼도 되는 값 — 접근은 firebase/database.rules.json 이 막음
// 비어 있으면 '학생 기기로' 단추가 보이지 않음
export const FIREBASE = {
  apiKey: "AIzaSyAQ0Yw4AdcqM7CXmjbYPUb1c0tz2AQGJi0",
  authDomain: "haruieum-c9a3b.firebaseapp.com",
  databaseURL: "https://haruieum-c9a3b-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "haruieum-c9a3b",
  appId: "1:180901928074:web:6ab839e8a46244592b2173",
};
/** 학생 화면 주소 (깃허브 Pages, .github/workflows/student-page.yml 이 올림) */
export const JOIN_URL = "https://doguri25.github.io/haruieum/";
/** 개발용: localStorage sb.emu = 1 이면 이 PC 의 Firebase 에뮬레이터에 붙음 (릴리스에는 들어가지 않음) */
export const emulated = () => { try { return import.meta.env.DEV && localStorage.getItem("sb.emu") === "1"; } catch { return false; } };
export const netReady = () => emulated() || !!FIREBASE.apiKey;
export const joinPage = () => (emulated() ? `${location.origin}/student/` : JOIN_URL);
