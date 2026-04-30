# ezshowcase 세부 구현 계획서

> 작성일: 2026-04-14 | 수정일: 2026-04-16 | 기준 문서: CLAUDE.md

---

## 전체 일정 요약

| Phase | 내용 | 주요 산출물 |
|-------|------|-------------|
| Phase 1 | 프로젝트 셋업 + WebView PoC | 앱 골격, InAppBrowser 로컬 파일 로드 검증 |
| Phase 2 | 동기화 서비스 구현 | network.js / storage.js / sync.js + 테스트 서버 |
| Phase 3 | UI 구현 | 목록 / 뷰어 / 설정 화면 완성 |
| Phase 4 | 자동 동기화 + 안정화 | 재시도 로직, 에러 처리, 엣지케이스 대응 |
| Phase 5 | 빌드 및 배포 | iOS TestFlight, Android APK |

> **진행 원칙**: 각 Phase의 완료 기준을 실제 디바이스에서 확인 후 다음 Phase로 진행.
> Phase 1 PoC 결과가 전체 설계의 전제 조건이므로, 실패 시 설계 수정 후 진행.

---

## Phase 1: 프로젝트 셋업 + WebView PoC

### 목표
InAppBrowser로 로컬 HTML 파일을 전체화면으로 열 수 있는지 검증한다.
이 PoC가 실패하면 iframe 방식으로 전환해야 하며, 이후 파일 저장 경로 설계도 달라진다.

---

### 1-1. 환경 준비 및 패키지 초기화

- [ ] Node.js 18+, Xcode 15+, Android Studio 최신 버전 설치 확인
- [ ] `npm init -y` 실행
- [ ] 패키지 설치:
  ```bash
  npm install @capacitor/core @capacitor/cli
  npm install @capacitor/filesystem @capacitor/network
  npm install @capacitor/preferences @capacitor/app @capacitor/status-bar
  npm install @capacitor/screen-orientation   # 뷰어에서 portrait/landscape 전환
  npm install @capgo/inappbrowser
  ```
- [ ] JSZip 다운로드 → `www/js/lib/jszip.min.js` 배치
- [ ] **배포 서버 도메인 확정** (미확정 시 개발용 `NSAllowsArbitraryLoads = YES`로 임시 대응.
  TestFlight 배포 전 도메인별 ATS 예외로 반드시 교체)

**`capacitor.config.json`**:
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

> `androidScheme: "https"` — Android WebView를 https 스킴으로 통일해 mixed-content 문제 방지.

- [ ] `npx cap doctor` 실행 후 경고 없음

---

### 1-2. www/ 앱 UI 골격 생성

```
www/
├── index.html
├── css/
│   └── style.css
└── js/
    ├── app.js
    ├── sync.js
    ├── storage.js
    ├── network.js
    └── lib/
        └── jszip.min.js
```

**`www/index.html` 구성**:
- 뷰 컨테이너 3개: `#view-list` (초기 표시), `#view-viewer`, `#view-settings`
- JS 로드 순서: `network.js` → `storage.js` → `sync.js` → `app.js` (의존성 순서)
- Capacitor 플러그인 import (`<script type="module">`)
- 스플래시 오버레이, 토스트 컨테이너

**`www/js/app.js` 초기 골격**:
- `initApp()` — DOMContentLoaded 시 실행
- `showView(viewName)` — 뷰 전환 (`list` / `viewer` / `settings`)
- 각 플러그인 import 선언만, 실제 구현은 Phase 2-3에서 채움

---

### 1-3. 샘플 인터랙티브 HTML 콘텐츠 제작

**위치**: `test-server/contents/sample-v1/`

InAppBrowser의 상대경로 리소스 로드를 검증하기 위해 모든 리소스 타입을 포함한다.

| 파일 | 목적 |
|------|------|
| `index.html` | CSS, JS, 이미지, 비디오를 상대경로로 참조 |
| `css/style.css` | 애니메이션, 인터랙션 |
| `js/main.js` | 버튼 클릭, 화면 전환 등 JS 동작 |
| `images/logo.png` | 이미지 상대경로 검증 |
| `video/demo.mp4` | 비디오 재생 검증 (H.264, 5초 이내) |

