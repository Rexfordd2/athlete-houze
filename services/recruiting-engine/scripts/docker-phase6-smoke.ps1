# Local Docker Phase-6 smoke (sanitized output only).
# Token stays in process memory / container env — not printed.

$ErrorActionPreference = "Stop"
$tokenBytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($tokenBytes)
$token = [Convert]::ToBase64String($tokenBytes).Replace('+','x').Replace('/','y').Replace('=','')

cmd /c "docker rm -f re-preview-local >nul 2>&1"
cmd /c "docker volume rm re-preview-data >nul 2>&1"
docker volume create re-preview-data | Out-Null

docker run -d --name re-preview-local -p 8788:8787 `
  -e RECRUITING_ENGINE_SERVICE_TOKEN=$token `
  -e RECRUITING_ENGINE_DATA_DIR=/var/data/recruiting-engine `
  -e PORT=8787 `
  -v re-preview-data:/var/data `
  athlete-houze-recruiting-engine:preview | Out-Null

# Cold start can take a while (tsx + runtime readiness).
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  try {
    $probe = Invoke-WebRequest -Uri "http://127.0.0.1:8788/healthz" -UseBasicParsing -TimeoutSec 3
    if ($probe.StatusCode -eq 200) { $ready = $true; break }
  } catch {
    Start-Sleep -Seconds 2
  }
}
if (-not $ready) {
  Write-Output "container_not_ready"
  docker logs re-preview-local
  exit 1
}

$base = "http://127.0.0.1:8788"
$results = @()

function Add-Result($name, $ok, $detail) {
  $script:results += [pscustomobject]@{ name=$name; ok=$ok; detail=$detail }
  Write-Output ("{0}: {1} ({2})" -f $name, ($(if($ok){"PASS"}else{"FAIL"})), $detail)
}

# healthz
try {
  $h = Invoke-WebRequest -Uri "$base/healthz" -UseBasicParsing -TimeoutSec 15
  Add-Result "healthz" ($h.StatusCode -eq 200) "status=$($h.StatusCode)"
} catch {
  Add-Result "healthz" $false $_.Exception.Message
}

# unauthorized
try {
  $null = Invoke-WebRequest -Uri "$base/recruiting-engine/jobs" -Method POST `
    -ContentType "application/json" -Body '{"athlete_id":"x"}' -UseBasicParsing -TimeoutSec 15
  Add-Result "unauthorized" $false "expected 401"
} catch {
  $code = $_.Exception.Response.StatusCode.value__
  Add-Result "unauthorized" ($code -eq 401) "status=$code"
}

# createJob auth
$sample = @{
  athlete_id = "web-athlete-docker-verify"
  sport = "football"
  position = "WR"
  grad_year = "2027"
  current_level = "high_school"
  desired_levels = @("college_fcs","college_d2")
  states_regions = @("TX","OK")
  country_preference = "US"
  football_type = "tackle"
  radius_miles = 250
  urgency = "medium"
  notes = "Docker verify intake - public recruiting details only."
} | ConvertTo-Json -Compress

try {
  $create = Invoke-WebRequest -Uri "$base/recruiting-engine/jobs" -Method POST `
    -Headers @{ Authorization = "Bearer $token"; "Idempotency-Key" = "docker-verify-1" } `
    -ContentType "application/json" -Body $sample -UseBasicParsing -TimeoutSec 30
  $created = $create.Content | ConvertFrom-Json
  $jobId = $created.external_job_id
  Add-Result "createJob" ($create.StatusCode -eq 202 -and $jobId) "status=$($create.StatusCode)"
} catch {
  Add-Result "createJob" $false $_.Exception.Message
  $jobId = $null
}

