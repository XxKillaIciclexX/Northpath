# Loaded by Operations Center in Streamer installs.
$script:updateProcess = $null
$script:updateVersion = $null
$script:updateAction = $null
$script:updateOutput = $null
$script:updateError = $null
$script:updateHelper = Join-Path $PSScriptRoot 'StreamerUpdate.mjs'
$updateTimer = [System.Windows.Forms.Timer]::new()
$updateTimer.Interval = 300

function Start-IcePackUpdateRequest([ValidateSet('check','download')][string]$Action) {
    if ($null -ne $script:updateProcess) { return }
    $node = Join-Path $settings.repoPath 'runtime/node.exe'
    $start = [System.Diagnostics.ProcessStartInfo]::new($node)
    $start.Arguments = '"' + $script:updateHelper + '" ' + $Action
    if ($Action -eq 'download') { $start.Arguments += ' ' + $script:updateVersion }
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $script:updateProcess = [System.Diagnostics.Process]::Start($start)
    $script:updateOutput = $script:updateProcess.StandardOutput.ReadToEndAsync()
    $script:updateError = $script:updateProcess.StandardError.ReadToEndAsync()
    $script:updateAction = $Action
    $streamerUpdateButton.Enabled = $false
    $streamerUpdateLabel.Text = if ($Action -eq 'check') { 'Checking for updates...' } else { "Downloading v$($script:updateVersion)..." }
    $updateTimer.Start()
}

function Test-IcePackUpdateReady {
    Refresh-IcePackStatus
    if ($script:hasOwnedService -or $null -ne $script:managedProcess) {
        $streamerUpdateLabel.Text = 'Stop Companion before installing the update.'
        return $false
    }
    return $true
}

$updateTimer.Add_Tick({
    $process = $script:updateProcess
    if ($null -eq $process -or -not $process.HasExited -or -not $script:updateOutput.IsCompleted -or -not $script:updateError.IsCompleted) { return }
    $updateTimer.Stop()
    $script:updateProcess = $null
    try {
        if ($process.ExitCode -ne 0) {
            $detail = $script:updateError.GetAwaiter().GetResult().Trim()
            if ($detail) { throw $detail }
            throw 'Could not complete the update request.'
        }
        $result = $script:updateOutput.GetAwaiter().GetResult() | ConvertFrom-Json
        if ($script:updateAction -eq 'check') {
            $script:updateVersion = $result.version
            $streamerUpdateLabel.Text = if ($script:updateVersion) { "Windows update v$($script:updateVersion) is available." } else { 'Companion is up to date.' }
        } elseif (Test-IcePackUpdateReady) {
            Start-Process -FilePath $result.path -WorkingDirectory (Split-Path -Parent $result.path)
            $form.Close()
        }
    } catch {
        $script:updateVersion = $null
        $streamerUpdateLabel.Text = $_.Exception.Message
    } finally {
        $script:updateAction = $null
        $process.Dispose()
        if (-not $form.IsDisposed) {
            $streamerUpdateButton.Text = if ($script:updateVersion) { 'Install update' } else { 'Check for updates' }
            $streamerUpdateButton.Enabled = $true
        }
    }
})

$streamerUpdateButton.Add_Click({
    try {
        if (-not $script:updateVersion) { Start-IcePackUpdateRequest 'check'; return }
        if (Test-IcePackUpdateReady) { Start-IcePackUpdateRequest 'download' }
    } catch { $streamerUpdateLabel.Text = 'Could not start the update. Try again.' }
})
$form.Add_Shown({
    try { Start-IcePackUpdateRequest 'check' }
    catch { $streamerUpdateLabel.Text = 'Could not check for updates. Try again.' }
})
$form.Add_FormClosed({
    $updateTimer.Stop()
    $updateTimer.Dispose()
    if ($null -ne $script:updateProcess) { $script:updateProcess.Dispose() }
})