- [ ] 위 파일 제작 후 `sample-v1.zip`으로 압축 → `test-server/contents/` 배치

---

### 1-4. InAppBrowser 로컬 파일 로드 PoC

**PoC용 파일 수동 배치 방법** (Phase 2 테스트 서버 없이 진행):

```bash
# iOS 시뮬레이터 — Documents 경로 확인 후 직접 복사
xcrun simctl get_app_container booted com.yourcompany.ezshowcase data
# 출력 경로/Documents/ezshowcase/contents/sample-v1/ 에 파일 복사

# Android 에뮬레이터/실기기
adb push sample-v1/ /sdcard/Android/data/com.yourcompany.ezshowcase/files/ezshowcase/contents/sample-v1/
```

> iOS 실기기: `Info.plist`에 `UIFileSharingEnabled = YES` 추가 후 Finder로 파일 공유.
> PoC 완료 후 제거.

**검증 체크리스트**:

| 항목 | iOS | Android | 비고 |
|------|:---:|:-------:|------|
| HTML 기본 렌더링 | ☐ | ☐ | |
| CSS 상대경로 로드 | ☐ | ☐ | |
| JS 상대경로 로드 | ☐ | ☐ | |
| 이미지 상대경로 로드 | ☐ | ☐ | |
| 비디오(mp4) 재생 | ☐ | ☐ | H.264 확인 |
| 전체화면(Immersive) | ☐ | ☐ | 상태바/홈바 숨김 |
| `window.top` 접근 | ☐ | ☐ | cross-origin 에러 여부 |

**실패 시**: iframe 방식으로 전환 후 동일 항목 재검증.

---

### 1-5. iOS / Android 네이티브 프로젝트 추가

```bash
npx cap add ios
npx cap add android
npx cap sync
```

**iOS** (`ios/App/App/Info.plist`):
```xml
<key>UIStatusBarHidden</key><true/>
<!-- NO로 설정해야 UIStatusBarHidden이 앱 전체에 적용됨 -->
<key>UIViewControllerBasedStatusBarAppearance</key><false/>
```

**Android** (`android/app/src/main/java/.../MainActivity.java`):

Capacitor 플러그인만으로는 Android Immersive Sticky 모드를 완전히 적용할 수 없어 네이티브 코드 직접 수정이 필요하다.

```java
@Override
public void onWindowFocusChanged(boolean hasFocus) {
  super.onWindowFocusChanged(hasFocus);
  if (hasFocus) {
    // onWindowFocusChanged에서 재적용하는 이유:
    // 알림/다이얼로그로 포커스를 잃으면 Immersive 모드가 해제되므로 복귀 시마다 재적용 필요
    getWindow().getDecorView().setSystemUiVisibility(
      View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
      | View.SYSTEM_UI_FLAG_FULLSCREEN          // 상태바 숨김
      | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION     // 내비게이션 바 숨김
      | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
      | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
      | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    );
  }
}
```

> Android WebView의 로컬 파일 접근 설정(`setAllowFileAccess(true)`)은 Capacitor가 기본 적용하지만,
> InAppBrowser 내부 WebView에도 동일하게 적용되는지 PoC에서 확인.

**Phase 1 완료 기준**: 디바이스에서 샘플 HTML이 전체화면으로 열리고, 이미지·비디오 등 상대경로 리소스가 모두 정상 표시됨.

---

## Phase 2: 동기화 서비스 구현

### 목표
서버 manifest를 읽어 ZIP을 다운로드·해제하고 로컬에 저장하는 핵심 로직 완성.
구현 순서: `network.js` → `storage.js` → `sync.js` (의존성 방향)

---

### 2-1. 타입/상수 정의 (`www/js/constants.js`)

