# ezshowcase 세부 구현 계획서

> 작성일: 2026-04-14
> 기준 문서: CLAUDE.md

---

## 전체 일정 요약

| Phase | 내용 | 주요 산출물 |
|-------|------|-------------|
| Phase 1 | 프로젝트 셋업 + WebView PoC | 실행 가능한 앱 골격, InAppBrowser 로컬 파일 로드 검증 |
| Phase 2 | 동기화 서비스 구현 | network.js / storage.js / sync.js + 테스트 서버 |
| Phase 3 | UI 구현 | 목록 / 뷰어 / 설정 화면 완성 |
| Phase 4 | 자동 동기화 + 안정화 | 재시도 로직, 에러 처리, 엣지케이스 대응 |
| Phase 5 | 빌드 및 배포 | iOS TestFlight, Android APK |

---

## Phase 1: 프로젝트 셋업 + WebView PoC

### 목표
- Capacitor 6 프로젝트를 초기화하고, InAppBrowser로 로컬 HTML을 로드할 수 있는지 검증한다.
- 이 단계가 완료되면 "앱 실행 → 로컬 HTML 전체화면" 흐름이 디바이스에서 확인된다.

### 1-1. 환경 준비 및 패키지 초기화

**작업 목록**:
- [ ] Node.js 18+, Xcode 15+, Android Studio 최신 버전 설치 확인
- [ ] `npm init -y` 실행
- [ ] 핵심 패키지 설치:
  ```bash
  npm install @capacitor/core @capacitor/cli
  npm install @capacitor/filesystem @capacitor/network
  npm install @capacitor/preferences @capacitor/app @capacitor/status-bar
  npm install @capgo/inappbrowser
  ```
- [ ] JSZip 다운로드 → `www/js/lib/jszip.min.js` 배치

**`capacitor.config.ts` 초기 설정**:
```typescript
import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.yourcompany.ezshowcase',
  appName: 'ezShowcase',
  webDir: 'www',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    StatusBar: {
      style: 'Dark',
      backgroundColor: '#000000'
    }
  }
};

export default config;
```

**확인 포인트**:
- `npx cap doctor` 실행 후 경고 없음

---

### 1-2. www/ 앱 UI 골격 생성

**생성 파일**:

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

**`www/index.html` 골격**:
- 뷰 컨테이너 3개 (`#view-list`, `#view-viewer`, `#view-settings`)
- 초기에는 `#view-list`만 `display: block`, 나머지는 `none`
- Capacitor 플러그인 import (`<script type="module">`)
- 스플래시 오버레이 (로딩 중 표시용)

**`www/js/app.js` 초기 골격**:
- `initApp()` — DOMContentLoaded 시 실행
- `showView(viewName)` — 뷰 전환 함수 (`list` / `viewer` / `settings`)
- 각 플러그인 import만 선언, 실제 구현은 Phase 2-3에서 채움

---

### 1-3. 샘플 인터랙티브 HTML 콘텐츠 제작

**위치**: `test-server/contents/sample-v1/`

**포함 요소 (InAppBrowser 상대경로 검증용)**:
- `index.html` — CSS, JS, 이미지, 비디오를 모두 상대경로로 참조
- `css/style.css` — 애니메이션, 인터랙션 포함
- `js/main.js` — 버튼 클릭, 화면 전환 등 JS 인터랙션
- `images/logo.png` — 샘플 이미지
- `video/demo.mp4` — 짧은 샘플 비디오 (H.264, 5초 이내)

**ZIP 패키징**: `sample-v1.zip`으로 압축 → `test-server/contents/` 배치

---

### 1-4. InAppBrowser 로컬 파일 로드 PoC

**검증 시나리오**:
1. `sample-v1.zip`을 앱 Documents 디렉토리에 수동 배치 (또는 임시 복사 코드 작성)
2. `@capgo/inappbrowser`로 `file:///.../ezshowcase/contents/sample-v1/index.html` 열기
3. 아래 항목 체크:

| 항목 | iOS | Android | 비고 |
|------|-----|---------|------|
| HTML 기본 렌더링 | | | |
| CSS 상대경로 로드 | | | |
| JS 상대경로 로드 | | | |
| 이미지 상대경로 로드 | | | |
| 비디오(mp4) 재생 | | | H.264 확인 |
| 전체화면(Immersive) | | | 상태바/홈바 숨김 |
| `window.top` 접근 | | | cross-origin 에러 여부 |

