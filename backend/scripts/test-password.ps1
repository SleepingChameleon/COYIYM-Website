$Base  = "http://localhost:3000"
$Stamp = Get-Date -Format "yyyyMMddHHmmss"
$InitialPassword = "Initial-Passw0rd-$Stamp"
$NewPassword     = "New-Passw0rd-$Stamp"

$script:Pass = 0
$script:Fail = 0

function Call {
  param([string]$Method, [string]$Path, [string]$Token, $Body)
  $req = @{ Method = $Method; Uri = "$Base$Path"; UseBasicParsing = $true; Headers = @{} }
  if ($Token) { $req.Headers["Authorization"] = "Bearer $Token" }
  if ($null -ne $Body) {
    $req.Body = ($Body | ConvertTo-Json -Depth 5)
    $req.ContentType = "application/json"
  }
  $status = 0; $content = $null
  try {
    $r = Invoke-WebRequest @req
    $status = [int]$r.StatusCode
    $content = $r.Content
  } catch {
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
  }
  $data = $null
  if ($content) { try { $data = $content | ConvertFrom-Json } catch {} }
  return [pscustomobject]@{ Status = $status; Data = $data }
}

function Login($Email, $Password) {
  for ($i = 0; $i -lt 2; $i++) {
    $res = Call POST "/auth/login" $null @{ email = $Email; password = $Password }
    if ($res.Status -ne 429) { return $res }
    Write-Host "  (login rate limit hit, waiting 61s...)" -ForegroundColor DarkYellow
    Start-Sleep -Seconds 61
  }
  return $res
}

function Expect($Name, $Actual, $Expected) {
  if ($Actual -eq $Expected) {
    Write-Host "PASS  $Name" -ForegroundColor Green; $script:Pass++
  } else {
    Write-Host "FAIL  $Name (expected $Expected, got $Actual)" -ForegroundColor Red; $script:Fail++
  }
}

# ---------- Setup ----------
$adminEmail = Read-Host "Admin email"
$sec = Read-Host "Admin password" -AsSecureString
$adminPass = [System.Net.NetworkCredential]::new("", $sec).Password

$admin = Login $adminEmail $adminPass
if ($admin.Status -ne 200) { Write-Host "Admin login failed ($($admin.Status))"; exit 1 }
$AT = $admin.Data.accessToken
$adminId = $admin.Data.user.id

$email = "test.pw.$Stamp@example.com"
$created = Call POST "/users" $AT @{ fullName = "Test Password"; email = $email; password = $InitialPassword }
if ($created.Status -ne 201) { Write-Host "Could not create test user ($($created.Status))"; exit 1 }
$userId = $created.Data.id

$first = Login $email $InitialPassword
$tOld = $first.Data.accessToken
Expect "new contributor logs in" $first.Status 200
Expect "new contributor does not need to change password" $first.Data.user.mustChangePassword $false

Write-Host "`n--- Reset permissions ---"
Expect "contributor cannot reset passwords" (Call PATCH "/users/$userId/reset-password" $tOld).Status 403
Expect "anonymous cannot reset passwords"   (Call PATCH "/users/$userId/reset-password" $null).Status 401
Expect "admin password cannot be reset"     (Call PATCH "/users/$adminId/reset-password" $AT).Status 400
Expect "unknown user returns 404"           (Call PATCH "/users/99999999/reset-password" $AT).Status 404
Expect "huge user id rejected"              (Call PATCH "/users/99999999999/reset-password" $AT).Status 400

Write-Host "`n--- Admin resets the contributor's password ---"
# Tokens are compared to the reset time in whole seconds, so wait to avoid a same-second tie.
Start-Sleep -Seconds 2
$reset = Call PATCH "/users/$userId/reset-password" $AT
Expect "admin resets password" $reset.Status 200
$temp = $reset.Data.temporaryPassword
Expect "temporary password returned (16 chars)" $temp.Length 16

Expect "token from before the reset stops working" (Call GET "/auth/me" $tOld).Status 401
Expect "old password no longer works" (Login $email $InitialPassword).Status 401

$tempLogin = Login $email $temp
Expect "temporary password logs in" $tempLogin.Status 200
Expect "login reports mustChangePassword" $tempLogin.Data.user.mustChangePassword $true
$tTemp = $tempLogin.Data.accessToken

Write-Host "`n--- Forced password change ---"
Expect "protected route blocked until password changed" (Call GET "/posts/mine" $tTemp).Status 403
Expect "/auth/me still allowed"                          (Call GET "/auth/me" $tTemp).Status 200

Write-Host "`n--- Changing your own password ---"
Expect "wrong current password rejected" (Call PATCH "/auth/password" $tTemp @{ currentPassword = "not-the-password"; newPassword = $NewPassword }).Status 400
Expect "new password under 12 chars rejected" (Call PATCH "/auth/password" $tTemp @{ currentPassword = $temp; newPassword = "short" }).Status 400
Expect "same password rejected" (Call PATCH "/auth/password" $tTemp @{ currentPassword = $temp; newPassword = $temp }).Status 400
Expect "anonymous cannot change password" (Call PATCH "/auth/password" $null @{ currentPassword = "x"; newPassword = $NewPassword }).Status 401

Expect "password change succeeds" (Call PATCH "/auth/password" $tTemp @{ currentPassword = $temp; newPassword = $NewPassword }).Status 200
Start-Sleep -Seconds 1
Expect "token used for the change stops working" (Call GET "/auth/me" $tTemp).Status 401

$newLogin = Login $email $NewPassword
Expect "new password logs in" $newLogin.Status 200
Expect "mustChangePassword cleared" $newLogin.Data.user.mustChangePassword $false
Expect "normal routes work again" (Call GET "/posts/mine" $newLogin.Data.accessToken).Status 200
Expect "temporary password no longer works" (Login $email $temp).Status 401

# ---------- Cleanup ----------
Call PATCH "/users/$userId/deactivate" $AT | Out-Null

Write-Host "`nDone: $($script:Pass) passed, $($script:Fail) failed."