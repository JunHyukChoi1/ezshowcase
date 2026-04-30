# ezshowcase — Android Phase 1 구현 가이드

> OS: Windows | 기기: 실기기 + 에뮬레이터  
> 목표: Capacitor + InAppBrowser로 로컬 HTML을 Android에서 전체화면으로 열고,
> 상대경로 리소스(CSS/JS/이미지/비디오)가 모두 정상 동작하는지 검증한다.

---

## 0. 전체 흐름 요약

```
환경 설치
  └─ Node.js → Android Studio → JDK → SDK → ADB 확인
프로젝트 초기화
  └─ npm init → Capacitor 설치 → www/ 골격 → capacitor.config.json
샘플 콘텐츠 제작
  └─ HTML + CSS + JS + 이미지 + mp4 → sample-v1.zip
Android 프로젝트 추가
  └─ npx cap add android → MainActivity.java 수정 → npx cap sync
PoC 코드 작성
  └─ app.js에 InAppBrowser 호출 코드 작성
파일 배치
  └─ 실기기: adb push | 에뮬레이터: adb push
빌드 & 실행
  └─ npx cap run android
검증 체크리스트 확인
```

---

## 1단계: 환경 설치

### 1-1. Node.js 설치

1. https://nodejs.org → **LTS 버전** 다운로드 및 설치
2. 설치 시 "Add to PATH" 체크 확인
3. 설치 확인:
   ```cmd
   node -v   # v18 이상
   npm -v
   ```

---

### 1-2. Android Studio 설치

1. https://developer.android.com/studio → 다운로드 및 설치
2. 첫 실행 시 **Setup Wizard** 진행:
   - Install Type: **Standard** 선택
   - 다음 컴포넌트가 자동 설치됨:
     - Android SDK (API 34 이상)
     - Android SDK Platform-Tools (ADB 포함)
     - Android Emulator
     - Intel HAXM (에뮬레이터 가속)

---

### 1-3. JDK 설치

Android Studio에 JDK가 번들로 포함되어 있으므로 별도 설치 불필요.
단, Capacitor CLI가 JDK 경로를 찾지 못하는 경우를 대비해 환경변수를 설정한다.

1. Android Studio 설치 경로에서 JDK 경로 확인:
   ```
   C:\Program Files\Android\Android Studio\jbr
   ```
2. 시스템 환경변수 추가:
   - 변수명: `JAVA_HOME`
   - 변수값: `C:\Program Files\Android\Android Studio\jbr`
3. `Path` 환경변수에 추가: `%JAVA_HOME%\bin`

---

### 1-4. SDK 및 ADB 환경변수 설정

1. Android SDK 경로 확인:
   Android Studio → Settings → Languages & Frameworks → Android SDK → **Android SDK Location**
   보통: `C:\Users\{사용자명}\AppData\Local\Android\Sdk`

2. 시스템 환경변수 추가:
   - 변수명: `ANDROID_HOME`
   - 변수값: `C:\Users\{사용자명}\AppData\Local\Android\Sdk`

3. `Path` 환경변수에 추가 (2개):
   ```
   %ANDROID_HOME%\platform-tools
   %ANDROID_HOME%\tools
   ```

4. **새 cmd 창** 열고 확인:
   ```cmd
   adb version
   # Android Debug Bridge version 1.x.x 출력되면 정상
   ```

---

### 1-5. Gradle 설치 여부 확인

Capacitor Android 빌드는 Gradle을 사용하며, Android Studio 설치 시 자동으로 포함된다.
별도 설치 불필요. `npx cap sync` 실행 시 자동으로 Gradle Wrapper가 사용된다.

---

### 1-6. 환경 전체 확인

```cmd
node -v          # v18 이상
npm -v
adb version      # platform-tools 버전 확인
java -version    # 17 이상
```

모두 정상 출력되면 환경 준비 완료.

---

## 2단계: 프로젝트 초기화

### 2-1. 프로젝트 폴더 생성 및 npm 초기화

```cmd
mkdir D:\project\ezshowcase
cd D:\project\ezshowcase
npm init -y
```

---

### 2-2. Capacitor 및 플러그인 설치

```cmd
npm install @capacitor/core @capacitor/cli
npm install @capacitor/filesystem @capacitor/network
npm install @capacitor/preferences @capacitor/app @capacitor/status-bar
npm install @capacitor/screen-orientation
npm install @capgo/inappbrowser
```

> Phase 1 PoC에서 실제로 사용하는 플러그인은 `@capgo/inappbrowser`와 `@capacitor/status-bar`지만,
> 이후 Phase에서 모두 필요하므로 한 번에 설치한다.