**실패 시 대안**: iframe 방식으로 전환 후 동일 체크리스트 재검증

---

### 1-5. iOS / Android 네이티브 프로젝트 추가

```bash
npx cap add ios
npx cap add android
npx cap sync
```

**iOS 추가 설정** (`ios/App/App/Info.plist`):
```xml
<key>UIStatusBarHidden</key><true/>
<key>UIViewControllerBasedStatusBarAppearance</key><false/>
```

**Android 추가 설정** (`android/app/src/main/java/.../MainActivity.java` 또는 Capacitor 설정):
- Immersive Sticky 모드 확인
- `WebSettings.setAllowFileAccess(true)` 확인

**Phase 1 완료 기준**: 디바이스(또는 시뮬레이터)에서 샘플 HTML이 전체화면으로 열리고, 모든 상대경로 리소스(이미지, 비디오)가 정상 표시됨.

---

## Phase 2: 동기화 서비스 구현

### 목표
- 서버 manifest.json을 읽어 ZIP을 다운로드·해제하고 로컬에 저장하는 핵심 로직을 완성한다.
- 테스트 서버로 전체 동기화 흐름을 end-to-end 검증한다.

### 2-1. 타입/상수 정의 (`www/js/app.js` 또는 별도 `constants.js`)

```javascript
// 로컬 저장 경로 상수
const BASE_DIR = 'ezshowcase';
const CONTENTS_DIR = 'ezshowcase/contents';
const LOCAL_MANIFEST_PATH = 'ezshowcase/local-manifest.json';

// 콘텐츠 상태값
const CONTENT_STATUS = {
  UP_TO_DATE: 'up_to_date',     // 최신
  UPDATE_AVAILABLE: 'update',   // 업데이트 있음
  DOWNLOADING: 'downloading',   // 다운로드 중
  NOT_DOWNLOADED: 'none',       // 미다운로드
  ERROR: 'error'                // 오류
};

// display 기본값
const DISPLAY_DEFAULTS = {
  orientation: 'auto',
  zoom: 1.0,
  scrollEnabled: true,
  bounceEnabled: false,
  backgroundColor: '#ffffff',
  userScalable: false
};
```

---

### 2-2. `network.js` 구현

**역할**: 온라인/오프라인 상태 감지 및 변경 이벤트 구독

**공개 API**:
```javascript
const Network = (() => {
  // 현재 네트워크 상태 반환
  async function isOnline() { ... }

  // 상태 변경 리스너 등록 (콜백: (isOnline) => void)
  function addListener(callback) { ... }

  return { isOnline, addListener };
})();
```

**구현 포인트**:
- `@capacitor/network`의 `Network.getStatus()` 사용
- `Network.addListener('networkStatusChange', ...)` 로 변경 감지
- 앱 UI의 온라인/오프라인 배지 업데이트 트리거

---

### 2-3. `storage.js` 구현

**역할**: 로컬 파일시스템 추상화, manifest 읽기/쓰기, 콘텐츠 폴더 관리

**공개 API**:
```javascript
const Storage = (() => {
  // 초기 디렉토리 구조 생성 (최초 실행 시)
  async function ensureDirectories() { ... }

  // local-manifest.json 읽기 (없으면 { contents: [] } 반환)
  async function readLocalManifest() { ... }

  // local-manifest.json 쓰기
  async function writeLocalManifest(manifest) { ... }

  // 특정 콘텐츠 로컬 버전 조회 (없으면 0 반환)
  async function getLocalVersion(contentId) { ... }

  // 콘텐츠 폴더 삭제 (업데이트 전 정리)
  async function deleteContentDir(contentId) { ... }

  // 콘텐츠의 entry 파일 절대경로 반환 (InAppBrowser용)
  async function getContentEntryPath(contentId, entry) { ... }

  // 저장공간 사용량 계산 (바이트)
  async function calculateStorageUsage() { ... }

  // 전체 콘텐츠 삭제
  async function clearAllContents() { ... }

  // 서버 URL 저장/조회 (Preferences)
  async function getServerUrl() { ... }
  async function setServerUrl(url) { ... }

  // 마지막 동기화 시각 저장/조회 (Preferences)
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

**구현 포인트**:
- `@capacitor/filesystem` — `Directory.Documents` 기준
- `@capacitor/preferences` — 서버 URL, 동기화 시각 저장
- `ensureDirectories`: `ezshowcase/`, `ezshowcase/contents/` mkdir (이미 있으면 무시)
- `getContentEntryPath`: `Filesystem.getUri()` 로 `file://` 절대경로 반환

