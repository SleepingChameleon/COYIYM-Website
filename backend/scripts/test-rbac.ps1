$Base  = "http://localhost:3000"
$Stamp = Get-Date -Format "yyyyMMddHHmmss"
$TestPassword = "Test-Passw0rd-$Stamp"   # throwaway accounts, 12+ chars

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

$distA = (Call POST "/districts" $AT @{ name = "TEST District A $Stamp" }).Data.id
$distB = (Call POST "/districts" $AT @{ name = "TEST District B $Stamp" }).Data.id
if (-not $distA -or -not $distB) { Write-Host "Could not create districts"; exit 1 }

function NewUser($Tag) {
  $email = "test.$Tag.$Stamp@example.com"
  $res = Call POST "/users" $AT @{ fullName = "Test $Tag"; email = $email; password = $TestPassword }
  return [pscustomobject]@{ Id = $res.Data.id; Email = $email }
}
$uA1 = NewUser "a1"   # will be in district A
$uB1 = NewUser "b1"   # will be in district B
$uA2 = NewUser "a2"   # no district yet (replacement contributor)

Call PATCH "/users/$($uA1.Id)/district" $AT @{ districtId = $distA } | Out-Null
Call PATCH "/users/$($uB1.Id)/district" $AT @{ districtId = $distB } | Out-Null

$tA1 = (Login $uA1.Email $TestPassword).Data.accessToken
$tB1 = (Login $uB1.Email $TestPassword).Data.accessToken
$tA2 = (Login $uA2.Email $TestPassword).Data.accessToken

Write-Host "`n--- Anonymous ---"
Expect "GET /posts/mine without token"  (Call GET "/posts/mine" $null).Status 401
Expect "POST /posts without token"      (Call POST "/posts" $null @{ title = "abc"; section = "news" }).Status 401
Expect "GET /users without token"       (Call GET "/users" $null).Status 401

Write-Host "`n--- Contributor blocked from admin routes ---"
Expect "contributor GET /users"           (Call GET "/users" $tA1).Status 403
Expect "contributor GET /posts/pending"   (Call GET "/posts/pending" $tA1).Status 403
Expect "contributor review a post"        (Call PATCH "/posts/1/review" $tA1 @{ decision = "approved" }).Status 403
Expect "contributor POST /districts"      (Call POST "/districts" $tA1 @{ name = "nope" }).Status 403

Write-Host "`n--- Post lifecycle and district scoping ---"
Expect "contributor without district cannot post" (Call POST "/posts" $tA2 @{ title = "No district"; section = "news" }).Status 400

$post = Call POST "/posts" $tA1 @{ title = "RBAC test post $Stamp"; section = "news"; body = "hello" }
Expect "A1 creates post" $post.Status 201
$postId = $post.Data.id

$edit = Call PATCH "/posts/$postId" $tA1 @{ title = "RBAC test post edited $Stamp" }
Expect "A1 edits own district post" $edit.Status 200
Expect "edit leaves post pending"   $edit.Data.status "pending"

Expect "B1 (other district) cannot edit"   (Call PATCH "/posts/$postId" $tB1 @{ title = "hacked title" }).Status 404
Expect "B1 (other district) cannot delete" (Call DELETE "/posts/$postId" $tB1).Status 404
Expect "admin cannot use contributor PATCH" (Call PATCH "/posts/$postId" $AT @{ title = "admin edit" }).Status 403
Expect "empty PATCH body rejected"          (Call PATCH "/posts/$postId" $tA1 @{}).Status 400
Expect "cannot set status through PATCH"    (Call PATCH "/posts/$postId" $tA1 @{ status = "published" }).Status 400

Expect "admin approves post"  (Call PATCH "/posts/$postId/review" $AT @{ decision = "approved" }).Status 200
Expect "admin publishes post" (Call PATCH "/posts/$postId/publish" $AT).Status 200
$editLive = Call PATCH "/posts/$postId" $tA1 @{ body = "changed after publish" }
Expect "editing a published post succeeds" $editLive.Status 200
Expect "...and sends it back to pending"   $editLive.Data.status "pending"

Write-Host "`n--- Moving contributors between districts ---"
Call PATCH "/users/$($uA2.Id)/district" $AT @{ districtId = $distA } | Out-Null
Expect "new contributor A2 inherits district A post" (Call PATCH "/posts/$postId" $tA2 @{ summary = "edited by A2" }).Status 200

Expect "admin moves A1 to district B" (Call PATCH "/users/$($uA1.Id)/district" $AT @{ districtId = $distB }).Status 200
Expect "A1 loses access to old district post" (Call PATCH "/posts/$postId" $tA1 @{ title = "still mine?" }).Status 404

$mine = Call GET "/posts/mine" $tA2
Expect "A2 sees the post in /posts/mine" (@($mine.Data | Where-Object { $_.id -eq $postId }).Count) 1

Write-Host "`n--- Delete (soft) ---"
Expect "A2 deletes district post"       (Call DELETE "/posts/$postId" $tA2).Status 200
Expect "deleting again returns 404"      (Call DELETE "/posts/$postId" $tA2).Status 404
$mine2 = Call GET "/posts/mine" $tA2
Expect "deleted post gone from /posts/mine" (@($mine2.Data | Where-Object { $_.id -eq $postId }).Count) 0

$post2 = Call POST "/posts" $tB1 @{ title = "B1 post $Stamp"; section = "news" }
Expect "admin deletes another district's post" (Call DELETE "/posts/$($post2.Data.id)" $AT).Status 200

Write-Host "`n--- Validation ---"
Expect "huge post id rejected"     (Call PATCH "/posts/99999999999" $tA2 @{ title = "abc" }).Status 400
Expect "huge district id rejected" (Call GET "/districts/99999999999" $null).Status 400
Expect "event without endsAt accepted" (Call POST "/events" $tA2 @{ title = "RBAC event $Stamp"; section = "general"; startsAt = "2027-01-15T10:00:00+08:00" }).Status 201
Expect "event date without timezone rejected" (Call POST "/events" $tA2 @{ title = "RBAC event $Stamp"; section = "general"; startsAt = "2027-01-15T10:00:00" }).Status 400
Expect "event year out of range rejected" (Call GET "/events/past?year=999999" $null).Status 400

Write-Host "`n--- Accounts ---"
Expect "admin account cannot be deactivated" (Call PATCH "/users/$adminId/deactivate" $AT).Status 409
Expect "wrong password returns 401" (Login $uA2.Email "definitely-wrong-password").Status 401
Expect "unknown email returns 401"  (Login "nobody.$Stamp@example.com" "definitely-wrong-password").Status 401

# ---------- Cleanup ----------
foreach ($u in @($uA1, $uB1, $uA2)) {
  Call PATCH "/users/$($u.Id)/deactivate" $AT | Out-Null
}
$check = Call GET "/auth/me" $tA2
Expect "deactivated account's token stops working" $check.Status 401

Write-Host "`nDone: $($script:Pass) passed, $($script:Fail) failed."