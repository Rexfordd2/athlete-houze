param(
  [string]$BaseUrl = "https://athletehouze.com"
)

$routes = @(
  "/",
  "/recruiting-board",
  "/dashboard",
  "/dashboard/recruiter-map",
  "/dashboard/recruiting-board",
  "/dashboard/intelligence",
  "/dashboard/passport",
  "/dashboard/journey",
  "/investor-deck",
  "/investor-package",
  "/api/healthz",
  "/api/integrations/contract",
  "/this-route-does-not-exist-cachebust"
)

foreach ($route in $routes) {
  $url = $BaseUrl.TrimEnd('/') + $route
  $result = & curl.exe -s -o NUL -w "%{http_code}|%{redirect_url}" --max-time 45 -H "Cache-Control: no-cache" $url
  $parts = ($result -split '\|')
  $code = $parts[0]
  $redirect = if ($parts.Length -gt 1) { $parts[1] } else { "" }
  "{0,-46} {1,-5} {2}" -f $route, $code, $redirect
}