# duplicate idempotency
if ($jobId) {
  try {
    $dup = Invoke-WebRequest -Uri "$base/recruiting-engine/jobs" -Method POST `
      -Headers @{ Authorization = "Bearer $token"; "Idempotency-Key" = "docker-verify-1" } `
      -ContentType "application/json" -Body $sample -UseBasicParsing -TimeoutSec 30
    $dupBody = $dup.Content | ConvertFrom-Json
    Add-Result "duplicate_idempotency" ($dupBody.external_job_id -eq $jobId) "same_job=$($dupBody.external_job_id -eq $jobId)"
  } catch {
    Add-Result "duplicate_idempotency" $false $_.Exception.Message
  }
}

# poll terminal (real engine - may take several minutes)
$terminal = $null
if ($jobId) {
  $deadline = (Get-Date).AddMinutes(15)
  while ((Get-Date) -lt $deadline) {
    try {
      $st = Invoke-WebRequest -Uri "$base/recruiting-engine/jobs/$jobId" `
        -Headers @{ Authorization = "Bearer $token" } -UseBasicParsing -TimeoutSec 30
      $body = $st.Content | ConvertFrom-Json
      if ($body.status -eq "completed" -or $body.status -eq "failed") {
        $terminal = $body.status
        break
      }
    } catch {
      # keep polling
    }
    Start-Sleep -Seconds 5
  }
  Add-Result "poll_terminal" ($terminal -eq "completed" -or $terminal -eq "failed") "status=$terminal"
}

$bestCount = -1
if ($terminal -eq "completed") {
  $res = Invoke-WebRequest -Uri "$base/recruiting-engine/jobs/$jobId/result" `
    -Headers @{ Authorization = "Bearer $token" } -UseBasicParsing -TimeoutSec 60
  $pkg = $res.Content | ConvertFrom-Json
  $bestCount = @($pkg.best_25_targets).Count
  Add-Result "best25" ($bestCount -ge 1 -and $bestCount -le 25) "count=$bestCount"
}

# restart container with same volume
docker stop re-preview-local | Out-Null
docker rm re-preview-local | Out-Null
docker run -d --name re-preview-local -p 8788:8787 `
  -e RECRUITING_ENGINE_SERVICE_TOKEN=$token `
  -e RECRUITING_ENGINE_DATA_DIR=/var/data/recruiting-engine `
  -e PORT=8787 `
  -v re-preview-data:/var/data `
  athlete-houze-recruiting-engine:preview | Out-Null
$ready2 = $false
for ($i = 0; $i -lt 30; $i++) {
  try {
    $probe2 = Invoke-WebRequest -Uri "$base/healthz" -UseBasicParsing -TimeoutSec 3
    if ($probe2.StatusCode -eq 200) { $ready2 = $true; break }
  } catch {
    Start-Sleep -Seconds 2
  }
}
if (-not $ready2) {
  Add-Result "restart_ready" $false "healthz_unavailable"
}

if ($jobId) {
  try {
    $st2 = Invoke-WebRequest -Uri "$base/recruiting-engine/jobs/$jobId" `
      -Headers @{ Authorization = "Bearer $token" } -UseBasicParsing -TimeoutSec 30
    $body2 = $st2.Content | ConvertFrom-Json
    Add-Result "restart_job_preserved" ($body2.status -eq $terminal) "status=$($body2.status)"

    $dup2 = Invoke-WebRequest -Uri "$base/recruiting-engine/jobs" -Method POST `
      -Headers @{ Authorization = "Bearer $token"; "Idempotency-Key" = "docker-verify-1" } `
      -ContentType "application/json" -Body $sample -UseBasicParsing -TimeoutSec 30
    $dup2Body = $dup2.Content | ConvertFrom-Json
    Add-Result "restart_idempotency" ($dup2Body.external_job_id -eq $jobId) "same_job=$($dup2Body.external_job_id -eq $jobId)"
  } catch {
    Add-Result "restart_recovery" $false $_.Exception.Message
  }
}

$failed = @($results | Where-Object { -not $_.ok }).Count
Write-Output ("SUMMARY ok={0} failed={1} best_count={2}" -f ($failed -eq 0), $failed, $bestCount)

# Clear token from shell memory as best-effort
$token = $null
Remove-Variable token -ErrorAction SilentlyContinue

if ($failed -gt 0) { exit 1 }
