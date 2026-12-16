# Sets the Google sign-in client secret on the API Worker.
# Asks for it with hidden input and checks it looks like a Google secret before uploading.
Set-Location $PSScriptRoot
$p = Read-Host "Paste the Google client secret (it stays hidden), then press Enter" -AsSecureString
$s = ([Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p))).Trim()
if ($s -notmatch '^GOCSPX-[A-Za-z0-9_-]{28}$') {
  Write-Host "That isn't a Google client secret ($($s.Length) characters; it should be 35 and start with GOCSPX-). Nothing was uploaded. Copy it again with the copy icon and rerun." -ForegroundColor Yellow
  return
}
$s | npx --yes wrangler@4 secret put GOOGLE_CLIENT_SECRET
Remove-Variable s, p
Write-Host "Done. Tell Claude." -ForegroundColor Green