---

### 2-4. `sync.js` 구현

**역할**: manifest 다운로드 → 버전 비교 → ZIP 다운로드 → 압축 해제

**공개 API**:
```javascript
const Sync = (() => {
  // 전체 동기화 실행 (진행 콜백: ({ contentId, progress, status }) => void)
  async function runSync(progressCallback) { ... }

  // manifest만 다운로드하여 반환 (네트워크 필요)
  async function fetchManifest(serverUrl) { ... }

  // 개별 콘텐츠 업데이트 여부 확인 목록 반환
  async function checkUpdates(serverManifest) { ... }

  return { runSync, fetchManifest, checkUpdates };
})();
```

**`runSync` 세부 흐름**:
```
1. Network.isOnline() 확인 → false면 즉시 반환 (오프라인 알림)
2. Storage.getServerUrl() → URL 없으면 설정 화면 유도
3. fetchManifest(serverUrl) → 실패 시 catch, 로컬 데이터로 진행
4. checkUpdates(serverManifest):
   - 서버 contents 순회
   - Storage.getLocalVersion(id) 와 서버 version 비교
   - 업데이트 필요 항목 목록(updateQueue) 반환
5. updateQueue 순차 처리:
   a. progressCallback({ contentId: id, status: 'downloading', progress: 0 })
   b. ZIP 다운로드 (fetch + ReadableStream → 진행률 계산)
   c. Filesystem에 임시 파일로 쓰기
   d. JSZip으로 압축 해제 → Storage.deleteContentDir(id) 후 파일 저장
   e. Storage.writeLocalManifest() 업데이트
   f. progressCallback({ contentId: id, status: 'done', progress: 100 })
6. defaultContentId를 Storage(Preferences)에 저장
7. Storage.setLastSyncTime(new Date().toISOString())
```

**ZIP 다운로드 진행률 계산**:
```javascript
const response = await fetch(zipUrl);
const contentLength = +response.headers.get('Content-Length');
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

**JSZip 해제 흐름**:
```javascript
const blob = new Blob(chunks);
const zip = await JSZip.loadAsync(blob);
for (const [relativePath, file] of Object.entries(zip.files)) {
  if (file.dir) continue;
  const content = await file.async('base64');
  await Filesystem.writeFile({
    path: `${CONTENTS_DIR}/${contentId}/${relativePath}`,
    data: content,
    directory: Directory.Documents,
    recursive: true,
    encoding: Encoding.Base64 // 바이너리 파일
  });
}
```

> **주의**: 텍스트 파일(html, css, js)과 바이너리 파일(png, mp4)을 구분해 인코딩 처리.

---

### 2-5. 테스트 서버 구축 (`test-server/`)

**`test-server/server.js`**:
```javascript
const express = require('express');
const app = express();
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  next();
});
app.use(express.static('.'));
app.listen(3000, () => console.log('Test server: http://localhost:3000'));
```

**`test-server/manifest.json`**: CLAUDE.md의 샘플 manifest 사용 (3개 콘텐츠)

**`test-server/contents/`**: 
- `sample-v1.zip` (Phase 1에서 제작)
- 추가 테스트용 zip 2개

**테스트 시나리오**:
1. 서버 실행 → 앱에서 서버 URL 입력 (`http://localhost:3000`)
2. 앱 동기화 실행 → 3개 콘텐츠 다운로드 확인
3. 서버의 manifest.json version 증가 → 재동기화 → 업데이트 확인
4. 서버 끄고 앱 재실행 → 오프라인 모드로 로컬 데이터 표시 확인

**Phase 2 완료 기준**: 테스트 서버의 manifest를 읽어 ZIP을 다운로드·해제하고, 로컬 manifest가 정확히 업데이트됨. 오프라인 상태에서도 앱이 정상 실행됨.

