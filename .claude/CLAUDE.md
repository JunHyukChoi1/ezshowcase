# ezshowcase - 프로젝트 가이드

## 프로젝트 개요

서버의 manifest.json을 기반으로 ZIP 콘텐츠를 자동 동기화하고, 오프라인 환경에서 인터랙티브 HTML 콘텐츠를 열람하는 크로스플랫폼(iOS/Android) 모바일 앱.

**주요 용도**: 웹사이트 시안을 iPad 여러 대에 동기화하여 제안설명회에서 오프라인으로 시연. 여러 클라이언트 프로젝트의 시안을 동시에 관리하며, 설명회마다 기본 표시할 프로젝트를 서버에서 원격 지정.

**기술 스택**: Capacitor 6 + 바닐라 HTML/CSS/JS (프레임워크 없음)

## 동작 개념

```
[온라인 시]
  서버의 manifest.json 확인 → 버전 비교 → 변경된 ZIP 다운로드 → 압축 해제 → 로컬 저장

[오프라인 시]
  로컬에 저장된 콘텐츠의 index.html을 WebView로 렌더링 (인터넷 불필요)
```

## 프로젝트 구조

```
ezshowcase/
├── CLAUDE.md                     ← 이 파일
├── package.json
├── capacitor.config.ts           ← Capacitor 설정
├── www/                          ← Capacitor가 로드하는 웹앱 (앱 UI)
│   ├── index.html                ← 메인 화면 (SPA)
│   ├── css/
│   │   └── style.css             ← 앱 스타일 (모바일 네이티브 느낌)
│   └── js/
│       ├── app.js                ← 앱 초기화, 화면 전환, UI 로직
│       ├── sync.js               ← manifest 체크, ZIP 다운로드, 압축 해제, 버전 관리
│       ├── storage.js            ← 로컬 파일/상태 관리 (Capacitor Filesystem/Preferences)
│       └── network.js            ← 온라인/오프라인 감지 (Capacitor Network)
├── ios/                          ← iOS 네이티브 프로젝트 (Capacitor 생성)
├── android/                      ← Android 네이티브 프로젝트 (Capacitor 생성)
└── test-server/                  ← 개발/테스트용 로컬 서버
    ├── server.js                 ← Express 정적 파일 서버
    ├── manifest.json             ← 샘플 manifest
    └── contents/
        └── sample-v1.zip         ← 샘플 인터랙티브 HTML 콘텐츠
```

## 핵심 설계

### 1. manifest.json 스펙

서버에 아래 형식의 JSON을 배치한다. 여러 프로젝트(웹사이트 시안)를 contents 배열로 관리하며, defaultContentId로 앱 실행 시 바로 열릴 프로젝트를 지정한다.

```json
{
  "version": "2026-04-02",
  "baseUrl": "https://cdn.example.com/contents",
  "defaultContentId": "jaseng-redesign",
  "contents": [
    {
      "id": "jaseng-redesign",
      "title": "자생한방병원 리뉴얼",
      "description": "2026년 메인 페이지 리뉴얼 시안",
      "version": 3,
      "file": "jaseng-v3.zip",
      "entry": "index.html",
      "thumbnail": "thumb-jaseng.jpg",
      "updatedAt": "2026-04-01T09:00:00Z",
      "display": {
        "orientation": "portrait",
        "zoom": 1.0
      }
    },
    {
      "id": "hyundai-glovis",
      "title": "현대글로비스 웹사이트",
      "description": "글로벌 페이지 리뉴얼",
      "version": 1,
      "file": "glovis-v1.zip",
      "entry": "index.html",
      "thumbnail": "thumb-glovis.jpg",
      "updatedAt": "2026-03-28T14:00:00Z",
      "display": {
        "orientation": "landscape",
        "zoom": 0.8,
        "scrollEnabled": true
      }
    },
    {
      "id": "mirae-asset",
      "title": "미래에셋 자산운용",
      "description": "메인 + 서브페이지 시안",
      "version": 2,
      "file": "mirae-v2.zip",
      "entry": "index.html",
      "thumbnail": "thumb-mirae.jpg",
      "updatedAt": "2026-03-30T11:00:00Z"
    }
  ]
}
```

