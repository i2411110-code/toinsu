@echo off
chcp 65001 >nul
set "DIR=%LOCALAPPDATA%\GaonBrowser"
mkdir "%DIR%" 2>nul
powershell.exe -NoProfile -Command "[IO.File]::WriteAllBytes('%DIR%\open-chrome.ps1',[Convert]::FromBase64String('cGFyYW0oW3N0cmluZ10kUmF3KQokdXJsID0gJFJhdyAtcmVwbGFjZSAnXmdhb24tY2hyb21lOicsICcnCnRyeSB7ICR1cmwgPSBbU3lzdGVtLlVyaV06OlVuZXNjYXBlRGF0YVN0cmluZygkdXJsKSB9IGNhdGNoIHt9CmlmICgkdXJsIC1ub3RtYXRjaCAnXmh0dHBzPzovLycpIHsgZXhpdCAxIH0KJHBhdGhzID0gQCgKICAiJGVudjpQcm9ncmFtRmlsZXNcR29vZ2xlXENocm9tZVxBcHBsaWNhdGlvblxjaHJvbWUuZXhlIiwKICAiJHtlbnY6UHJvZ3JhbUZpbGVzKHg4Nil9XEdvb2dsZVxDaHJvbWVcQXBwbGljYXRpb25cY2hyb21lLmV4ZSIsCiAgIiRlbnY6TE9DQUxBUFBEQVRBXEdvb2dsZVxDaHJvbWVcQXBwbGljYXRpb25cY2hyb21lLmV4ZSIKKQpmb3JlYWNoICgkcCBpbiAkcGF0aHMpIHsKICBpZiAoVGVzdC1QYXRoICRwKSB7IFN0YXJ0LVByb2Nlc3MgJHAgLUFyZ3VtZW50TGlzdCAkdXJsOyBleGl0IDAgfQp9ClN0YXJ0LVByb2Nlc3MgJHVybAo='))"
reg add "HKCU\Software\Classes\gaon-chrome" /ve /d "URL:Gaon Chrome" /f >nul
reg add "HKCU\Software\Classes\gaon-chrome" /v "URL Protocol" /d "" /f >nul
reg add "HKCU\Software\Classes\gaon-chrome\shell\open\command" /ve /d "powershell.exe -WindowStyle Hidden -ExecutionPolicy Bypass -File \"%DIR%\open-chrome.ps1\" \"%%1\"" /f >nul
echo 설치 완료! 이제 가온 원에서 Chrome 권장 보험사를 누르면 Chrome으로 열립니다.
echo 처음 누를 때 브라우저가 허용할지 물어보면 허용을 선택하세요.
pause