---

## Phase 3: UI 구현

### 목표
- 사용자가 실제로 조작 가능한 목록 / 뷰어 / 설정 화면을 완성한다.
- 모바일 네이티브 느낌의 UI (터치 피드백, 스무스 전환)

### 3-1. 공통 레이아웃 및 스타일 (`www/css/style.css`)

**CSS 변수 정의**:
```css
:root {
  --color-bg: #f2f2f7;
  --color-card: #ffffff;
  --color-primary: #007aff;
  --color-success: #34c759;
  --color-warning: #ff9500;
  --color-error: #ff3b30;
  --color-text: #1c1c1e;
  --color-text-secondary: #8e8e93;
  --radius-card: 12px;
  --shadow-card: 0 2px 8px rgba(0,0,0,0.08);
  --safe-area-top: env(safe-area-inset-top);
  --safe-area-bottom: env(safe-area-inset-bottom);
}
```

**공통 컴포넌트**:
- 네비게이션 바 (타이틀 + 우측 버튼)
- 카드 컴포넌트
- 상태 배지 (최신/업데이트/다운로드중/미다운로드)
- 토스트 알림 (상단 표시, 3초 자동 소멸)
- 온라인/오프라인 배너 (화면 상단 고정)
- 로딩 스피너

---

### 3-2. 목록 뷰 (`#view-list`)

**레이아웃**:
```
┌─────────────────────────────────┐
│  ezShowcase        [⚙ 설정]     │  ← 네비게이션 바
├─────────────────────────────────┤
│  ● 온라인 | 마지막 동기화: 14:22  │  ← 상태 배너
├─────────────────────────────────┤
│ ┌─────────────────────────────┐ │
│ │  [썸네일]  자생한방병원 리뉴얼  │ │  ← 콘텐츠 카드
│ │           2026년 메인 리뉴얼  │ │
│ │           [최신] 2026-04-01  │ │
│ └─────────────────────────────┘ │
│ ┌─────────────────────────────┐ │
│ │  [썸네일]  현대글로비스         │ │
│ │           [업데이트있음] ↓    │ │
│ └─────────────────────────────┘ │
│ ┌─────────────────────────────┐ │
│ │  [썸네일]  미래에셋             │ │
│ │           [미다운로드] ↓      │ │
│ └─────────────────────────────┘ │
└─────────────────────────────────┘
         ↑ Pull-to-refresh
```

**콘텐츠 카드 UI 상세**:
- 좌측: 썸네일 이미지 (없으면 기본 아이콘)
- 우측: 제목(bold), 설명(secondary), 상태 배지, 업데이트 시각
- 상태별 배지 색상:
  - `최신` → 초록
  - `업데이트있음` → 주황
  - `다운로드중` → 파랑 (진행률 바 추가 표시)
  - `미다운로드` → 회색
- 카드 탭: 다운로드 완료된 경우 → 뷰어 열기, 미다운로드 → 개별 다운로드 시작

**Pull-to-refresh**:
- 터치 드래그 감지 (`touchstart`, `touchmove`, `touchend`)
- 50px 이상 당기면 동기화 시작
- 동기화 중 스피너 표시

**다운로드 진행률 UI**:
- 카드 하단에 프로그레스 바 (너비 % 애니메이션)
- `-1` 진행률(Content-Length 없음)일 때 인디터미넷 애니메이션

---

### 3-3. 설정 뷰 (`#view-settings`)

**레이아웃**:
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

**구현 포인트**:
- 서버 URL: `<input type="url">`, 저장 시 `Storage.setServerUrl()` 호출
- URL 유효성: `http://` 또는 `https://`로 시작해야 함
- 전체 캐시 삭제: 확인 다이얼로그 → `Storage.clearAllContents()` → 앱 재시작 유도
- 저장공간 사용량: `Storage.calculateStorageUsage()` 결과를 MB 단위로 표시

---

### 3-4. 뷰어 뷰 — 전체화면 InAppBrowser 연동

