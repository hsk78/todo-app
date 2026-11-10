
@echo off
chcp 65001 >nul
set "PATH=%PATH%;C:\Program Files\nodejs"
cd /d "%~dp0"

echo ====================================================
echo  [오늘의 할 일] Windows 설치 파일(.exe) 생성을 시작합니다.
echo  처음 실행 시 패키지 다운로드로 1~3분 정도 소요될 수 있습니다.
echo ====================================================
echo.

echo [1/2] 필요한 패키지 설치 중 (npm install)...
call "C:\Program Files\nodejs\npm.cmd" install
if %ERRORLEVEL% neq 0 (
    echo.
    echo [오류] 패키지 설치 중 문제가 발생했습니다.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [2/2] Windows 설치 프로그램(.exe) 빌드 중 (npm run dist)...
call "C:\Program Files\nodejs\npm.cmd" run dist
if %ERRORLEVEL% neq 0 (
    echo.
    echo [오류] 설치 파일 빌드 중 문제가 발생했습니다.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo ====================================================
echo  [완료!] release 폴더 안에 Windows용 .exe 파일이 생성되었습니다!
echo  잠시 후 생성된 폴더를 자동으로 엽니다.
echo ====================================================
explorer "%~dp0release"
pause