```javascript
// Capacitor Filesystem은 Directory.Documents 기준 상대경로 사용
const BASE_DIR = 'ezshowcase';
const CONTENTS_DIR = 'ezshowcase/contents';
const LOCAL_MANIFEST_PATH = 'ezshowcase/local-manifest.json';

const CONTENT_STATUS = {
  UP_TO_DATE: 'up_to_date',   // 로컬 버전 == 서버 버전
  UPDATE_AVAILABLE: 'update', // 서버 버전 > 로컬 버전
  DOWNLOADING: 'downloading', // 다운로드 중 (UI 전용, local-manifest에는 저장 안 함)
  NOT_DOWNLOADED: 'none',     // 로컬에 없음
  ERROR: 'error'
};

// manifest의 display 필드 생략 시 적용되는 기본값
// 뷰어 열 때: { ...DISPLAY_DEFAULTS, ...(content.display || {}) }
const DISPLAY_DEFAULTS = {
  orientation: 'auto',
  zoom: 1.0,
  scrollEnabled: true,
  bounceEnabled: false,       // 시연 중 바운스 어색함 방지
  backgroundColor: '#ffffff',
  userScalable: false         // 시연 중 핀치줌 실수 방지
};
```

---

### 2-2. `network.js` 구현

**공개 API**:
```javascript
const Network = (() => {
  async function isOnline() { ... }          // @capacitor/network Network.getStatus()
  function addListener(callback) { ... }     // 콜백: (isOnline: boolean) => void

  return { isOnline, addListener };
})();
```

> `addListener`는 `initApp()`에서 전역 1회만 등록. UI 배너 업데이트 + 다운로드 중단 신호 처리.

---

### 2-3. `storage.js` 구현

#### local-manifest.json 스키마

서버 manifest와 구조가 다르다. 뷰어 실행에 필요한 필드만 저장하고, 로컬 상태 필드를 추가한다.

```json
{
  "syncedAt": "2026-04-14T10:00:00Z",
  "defaultContentId": "jaseng-redesign",
  "contents": [
    {
      "id": "jaseng-redesign",
      "title": "자생한방병원 리뉴얼",
      "version": 3,
      "entry": "index.html",
      "thumbnail": "thumb-jaseng.jpg",
      "updatedAt": "2026-04-01T09:00:00Z",
      "display": { "orientation": "portrait" },
      "downloadedAt": "2026-04-14T10:01:00Z"   // 로컬 추가 필드
    }
  ]
}
```

> **서버 manifest 대비 차이점**:
> - 추가: `syncedAt`, `downloadedAt`
> - 제외: `description`, `file`, `baseUrl` (뷰어 실행에 불필요)
> - `defaultContentId`는 이 파일에만 저장. Preferences 이중 저장 금지.

**공개 API**:
```javascript
const Storage = (() => {
  async function ensureDirectories() { ... }
  // ezshowcase/, ezshowcase/contents/ 생성. 이미 있으면 무시.

  async function readLocalManifest() { ... }
  // 없으면 { syncedAt: null, defaultContentId: null, contents: [] } 반환

  async function writeLocalManifest(manifest) { ... }

  async function getLocalVersion(contentId) { ... }
  // local-manifest의 해당 id version 반환. 없으면 0.

  async function deleteContentDir(contentId) { ... }
  // ezshowcase/contents/{contentId}/ 재귀 삭제

  async function getContentEntryPath(contentId, entry) { ... }
  // Filesystem.getUri()로 file:// 절대경로 반환 (InAppBrowser에 전달)

  async function calculateStorageUsage() { ... }   // 설정 화면: 바이트 → MB 환산
  async function clearAllContents() { ... }        // contents/ 전체 삭제 + manifest 초기화
  async function getServerUrl() { ... }
  async function setServerUrl(url) { ... }
  async function getLastSyncTime() { ... }
  async function setLastSyncTime(isoString) { ... }

  return {
    ensureDirectories, readLocalManifest, writeLocalManifest,
    getLocalVersion, deleteContentDir, getContentEntryPath,
    calculateStorageUsage, clearAllContents,
    getServerUrl, setServerUrl, getLastSyncTime, setLastSyncTime
  };
})();
```

---

### 2-4. `sync.js` 구현

**공개 API**:
```javascript
// 모듈 상단 — Pull-to-refresh + 포그라운드 복귀 중복 실행 방지
let _isSyncing = false;

const Sync = (() => {
  async function runSync(progressCallback) {
    // 진행 콜백: ({ contentId, progress, status }) => void
    if (_isSyncing) return;
    _isSyncing = true;
    try { ... } finally { _isSyncing = false; }
  }

  async function fetchManifest(serverUrl) { ... }
  async function checkUpdates(serverManifest) { ... }

  return { runSync, fetchManifest, checkUpdates };
})();
```