- `defaultContentId`: 앱 실행 시 자동으로 열릴 콘텐츠의 id. 제안설명회 전에 서버에서 이 값만 변경하면 모든 iPad에 반영됨. 값이 없거나 해당 콘텐츠가 미다운로드 상태면 목록 화면 표시.
- `id`: 콘텐츠 고유 식별자 (로컬 폴더명으로 사용)
- `version`: 숫자. 로컬 버전보다 높으면 업데이트
- `file`: baseUrl 기준 상대경로의 ZIP 파일명
- `entry`: ZIP 해제 후 WebView로 로드할 시작 파일
- `display`: 뷰어 표시 설정 (선택, 생략 시 전체 기본값 적용). 프로젝트별로 시안 특성에 맞게 개별 지정.

### 1-1. display 설정 상세

`display` 객체는 선택적이며, 각 필드도 모두 선택적이다. 생략된 필드는 기본값이 적용된다.

| 필드 | 타입 | 기본값 | 설명 |
|------|------|--------|------|
| orientation | string | `"auto"` | 화면 방향. `"portrait"` (세로 고정), `"landscape"` (가로 고정), `"auto"` (자동 회전). 모바일 시안은 portrait, PC 시안은 landscape 권장. |
| zoom | number | `1.0` | 초기 확대/축소 비율 (0.5 ~ 2.0). PC용 시안(1920px)을 iPad에 맞출 때 축소 (예: 0.8). |
| scrollEnabled | boolean | `true` | 스크롤 허용 여부. 단일 화면 시안은 `false`로 스크롤 차단. |
| bounceEnabled | boolean | `false` | iOS 바운스(고무줄) 효과. 시연 중에는 보통 끄는 게 깔끔. |
| backgroundColor | string | `"#ffffff"` | 콘텐츠 로딩 전/여백 배경색. 다크 테마 시안은 `"#000000"` 등. |
| userScalable | boolean | `false` | 핀치줌 허용 여부. `false`면 시연 중 실수로 확대되는 것 방지. |

**사용 예시**:
```json
// 모바일 시안 — 세로 고정, 확대 없음
"display": { "orientation": "portrait" }

// PC 시안 — 가로 고정, 80% 축소
"display": { "orientation": "landscape", "zoom": 0.8 }

// 원페이지 시안 — 스크롤 차단, 다크 배경
"display": { "scrollEnabled": false, "backgroundColor": "#000000" }

// 미지정 — 전체 기본값 (auto, 1.0, 스크롤 허용, 바운스 없음, 흰 배경, 핀치줌 차단)
// display 필드 자체를 생략하면 됨
```

### 2. 로컬 저장 구조

```
[앱 Documents 디렉토리]
└── ezshowcase/
    ├── local-manifest.json       ← 현재 다운로드된 콘텐츠 버전 정보
    └── contents/
        ├── jaseng-redesign/      ← id별 폴더
        │   ├── index.html
        │   ├── css/
        │   ├── js/
        │   └── images/
        └── hyundai-glovis/
            └── index.html
```

### 3. 동기화 흐름

```
앱 시작
    │
    ├── 네트워크 온라인?
    │   ├── YES → manifest.json 다운로드 (HTTP GET)
    │   │         │
    │   │         ├── 각 콘텐츠 id별 버전 비교:
    │   │         │   ├── 서버 version > 로컬 version → 다운로드 큐에 추가
    │   │         │   ├── 서버 version == 로컬 version → 스킵
    │   │         │   └── 서버에 없고 로컬에만 있음 → 유지 (자동 삭제 안 함)
    │   │         │
    │   │         ├── 큐 순차 처리:
    │   │         │   ├── ZIP 다운로드 (진행률 표시, Content-Length 헤더 활용)
    │   │         │   ├── 기존 폴더 삭제
    │   │         │   ├── 압축 해제
    │   │         │   └── local-manifest.json 업데이트
    │   │         │
    │   │         └── defaultContentId 로컬에 저장
    │   │
    │   └── NO → 스킵, 로컬 데이터 사용
    │
    ├── default 프로젝트 판단:
    │   ├── defaultContentId가 있고 + 해당 콘텐츠 다운로드 완료
    │   │     → 바로 뷰어 화면으로 이동 (제안설명회 모드)
    │   │
    │   └── defaultContentId 없거나 + 미다운로드
    │         → 프로젝트 목록 화면 표시
    │
    └── 뷰어 화면에서 좌상단 메뉴 버튼 → 프로젝트 목록으로 전환 가능
```

포그라운드 복귀 / Pull-to-refresh 시에도 동일한 동기화 로직 실행 (단, default 자동 열기는 앱 최초 실행 시에만).

### 4. 화면 구성 (SPA, 3개 뷰)