**뷰어 열기 흐름**:
```javascript
async function openViewer(content) {
  // 1. display 설정 머지 (기본값 + 콘텐츠별 override)
  const display = { ...DISPLAY_DEFAULTS, ...(content.display || {}) };

  // 2. 화면 방향 설정
  await ScreenOrientation.lock(display.orientation);

  // 3. 상태바 숨김
  await StatusBar.hide();

  // 4. 로컬 파일 경로 얻기
  const entryPath = await Storage.getContentEntryPath(content.id, content.entry);

  // 5. InAppBrowser 열기
  await InAppBrowser.openWebView({
    url: entryPath,
    options: {
      // 전체화면 옵션
    }
  });
}
```

**메뉴 오버레이 (InAppBrowser 내 JavaScript 주입)**:
- InAppBrowser가 열린 후 JS 주입으로 메뉴 버튼 DOM 생성
- 3초 타이머 → `opacity: 0` (fade out)
- 탭 이벤트 → `opacity: 1` + 타이머 리셋
- 메뉴 버튼 탭 → `InAppBrowser.close()` → 앱 뷰어 화면으로 복귀

**뷰어 닫기 후 처리**:
- 상태바 복원: `StatusBar.show()`
- 화면 방향 자동 회전 복원: `ScreenOrientation.unlock()`

---

### 3-5. 앱 초기화 흐름 (`app.js`)

```javascript
async function initApp() {
  await Storage.ensureDirectories();

  // 동기화 (백그라운드 시작, UI 업데이트는 콜백으로)
  const syncPromise = runSyncWithUI();

  // defaultContentId 판단 (동기화 결과 기다리지 않고 로컬 데이터 우선 확인)
  const localManifest = await Storage.readLocalManifest();
  const defaultId = await Storage.getPreference('defaultContentId');

  if (defaultId) {
    const defaultContent = localManifest.contents?.find(c => c.id === defaultId);
    if (defaultContent && defaultContent.status === CONTENT_STATUS.UP_TO_DATE) {
      // 제안설명회 모드: 바로 뷰어 열기 (최초 실행 시에만)
      if (!sessionStorage.getItem('launched')) {
        sessionStorage.setItem('launched', '1');
        await openViewer(defaultContent);
        return;
      }
    }
  }

  // 목록 화면 표시
  showView('list');
  await syncPromise; // 동기화 완료 대기 후 목록 갱신
  renderContentList(localManifest);
}
```

**포그라운드 복귀 처리**:
```javascript
App.addListener('appStateChange', ({ isActive }) => {
  if (isActive) {
    runSyncWithUI(); // default 자동 열기 없이 동기화만
  }
});
```

**Phase 3 완료 기준**: 목록에서 카드 탭 → 시안이 전체화면으로 열림. 설정에서 서버 URL 변경 가능. Pull-to-refresh로 동기화 트리거.

---

## Phase 4: 자동 동기화 + 안정화

### 목표
- 네트워크 끊김, 저장공간 부족, 부분 다운로드 등 실제 운용 중 발생할 수 있는 상황을 처리한다.

### 4-1. 네트워크 끊김 재시도 로직

**전략**: 지수 백오프 (exponential backoff)

```javascript
async function fetchWithRetry(url, options = {}, maxRetries = 3) {
  let delay = 1000; // 1초 시작
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000), ...options });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response;
    } catch (err) {
      if (attempt === maxRetries) throw err;
      await new Promise(r => setTimeout(r, delay));
      delay *= 2; // 2초, 4초, 8초...
    }
  }
}
```

**다운로드 중 오프라인 전환 감지**:
- `Network.addListener`로 오프라인 전환 시 진행 중 다운로드 중단
- 부분 다운로드 임시 파일 삭제 (`tmp_${contentId}.zip`)
- 상태를 `update_available`로 복원 (다음 동기화 시 재시도)

---

### 4-2. 저장공간 부족 처리

**다운로드 전 공간 확인**:
```javascript
async function checkStorageBeforeDownload(estimatedBytes) {
  // Android: StorageManager API (Capacitor 플러그인 없으면 생략)
  // iOS: 여유 공간 API 직접 접근 어려움 → 다운로드 실패 시 catch로 처리
  try {
    // 다운로드 시도
  } catch (err) {
    if (err.message.includes('no space') || err.message.includes('disk')) {
      showToast('저장공간이 부족합니다. 설정에서 캐시를 삭제해 주세요.', 'error');
    }
  }
}
```

