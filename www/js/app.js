// ──────────────────────────────────────────────
// app.js — 앱 초기화 + Phase 1 PoC
// ──────────────────────────────────────────────

// ── Capacitor 플러그인 가져오기 ───────────────
//
// Capacitor는 웹(HTML/JS)과 네이티브(Android/iOS) 사이의 다리 역할을 한다.
// 예를 들어 JS에서 "파일을 저장해줘"라고 하면,
// Capacitor가 Android의 실제 파일 저장 API를 대신 호출해 준다.
//
// 플러그인은 window.Capacitor.Plugins 객체 안에 들어있다.
//
// '??' 는 null병합 연산자: window.Capacitor가 없을 때(일반 브라우저에서 열었을 때) 빈 객체 {} 반환
// '?.' 는 옵셔널 체이닝: 해당 속성이 없어도 에러 대신 undefined 반환

const { InAppBrowser } = window.Capacitor?.Plugins ?? {};
// InAppBrowser: 앱 안에서 별도의 WebView 창을 띄우는 플러그인 (@capgo/inappbrowser 제공)
// 로컬 HTML 파일을 네이티브 WebView로 여는 데 사용 — Phase 1 PoC의 핵심

// StatusBar, App 플러그인은 Phase 3에서 사용 (전체화면 모드, 포그라운드 복귀 처리)

// 앱이 처음 실행되었는지 판단하는 플래그
// 처음 실행 시에만 defaultContent를 자동으로 열어야 하므로 필요 (Phase 3에서 사용)
// sessionStorage 대신 JS 변수를 쓰는 이유:
//   Capacitor WebView에서 sessionStorage는 앱을 완전히 종료해도 남아있는 경우가 있어
//   "첫 실행인지"를 신뢰할 수 없다. JS 변수는 앱 프로세스가 종료되면 반드시 초기화된다.
let _isFirstLaunch = true;


// ── 뷰 전환 ──────────────────────────────────
// 이 앱은 SPA(Single Page Application) 구조다.
// HTML 파일은 하나지만 #view-list / #view-viewer / #view-settings
// 세 개의 div를 숨기고 보이는 방식으로 화면을 전환한다.
function showView(name) {
  // 모든 .view div를 숨기고
  document.querySelectorAll('.view').forEach(v => v.style.display = 'none');
  // 원하는 뷰만 표시
  document.getElementById(`view-${name}`).style.display = 'block';
}


// ── 토스트 메시지 ─────────────────────────────
// 화면 상단에 잠깐 떴다가 사라지는 알림 메시지
function showToast(msg, duration = 3000) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), duration); // duration ms 후 DOM에서 제거 (기본 3초)
}


// ── PoC 전용 로그 출력 ────────────────────────
// 화면의 검은 로그 박스(#poc-log)에 타임스탬프와 함께 메시지를 출력한다.
// 개발자 도구 없이도 앱 동작을 눈으로 확인하기 위한 용도
function pocLog(msg) {
  const el = document.getElementById('poc-log');
  const time = new Date().toLocaleTimeString();
  el.textContent += `[${time}] ${msg}\n`;
  console.log(`[PoC] ${msg}`); // Android Studio Logcat에서도 동시에 확인 가능
}


