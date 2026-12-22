// ============================================================
// 띄워 둔 발표 자료 넘기기 (3.16.0) — 휴대폰 리모컨이 씀. 윈도우에서만 움직이고 다른 OS 에서는 0(쓸 수 없음)
//  - 보낼 수 있는 자판은 아래 KEYS 에 적은 것뿐 (글자를 치거나 명령을 내릴 수 없음)
//  - 자판은 맨 앞 창으로 감. 하루이음이 앞에 있으면 슬라이드 쇼(없으면 바로 전에 쓰던 창)를 앞으로 꺼낸 뒤 보냄
//  - F5(쇼 시작)와 B(검은 화면)는 다른 프로그램에서는 새로 고침이나 글자가 되므로 파워포인트·한쇼에서만
//  - 라이브러리를 쓰지 않아 `rustc --test src/deck.rs` 로 따로 검사할 수 있음 (.github/workflows/build-windows.yml)
// ============================================================

/// 0 쓸 수 없음 · 1 띄운 자료 없음 · 2 다른 프로그램 · 3 파워포인트·한쇼(편집) · 4 슬라이드 쇼
#[cfg(not(windows))]
pub fn state() -> u8 { 0 }
#[cfg(not(windows))]
pub fn press(_name: &str) -> &'static str { "off" }
#[cfg(not(windows))]
pub fn watch() {}

#[cfg(windows)]
pub use win::{press, state, watch};

#[cfg(windows)]
mod win {
    use std::sync::atomic::{AtomicIsize, Ordering};

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct KeybdInput { vk: u16, scan: u16, flags: u32, time: u32, extra: usize }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct MouseInput { dx: i32, dy: i32, data: u32, flags: u32, time: u32, extra: usize }
    /// INPUT 의 크기는 가장 큰 마우스 쪽에 맞춰짐 (64비트에서 40바이트). 다르면 SendInput 이 아무것도 하지 않음
    #[repr(C)]
    #[derive(Clone, Copy)]
    union Body { key: KeybdInput, _mouse: MouseInput }
    #[repr(C)]
    #[derive(Clone, Copy)]
    pub(super) struct Input { kind: u32, body: Body }

    #[link(name = "user32")]
    extern "system" {
        fn SendInput(count: u32, inputs: *const Input, size: i32) -> u32;
        fn GetForegroundWindow() -> isize;
        fn SetForegroundWindow(h: isize) -> i32;
        fn GetWindowThreadProcessId(h: isize, pid: *mut u32) -> u32;
        fn IsWindow(h: isize) -> i32;
        fn IsWindowVisible(h: isize) -> i32;
        fn IsIconic(h: isize) -> i32;
        fn GetClassNameW(h: isize, buf: *mut u16, len: i32) -> i32;
        fn FindWindowW(class: *const u16, title: *const u16) -> isize;
        fn MapVirtualKeyW(code: u32, kind: u32) -> u32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        fn CloseHandle(h: isize) -> i32;
        fn QueryFullProcessImageNameW(h: isize, flags: u32, buf: *mut u16, len: *mut u32) -> i32;
    }

    const KEYUP: u32 = 2;
    const EXTENDED: u32 = 1;
    /// 이름, 가상 키, 확장 키인지
    const KEYS: [(&str, u16, bool); 9] = [
        ("next", 0x22, true),   // Page Down
        ("prev", 0x21, true),   // Page Up
        ("start", 0x74, false), // F5
        ("black", 0x42, false), // B
        ("end", 0x1B, false),   // Esc
        ("up", 0xAF, true),
        ("down", 0xAE, true),
        ("mute", 0xAD, true),
        ("media", 0xB3, true),  // 재생·멈춤
    ];
    /// 바로 전에 쓰던 (하루이음이 아닌) 창
    static LAST: AtomicIsize = AtomicIsize::new(0);

    fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() }
    fn pid_of(h: isize) -> u32 { let mut p = 0u32; unsafe { GetWindowThreadProcessId(h, &mut p) }; p }
    fn ours(h: isize) -> bool { pid_of(h) == std::process::id() }
    fn class_of(h: isize) -> String { let mut b = [0u16; 128]; let n = unsafe { GetClassNameW(h, b.as_mut_ptr(), b.len() as i32) }; String::from_utf16_lossy(&b[..n.max(0) as usize]) }
    /// 실행 파일 이름 (소문자)
    fn exe_of(h: isize) -> String {
        let mut b = [0u16; 1024]; let mut n = b.len() as u32;
        unsafe {
            let p = OpenProcess(0x1000, 0, pid_of(h)); // PROCESS_QUERY_LIMITED_INFORMATION
            if p == 0 { return String::new(); }
            let ok = QueryFullProcessImageNameW(p, 0, b.as_mut_ptr(), &mut n); CloseHandle(p);
            if ok == 0 { return String::new(); }
        }
        String::from_utf16_lossy(&b[..n as usize]).rsplit('\\').next().unwrap_or("").to_lowercase()
    }
    /// 바탕 화면·작업 표시줄처럼 자료가 아닌 것
    fn shell(class: &str) -> bool { matches!(class, "" | "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd" | "XamlExplorerHostIslandWindow" | "ForegroundStaging" | "MultitaskingViewFrame") }
    fn usable(h: isize) -> bool { h != 0 && unsafe { IsWindow(h) != 0 && IsWindowVisible(h) != 0 && IsIconic(h) == 0 } && !ours(h) && !shell(&class_of(h)) }
    const SHOW: &str = "screenClass"; // 파워포인트 슬라이드 쇼 창
    const PODIUM: &str = "PodiumParent"; // 화면이 둘일 때 선생님 쪽에 뜨는 발표자 보기
    const PPT: &str = "powerpnt.exe";
    fn show_window() -> isize { let c = wide(SHOW); let h = unsafe { FindWindowW(c.as_ptr(), std::ptr::null()) }; if usable(h) { h } else { 0 } }
    /// 자판을 받을 창. 하루이음이 앞에 있으면 슬라이드 쇼, 그다음 바로 전에 쓰던 창. 쇼를 하면서 편집 창을 눌러 둔 때도 쇼 쪽으로
    fn target() -> isize {
        let front = unsafe { GetForegroundWindow() }; let show = show_window();
        if usable(front) { return if show != 0 && front != show && exe_of(front) == PPT && class_of(front) != PODIUM { show } else { front }; }
        if show != 0 { return show; }
        let last = LAST.load(Ordering::Relaxed); if usable(last) { last } else { 0 }
    }
    fn kind(h: isize) -> u8 { if h == 0 { return 1; } if matches!(class_of(h).as_str(), SHOW | PODIUM) { return 4; } match exe_of(h).as_str() { PPT | "hshow.exe" => 3, _ => 2 } }

    /// 1초마다: 앞에 있던 창을 기억
    pub fn watch() { let h = unsafe { GetForegroundWindow() }; if usable(h) { LAST.store(h, Ordering::Relaxed); } }
    pub fn state() -> u8 { kind(target()) }

    fn stroke(vk: u16, extended: bool, up: bool) -> Input {
        let flags = if extended { EXTENDED } else { 0 } | if up { KEYUP } else { 0 };
        Input { kind: 1, body: Body { key: KeybdInput { vk, scan: unsafe { MapVirtualKeyW(vk as u32, 0) } as u16, flags, time: 0, extra: 0 } } }
    }
    fn tap(vk: u16, extended: bool, times: u32) -> bool {
        let v: Vec<Input> = (0..times).flat_map(|_| [stroke(vk, extended, false), stroke(vk, extended, true)]).collect();
        unsafe { SendInput(v.len() as u32, v.as_ptr(), std::mem::size_of::<Input>() as i32) == v.len() as u32 }
    }
    /// "ok" 보냄 · "none" 띄운 자료가 없음 · "no" 할 수 없음
    pub fn press(name: &str) -> &'static str {
        let Some(&(_, vk, ext)) = KEYS.iter().find(|k| k.0 == name) else { return "no" };
        let done = |ok: bool| if ok { "ok" } else { "no" };
        // 소리와 재생은 어느 창이 앞에 있어도 됨. 소리는 한 번에 2씩 움직이므로 세 번
        if vk >= 0xAD { return done(tap(vk, ext, if name == "up" || name == "down" { 3 } else { 1 })); }
        let h = target(); if h == 0 { return "none"; }
        let k = kind(h); if (name == "start" && k != 3) || (name == "black" && k != 4) { return "no"; }
        unsafe {
            if GetForegroundWindow() != h {
                SetForegroundWindow(h);
                for _ in 0..20 { if GetForegroundWindow() == h { break; } std::thread::sleep(std::time::Duration::from_millis(15)); }
                if GetForegroundWindow() != h { return "no"; }
                std::thread::sleep(std::time::Duration::from_millis(60)); // 앞으로 나온 창이 자판을 받을 준비를 할 틈
            }
        }
        done(tap(vk, ext, 1))
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        #[test]
        fn input_size() { assert_eq!(std::mem::size_of::<Input>(), if cfg!(target_pointer_width = "64") { 40 } else { 28 }); }
        #[test]
        fn unknown_key_is_refused() { assert_eq!(press("a"), "no"); assert_eq!(press(""), "no"); }
        /// 윈도우가 자판 신호를 받아들이는지 (소리 끄기를 두 번 눌러 원래대로)
        #[test]
        fn windows_takes_keys() { assert_eq!(press("mute"), "ok"); assert_eq!(press("mute"), "ok"); }
        #[test]
        fn looks_at_windows() { watch(); let h = unsafe { GetForegroundWindow() }; println!("앞 창 {h} [{}] {} → {}", class_of(h), exe_of(h), state()); assert!((1..=4).contains(&state())); }
    }
}
