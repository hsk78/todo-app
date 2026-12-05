# 📋 상혁이의 할 일 (v2.0) — 프로젝트 누적 요약서 (`PROJECT_SUMMARY.md`)

> 이 문서는 새 대화창에서도 이전 작업 맥락과 기술적 결정 사항을 즉시 파악하고 이어서 개발·배포할 수 있도록 핵심 내용을 누적 정리한 요약서입니다.  
> **최종 업데이트**: 2026-12-05

---

## 1. 프로젝트 개요 및 아키텍처

* **프로그램명**: **상혁이의 할 일 v2.0** (Smart Todo App)
* **기술 스택 (하이브리드 구조)**:
  * **프론트엔드 (UI)**: React 18 (`src/App.jsx`, `src/App.css`) + Vite (`index.html`, `vite.config.js`), 무설치 브라우저 실행용 단일 HTML (`preview.html`)
  * **윈도우 네이티브 래퍼 (`build-exe.ps1`)**: PowerShell 스크립트가 `src/App.jsx`와 `preview.html`을 동기화한 뒤, `.NET Framework` C# 컴파일러(`csc.exe`)를 사용해 별도 런타임 설치 없이 실행되는 **단일 `.exe` 앱 & 설치 마법사**로 빌드
  * **백그라운드 & 위젯**: 로컬 `HttpListener` 서버(`http://localhost:18080~18099`) + 시스템 트레이(`TrayAppContext`) + 정중앙 알람 팝업(`AlarmPopupForm`) + 바탕화면 독립 위젯(`DesktopWidgetForm`)
* **로컬 데이터 저장 위치**: `%LocalAppData%\TodoReactApp\` (`todos-data.json`, `port.txt`) + 브라우저 `localStorage` 실시간 동기화

---

## 2. 대화방별 핵심 작업 및 결정 사항

### ① `[할일프로그램]` (`a287a473-4450-4f34-a235-b28a152dfa6f`)
1. **앱 명칭 및 브랜딩 통일**:
   * 과거 명칭(`오늘의 할 일`, `보화의 밥벌이`)에서 최종적으로 **"상혁이의 할 일 (v2.0)"**으로 전체 UI, 다운로드 파일명(CSV/ICS), 트레이, 위젯, 설치 프로그램 명칭을 통일함.
2. **1페이지(대시보드) & 2페이지(목록) UI/UX 개선**:
   * 1페이지 상단 네비게이션 버튼 기능 분리:
     * 가운데 버튼: **오늘 할 일 + 기한 지남**만 2페이지에서 필터링해 표시
     * 3번째 버튼: **오늘로부터 2일 이후(내일~)** 할 일만 2페이지에서 필터링해 표시
   * 2페이지 메모 기본값을 **펼쳐진 상태**로 변경하고, **`전체 메모접기 / 전체 메모펼치기`** 일괄 제어 버튼 추가.
   * 불필요한 구분선(파란선) 및 2페이지에 잘못 배치된 세로형 `바탕화면 위젯 열기` 버튼 등 시각적 방해 요소 제거.
   * 배포를 위해 초기 샘플 할 일(`INITIAL_TODOS`) 중 불필요한 테스트 항목 정리.
3. **전용 위젯 실행 파일 분리**:
   * 실행 파일 이름에 `위젯`이 포함되거나 `--widget` / `--widget-only` 인자로 실행하면 메인 브라우저 창을 띄우지 않고 **바탕화면 위젯만 즉시 실행**(`startWidgetOnly = true`).
4. **윈도우 공식 앱 목록 등록 및 원클릭 삭제(Uninstall) 구현**:
   * 설치 시(`SetupForm`) 및 실행 시(`EnsureUninstallRegistered`) 레지스트리 `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\SanghyukTodoApp`에 정식 등록하여 윈도우 **[설정 > 앱 > 설치된 앱]** 및 **[제어판]**에 노출되도록 개선.
   * `[제거]` 클릭 또는 시작 메뉴의 `상혁이의 할 일 프로그램 삭제` 실행 시 `--uninstall` 인자로 동작하며, 실행 중인 프로세스 종료 → 시작프로그램(`Run`) 해제 → Uninstall 레지스트리 제거 → 바탕화면/시작메뉴 바로가기 삭제 → `%LocalAppData%\TodoReactApp` 폴더 완전 삭제를 원클릭으로 수행.

### ② `[위젯설정]` (`bcf72a95-c5fa-448a-b5bb-bd83c95ce1c5`)
1. **바탕화면 독립 위젯(`DesktopWidgetForm`) 구현**:
   * **표시 순서**: **기한 지남 → 오늘 할 일 → 내일 할 일** 순으로 정렬 표시.
   * **스크롤 & 고정**: 위에서 아래로 자동 스크롤(마우스 오버 시 일시정지) 및 **항상 위(`TopMost`)** 고정, 위젯 내 완료 체크박스 및 앱 동기화 지원.
2. **웹 내부 플로팅 위젯 제거 및 단일화**:
   * 웹 페이지 화면 위에 겹치던 내부 플로팅 도킹 위젯과 1페이지 본문 내 스크롤 위젯 박스를 제거하여 대시보드를 원복하고, `📌 바탕화면 위젯 열기` 클릭 시 윈도우 전용 독립 위젯 창(`DesktopWidgetForm`)만 깔끔하게 뜨도록 확정.
3. **윈도우 시작 시 자동 실행 기능 추가**:
   * 1페이지 상단 유틸리티 바에 **`🚀 윈도우 시작 시 자동 실행`** 토글 버튼 추가 (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`의 `TodoReactApp` 키 등록/해제).

