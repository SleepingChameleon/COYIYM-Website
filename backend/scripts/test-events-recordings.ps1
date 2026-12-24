$Base  = "http://localhost:3000"
$Stamp = Get-Date -Format "yyyyMMddHHmmss"
$TestPassword = "Test-Passw0rd-$Stamp"   # throwaway accounts, 12+ chars

$script:Pass = 0
$script:Fail = 0

Add-Type -AssemblyName System.Net.Http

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

function Login {
  [Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidUsingPlainTextForPassword', '')]
  param($Email, $Password)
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

function UploadRecording($Token, $FilePath, $Title) {
  $client = New-Object System.Net.Http.HttpClient
  $client.DefaultRequestHeaders.Authorization =
    New-Object System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", $Token)
  $form = New-Object System.Net.Http.MultipartFormDataContent
  $form.Add((New-Object System.Net.Http.StringContent($Title)), "title")
  $bytes = [System.IO.File]::ReadAllBytes($FilePath)
  $fileContent = New-Object System.Net.Http.ByteArrayContent(,$bytes)
  $fileContent.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse("audio/mpeg")
  $form.Add($fileContent, "file", [System.IO.Path]::GetFileName($FilePath))
  $resp = $client.PostAsync("$Base/recordings", $form).Result
  $text = $resp.Content.ReadAsStringAsync().Result
  $data = $null
  if ($text) { try { $data = $text | ConvertFrom-Json } catch {} }
  $status = [int]$resp.StatusCode
  $client.Dispose()
  return [pscustomobject]@{ Status = $status; Data = $data }
}

function InList($Response, $Id) {
  return @($Response.Data | Where-Object { $_.id -eq $Id }).Count
}

# ---------- Setup ----------
$adminEmail = Read-Host "Admin email"
$sec = Read-Host "Admin password" -AsSecureString
$adminPass = [System.Net.NetworkCredential]::new("", $sec).Password
$mp3 = (Read-Host "Path to a small .mp3 for the recording tests (Enter to skip)").Trim('"').Trim()
$runRecordings = ($mp3 -ne "") -and (Test-Path $mp3)
if ($mp3 -ne "" -and -not $runRecordings) { Write-Host "MP3 not found; recording tests will be skipped." -ForegroundColor DarkYellow }

$admin = Login $adminEmail $adminPass
if ($admin.Status -ne 200) { Write-Host "Admin login failed ($($admin.Status))"; exit 1 }
$AT = $admin.Data.accessToken

function NewUser($Tag) {
  $email = "test.$Tag.$Stamp@example.com"
  $res = Call POST "/users" $AT @{ fullName = "Test $Tag"; email = $email; password = $TestPassword }
  return [pscustomobject]@{ Id = $res.Data.id; Email = $email }
}
$uA1 = NewUser "ev-a1"
$uB1 = NewUser "ev-b1"
if (-not $uA1.Id -or -not $uB1.Id) { Write-Host "Could not create test users"; exit 1 }

$tA1 = (Login $uA1.Email $TestPassword).Data.accessToken
$tB1 = (Login $uB1.Email $TestPassword).Data.accessToken

$start = "2027-06-01T10:00:00+08:00"
$end   = "2027-06-01T12:00:00+08:00"

Write-Host "`n--- Events: access rules ---"
Expect "anonymous cannot edit events"   (Call PATCH "/events/1" $null @{ location = "x" }).Status 401
Expect "anonymous cannot delete events" (Call DELETE "/events/1" $null).Status 401
Expect "contributor cannot create church feasts" (Call POST "/events" $tA1 @{ title = "Fake feast $Stamp"; section = "general"; startsAt = $start; eventType = "church_feast" }).Status 403

$ev = Call POST "/events" $tA1 @{ title = "Edit test $Stamp"; section = "general"; startsAt = $start; endsAt = $end }
Expect "A1 creates event" $ev.Status 201
$evId = $ev.Data.id

Write-Host "`n--- Events: contributor edits ---"
$e1 = Call PATCH "/events/$evId" $tA1 @{ location = "Main hall" }
Expect "A1 edits own event" $e1.Status 200
Expect "edit leaves event pending" $e1.Data.status "pending"
Expect "B1 cannot edit A1's event"   (Call PATCH "/events/$evId" $tB1 @{ location = "hacked" }).Status 404
Expect "B1 cannot delete A1's event" (Call DELETE "/events/$evId" $tB1).Status 404
Expect "empty edit rejected"               (Call PATCH "/events/$evId" $tA1 @{}).Status 400
Expect "cannot change event type"          (Call PATCH "/events/$evId" $tA1 @{ eventType = "church_feast" }).Status 400
Expect "cannot set status through edit"    (Call PATCH "/events/$evId" $tA1 @{ status = "published" }).Status 400
Expect "end before start rejected"         (Call PATCH "/events/$evId" $tA1 @{ endsAt = "2027-05-01T10:00:00+08:00" }).Status 400
Expect "start after existing end rejected" (Call PATCH "/events/$evId" $tA1 @{ startsAt = "2027-06-02T10:00:00+08:00" }).Status 400
Expect "date without timezone rejected"    (Call PATCH "/events/$evId" $tA1 @{ startsAt = "2027-06-01T09:00:00" }).Status 400
Expect "huge event id rejected"            (Call PATCH "/events/99999999999" $tA1 @{ location = "x" }).Status 400

Write-Host "`n--- Events: re-approval flow ---"
Expect "admin approves"  (Call PATCH "/events/$evId/review" $AT @{ decision = "approved" }).Status 200
Expect "admin publishes" (Call PATCH "/events/$evId/publish" $AT).Status 200
Expect "published event is listed publicly" (InList (Call GET "/events/upcoming" $null) $evId) 1

$e2 = Call PATCH "/events/$evId" $tA1 @{ title = "Edited title $Stamp" }
Expect "A1 edits published event" $e2.Status 200
Expect "...and it goes back to pending" $e2.Data.status "pending"
Expect "pending event is hidden from the public" (InList (Call GET "/events/upcoming" $null) $evId) 0

Call PATCH "/events/$evId/review" $AT @{ decision = "approved" } | Out-Null
Call PATCH "/events/$evId/publish" $AT | Out-Null
$e3 = Call PATCH "/events/$evId" $AT @{ location = "Chapel" }
Expect "admin edits A1's event" $e3.Status 200
Expect "admin edit keeps status published" $e3.Data.status "published"
Expect "event still public after admin edit" (InList (Call GET "/events/upcoming" $null) $evId) 1

Write-Host "`n--- Events: delete (archive) ---"
Expect "A1 deletes own event" (Call DELETE "/events/$evId" $tA1).Status 200
Expect "deleting again returns 404" (Call DELETE "/events/$evId" $tA1).Status 404
Expect "archived event gone from /events/mine" (InList (Call GET "/events/mine" $tA1) $evId) 0
Expect "archived event gone from the public list" (InList (Call GET "/events/upcoming" $null) $evId) 0
Expect "archived event cannot be edited" (Call PATCH "/events/$evId" $tA1 @{ location = "x" }).Status 404
Expect "archived event cannot be reviewed"  (Call PATCH "/events/$evId/review" $AT @{ decision = "approved" }).Status 400
Expect "archived event cannot be published" (Call PATCH "/events/$evId/publish" $AT).Status 400

Write-Host "`n--- Events: church feasts ---"
$feast = Call POST "/events" $AT @{ title = "Test feast $Stamp"; section = "general"; startsAt = $start; eventType = "church_feast" }
Expect "admin creates a church feast" $feast.Status 201
Expect "contributor cannot edit admin's feast"   (Call PATCH "/events/$($feast.Data.id)" $tA1 @{ location = "x" }).Status 404
Expect "contributor cannot delete admin's feast" (Call DELETE "/events/$($feast.Data.id)" $tA1).Status 404
Expect "admin deletes the feast" (Call DELETE "/events/$($feast.Data.id)" $AT).Status 200

$ev2 = Call POST "/events" $tB1 @{ title = "B1 event $Stamp"; section = "general"; startsAt = $start }
Expect "admin deletes a contributor's event" (Call DELETE "/events/$($ev2.Data.id)" $AT).Status 200

# ---------- Recordings ----------
if ($runRecordings) {
  Write-Host "`n--- Recordings ---"
  Expect "contributor cannot upload recordings" (UploadRecording $tA1 $mp3 "Nope $Stamp").Status 403

  $rec = UploadRecording $AT $mp3 "Test recording $Stamp"
  Expect "admin uploads recording" $rec.Status 201
  $recId = $rec.Data.id

  Expect "contributor cannot edit a recording" (Call PATCH "/recordings/$recId" $tA1 @{ title = "Hacked" }).Status 403
  Expect "contributor cannot archive a recording" (Call DELETE "/recordings/$recId" $tA1).Status 403
  $r1 = Call PATCH "/recordings/$recId" $AT @{ title = "Renamed $Stamp" }
  Expect "admin edits recording" $r1.Status 200
  Expect "edit keeps status pending" $r1.Data.status "pending"
  Expect "empty recording edit rejected" (Call PATCH "/recordings/$recId" $AT @{}).Status 400
  Expect "recording time without timezone rejected" (Call PATCH "/recordings/$recId" $AT @{ recordedAt = "2026-12-01T10:00:00" }).Status 400
  Expect "huge recording id rejected" (Call PATCH "/recordings/99999999999" $AT @{ title = "x" }).Status 400

  Expect "admin publishes recording" (Call PATCH "/recordings/$recId/publish" $AT).Status 200
  Expect "published recording has playback" (Call GET "/recordings/$recId/playback" $null).Status 200
  Expect "published recording is listed" (InList (Call GET "/recordings/public" $null) $recId) 1
  $r2 = Call PATCH "/recordings/$recId" $AT @{ description = "Edited after publish" }
  Expect "admin edits published recording" $r2.Status 200
  Expect "edit keeps status published" $r2.Data.status "published"

  Expect "admin archives recording" (Call DELETE "/recordings/$recId" $AT).Status 200
  Expect "archived recording has no playback" (Call GET "/recordings/$recId/playback" $null).Status 404
  Expect "archived recording is not listed" (InList (Call GET "/recordings/public" $null) $recId) 0
  Expect "archived recording cannot be republished" (Call PATCH "/recordings/$recId/publish" $AT).Status 409
  Expect "archived recording cannot be edited" (Call PATCH "/recordings/$recId" $AT @{ title = "x" }).Status 404
  Expect "archiving twice returns 404" (Call DELETE "/recordings/$recId" $AT).Status 404
} else {
  Write-Host "`n(Recording tests skipped: no MP3 provided.)" -ForegroundColor DarkYellow
}

# ---------- Cleanup ----------
foreach ($u in @($uA1, $uB1)) {
  Call PATCH "/users/$($u.Id)/deactivate" $AT | Out-Null
}

Write-Host "`nDone: $($script:Pass) passed, $($script:Fail) failed."