---

### 2-3. JSZip 설치

```cmd
# www/js/lib/ 디렉토리 생성
mkdir www\js\lib

# CDN에서 직접 다운로드 (PowerShell)
Invoke-WebRequest -Uri "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js" -OutFile "www\js\lib\jszip.min.js"
```

또는 브라우저에서 https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js 를 직접 저장.

---

### 2-4. capacitor.config.json 생성

프로젝트 루트(`D:\project\ezshowcase\`)에 `capacitor.config.json` 파일 생성:

```json
{
  "appId": "com.yourcompany.ezshowcase",
  "appName": "ezShowcase",
  "webDir": "www",
  "server": {
    "androidScheme": "https"
  },
  "plugins": {
    "StatusBar": {
      "style": "Dark",
      "backgroundColor": "#000000"
    }
  }
}
```

각 항목 설명:

| 항목 | 설명 |
|------|------|
| `appId` | 앱 고유 식별자. 보통 회사 도메인을 거꾸로 쓴다. 한 번 정하면 바꾸지 않는 것이 좋다. |
| `appName` | 기기 홈 화면에 표시될 앱 이름 |
| `webDir` | Capacitor가 앱에 번들할 웹 파일 폴더. `www/`의 파일들이 앱 안에 내장된다. |
| `androidScheme: "https"` | Android WebView 내부 URL 스킴을 https로 통일. 기본값(`http`)이면 일부 플러그인에서 mixed-content 경고 발생 가능. |
| `StatusBar.style: "Dark"` | 상태바 아이콘/텍스트 색상. `Dark` = 흰색 아이콘 (어두운 배경용) |
| `StatusBar.backgroundColor` | 앱 로딩 직후 상태바 배경색. 뷰어 열기 전 잠깐 보이는 색 |

---

### 2-5. www/ 골격 생성

아래 구조대로 파일을 생성한다:

```
www/
├── index.html
├── css/
│   └── style.css
└── js/
    ├── app.js
    ├── sync.js       (빈 파일, Phase 2에서 구현)
    ├── storage.js    (빈 파일, Phase 2에서 구현)
    ├── network.js    (빈 파일, Phase 2에서 구현)
    └── lib/
        └── jszip.min.js
```

**`www/index.html`**:
```html
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <!-- viewport-fit=cover: Android 제스처 내비게이션 영역까지 앱이 확장됨 -->
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>ezShowcase</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <!-- 스플래시 오버레이: 앱 초기화 중 표시 -->
  <div id="splash" class="splash">
    <p>로딩 중...</p>
  </div>

  <!-- 뷰 컨테이너 3개 (SPA) -->
  <div id="view-list" class="view" style="display:block;">
    <div class="nav-bar">
      <span class="nav-title">ezShowcase</span>
      <button onclick="showView('settings')">⚙</button>
    </div>
    <div id="content-list">
      <p class="empty-msg">콘텐츠 없음 (Phase 2에서 구현)</p>
    </div>

    <!-- PoC 테스트 버튼: Phase 1 전용, 이후 제거 -->
    <div class="poc-area">
      <h3>Phase 1 PoC</h3>
      <button class="btn-primary" onclick="openSampleViewer()">
        샘플 HTML 열기 (InAppBrowser)
      </button>
      <div id="poc-log" class="poc-log"></div>
    </div>
  </div>

  <div id="view-viewer" class="view" style="display:none;">
    <!-- Phase 1에서는 InAppBrowser가 별도 창으로 열리므로 이 뷰는 사용 안 함 -->
    <p>뷰어 (Phase 3에서 구현)</p>
    <button onclick="showView('list')">← 목록으로</button>
  </div>

  <div id="view-settings" class="view" style="display:none;">
    <div class="nav-bar">
      <button onclick="showView('list')">← 뒤로</button>
      <span class="nav-title">설정</span>
    </div>
    <p>설정 화면 (Phase 3에서 구현)</p>
  </div>

  <!-- 토스트 컨테이너 -->
  <div id="toast-container"></div>

  <!-- JS 로드 순서: 의존성 순서 준수 -->
  <script src="js/lib/jszip.min.js"></script>
  <script src="js/network.js"></script>
  <script src="js/storage.js"></script>
  <script src="js/sync.js"></script>
  <script src="js/app.js"></script>
</body>
</html>
```

**`www/css/style.css`**:
```css
* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  background: #f2f2f7;
  color: #1c1c1e;
  /* Android 제스처 내비게이션 safe area 대응 */
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}

.view { min-height: 100vh; }

.nav-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  background: #fff;
  border-bottom: 1px solid #e0e0e0;
}
.nav-title { font-size: 18px; font-weight: 600; }

