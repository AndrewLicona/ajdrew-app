docker compose up -d --build --wait
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$port = docker compose port nginx 80
Write-Host "AJDREW disponible en http://$port"