---

### 4-3. 부분 다운로드 파일 정리

**앱 시작 시 임시 파일 정리**:
```javascript
async function cleanupTempFiles() {
  // ezshowcase/contents/ 내 tmp_ 접두사 파일/폴더 삭제
  const items = await Filesystem.readdir({ path: CONTENTS_DIR, directory: Directory.Documents });
  for (const item of items.files) {
    if (item.name.startsWith('tmp_')) {
      await Filesystem.rmdir({ path: `${CONTENTS_DIR}/${item.name}`, directory: Directory.Documents, recursive: true });
    }
  }
}
```

---

### 4-4. 대용량 ZIP 처리 (100MB+)

**JSZip 메모리 이슈 대응**:
- JSZip은 전체 zip을 메모리에 로드하므로 100MB 이상 시 OOM 위험
- **1차 대응**: 파일 개수/크기 확인 후 분할 처리 시도
- **2차 대응**: `capacitor-community/file-opener` 또는 네이티브 zip 플러그인 검토
- **현 단계 한계**: ZIP 파일이 50MB 이하인 경우에만 JSZip 안정 동작 보장. 초과 시 경고 표시.

---

### 4-5. 에러 시나리오 및 UX 처리

| 시나리오 | 처리 방법 |
|---------|----------|
| manifest 다운로드 실패 | 토스트 "서버 연결 실패, 로컬 데이터 사용" 표시 후 진행 |
| ZIP 다운로드 실패 | 해당 콘텐츠 상태 `error` 표시, 나머지 콘텐츠는 계속 처리 |
| ZIP 해제 중 오류 | 임시 파일 삭제, 상태 `update_available` 복원 |
| 서버 URL 미설정 | 목록 빈 상태 + "설정에서 서버 URL을 입력하세요" 안내 |
| 전체 콘텐츠 미다운로드 + 오프라인 | "다운로드된 콘텐츠가 없습니다" 빈 상태 화면 |
| InAppBrowser 파일 로드 실패 | "콘텐츠를 열 수 없습니다" 알림, 목록으로 복귀 |

**Phase 4 완료 기준**: 비행기 모드 전환, 서버 다운, 저장공간 99% 상황에서 앱이 크래시 없이 적절한 안내를 표시함.

---

## Phase 5: 빌드 및 배포

### 목표
- 실제 iPad/Android 기기에 배포 가능한 빌드 산출물을 만든다.

### 5-1. 앱 아이콘 및 스플래시 화면

**도구**: `@capacitor/assets`
```bash
npm install @capacitor/assets --save-dev
```

**필요 파일**:
- `resources/icon.png` — 1024×1024 PNG (투명 배경 없음)
- `resources/splash.png` — 2732×2732 PNG (중앙 로고 기준)

```bash
npx capacitor-assets generate --ios --android
npx cap sync
```

---

### 5-2. iOS 빌드 (Xcode)

**사전 조건**:
- Apple Developer 계정 (유료, $99/년)
- Xcode에서 Team, Bundle ID 설정

**빌드 절차**:
```bash
npx cap sync ios
npx cap open ios  # Xcode 열기
```

Xcode에서:
1. `Product > Archive`
2. `Distribute App > TestFlight` 선택
3. 업로드 → App Store Connect에서 TestFlight 배포

**Info.plist 최종 확인**:
- `UIStatusBarHidden = YES`
- `UIViewControllerBasedStatusBarAppearance = NO`
- `NSAppTransportSecurity` → `NSAllowsArbitraryLoads = YES` (개발용 로컬 서버 접근)

> 프로덕션에서는 `NSAllowsArbitraryLoads` 대신 도메인별 예외 설정 권장.

---

### 5-3. Android 빌드 (Android Studio)

**빌드 절차**:
```bash
npx cap sync android
npx cap open android  # Android Studio 열기
```

Android Studio에서:
1. `Build > Generate Signed Bundle / APK`
2. `APK` 선택 → 키스토어 설정
3. `Release` 빌드

**추가 확인**:
- `AndroidManifest.xml`에 `INTERNET`, `READ_EXTERNAL_STORAGE` 권한
- `network_security_config.xml` — 개발용 `cleartext traffic` 허용 (프로덕션 제거)
- `minSdkVersion 22` 이상 권장