- **뷰어 뷰 (default 시 시작화면)**: InAppBrowser(네이티브 WebView)로 로컬 HTML을 **완전 전체화면(Immersive)** 렌더링. 제안설명회 시 이 화면에서 바로 시작되어 클라이언트에게 시안만 집중해서 보여줌.
- **목록 뷰**: 프로젝트 카드 리스트. 각 카드에 제목, 설명, 상태(최신/업데이트있음/다운로드중/미다운로드), 마지막 업데이트 시각. 카드 탭 시 해당 프로젝트 뷰어로 이동. Pull-to-refresh로 수동 동기화.
- **설정 뷰**: 서버 URL 입력, 마지막 동기화 시각, 저장공간 사용량, 전체 캐시 삭제

### 4-1. 제안설명회 운용 시나리오

```
[사전 준비 - 사무실 (온라인)]
1. 서버에 시안 ZIP 업로드 + manifest.json의 defaultContentId를 해당 프로젝트로 설정
2. iPad 여러 대에서 앱 실행 → 자동 동기화 → 최신 시안 다운로드 완료 확인

[제안설명회 현장 (오프라인 가능)]
3. 앱 실행 → defaultContentId에 지정된 시안이 바로 전체화면으로 열림
4. 클라이언트에게 시안 시연
5. 다른 프로젝트 보여줄 필요 시 → 메뉴 버튼 → 목록에서 선택

[다음 제안설명회 준비]
6. 서버에서 defaultContentId만 변경 → 모든 iPad가 다음 동기화 시 반영
```

### 4-2. 뷰어 전체화면 모드 (Immersive Mode)

제안설명회에서 시안만 집중해서 보여주기 위해, 뷰어 화면은 완전한 전체화면으로 동작한다.

**숨기는 요소**:
- iOS: 상태바(시간, 배터리, 셀룰러), 하단 홈 인디케이터
- Android: 상태바, 하단 내비게이션 바 (뒤로가기, 홈, 최근앱)

**메뉴 버튼 동작**:
- 좌상단에 반투명 메뉴 버튼 (≡ 또는 ← 아이콘)
- 화면 진입 후 3초 뒤 자동 숨김 (fade out)
- 화면 아무 곳이나 탭하면 메뉴 버튼 다시 표시 (3초 후 재숨김)
- 메뉴 버튼 탭 시 → 프로젝트 목록으로 이동

```
[뷰어 전체화면 - 시안만 표시]
┌─────────────────────────────────┐
│ [≡]  ← 3초 후 자동 숨김          │
│                                 │
│                                 │
│         시안 HTML 콘텐츠          │
│     (상태바 없음, 홈바 없음)       │
│                                 │
│                                 │
│                                 │
└─────────────────────────────────┘
       ↓ 화면 탭 시
┌─────────────────────────────────┐
│ [≡]  ← 다시 표시 (3초 후 숨김)    │
│                                 │
│         시안 HTML 콘텐츠          │
│                                 │
└─────────────────────────────────┘
```

**iOS 구현**:
- `@capacitor/status-bar` 플러그인으로 상태바 숨김
- `Info.plist`에 `UIStatusBarHidden = YES`, `UIViewControllerBasedStatusBarAppearance = NO`
- `prefersHomeIndicatorAutoHidden = true`로 홈 인디케이터 자동 숨김

**Android 구현**:
- Immersive Sticky 모드 적용 (`SYSTEM_UI_FLAG_IMMERSIVE_STICKY`)
- 상태바 + 내비게이션 바 모두 숨김
- 화면 가장자리 스와이프 시 일시적으로 표시 후 자동 숨김

### 5. Capacitor 플러그인 사용

- `@capacitor/filesystem` — 파일 다운로드, 읽기/쓰기, 디렉토리 관리
- `@capacitor/network` — 온라인/오프라인 상태 감지
- `@capacitor/preferences` — 설정값 저장 (서버 URL, 마지막 동기화 시각)
- `@capacitor/app` — 앱 라이프사이클 (포그라운드 복귀 감지)
- `@capacitor/status-bar` — 상태바 숨김/표시 (전체화면 모드)
- `@capgo/inappbrowser` — 시안 HTML 뷰어 (독립 네이티브 WebView로 로컬 HTML 로드)
- `capacitor-blob-writer` — 대용량 파일 쓰기 (필요 시)

ZIP 압축 해제는 JSZip 라이브러리 사용 (www/js/lib/jszip.min.js로 번들).

### 5-1. 시안 뷰어 방식: InAppBrowser vs iframe

시안 HTML을 앱 내에서 렌더링하는 방식으로 InAppBrowser(네이티브 WebView)를 우선 사용한다.

