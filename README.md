# 딩동버저 (Firebase + GitHub Pages)

QR로 들어와 버저를 누르는 교실 퀴즈 도구입니다. 빌드 과정 없이 이 저장소를 그대로 GitHub Pages로 열면 됩니다.

## 1. Firebase 준비
콘솔 메뉴 이름은 바뀔 수 있습니다.
1. https://console.firebase.google.com 에서 프로젝트를 만듭니다.
2. **Authentication** › Sign-in method 탭 › **익명(Anonymous)** 을 사용 설정합니다.
3. **Realtime Database** 를 만듭니다(잠금 모드). Firestore가 아닙니다.
4. Realtime Database › **규칙** 탭에 `database.rules.json` 내용을 전부 붙여넣고 게시합니다.
5. 프로젝트 설정 › 내 앱 › 웹 앱(`</>`)을 추가하고, 나온 값을 `firebase-config.js`에 붙여넣습니다.
   `databaseURL`이 없으면 Realtime Database 화면 위쪽의 https 주소를 넣습니다.

`firebase-config.js`의 값은 공개되어도 되는 식별 정보입니다. 서비스 계정 키(JSON)는 절대 올리지 마세요.

## 2. GitHub Pages 켜기
저장소 **Settings › Pages** › Source: **Deploy from a branch** › Branch: `main`, 폴더: `/(root)` › **Save**
무료 계정은 공개(public) 저장소에서만 Pages를 쓸 수 있습니다.

## 문제 넣기
직접 출제 › 여러 문제 붙여넣기에 한 줄에 한 문제씩 `문제 | 정답 | 힌트` 또는 엑셀 세 열을 붙여넣습니다(최대 100문제, 힌트는 선택).

## 저장되는 정보
- 학생 이름(8자)과 점수가 수업 중 Firebase에 있다가, 교사 탭을 닫거나 수업을 종료하면 지워집니다.
- 규칙: 방 전체는 그 방의 교사만, 학생은 자기 화면만 읽습니다. 버저 시각은 서버 시각만 허용됩니다.
- 익명 로그인 계정 자체는 Firebase Authentication 사용자 목록에 남습니다.

## 파일
`app.js` 동작 · `window.html` 교실 화면·PPT 팝업 창 · `style.css` 모양 · `firebase-config.js` 내 설정 · `database.rules.json` 보안 규칙 · `lib/` Firebase SDK 12.19.0 (Apache-2.0), qrcode-generator 1.4.4 (MIT)