**`runSync` 흐름**:
```
1. _isSyncing 체크 → true면 반환
2. Network.isOnline() → false면 반환
3. Storage.getServerUrl() → 없으면 설정 화면 유도
4. fetchManifest(serverUrl) → 실패 시 로컬 데이터로 진행
5. checkUpdates(): 서버 version > 로컬 version 항목 → updateQueue
6. updateQueue 순차 처리:
   a. progressCallback({ contentId, status: 'downloading', progress: 0 })
   b. ZIP 다운로드 → 임시 파일(tmp_{contentId}.zip)로 저장
   c. JSZip 압축 해제 → deleteContentDir() 후 파일 저장
   d. 임시 파일 삭제
   e. writeLocalManifest() 즉시 업데이트  ← 콘텐츠별로 저장 (중간 종료 대비)
   f. progressCallback({ contentId, status: 'done', progress: 100 })
7. local-manifest defaultContentId 업데이트
8. setLastSyncTime()
```

**ZIP 다운로드 진행률**:
```javascript
const response = await fetch(zipUrl);
const contentLength = +response.headers.get('Content-Length');
// Content-Length 없는 서버(청크 전송)는 -1 → 인디터미넷 UI 표시
const reader = response.body.getReader();
let received = 0;
const chunks = [];

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  chunks.push(value);
  received += value.length;
  const progress = contentLength ? Math.round((received / contentLength) * 100) : -1;
  progressCallback({ contentId, status: 'downloading', progress });
}
```

**JSZip 해제**:
```javascript
const zip = await JSZip.loadAsync(new Blob(chunks));

const TEXT_EXTENSIONS = ['.html', '.css', '.js', '.json', '.svg', '.txt', '.xml'];

for (const [relativePath, file] of Object.entries(zip.files)) {
  if (file.dir) continue;

  const ext = relativePath.substring(relativePath.lastIndexOf('.')).toLowerCase();
  const isText = TEXT_EXTENSIONS.includes(ext);

  // 바이너리(이미지, 비디오)를 string으로 읽으면 인코딩 손상 → 반드시 구분
  const content = await file.async(isText ? 'string' : 'base64');
  await Filesystem.writeFile({
    path: `${CONTENTS_DIR}/${contentId}/${relativePath}`,
    data: content,
    directory: Directory.Documents,
    recursive: true,
    encoding: isText ? Encoding.UTF8 : Encoding.Base64
  });
}
```

---

### 2-5. 테스트 서버 구축 (`test-server/`)

**`server.js`**:
```javascript
const express = require('express');
const app = express();
// 개발용 전체 CORS 허용 (Capacitor WebView의 cross-origin fetch 대응)
app.use((req, res, next) => { res.header('Access-Control-Allow-Origin', '*'); next(); });
// express.static이 Content-Length 헤더 자동 설정 → 다운로드 진행률 계산 가능
app.use(express.static('.'));
app.listen(3000, () => console.log('Test server: http://localhost:3000'));
```

> 실기기 접근: 개발 PC와 같은 WiFi 연결 후 PC의 로컬 IP 사용 (`http://192.168.x.x:3000`).
> 로컬 IP 확인: macOS `ifconfig | grep inet`, Windows `ipconfig`

**`manifest.json`**: CLAUDE.md 샘플 manifest 사용 (3개 콘텐츠)

**`contents/`**: `sample-v1.zip` (Phase 1 제작) + 추가 테스트용 zip 2개

**테스트 시나리오**:
1. 서버 실행 → 앱에서 서버 URL 입력 → 동기화 → 3개 콘텐츠 다운로드 확인
2. manifest.json version 증가 → 재동기화 → 업데이트 확인
3. 서버 종료 → 앱 재실행 → 오프라인 모드 동작 확인

**Phase 2 완료 기준**: manifest 읽기 → ZIP 다운로드·해제 → local-manifest 업데이트 정상 동작. 오프라인 상태에서도 앱 정상 실행.

---

## Phase 3: UI 구현

