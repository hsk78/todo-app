[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$port = 8080
$root = $PSScriptRoot
$url = "http://localhost:$port/preview.html"

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")

try {
  $listener.Start()
} catch {
  Write-Host "====================================================" -ForegroundColor Cyan
  Write-Host " [오늘의 할 일] 이미 로컬 서버가 실행 중입니다!" -ForegroundColor Green
  Write-Host " 브라우저에서 앱 화면을 엽니다: $url" -ForegroundColor Yellow
  Write-Host "====================================================" -ForegroundColor Cyan
  Start-Process $url
  Start-Sleep -Seconds 3
  exit 0
}

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " [오늘의 할 일] PWA 로컬 서버가 실행되었습니다!" -ForegroundColor Green
Write-Host " 접속 주소: $url" -ForegroundColor Yellow
Write-Host " 1. 브라우저 주소창 오른쪽의 [앱 설치] 아이콘을 클릭하거나" -ForegroundColor White
Write-Host " 2. 화면 상단의 [윈도우 앱으로 설치하기] 버튼을 눌러 설치하세요." -ForegroundColor White
Write-Host " (이 창을 닫으면 서버가 종료됩니다)" -ForegroundColor Gray
Write-Host "====================================================" -ForegroundColor Cyan

Start-Process $url

$mimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".jsx"  = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".ico"  = "image/x-icon"
}

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    $relPath = $request.Url.LocalPath.TrimStart('/')
    if ([string]::IsNullOrEmpty($relPath)) {
      $relPath = "preview.html"
    }

    $filePath = Join-Path $root ($relPath -replace '/', '\')

    if (Test-Path $filePath -PathType Leaf) {
      $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
      $response.Headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
      $response.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
      $bytes = [System.IO.File]::ReadAllBytes($filePath)
      $response.ContentLength64 = $bytes.Length
      $response.StatusCode = 200
      $response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $response.StatusCode = 404
    }
    $response.OutputStream.Close()
  }
} finally {
  $listener.Stop()
}