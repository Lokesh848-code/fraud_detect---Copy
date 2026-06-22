$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$BackendUrl = "http://127.0.0.1:8001/health"
$BackendProcess = $null
$SimulatorProcess = $null
$StartedBackend = $false
$StartedSimulator = $false
$LogDir = Join-Path $Root "logs"
$BackendOut = Join-Path $LogDir "dev-backend.out.log"
$BackendErr = Join-Path $LogDir "dev-backend.err.log"
$SimulatorOut = Join-Path $LogDir "dev-simulator.out.log"
$SimulatorErr = Join-Path $LogDir "dev-simulator.err.log"

function Test-Backend {
  try {
    Invoke-RestMethod -Uri $BackendUrl -TimeoutSec 2 | Out-Null
    return $true
  } catch {
    return $false
  }
}

function Wait-Backend {
  param([int] $TimeoutSeconds = 45)

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-Backend) {
      return $true
    }
    Start-Sleep -Seconds 1
  }
  return $false
}

function Test-Simulator {
  $process = Get-CimInstance Win32_Process |
    Where-Object {
      $_.Name -match "^python" -and
      $_.CommandLine -match "realtime_simulation\.py"
    } |
    Select-Object -First 1

  return $null -ne $process
}

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

try {
  Write-Host ""
  Write-Host "============================================================"
  Write-Host "  Fraud Shield Full Stack"
  Write-Host "============================================================"

  if (Test-Backend) {
    Write-Host "Backend already running: http://localhost:8001"
  } else {
    Write-Host "Starting backend: http://localhost:8001"
    Remove-Item -Path $BackendOut, $BackendErr -ErrorAction SilentlyContinue

    $BackendProcess = Start-Process `
      -FilePath "python" `
      -ArgumentList @("-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8001") `
      -WorkingDirectory $BackendDir `
      -RedirectStandardOutput $BackendOut `
      -RedirectStandardError $BackendErr `
      -WindowStyle Hidden `
      -PassThru

    $StartedBackend = $true

    if (-not (Wait-Backend 45)) {
      Write-Host ""
      Write-Host "Backend failed to become ready. Last backend errors:"
      if (Test-Path $BackendErr) {
        Get-Content $BackendErr -Tail 80
      }
      exit 1
    }

    Write-Host "Backend ready."
  }

  if ($env:SIMULATION_ENABLED -eq "0") {
    Write-Host "Realtime simulator disabled by SIMULATION_ENABLED=0"
  } elseif (Test-Simulator) {
    Write-Host "Realtime simulator already running."
  } else {
    Write-Host "Starting realtime simulator."
    Remove-Item -Path $SimulatorOut, $SimulatorErr -ErrorAction SilentlyContinue

    $env:API_BASE = "http://127.0.0.1:8001"
    if (-not $env:SIM_USERNAME) {
      $env:SIM_USERNAME = "admin"
    }

    $simArgs = @("realtime_simulation.py")
    if ($env:SIMULATION_FAST -eq "0") {
      if ($env:SIMULATION_INTERVAL) {
        $simArgs += @("--interval", $env:SIMULATION_INTERVAL)
      }
    } else {
      $simArgs += "--fast"
    }
    $simArgs = @("-u") + $simArgs

    $SimulatorProcess = Start-Process `
      -FilePath "python" `
      -ArgumentList $simArgs `
      -WorkingDirectory $BackendDir `
      -RedirectStandardOutput $SimulatorOut `
      -RedirectStandardError $SimulatorErr `
      -WindowStyle Hidden `
      -PassThru

    $StartedSimulator = $true
    Write-Host "Realtime simulator running. Logs: $SimulatorOut"
  }

  Write-Host "Frontend: http://localhost:3000"
  Write-Host "API docs : http://localhost:8001/docs"
  Write-Host ""
  Write-Host "Starting frontend. Press Ctrl+C to stop."
  Write-Host "============================================================"
  Write-Host ""

  npm --prefix (Join-Path $Root "frontend") run dev
} finally {
  if ($StartedSimulator -and $SimulatorProcess -and -not $SimulatorProcess.HasExited) {
    Write-Host ""
    Write-Host "Stopping realtime simulator..."
    Stop-Process -Id $SimulatorProcess.Id -Force -ErrorAction SilentlyContinue
  }

  if ($StartedBackend -and $BackendProcess -and -not $BackendProcess.HasExited) {
    Write-Host ""
    Write-Host "Stopping backend..."
    Stop-Process -Id $BackendProcess.Id -Force -ErrorAction SilentlyContinue
  }
}