### 목표
목록 / 뷰어 / 설정 화면 완성. 모바일 네이티브 느낌의 터치 피드백과 스무스 전환.

---

### 3-1. 공통 스타일 (`www/css/style.css`)

```css
:root {
  --color-bg: #f2f2f7;          /* iOS 시스템 배경 */
  --color-card: #ffffff;
  --color-primary: #007aff;     /* iOS 시스템 블루 */
  --color-success: #34c759;     /* 최신 배지 */
  --color-warning: #ff9500;     /* 업데이트 배지 */
  --color-error: #ff3b30;
  --color-text: #1c1c1e;
  --color-text-secondary: #8e8e93;
  --radius-card: 12px;
  --shadow-card: 0 2px 8px rgba(0,0,0,0.08);
  --safe-area-top: env(safe-area-inset-top);       /* 노치/Dynamic Island 대응 */
  --safe-area-bottom: env(safe-area-inset-bottom);
}
```

**공통 컴포넌트**: 네비게이션 바, 카드, 상태 배지, 토스트(3초 자동 소멸), 온/오프라인 배너, 로딩 스피너

---

### 3-2. 목록 뷰 (`#view-list`)

```
┌─────────────────────────────────┐
│  ezShowcase        [⚙ 설정]     │  ← 네비게이션 바
├─────────────────────────────────┤
│  ● 온라인 | 마지막 동기화: 14:22  │  ← 상태 배너
├─────────────────────────────────┤
│ ┌─────────────────────────────┐ │
│ │  [썸네일]  자생한방병원 리뉴얼  │ │
│ │           2026년 메인 리뉴얼  │ │
│ │           [최신] 2026-04-01  │ │
│ └─────────────────────────────┘ │
│ ┌─────────────────────────────┐ │
│ │  [썸네일]  현대글로비스         │ │
│ │           [업데이트있음] ↓    │ │
│ └─────────────────────────────┘ │
└─────────────────────────────────┘
         ↑ Pull-to-refresh
```

**카드 상태별 색상**: 최신 → 초록 | 업데이트있음 → 주황 | 다운로드중 → 파랑 + 진행률 바 | 미다운로드 → 회색

**카드 탭 동작**:
```
UP_TO_DATE       → 뷰어 열기
UPDATE_AVAILABLE → 뷰어 열기 (로컬 버전으로 열고 백그라운드에서 업데이트)
DOWNLOADING      → 토스트: "다운로드 중입니다. 잠시 후 다시 시도해주세요."  (뷰어 열지 않음)
NOT_DOWNLOADED   → 개별 다운로드 시작
ERROR            → 토스트: "다운로드 오류. 새로고침을 시도해주세요."
```

> DOWNLOADING 상태에서 뷰어를 열면 불완전한 파일이 열리거나 덮어쓰기 충돌 발생 가능.

**Pull-to-refresh**: `touchstart/move/end` 감지 → 50px 이상 드래그 → 동기화 시작.
이미 `_isSyncing`이면 스피너만 표시하고 중복 실행하지 않음.

---

### 3-3. 설정 뷰 (`#view-settings`)

```
┌─────────────────────────────────┐
│  ← 뒤로         설정             │
├─────────────────────────────────┤
│  서버 URL                        │
│  [https://cdn.example.com    ]  │
│                        [저장]   │
├─────────────────────────────────┤
│  마지막 동기화: 2026-04-14 14:22  │
│  저장공간: 243 MB 사용 중          │
├─────────────────────────────────┤
│  [전체 캐시 삭제]  ← 빨간 버튼    │
└─────────────────────────────────┘
```

- 서버 URL: `<input type="url">` / `http://` 또는 `https://` 유효성 검사 / 저장 시 `Storage.setServerUrl()`
- 캐시 삭제: 확인 다이얼로그 → `Storage.clearAllContents()` → 앱 재시작 유도
- 저장공간: `Storage.calculateStorageUsage()` → MB 환산 표시

---

### 3-4. 뷰어 뷰 — 전체화면 InAppBrowser

