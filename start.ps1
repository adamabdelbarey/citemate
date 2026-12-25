# Starts CiteMate (Next.js frontend connected directly to Firebase Auth & Cloud Firestore).
# No local Python backend or local database is required.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting CiteMate on http://localhost:3000 ..." -ForegroundColor Cyan
Set-Location "$root\frontend"
npm run dev