### ③ `[Git Commit And GitHub Push Guide]` (`0aca04a7-4c71-4fc4-a9c3-3324b49e53ce`)
1. **Git 저장소 초기화 및 `.gitignore` 구성**:
   * `git init`, 기본 브랜치 `main` 설정, 로컬 사용자 정보(`user.name = hsk78`) 구성.
   * `.gitignore` 생성 (`node_modules/`, `*.log`, `.gemini/`, `.vscode/`, `Thumbs.db`, `Desktop.ini`, `.DS_Store` 제외. 배포용 `.exe`/`.zip` 파일은 용량이 작아 저장소에 함께 포함하기로 결정).
2. **GitHub 원격 저장소 연결 및 푸시 완료**:
   * 원격 저장소: `https://github.com/hsk78/todo-app.git` (`origin`)
   * 초기 커밋(`9a810dc`, `"feat: 할 일 프로그램 프로젝트 초기 업로드"`) 푸시 완료, 현재 워킹 트리 clean 상태.

---

## 3. 주요 파일 및 빌드 산출물 구조

| 파일 / 폴더 | 역할 |
| :--- | :--- |
| `src/App.jsx`, `src/App.css` | 메인 React UI 및 스타일 원본 |
| `preview.html` | 무설치 브라우저 실행용 HTML (`build-exe.ps1` 실행 시 `src/App.jsx`와 자동 동기화) |
| `build-exe.ps1` | C# 앱·트레이·위젯·설치마법사 소스 내장 및 전체 `.exe` / `.zip` 일괄 빌드 스크립트 |
| `상혁이의 할 일.exe` | 메인 실행 파일 (웹 UI + 백그라운드 알람 + 시스템 트레이) |
| `상혁이의 할 일_위젯.exe` | 바탕화면 전용 위젯 실행 파일 |
| `상혁이의 할 일_설치프로그램(Setup).exe` | 설치 마법사 (바로가기 생성 + 윈도우 앱 목록 등록 + 삭제 기능 내장) |
| `상혁이의 할 일_설치프로그램(Setup).zip` | 메일 첨부 및 보안 차단 우회용 압축 배포 파일 |
| `release/` | 빌드된 실행 파일 보관 및 구버전 백업 정리 폴더 |
| `버전1_이전버전/` | v1 아카이브 백업 폴더 |

---

## 4. 후속 작업 시 필수 주의사항 (개발/빌드 가이드)

1. **`build-exe.ps1` 인코딩 규칙 (매우 중요)**:
   * Windows PowerShell 5.1 환경에서 한글 깨짐을 방지하기 위해, `build-exe.ps1` 내부의 **C# 문자열은 반드시 `\uXXXX` 유니코드 이스케이프**를 사용하고, **PowerShell 파일명 변수 조합은 `[char]0xXXXX` 형식**을 유지해야 합니다.
2. **수정 후 빌드 명령어**:
   * `src/App.jsx` 또는 `src/App.css` 또는 `build-exe.ps1` 수정 후에는 반드시 아래 명령으로 빌드해야 `preview.html` 동기화 및 모든 `.exe` / `.zip` 파일이 갱신됩니다.
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\build-exe.ps1
   ```
3. **GitHub 반영 명령어**:
   * 수정 및 빌드 완료 후 GitHub에 올릴 때는 아래 순서로 진행합니다.
   ```powershell
   git add .
   git commit -m "변경 내용 요약"
   git push
   ```