// ── Phase 1 PoC 핵심: InAppBrowser로 로컬 HTML 열기 ─
async function openSampleViewer() {
  pocLog('InAppBrowser 호출 시작...');

  try {
    // Filesystem: Android 기기의 파일 시스템에 접근하는 Capacitor 플러그인
    // Directory: 저장 위치 상수 모음
    //   Directory.Documents → Android 실제 경로: /data/user/0/{앱ID}/files/
    //   이 경로는 앱 전용 저장 공간으로 다른 앱에서 접근 불가
    const { Filesystem } = window.Capacitor?.Plugins ?? {};
    const Directory = {
      Documents: 'DOCUMENTS',
      Data: 'DATA',
      Cache: 'CACHE'
    };

    if (!Filesystem) {
      pocLog('ERROR: Filesystem 플러그인 없음');
      return;
    }

    // Filesystem.getUri(): 상대경로 → file:// 절대경로 변환
    // InAppBrowser는 http://나 https:// 뿐 아니라 file:// 로컬 경로도 열 수 있다.
    // 예) 'ezshowcase/contents/sample-v1/index.html'
    //  →  'file:///data/user/0/com.yourcompany.ezshowcase/files/ezshowcase/contents/sample-v1/index.html'
    const result = await Filesystem.getUri({
      path: 'ezshowcase/contents/sample-v1/index.html', // Directory.Documents 기준 상대경로
      directory: Directory.Data
    });

    const fileUrl = result.uri; // 변환된 file:// 절대경로
    pocLog(`파일 경로: ${fileUrl}`);

    if (!InAppBrowser) {
      pocLog('ERROR: InAppBrowser 플러그인 없음');
      pocLog('→ @capgo/inappbrowser 설치 및 npx cap sync 확인');
      return;
    }

    // InAppBrowser.openWebView(): 앱 위에 별도의 WebView 창을 네이티브로 띄운다.
    // 이 창은 앱의 메인 WebView와 완전히 독립된 별도 WebView다.
    // → 로컬 파일의 상대경로 리소스(CSS, JS, 이미지, 비디오)가 정상 동작하는지 이 단계에서 검증
    await InAppBrowser.openWebView({
      url: fileUrl,          // 열 HTML 파일의 file:// 경로
      options: {
        showReloadButton: false, // 새로고침 버튼 숨김 (시연 중 불필요)
        toolbarType: 'blank',    // 상단 툴바 제거 (주소창·버튼 없애서 콘텐츠에 집중)
      }
    });

    pocLog('InAppBrowser 열기 성공 ✓');

    // InAppBrowser.addListener('browserClosed', ...):
    // 사용자가 InAppBrowser 창을 닫았을 때(뒤로가기 또는 닫기 버튼) 실행되는 콜백 등록
    InAppBrowser.addListener('browserClosed', () => {
      pocLog('InAppBrowser 닫힘 → 목록 화면으로 복귀');
    });

  } catch (err) {
    // 파일이 없거나 경로가 틀리면 여기서 에러 발생
    pocLog(`ERROR: ${err.message}`);
    pocLog('→ adb push로 파일이 정상 배치되었는지 확인');
    showToast(`오류: ${err.message}`);
  }
}


// ── 앱 초기화 ─────────────────────────────────
async function initApp() {
  pocLog('initApp() 시작');

  // 스플래시 화면 숨기기: 앱이 준비되면 로딩 오버레이를 fade out
  // 500ms 딜레이: DOM이 완전히 그려진 후 숨기기 위해
  setTimeout(() => {
    document.getElementById('splash').classList.add('hidden');
  }, 500);

  pocLog('앱 초기화 완료 (Phase 2-3에서 동기화/목록 로직 추가 예정)');
}


// ── 앱 시작점 ─────────────────────────────────
// DOMContentLoaded: HTML 파싱이 완료되고 DOM이 준비된 시점에 실행
// Capacitor 앱에서는 이 시점에 플러그인도 사용 가능 상태가 된다.
document.addEventListener('DOMContentLoaded', () => {

  if (window.Capacitor) {
    // App.addListener('appStateChange', ...):
    // 앱이 백그라운드(홈 버튼) → 포그라운드(앱 복귀)로 전환될 때마다 실행되는 콜백 등록
    // isActive: true → 포그라운드 복귀 / false → 백그라운드 전환
    // Phase 2에서: 복귀 시 자동 동기화 트리거로 활용
    window.Capacitor.Plugins.App?.addListener('appStateChange', ({ isActive }) => {
      if (isActive && !_isFirstLaunch) {
        // _isFirstLaunch가 false일 때만 실행
        // → 앱 첫 실행 시에는 이 블록을 건너뜀 (initApp()에서 이미 처리하므로 중복 방지)
        pocLog('포그라운드 복귀 감지');
        // Phase 2에서 여기에 runSyncWithUI() 추가 예정
      }
    });
  }

  initApp();
});