.splash {
  position: fixed; inset: 0;
  background: #007aff;
  color: #fff;
  display: flex; align-items: center; justify-content: center;
  font-size: 20px;
  z-index: 9999;
  transition: opacity 0.3s;
}
.splash.hidden { opacity: 0; pointer-events: none; }

/* Phase 1 PoC 전용 영역 */
.poc-area {
  margin: 24px 16px;
  padding: 20px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.08);
}
.poc-area h3 { margin-bottom: 16px; color: #007aff; }

.btn-primary {
  display: block; width: 100%;
  padding: 14px;
  background: #007aff; color: #fff;
  border: none; border-radius: 10px;
  font-size: 16px; font-weight: 600;
  cursor: pointer;
}

.poc-log {
  margin-top: 16px;
  padding: 12px;
  background: #1c1c1e;
  border-radius: 8px;
  font-family: monospace;
  font-size: 13px;
  color: #34c759;
  min-height: 80px;
  white-space: pre-wrap;
}

.empty-msg { padding: 24px; color: #8e8e93; text-align: center; }

#toast-container {
  position: fixed; top: 60px; left: 50%; transform: translateX(-50%);
  z-index: 10000;
  display: flex; flex-direction: column; gap: 8px;
}
.toast {
  padding: 12px 20px;
  background: #1c1c1e; color: #fff;
  border-radius: 20px; font-size: 14px;
  animation: slideIn 0.2s ease;
}
@keyframes slideIn { from { opacity:0; transform:translateY(-10px); } to { opacity:1; transform:translateY(0); } }
```

**`www/js/app.js`** (Phase 1 PoC 포함):
```javascript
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

const { StatusBar } = window.Capacitor?.Plugins ?? {};
// StatusBar: 화면 상단 상태바(시간·배터리 표시줄)를 숨기거나 색을 바꾸는 플러그인

const { App } = window.Capacitor?.Plugins ?? {};
// App: 포그라운드/백그라운드 전환 등 앱 생명주기 이벤트를 감지하는 플러그인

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
    const { Filesystem, Directory } = window.Capacitor?.Plugins ?? {};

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
      directory: Directory.Documents
    });

    const fileUrl = result.uri; // 변환된 file:// 절대경로
    pocLog(`파일 경로: ${fileUrl}`);

    if (!InAppBrowser) {
      pocLog('ERROR: InAppBrowser 플러그인 없음');
      pocLog('→ @capgo/inappbrowser 설치 및 npx cap sync 확인');
      return;
    }

    // StatusBar.hide(): 화면 상단 상태바(시간·배터리 표시줄)를 숨겨 전체화면 효과
    // '?.' 는 StatusBar 플러그인이 없을 때 에러 없이 그냥 넘어감
    await StatusBar?.hide?.();
    pocLog('StatusBar 숨김');

    // InAppBrowser.openWebView(): 앱 위에 별도의 WebView 창을 네이티브로 띄운다.
    // 이 창은 앱의 메인 WebView와 완전히 독립된 별도 WebView다.
    // → 로컬 파일의 상대경로 리소스(CSS, JS, 이미지, 비디오)가 정상 동작하는지 이 단계에서 검증
    await InAppBrowser.openWebView({
      url: fileUrl,          // 열 HTML 파일의 file:// 경로
      options: {
        showReloadButton: false, // 새로고침 버튼 숨김 (시연 중 불필요)
        toolbarType: 'blank',    // 상단 툴바 제거 (주소창·버튼 없애서 전체화면처럼 보이게)
      }
    });

    pocLog('InAppBrowser 열기 성공 ✓');

    // InAppBrowser.addListener('browserClosed', ...):
    // 사용자가 InAppBrowser 창을 닫았을 때(뒤로가기 또는 닫기 버튼) 실행되는 콜백 등록
    // 창이 닫히면 숨겼던 상태바를 다시 복원한다.
    InAppBrowser.addListener('browserClosed', async () => {
      pocLog('InAppBrowser 닫힘 → StatusBar 복원');
      await StatusBar?.show?.(); // 상태바 다시 표시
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
```

**`www/js/network.js`** (빈 골격):
```javascript
// network.js — Phase 2에서 구현
const Network = (() => {
  async function isOnline() { return true; }
  function addListener(callback) {}
  return { isOnline, addListener };
})();
```

**`www/js/storage.js`** (빈 골격):
```javascript
// storage.js — Phase 2에서 구현
const Storage = (() => {
  return {};
})();
```

**`www/js/sync.js`** (빈 골격):
```javascript
// sync.js — Phase 2에서 구현
const Sync = (() => {
  return {};
})();
```

---

## 3단계: 샘플 HTML 콘텐츠 제작

InAppBrowser의 상대경로 리소스 로드를 검증하기 위한 샘플 콘텐츠를 제작한다.

### 3-1. 폴더 구조 생성

```cmd
mkdir test-server\contents\sample-v1\css
mkdir test-server\contents\sample-v1\js
mkdir test-server\contents\sample-v1\images
mkdir test-server\contents\sample-v1\video
```

### 3-2. 파일 내용

**`test-server/contents/sample-v1/index.html`**:
```html
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>샘플 시안 v1</title>
  <!-- 상대경로로 CSS 로드 검증 -->
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <div class="container">
    <h1>샘플 시안 v1</h1>
    <p class="subtitle">InAppBrowser 상대경로 검증용</p>

    <!-- 상대경로 이미지 로드 검증 -->
    <div class="section">
      <h2>이미지 로드</h2>
      <img id="test-img" src="images/logo.png" alt="로고"
           onload="logResult('이미지', true)"
           onerror="logResult('이미지', false)">
    </div>

    <!-- 상대경로 비디오 로드 검증 (H.264 mp4) -->
    <div class="section">
      <h2>비디오 재생</h2>
      <video id="test-video" controls playsinline width="100%"
             oncanplay="logResult('비디오', true)"
             onerror="logResult('비디오', false)">
        <source src="video/demo.mp4" type="video/mp4">
      </video>
    </div>

    <!-- JS 인터랙션 검증 -->
    <div class="section">
      <h2>JS 인터랙션</h2>
      <button class="btn" onclick="handleClick()">탭 테스트</button>
      <p id="click-result">버튼을 탭해주세요</p>
    </div>

    <!-- window.top 접근 검증 (cross-origin 에러 여부) -->
    <div class="section">
      <h2>window.top 접근</h2>
      <p id="top-result">확인 중...</p>
    </div>

    <!-- 검증 결과 로그 -->
    <div class="section">
      <h2>검증 결과</h2>
      <div id="log" class="log"></div>
    </div>
  </div>

  <!-- 상대경로로 JS 로드 검증 -->
  <script src="js/main.js"></script>
</body>
</html>
```

**`test-server/contents/sample-v1/css/style.css`**:
```css
/* CSS 상대경로 로드 검증: 이 스타일이 적용되면 CSS 로드 성공 */
body {
  font-family: sans-serif;
  margin: 0;
  background: #0a0a0a;
  color: #ffffff;
}
.container {
  max-width: 600px;
  margin: 0 auto;
  padding: 24px 16px;
}
h1 { color: #007aff; font-size: 28px; margin-bottom: 8px; }
.subtitle { color: #8e8e93; margin-bottom: 32px; }
.section { margin-bottom: 32px; }
h2 { font-size: 18px; color: #34c759; margin-bottom: 12px; }

img { max-width: 200px; border: 2px solid #34c759; border-radius: 8px; display: block; }

.btn {
  padding: 12px 24px;
  background: #007aff; color: #fff;
  border: none; border-radius: 8px;
  font-size: 16px; cursor: pointer;
  margin-bottom: 8px;
}
#click-result, #top-result { color: #ff9500; }

.log {
  background: #1c1c1e;
  border-radius: 8px;
  padding: 12px;
  font-family: monospace;
  font-size: 13px;
  color: #34c759;
  min-height: 120px;
  white-space: pre-wrap;
}
```

**`test-server/contents/sample-v1/js/main.js`**:
```javascript
// JS 상대경로 로드 검증: 이 파일이 실행되면 JS 로드 성공
console.log('[sample] main.js 로드 성공');

function log(msg) {
  const el = document.getElementById('log');
  const time = new Date().toLocaleTimeString();
  el.textContent += `[${time}] ${msg}\n`;
  console.log(`[sample] ${msg}`);
}

function logResult(type, success) {
  const icon = success ? '✓' : '✗';
  const status = success ? '성공' : '실패';
  log(`${icon} ${type} 로드: ${status}`);
}

function handleClick() {
  const el = document.getElementById('click-result');
  el.textContent = '✓ JS 인터랙션 동작 확인!';
  el.style.color = '#34c759';
  log('✓ 버튼 클릭 이벤트 정상');
}

// window.top 접근 테스트 (cross-origin 에러 여부)
window.addEventListener('load', () => {
  log('main.js 실행 시작');

  try {
    const topHref = window.top.location.href;
    document.getElementById('top-result').textContent = '✓ window.top 접근 가능: ' + topHref;
    log('✓ window.top 접근 성공');
  } catch (e) {
    document.getElementById('top-result').textContent = '⚠ window.top 접근 차단: ' + e.message;
    log('⚠ window.top 접근 차단 (cross-origin): ' + e.message);
  }
});
```

### 3-3. 샘플 이미지 생성

실제 이미지 파일이 필요하다. 아래 중 하나로 준비:

**방법 A**: 아무 PNG 파일을 `test-server/contents/sample-v1/images/logo.png`로 복사

**방법 B**: PowerShell로 간단한 PNG 생성:
```powershell
# PowerShell에서 실행
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap(200, 200)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(0, 122, 255))
$font = New-Object System.Drawing.Font("Arial", 20)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$g.DrawString("ezShowcase", $font, $brush, 20, 85)
$bmp.Save("D:\project\ezshowcase\test-server\contents\sample-v1\images\logo.png")
Write-Host "logo.png 생성 완료"
```

### 3-4. 샘플 비디오 준비

H.264 인코딩된 mp4 파일이 필요하다. 아래 중 하나로 준비:

**방법 A**: 기존 mp4 파일을 `test-server/contents/sample-v1/video/demo.mp4`로 복사
(5초 이내 짧은 파일 권장)

**방법 B**: ffmpeg으로 테스트용 mp4 생성:
```cmd
# ffmpeg 설치: https://ffmpeg.org/download.html (Windows 빌드)
# PATH에 추가 후 실행

ffmpeg -f lavfi -i testsrc=duration=5:size=320x240:rate=30 -vcodec libx264 -pix_fmt yuv420p demo.mp4
# 생성된 demo.mp4를 test-server\contents\sample-v1\video\ 로 이동
```

**방법 C**: 비디오 검증을 후순위로 미루고 이미지/CSS/JS 먼저 검증

### 3-5. ZIP 패키징

```cmd
cd test-server\contents
# PowerShell에서 실행
Compress-Archive -Path sample-v1\* -DestinationPath sample-v1.zip -Force
```

> 또는 `sample-v1` 폴더를 우클릭 → "압축(ZIP) 폴더로 보내기"  
> ZIP 내부 구조가 `index.html`, `css/`, `js/`, `images/`, `video/` 로 되어야 함.
> (sample-v1 폴더 자체가 아닌 그 안의 내용물이 루트에 있어야 함)

ZIP 구조 확인:
```cmd
# PowerShell에서 ZIP 내부 확인
$zip = [System.IO.Compression.ZipFile]::OpenRead("sample-v1.zip")
$zip.Entries | Select-Object FullName
$zip.Dispose()
```

출력 예시 (정상):
```
index.html
css/style.css
js/main.js
images/logo.png
video/demo.mp4
```

---

## 4단계: Android 프로젝트 추가 및 네이티브 설정

### 4-1. Android 프로젝트 추가

```cmd
cd D:\project\ezshowcase

:: Capacitor 초기화: capacitor.config.json이 없을 경우 실행
:: (이미 capacitor.config.json을 직접 만들었다면 이 줄은 건너뛰어도 됨)
npx cap init ezShowcase com.yourcompany.ezshowcase --web-dir www

:: android/ 폴더 생성: Android 네이티브 프로젝트 골격을 만든다
:: → android/app/src/main/ 아래에 Java 소스, 리소스, AndroidManifest.xml 등이 생성됨
npx cap add android

:: www/ 파일을 android/ 프로젝트 안으로 복사하고, 설치된 플러그인을 Android에 연결한다
:: → www/의 HTML/CSS/JS가 android/app/src/main/assets/public/ 으로 복사됨
:: → www/ 파일을 수정할 때마다 이 명령을 다시 실행해야 반영됨
npx cap sync
```

### 4-2. MainActivity.java 수정 (Immersive Sticky 모드)

파일 위치:
```
android/app/src/main/java/com/yourcompany/ezshowcase/MainActivity.java
```

Android Studio에서 열거나 텍스트 에디터로 직접 수정:

```java
package com.yourcompany.ezshowcase;

import android.os.Bundle;
import android.view.View;
import com.getcapacitor.BridgeActivity;

// BridgeActivity: Capacitor가 제공하는 기본 Activity 클래스.
// 일반 Android의 AppCompatActivity 대신 이걸 상속해야
// Capacitor 플러그인과 WebView가 정상 동작한다.
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 앱이 처음 생성될 때 호출되는 메서드
        // super.onCreate()가 Capacitor 초기화 및 WebView 세팅을 처리한다.
        super.onCreate(savedInstanceState);
        // 추가 초기화 코드가 필요하면 super.onCreate() 호출 이후에 작성
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        // 앱 창이 포커스를 얻거나 잃을 때마다 호출되는 메서드
        // hasFocus: true = 앱이 화면 전면에 있음 / false = 다른 창(알림, 다이얼로그)이 앞에 나타남
        super.onWindowFocusChanged(hasFocus);

        if (hasFocus) {
            // 포커스를 돌려받을 때마다 전체화면 모드를 재적용한다.
            // 이 메서드를 사용하는 이유:
            //   Android에서 알림창이나 다이얼로그가 나타났다 사라지면
            //   Immersive 모드(전체화면)가 자동으로 해제된다.
            //   onCreate()에서 한 번만 설정하면 해제된 후 복원이 안 되므로,
            //   포커스 복귀 시마다 여기서 재적용해야 한다.
            getWindow().getDecorView().setSystemUiVisibility(
                // IMMERSIVE_STICKY: 화면 가장자리를 살짝 스와이프하면
                //   상태바/내비게이션 바가 잠깐 나타났다가 자동으로 다시 숨는다.
                //   (일반 IMMERSIVE는 한 번 나타나면 사용자가 직접 닫아야 함)
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                // FULLSCREEN: 상단 상태바(시간, 배터리, 신호 등) 숨김
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                // HIDE_NAVIGATION: 하단 내비게이션 바(뒤로/홈/최근앱 버튼) 숨김
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                // LAYOUT_STABLE: 상태바/내비게이션 바가 나타났다 사라질 때
                //   레이아웃이 흔들리지 않도록 안정화
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                // LAYOUT_FULLSCREEN: 상태바 영역까지 앱 레이아웃이 확장됨
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                // LAYOUT_HIDE_NAVIGATION: 내비게이션 바 영역까지 앱 레이아웃이 확장됨
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            );
        }
    }
}
```

### 4-3. AndroidManifest.xml 확인

파일 위치: `android/app/src/main/AndroidManifest.xml`

AndroidManifest.xml은 앱이 필요한 권한, 구성 요소, 설정을 Android 시스템에 선언하는 파일이다.
이 파일에 없는 권한은 앱이 절대 사용할 수 없다.

아래 권한이 있는지 확인 (없으면 `<manifest>` 태그 안에 추가):
```xml
<!-- INTERNET: 서버에서 manifest.json, ZIP 파일을 다운로드하기 위해 반드시 필요 -->
<uses-permission android:name="android.permission.INTERNET" />
```

개발 중 HTTP 서버(테스트 서버) 접근을 위해 네트워크 보안 설정 추가:

`android/app/src/main/res/xml/network_security_config.xml` 파일 생성:
```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <!--
    Android 9(API 28)부터 기본적으로 HTTP(암호화되지 않은) 통신이 차단된다.
    로컬 테스트 서버는 http://로 동작하므로 개발 중에는 아래처럼 명시적으로 허용해야 한다.
    프로덕션 배포 전에는 이 설정을 제거하고 실제 서버는 https://를 사용할 것.
  -->
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="true">localhost</domain>
    <!-- 실기기에서 PC의 테스트 서버에 접근할 때 사용하는 로컬 IP -->
    <!-- 본인 환경에 맞게 수정 (ipconfig로 확인) -->
    <domain includeSubdomains="true">192.168.0.0</domain>
  </domain-config>
</network-security-config>
```

`AndroidManifest.xml`의 `<application>` 태그에 속성 추가:
```xml
<application
    android:networkSecurityConfig="@xml/network_security_config"
    ...>
```

### 4-4. Capacitor 동기화

```cmd
npx cap sync android
```

---

## 5단계: 파일 배치 (adb push)

PoC를 위해 샘플 콘텐츠를 기기의 앱 Documents 디렉토리에 수동으로 배치한다.

### 5-1. 실기기 준비

1. Android 기기에서 **개발자 옵션** 활성화:
   설정 → 휴대폰 정보 → 빌드 번호를 **7번 탭** → 개발자 옵션 활성화

2. **USB 디버깅** 활성화:
   설정 → 개발자 옵션 → USB 디버깅 ON

3. USB 케이블로 PC와 연결 후 기기에서 "USB 디버깅 허용" 팝업 → **허용**

4. 연결 확인:
   ```cmd
   adb devices
   # 출력 예: emulator-5554   device  (에뮬레이터)
   #          R3CX10XXXXX      device  (실기기)
   ```
   `unauthorized` 로 표시되면 기기에서 디버깅 허용 팝업을 다시 확인.

### 5-2. 에뮬레이터 준비 (Android Studio)

1. Android Studio → **Device Manager** (우측 패널 또는 Tools 메뉴)
2. **Create Device** → Phone → Pixel 7 (또는 Pixel Tablet for 태블릿)
3. System Image: **API 34 (Android 14)** 선택 → Download → Next → Finish
4. ▶ 버튼으로 에뮬레이터 실행
5. 실행 후 `adb devices`에서 `emulator-5554 device` 확인

### 5-3. 앱 Documents 경로 확인

```cmd
# 기기/에뮬레이터에서 앱 Documents 경로 확인
adb shell run-as com.yourcompany.ezshowcase ls files/
```

> 앱이 한 번 실행된 적 없으면 `files/` 폴더가 없을 수 있다.
> 이 경우 먼저 앱을 한 번 실행한 후 진행.

### 5-4. 디렉토리 생성 및 파일 push

```cmd
# 기기에 디렉토리 생성
adb shell run-as com.yourcompany.ezshowcase mkdir -p files/ezshowcase/contents/sample-v1/css
adb shell run-as com.yourcompany.ezshowcase mkdir -p files/ezshowcase/contents/sample-v1/js
adb shell run-as com.yourcompany.ezshowcase mkdir -p files/ezshowcase/contents/sample-v1/images
adb shell run-as com.yourcompany.ezshowcase mkdir -p files/ezshowcase/contents/sample-v1/video

# 파일 push (D:\project\ezshowcase 에서 실행)
adb push test-server\contents\sample-v1\index.html /sdcard/Download/sample-v1-index.html
adb push test-server\contents\sample-v1\css\style.css /sdcard/Download/sample-v1-style.css
adb push test-server\contents\sample-v1\js\main.js /sdcard/Download/sample-v1-main.js
adb push test-server\contents\sample-v1\images\logo.png /sdcard/Download/sample-v1-logo.png
adb push test-server\contents\sample-v1\video\demo.mp4 /sdcard/Download/sample-v1-demo.mp4
```

> `run-as`로 직접 앱 내부 경로에 push하는 방법은 기기에 따라 권한 오류가 날 수 있다.
> /sdcard/Download에 먼저 올린 뒤 아래처럼 앱 내부로 복사:

```cmd
adb shell run-as com.yourcompany.ezshowcase cp /sdcard/Download/sample-v1-index.html files/ezshowcase/contents/sample-v1/index.html
adb shell run-as com.yourcompany.ezshowcase cp /sdcard/Download/sample-v1-style.css files/ezshowcase/contents/sample-v1/css/style.css
adb shell run-as com.yourcompany.ezshowcase cp /sdcard/Download/sample-v1-main.js files/ezshowcase/contents/sample-v1/js/main.js
adb shell run-as com.yourcompany.ezshowcase cp /sdcard/Download/sample-v1-logo.png files/ezshowcase/contents/sample-v1/images/logo.png
adb shell run-as com.yourcompany.ezshowcase cp /sdcard/Download/sample-v1-demo.mp4 files/ezshowcase/contents/sample-v1/video/demo.mp4
```

배치 확인:
```cmd
adb shell run-as com.yourcompany.ezshowcase find files/ezshowcase -type f
```

출력 예시 (정상):
```
files/ezshowcase/contents/sample-v1/index.html
files/ezshowcase/contents/sample-v1/css/style.css
files/ezshowcase/contents/sample-v1/js/main.js
files/ezshowcase/contents/sample-v1/images/logo.png
files/ezshowcase/contents/sample-v1/video/demo.mp4
```

---

## 6단계: 빌드 및 실행

### 6-1. Android Studio로 빌드 및 실행 (권장)

```cmd
:: android/ 폴더를 Android Studio로 열기
:: (내부적으로 android Studio가 설치된 경로를 찾아 자동으로 실행함)
npx cap open android
```

Android Studio가 열리면:
1. Gradle 동기화가 자동 시작됨 (하단 상태바에서 진행 확인)
2. 상단 기기 선택 드롭다운에서 연결된 기기 또는 에뮬레이터 선택
3. ▶ (Run 'app') 버튼 클릭
4. 첫 빌드는 Gradle이 인터넷에서 의존성을 다운로드하므로 5~10분 소요

### 6-2. 커맨드라인으로 실행 (Android Studio 없이)

```cmd
:: www/ 파일을 android/ 로 복사 후 기기에 바로 설치·실행
npx cap run android
:: 연결된 기기가 여럿이면 선택 프롬프트가 표시됨
```

### 6-3. www/ 수정 후 빠른 재반영

```cmd
:: www/ 파일(HTML/CSS/JS)을 수정했을 때 android/에 반영
:: 앱 재빌드(네이티브 코드 컴파일) 없이 웹 파일만 교체하므로 빠름
npx cap sync android

:: Live Reload 모드: 파일 저장 시 앱이 자동으로 새로고침됨 (개발 중 유용)
:: 실기기와 PC가 같은 WiFi에 있어야 동작
npx cap run android --livereload --external
```

---

## 7단계: PoC 실행 및 검증

### 7-1. PoC 실행 순서

1. 앱 실행 → 목록 화면에 **"Phase 1 PoC"** 영역 확인
2. **"샘플 HTML 열기"** 버튼 탭
3. 하단 로그 박스에서 진행 상황 확인:
   ```
   [10:00:00] initApp() 시작
   [10:00:00] 앱 초기화 완료
   [10:00:05] InAppBrowser 호출 시작...
   [10:00:05] 파일 경로: file:///data/user/0/com.yourcompany.ezshowcase/files/ezshowcase/contents/sample-v1/index.html
   [10:00:05] StatusBar 숨김
   [10:00:06] InAppBrowser 열기 성공 ✓
   ```
4. InAppBrowser 창에서 샘플 시안 확인

### 7-2. 검증 체크리스트

| 항목 | 확인 방법 | 결과 |
|------|-----------|:----:|
| HTML 기본 렌더링 | 샘플 페이지 레이아웃이 보임 | ☐ |
| CSS 로드 | 다크 배경(#0a0a0a), 파란 제목 스타일 적용 | ☐ |
| JS 로드 | "main.js 실행 시작" 로그 표시 | ☐ |
| 이미지 로드 | "✓ 이미지 로드: 성공" 로그 + 이미지 표시 | ☐ |
| 비디오 재생 | "✓ 비디오 로드: 성공" 로그 + 재생 가능 | ☐ |
| JS 인터랙션 | "탭 테스트" 버튼 탭 → "✓ JS 인터랙션 동작 확인!" | ☐ |
| window.top | "✓ window.top 접근 성공" 또는 cross-origin 에러 메시지 | ☐ |
| 전체화면 | 상태바 + 내비게이션 바 숨김 | ☐ |
| InAppBrowser 닫기 | 뒤로가기 또는 닫기 → 목록 화면 복귀 | ☐ |

---

## 트러블슈팅

### `adb devices`에 기기가 안 보임
- USB 케이블을 데이터 전송 지원 케이블로 교체 (충전 전용 케이블은 adb 불가)
- 기기에서 USB 연결 모드를 "파일 전송(MTP)"으로 변경
- `adb kill-server && adb start-server` 후 재시도

### `run-as com.yourcompany.ezshowcase` 실패
- 앱이 설치되지 않은 상태. 먼저 앱을 빌드·설치 후 재시도.
- release 빌드는 `run-as` 불가. debug 빌드(기본)여야 함.

### InAppBrowser가 빈 화면 또는 `net::ERR_ACCESS_DENIED`
- 파일이 올바른 경로에 없는 것. `adb shell run-as ... find files/ezshowcase -type f`로 경로 재확인.
- `Directory.Documents` 경로가 `files/` 인지 확인 (Capacitor Android에서 Documents = `files/`).

### InAppBrowser 플러그인 없음 오류
```cmd
npm install @capgo/inappbrowser
npx cap sync android
```
Android Studio에서 `Build > Clean Project` 후 재빌드.

### Gradle 빌드 실패 (인터넷 없는 환경)
```cmd
# Gradle 캐시 클리어
cd android
gradlew clean
```
이후 인터넷 연결 확인 후 재빌드.

### 에뮬레이터에서 HAXM 오류
- BIOS에서 Intel VT-x 또는 AMD-V 활성화 필요
- AMD CPU의 경우 Android Studio SDK Manager에서 **Android Emulator Hypervisor Driver for AMD (WHPX)** 설치

---

## Phase 1 완료 기준

아래 항목이 **실기기와 에뮬레이터 각각에서** 확인되면 Phase 1 완료:

- [ ] 앱이 정상 실행되고 목록 화면이 표시됨
- [ ] "샘플 HTML 열기" → InAppBrowser가 열림
- [ ] 샘플 HTML의 CSS/JS/이미지 상대경로 리소스가 모두 정상 로드됨
- [ ] 비디오(mp4 H.264) 재생 가능
- [ ] 전체화면 (상태바 + 내비게이션 바 숨김) 적용됨
- [ ] InAppBrowser 닫기 후 앱으로 정상 복귀됨

> **실패 항목이 있을 경우**: 트러블슈팅 섹션 참조 후 해결되지 않으면
> iframe 방식 대안 테스트로 전환 (CLAUDE.md 5-1 참조).