```javascript
async function openViewer(content) {
  const display = { ...DISPLAY_DEFAULTS, ...(content.display || {}) };

  // 시안별 방향 고정 (portrait/landscape) 또는 자동 회전 (auto)
  if (display.orientation === 'auto') {
    await ScreenOrientation.unlock();
  } else {
    await ScreenOrientation.lock({ orientation: display.orientation });
  }

  await StatusBar.hide();

  // Filesystem.getUri()로 플랫폼별 file:// 절대경로 획득
  const entryPath = await Storage.getContentEntryPath(content.id, content.entry);

  await InAppBrowser.openWebView({
    url: entryPath,
    options: { /* 전체화면 옵션 — 플러그인 문서 확인 */ }
  });
}
```

**메뉴 오버레이** (InAppBrowser에 JS 주입):
- 좌상단 반투명 `[≡]` 버튼 DOM 생성
- 진입 후 3초 → fade out / 탭 → fade in + 타이머 리셋
- 버튼 탭 → `InAppBrowser.close()` → 목록으로 복귀

**뷰어 닫기 후**: `StatusBar.show()` + `ScreenOrientation.unlock()`

---

### 3-5. 앱 초기화 흐름 (`app.js`)

```javascript
// sessionStorage 대신 JS 변수 사용.
// Capacitor WebView에서 sessionStorage는 앱 종료/재시작 시 초기화 타이밍이 불안정하다.
// JS 변수는 앱 프로세스가 살아있는 동안만 유지되므로 동작이 예측 가능하다.
let _isFirstLaunch = true;

async function initApp() {
  await Storage.ensureDirectories();
  await cleanupTempFiles();         // 이전 세션 중단된 임시 파일 정리

  const syncPromise = runSyncWithUI();   // 백그라운드 동기화 시작 (UI 블로킹 없음)

  const localManifest = await Storage.readLocalManifest();
  const autoOpen = _isFirstLaunch;
  _isFirstLaunch = false;

  if (autoOpen && localManifest.defaultContentId) {
    const defaultContent = localManifest.contents?.find(
      c => c.id === localManifest.defaultContentId
    );
    if (defaultContent?.status === CONTENT_STATUS.UP_TO_DATE) {
      await openViewer(defaultContent);   // 제안설명회 모드: 바로 전체화면
      return;
    }
  }

  showView('list');
  renderContentList(localManifest);

  await syncPromise;
  renderContentList(await Storage.readLocalManifest());   // 동기화 후 목록 갱신
}

// 포그라운드 복귀 시 동기화 (_isFirstLaunch = false이므로 자동 열기 없음)
App.addListener('appStateChange', ({ isActive }) => {
  if (isActive) runSyncWithUI();
});
```

**Phase 3 완료 기준**: 카드 탭 → 시안 전체화면 열림. 서버 URL 변경 가능. Pull-to-refresh로 동기화 트리거.

---

## Phase 4: 자동 동기화 + 안정화

### 목표
네트워크 끊김, 저장공간 부족, 중복 실행 등 실제 운용 중 발생 가능한 상황 처리.

---

### 4-1. 네트워크 끊김 재시도 (지수 백오프)

```javascript
// 재시도 대기: 1초 → 2초 → 4초 (최대 3회)
async function fetchWithRetry(url, options = {}, maxRetries = 3) {
  let delay = 1000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000), ...options });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response;
    } catch (err) {
      if (attempt === maxRetries) throw err;
      await new Promise(r => setTimeout(r, delay));
      delay *= 2;
    }
  }
}
```

오프라인 전환 감지 시: 진행 중 다운로드 중단 → 임시 파일(`tmp_${contentId}.zip`) 삭제 → 상태 `UPDATE_AVAILABLE` 복원

---

### 4-2. 저장공간 부족 처리

```javascript
// iOS는 여유 공간 API 직접 접근 불가 → 다운로드 실패 에러 메시지로 감지
async function downloadWithStorageCheck(zipUrl, contentId, progressCallback) {
  try {
    return await downloadZip(zipUrl, contentId, progressCallback);
  } catch (err) {
    const msg = err.message?.toLowerCase() ?? '';
    if (msg.includes('no space') || msg.includes('disk full') || msg.includes('storage')) {
      showToast('저장공간이 부족합니다. 설정에서 캐시를 삭제해 주세요.', 'error');
    }
    throw err;
  }
}
```

---

