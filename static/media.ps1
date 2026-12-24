# Bridge to the Windows system media controls (the same source as the volume flyout).
# stdout: one JSON line per state change. stdin: toggle | next | previous. Exits when stdin closes.
# shortcut: polls once a second, switch to a native helper with WinRT events if CPU use matters.
$ErrorActionPreference = 'Stop'
$stdin = New-Object IO.StreamReader ([Console]::OpenStandardInput())
$stdout = New-Object IO.StreamWriter ([Console]::OpenStandardOutput()), (New-Object Text.UTF8Encoding $false)
$stdout.AutoFlush = $true
$last = ''

function Send-State($state) {
  $json = ConvertTo-Json $state -Compress
  if ($json -ne $script:last) { $script:last = $json; $stdout.WriteLine($json) }
}

$empty = [ordered]@{ title = ''; artist = ''; playing = $false; canToggle = $false; canNext = $false; canPrevious = $false }

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTask = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  } | Select-Object -First 1
  $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]

  function Wait-Operation($operation, $type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    if (-not $task.Wait(2000)) { throw 'Windows media request timed out' }
    $task.Result
  }

  $manager = Wait-Operation ($managerType::RequestAsync()) $managerType
} catch {
  Send-State $empty
  [Console]::Error.WriteLine($_)
  exit 1
}

$read = $stdin.ReadLineAsync()
while ($true) {
  try {
    $session = $manager.GetCurrentSession()
    if ($session) {
      $props = Wait-Operation ($session.TryGetMediaPropertiesAsync()) $propsType
      $info = $session.GetPlaybackInfo()
      Send-State ([ordered]@{
        title = [string]$props.Title
        artist = [string]$props.Artist
        playing = "$($info.PlaybackStatus)" -eq 'Playing'
        canToggle = $info.Controls.IsPlayPauseToggleEnabled -or $info.Controls.IsPlayEnabled -or $info.Controls.IsPauseEnabled
        canNext = $info.Controls.IsNextEnabled
        canPrevious = $info.Controls.IsPreviousEnabled
      })
    } else { Send-State $empty }
  } catch { Send-State $empty } # the player closed between two calls

  if (-not $read.Wait(1000)) { continue }
  $command = $read.Result
  if ($null -eq $command) { exit 0 }
  $read = $stdin.ReadLineAsync()
  try {
    $session = $manager.GetCurrentSession()
    if ($session) {
      switch ($command) {
        'toggle' { $null = Wait-Operation ($session.TryTogglePlayPauseAsync()) ([bool]) }
        'next' { $null = Wait-Operation ($session.TrySkipNextAsync()) ([bool]) }
        'previous' { $null = Wait-Operation ($session.TrySkipPreviousAsync()) ([bool]) }
      }
      Start-Sleep -Milliseconds 150 # let the player publish its new state
    }
  } catch { }
}
