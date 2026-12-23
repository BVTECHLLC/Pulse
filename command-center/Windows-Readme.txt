BVTech Command Center 32.1.1   |   Windows x64   |   December 2026

Extract the ZIP before opening the application. Use a writable, private
folder. No separate Python install is required. The EXE is unsigned.

For an upgrade, close the previous instance and back up its folder. Keep
bvtech_config.json and your existing data files in place. Replace just
BVTech-CommandCenter.exe in that folder. If you start in an empty folder,
add your account settings in Settings. The package contains no account
configuration. It does not replace the online Pulse service. Confirm the
business mailing address in Settings before using live email campaigns.
The existing account, contacts and messages are not part of this ZIP.

Open BVTech-CommandCenter.exe. The dashboard opens in your default browser
at http://127.0.0.1:5678/ and runs while the app is open. If the page
does not appear, check whether a previous instance is using port 5678.
To stop a background instance, use Task Manager and select the app.

This desktop build includes the inbox, campaign tools and service
signatures. It omits the separate CyberAudit penetration-testing suite.
Existing local schedules can resume on launch. Review them before enabling
additional jobs alongside Pulse. The offline check never sends email.

Optional verification in PowerShell from the extracted folder
    Get-FileHash .\BVTech-CommandCenter.exe -Algorithm SHA256
Compare the complete result with SHA256.txt.
    .\BVTech-CommandCenter.exe --self-test
The offline check prints a result and exits without starting the server.