### 4-3. 임시 파일 정리

앱 시작 시 `ensureDirectories()` 직후 호출:

```javascript
// 이전 세션에서 앱 강제 종료로 남아있는 tmp_ 파일 정리
async function cleanupTempFiles() {
  const { files } = await Filesystem.readdir({ path: CONTENTS_DIR, directory: Directory.Documents });
  for (const item of files) {
    if (item.name.startsWith('tmp_')) {
      await Filesystem.rmdir({
        path: `${CONTENTS_DIR}/${item.name}`,
        directory: Directory.Documents,
        recursive: true
      });
    }
  }
}
```

---

### 4-4. 대용량 ZIP (100MB+)

JSZip은 ZIP 전체를 메모리에 로드하므로 100MB 이상 시 OOM 위험 (구형 iPad에서 앱 강제 종료 가능).

- **현 단계**: 50MB 이하만 안정 보장. 초과 시 HEAD 요청으로 사전 감지 후 경고 토스트.
- **장기 대응**: `capacitor-zip` 네이티브 플러그인으로 교체 (스트리밍 방식으로 메모리 효율적).

---

### 4-5. 에러 시나리오 및 UX 처리

| 시나리오 | 처리 |
|---------|------|
| manifest 다운로드 실패 | 토스트 "서버 연결 실패, 로컬 데이터 사용" |
| ZIP 다운로드 실패 | 해당 콘텐츠만 `error` 표시, 나머지 계속 처리 |
| ZIP 해제 중 오류 | 임시 파일 삭제, `UPDATE_AVAILABLE` 복원 |
| 서버 URL 미설정 | 빈 목록 + "설정에서 서버 URL을 입력하세요" |
| 전체 미다운로드 + 오프라인 | "다운로드된 콘텐츠가 없습니다" 빈 화면 |
| InAppBrowser 파일 로드 실패 | "콘텐츠를 열 수 없습니다" 알림, 목록 복귀 |
| DOWNLOADING 상태 카드 탭 | 토스트 "다운로드 중입니다. 잠시 후 다시 시도해주세요." |
| 동기화 중 Pull-to-refresh | `_isSyncing` 플래그로 중복 차단, 스피너만 표시 |

**Phase 4 완료 기준**: 비행기 모드 전환, 서버 다운, 저장공간 99% 상황에서 크래시 없이 적절한 안내 표시.

---

## Phase 5: 빌드 및 배포

### 5-1. 앱 아이콘 및 스플래시 화면

```bash
npm install @capacitor/assets --save-dev
# resources/icon.png (1024×1024, 투명 배경 없음)
# resources/splash.png (2732×2732, 중앙 로고 기준)
npx capacitor-assets generate --ios --android
npx cap sync
```

---

### 5-2. iOS 빌드 (Xcode)

사전 조건: Apple Developer 계정 ($99/년), Xcode에서 Team·Bundle ID 설정

```bash
npx cap sync ios
npx cap open ios
```

Xcode: `Product > Archive` → `Distribute App > TestFlight` → App Store Connect 배포

**Info.plist 최종 확인**:
```xml
<key>UIStatusBarHidden</key><true/>
<key>UIViewControllerBasedStatusBarAppearance</key><false/>

<!-- 프로덕션: NSAllowsArbitraryLoads 사용 금지. 도메인별 예외로 작성 -->
<key>NSAppTransportSecurity</key>
<dict>
  <key>NSExceptionDomains</key>
  <dict>
    <key>cdn.example.com</key>  <!-- 실제 서버 도메인으로 교체 -->
    <dict>
      <key>NSExceptionAllowsInsecureHTTPLoads</key><false/>
      <key>NSExceptionMinimumTLSVersion</key><string>TLSv1.2</string>
    </dict>
  </dict>
</dict>
```

---

### 5-3. Android 빌드 (Android Studio)

```bash
npx cap sync android
npx cap open android
```

Android Studio: `Build > Generate Signed Bundle / APK` → `APK` → 키스토어 설정 → Release 빌드

**`AndroidManifest.xml` 확인**: `INTERNET` 권한, `network_security_config.xml` cleartext 설정(프로덕션 제거), `minSdkVersion 22+`

---

