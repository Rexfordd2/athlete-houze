# Removes conflicting apex A/AAAA/CNAME records so Workers custom domains can attach.
# Preserves MX, TXT, SPF, DKIM, DMARC, and all other record types.
#
# Requires a Cloudflare API token with Zone.DNS (Edit) permission.
# Wrangler OAuth (zone:read only) can list the zone but cannot read/delete DNS records.
#
# Manual fallback: see DEPLOYMENT.md → "Custom domain DNS conflict (error 100117)"
param(
  [string]$ZoneName = "athletehouze.com",
  [string]$ApiToken = $env:CLOUDFLARE_API_TOKEN
)

$ErrorActionPreference = "Stop"

function Get-AuthHeaders {
  param([string]$Token)

  if ($Token) {
    return @{
      Authorization = "Bearer $Token"
      "Content-Type"  = "application/json"
    }
  }

  $configPath = Join-Path $env:APPDATA "xdg.config\.wrangler\config\default.toml"
  if (-not (Test-Path $configPath)) {
    throw "No CLOUDFLARE_API_TOKEN and no wrangler config. Run: npx wrangler login"
  }

  $config = Get-Content $configPath -Raw
  if ($config -notmatch 'oauth_token = "([^"]+)"') {
    throw "OAuth token not found in wrangler config."
  }

  return @{
    Authorization = "Bearer $($Matches[1])"
    "Content-Type" = "application/json"
  }
}

$headers = Get-AuthHeaders -Token $ApiToken

$zone = Invoke-RestMethod -Uri "https://api.cloudflare.com/client/v4/zones?name=$ZoneName" -Headers $headers
if (-not $zone.success -or $zone.result.Count -eq 0) {
  throw "Zone not found in Cloudflare account: $ZoneName"
}

$zoneId = $zone.result[0].id
$zoneStatus = $zone.result[0].status
Write-Host "Zone: $ZoneName ($zoneId) status=$zoneStatus"

try {
  $dns = Invoke-RestMethod -Uri "https://api.cloudflare.com/client/v4/zones/$zoneId/dns_records?per_page=100" -Headers $headers
} catch {
  Write-Host ""
  Write-Host "DNS API call failed (Wrangler OAuth lacks Zone.DNS Edit)."
  Write-Host "Create an API token with Zone.DNS Edit for athletehouze.com, then run:"
  Write-Host '  $env:CLOUDFLARE_API_TOKEN="your-token"; .\scripts\fix-custom-domain-dns.ps1'
  Write-Host ""
  Write-Host "Or delete conflicting records manually in Cloudflare Dashboard:"
  Write-Host "  DNS -> Records -> delete A and AAAA on athletehouze.com only"
  Write-Host "  Keep MX, TXT, SPF, DKIM, and DMARC records."
  throw
}

$records = $dns.result

Write-Host "`nAll DNS records:"
$records | ForEach-Object {
  Write-Host ("  [{0}] {1} -> {2} (proxied={3}, id={4})" -f $_.type, $_.name, $_.content, $_.proxied, $_.id)
}

$conflicting = $records | Where-Object {
  ($_.type -in @("A", "AAAA", "CNAME")) -and
  ($_.name -eq $ZoneName -or $_.name -eq "www.$ZoneName")
}

if ($conflicting.Count -eq 0) {
  Write-Host "`nNo conflicting A/AAAA/CNAME records on @ or www."
  Write-Host "Next: npm run deploy:sites"
  exit 0
}

Write-Host "`nFlagged for removal (A/AAAA/CNAME on @ and www only):"
foreach ($record in $conflicting) {
  Write-Host "  DELETE [$($record.type)] $($record.name) -> $($record.content)"
}

if (-not $ApiToken) {
  Write-Host ""
  Write-Host "Skipped deletion — set CLOUDFLARE_API_TOKEN with Zone.DNS Edit to auto-delete."
  exit 1
}

foreach ($record in $conflicting) {
  $delete = Invoke-RestMethod -Method Delete -Uri "https://api.cloudflare.com/client/v4/zones/$zoneId/dns_records/$($record.id)" -Headers $headers
  if (-not $delete.success) {
    throw "Failed to delete $($record.name)"
  }
}

Write-Host "`nDone. Next: npm run deploy:sites"