---

### 5-4. 배포 후 체크리스트

- [ ] iPad (iOS 16+) 에서 전체 시나리오 테스트 (온라인 동기화 → 오프라인 시연)
- [ ] Android 태블릿에서 동일 테스트
- [ ] 네트워크 전환 (WiFi → 오프라인) 중 앱 안정성 확인
- [ ] 대용량 ZIP (50MB) 다운로드 및 해제 시간 측정
- [ ] 제안설명회 시나리오 리허설: defaultContentId 변경 → iPad 재실행 → 바로 시안 열림 확인

**Phase 5 완료 기준**: iPad에서 TestFlight 빌드로 전체 시나리오 (동기화 → 오프라인 시연 → 목록 전환) 가 정상 동작함.

---

## 기술적 리스크 및 대응

| 리스크 | 가능성 | 대응 |
|--------|--------|------|
| InAppBrowser 로컬 파일 로드 실패 (iOS) | 중 | Phase 1에서 즉시 검증. 실패 시 iframe + `capacitor-community/http` 대안 |
| JSZip OOM (100MB+ ZIP) | 중 | 파일 크기 제한 안내, 네이티브 unzip 플러그인(`capacitor-zip`) 대안 |
| Android WebView 로컬 파일 접근 거부 | 낮 | `setAllowFileAccess(true)` + `setAllowUniversalAccessFromFileURLs(true)` 확인 |
| `Content-Length` 헤더 없는 서버 | 중 | 인디터미넷 진행률 UI 처리 |
| 동기화 중 앱 백그라운드 전환 | 중 | `@capacitor/app` AppState 감지 + 백그라운드에서도 fetch 유지 |
| 비디오(mp4) 재생 불가 (iOS) | 낮 | H.264 인코딩 확인, `autoplay` 대신 사용자 탭으로 재생 |

---

## 파일별 구현 체크리스트

### `www/index.html`
- [ ] 3개 뷰 컨테이너 (`#view-list`, `#view-viewer`, `#view-settings`)
- [ ] Capacitor 라이브러리 로드 (`capacitor.js`)
- [ ] 앱 JS 모듈 로드 순서: `network.js` → `storage.js` → `sync.js` → `app.js`
- [ ] 토스트 컨테이너, 로딩 오버레이
- [ ] `<meta name="viewport" content="viewport-fit=cover">` (Safe Area 대응)

### `www/css/style.css`
- [ ] CSS 변수 및 다크모드 준비
- [ ] 카드 컴포넌트 스타일 (썸네일, 배지, 진행률 바)
- [ ] Pull-to-refresh 인디케이터 애니메이션
- [ ] 토스트 slide-in / fade-out 애니메이션
- [ ] 온라인/오프라인 배너 색상
- [ ] Safe Area padding (`padding-top: env(safe-area-inset-top)`)

### `www/js/network.js`
- [ ] `isOnline()` async 함수
- [ ] `addListener(callback)` 함수
- [ ] UI 배너 업데이트 연동 (app.js 콜백)

### `www/js/storage.js`
- [ ] 전체 public API 구현 (2-3 참조)
- [ ] `getContentEntryPath()` — iOS/Android 경로 차이 처리

### `www/js/sync.js`
- [ ] `runSync(progressCallback)` 전체 흐름
- [ ] `fetchWithRetry()` 재시도 로직
- [ ] 텍스트/바이너리 파일 구분 압축 해제
- [ ] 임시 파일 관리 (`tmp_` 접두사)

### `www/js/app.js`
- [ ] `initApp()` — 앱 초기화, defaultContentId 판단
- [ ] `showView(name)` — 뷰 전환
- [ ] `renderContentList(manifest)` — 카드 목록 렌더링
- [ ] `openViewer(content)` — display 설정 적용 후 InAppBrowser 열기
- [ ] Pull-to-refresh 이벤트 처리
- [ ] 포그라운드 복귀 이벤트 처리

### `test-server/`
- [ ] `server.js` — Express 정적 서버 + CORS
- [ ] `manifest.json` — 3개 샘플 콘텐츠
- [ ] `contents/` — 3개 zip 파일 (각기 다른 인터랙션 포함)