### 5-4. 배포 후 체크리스트

- [ ] iPad (iOS 16+): 온라인 동기화 → 오프라인 시연 전체 시나리오
- [ ] Android 태블릿: 동일 시나리오
- [ ] WiFi → 오프라인 전환 중 안정성
- [ ] 대용량 ZIP (50MB) 다운로드 및 해제 시간 측정
- [ ] 제안설명회 리허설: `defaultContentId` 변경 → iPad 재실행 → 바로 시안 열림 확인

**Phase 5 완료 기준**: iPad TestFlight 빌드에서 동기화 → 오프라인 시연 → 목록 전환 전체 흐름 정상 동작.

---

## 기술적 리스크

| 리스크 | 가능성 | 대응 |
|--------|:------:|------|
| InAppBrowser 로컬 파일 로드 실패 (iOS) | 중 | Phase 1에서 즉시 검증. 실패 시 iframe 대안 |
| JSZip OOM (100MB+ ZIP) | 중 | 50MB 제한 안내, `capacitor-zip` 네이티브 대안 |
| Android WebView 로컬 파일 접근 거부 | 낮 | `setAllowFileAccess(true)` + `setAllowUniversalAccessFromFileURLs(true)` |
| `Content-Length` 헤더 없는 서버 | 중 | `progress === -1` 시 인디터미넷 UI |
| 동기화 중 앱 백그라운드 전환 | 중 | AppState 감지 + 백그라운드 fetch 유지 |
| 비디오(mp4) 재생 불가 (iOS) | 낮 | H.264 인코딩 확인, `autoplay` 대신 탭으로 재생 |
| 동기화 중복 실행 | 중 | `_isSyncing` 플래그 |

---

## 파일별 구현 체크리스트

### `www/index.html`
- [ ] 뷰 컨테이너 3개 (`#view-list`, `#view-viewer`, `#view-settings`)
- [ ] JS 로드 순서: `network.js` → `storage.js` → `sync.js` → `app.js`
- [ ] 토스트 컨테이너, 로딩 오버레이
- [ ] `<meta name="viewport" content="viewport-fit=cover">`

### `www/css/style.css`
- [ ] CSS 변수 정의
- [ ] 카드 컴포넌트 (썸네일, 배지, 진행률 바)
- [ ] Pull-to-refresh 인디케이터 애니메이션
- [ ] 토스트 slide-in / fade-out
- [ ] 온/오프라인 배너
- [ ] Safe Area padding

### `www/js/network.js`
- [ ] `isOnline()` async
- [ ] `addListener(callback)` (전역 1회 등록)

### `www/js/storage.js`
- [ ] 전체 public API 구현 (2-3 참조)
- [ ] `local-manifest.json` 스키마 준수 (2-3 참조)
- [ ] `defaultContentId`는 local-manifest.json에만 저장
- [ ] `getContentEntryPath()` iOS/Android 경로 처리

### `www/js/sync.js`
- [ ] `_isSyncing` 플래그 (중복 실행 방지)
- [ ] `runSync(progressCallback)` 전체 흐름
- [ ] `fetchWithRetry()` 지수 백오프
- [ ] 텍스트/바이너리 구분 압축 해제 (확장자 기반)
- [ ] 임시 파일(`tmp_`) 관리: 완료/실패 시 삭제
- [ ] 콘텐츠별 완료마다 local-manifest 즉시 저장

### `www/js/app.js`
- [ ] `_isFirstLaunch` JS 변수 (sessionStorage 사용 금지)
- [ ] `initApp()`: cleanupTempFiles → 백그라운드 동기화 → defaultContentId 판단
- [ ] `showView(name)` 뷰 전환
- [ ] `renderContentList(manifest)` 카드 렌더링
- [ ] `openViewer(content)` display 머지 + InAppBrowser
- [ ] 카드 탭: 상태별 분기 (DOWNLOADING 차단)
- [ ] Pull-to-refresh (`_isSyncing` 체크)
- [ ] 포그라운드 복귀 이벤트

### `test-server/`
- [ ] `server.js` Express 정적 서버 + CORS
- [ ] `manifest.json` 3개 콘텐츠
- [ ] `contents/` zip 파일 3개