**iframe의 문제점**:
- iOS WKWebView에서 iframe의 로컬 파일 `src` 로드가 보안 정책에 막힐 수 있음
- iframe 내부의 상대경로 리소스(CSS, JS, 이미지, 비디오)가 경로를 못 찾을 가능성
- 시안 HTML에서 `window.top`, `document.cookie` 등 사용 시 cross-origin 에러
- 전체화면 제스처(스와이프, 핀치줌)가 iframe 안에서 어색하게 동작

**InAppBrowser 방식 (채택)**:
- 네이티브 WebView를 별도로 띄워 로컬 HTML을 직접 로드
- 로컬 파일 경로의 상대경로 리소스가 정상 동작
- 완전히 독립된 전체화면 브라우저로 동작 → 제안설명회 시연에 적합
- iframe의 보안/경로 문제가 근본적으로 없음

```
[앱 UI (Capacitor WebView)]              [시안 뷰어 (InAppBrowser)]
┌──────────────────────────┐            ┌──────────────────────────┐
│  프로젝트 목록 / 설정      │  ──탭──▶  │  시안 HTML 전체화면        │
│  (앱 자체 UI)             │            │  (독립 네이티브 WebView)   │
│                          │  ◀──닫기── │  상대경로 리소스 정상       │
└──────────────────────────┘            └──────────────────────────┘
```

**Phase 1 PoC에서 InAppBrowser의 로컬 파일 로드를 우선 검증하고, 문제 시 iframe을 대안으로 테스트한다.**

## 구현 단계

### Phase 1: 프로젝트 셋업 + WebView PoC
1. Capacitor 프로젝트 초기화 (`npm init`, `npm install @capacitor/core @capacitor/cli`)
2. www/ 디렉토리에 앱 UI 골격 생성
3. 샘플 인터랙티브 HTML 콘텐츠 제작 (CSS + JS + 이미지 + 비디오 포함)
4. InAppBrowser로 로컬 HTML 로드 → 상대경로 리소스 정상 동작 검증 (문제 시 iframe 대안 테스트)
5. `npx cap add ios && npx cap add android`

### Phase 2: 동기화 서비스 구현
1. types 정의 (manifest, content item, local state)
2. network.js — 온/오프라인 감지
3. storage.js — 로컬 manifest 읽기/쓰기, 콘텐츠 폴더 관리
4. sync.js — manifest 다운로드 → 버전 비교 → ZIP 다운로드 → 압축 해제
5. test-server/ 세팅 (Express로 manifest.json + zip 서빙)

### Phase 3: UI 구현
1. 콘텐츠 목록 화면 (카드 리스트, 상태 표시, Pull-to-refresh)
2. 다운로드 진행률 표시
3. 설정 화면
4. 뷰어 화면 (전체화면 WebView + 뒤로가기)
5. 온라인/오프라인 상태 표시

### Phase 4: 자동 동기화 + 안정화
1. 앱 시작 시 / 포그라운드 복귀 시 자동 체크
2. 다운로드 중 네트워크 끊김 → 재시도 로직
3. 저장공간 부족 처리
4. 부분 다운로드 파일 정리

### Phase 5: 빌드 및 배포
1. iOS Xcode 빌드, TestFlight 배포
2. Android APK 생성, 직접 설치
3. 앱 아이콘, 스플래시 화면

## 코딩 컨벤션

- 바닐라 JS (ES2020+), 프레임워크 없음
- 모듈 패턴 사용 (IIFE 또는 ES Module)
- 함수/변수명: camelCase
- 상수: UPPER_SNAKE_CASE
- 주석: 한국어 (코드 내 설명)
- CSS: BEM 네이밍 또는 간결한 클래스명
- 에러 처리: try/catch, 사용자에게 알림 표시
- 비동기: async/await 사용

## 주의사항

- 시안 뷰어는 InAppBrowser(네이티브 WebView)를 우선 사용. iframe은 로컬 파일 보안 정책, 상대경로 리소스 문제, 제스처 동작 이슈가 있으므로 대안으로만 검토
- iOS에서 WKWebView의 로컬 파일 로드 시 `allowingReadAccessTo` 디렉토리 지정 필요 → Capacitor/InAppBrowser가 자동 처리하는지 Phase 1에서 검증
- 비디오는 mp4(H.264) 포맷 사용 (iOS가 mpg 네이티브 미지원)
- ZIP 파일이 대용량(100MB+)일 경우 JSZip의 메모리 사용량 주의 → 네이티브 플러그인 대안 검토
- Android에서 WebView의 로컬 파일 접근 시 `WebSettings.setAllowFileAccess(true)` 확인
