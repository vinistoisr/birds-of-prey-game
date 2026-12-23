# tools/deploy.ps1 [branch] : 'main' is the live site, any other name makes a preview at <name>.birds-of-prey.pages.dev
param([string]$Branch = 'main')
# Builds and deploys dist to the Cloudflare Pages project birds-of-prey (birds.vinceroyer.ca).
# Reads the API key and email from the Windows user environment; nothing secret is stored here.
$env:CLOUDFLARE_API_KEY = [Environment]::GetEnvironmentVariable('CLOUDFLARE_GLOBAL_API_KEY', 'User')
$env:CLOUDFLARE_EMAIL = [Environment]::GetEnvironmentVariable('CLOUDFLARE_EMAIL', 'User')
# Account ID comes from the untracked tools/.cf-account file.
$env:CLOUDFLARE_ACCOUNT_ID = (Get-Content "$PSScriptRoot/.cf-account").Trim()
$env:CI = '1'
Set-Location "$PSScriptRoot/.."
npx vite build | Select-Object -Last 1
if ($LASTEXITCODE -ne 0) { exit 1 }
npx --yes wrangler@latest pages deploy dist --project-name birds-of-prey --branch $Branch --commit-dirty=true 2>&1 | Select-Object -Last 3
