# Bridge to Windows: system media controls plus "who is using the microphone or camera".
# stdout: one JSON line per change, the cover comes separately because it is large. stdin: toggle | next | previous. Exits when stdin closes.
# shortcut: polls once a second, switch to a native helper with WinRT events if CPU use matters.
param([string]$ConsentStore = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore')

$ErrorActionPreference = 'Stop'
$stdin = New-Object IO.StreamReader ([Console]::OpenStandardInput())
$stdout = New-Object IO.StreamWriter ([Console]::OpenStandardOutput()), (New-Object Text.UTF8Encoding $false)
$stdout.AutoFlush = $true
$last = ''
$track = ''
$cover = ''
$coverUntil = [DateTime]::MinValue

# Windows keeps LastUsedTimeStop at 0 while an app holds the device. Nothing is opened or recorded here.
# The static GetValue call is inlined on purpose: there can be hundreds of records, and this is 4x faster.
function Get-DeviceUser($device) {
  $path = "HKEY_CURRENT_USER\$ConsentStore\$device"
  foreach ($name in Get-KeyNames "$ConsentStore\$device") {
    if ([Microsoft.Win32.Registry]::GetValue("$path\$name", 'LastUsedTimeStop', 1) -ne 0) { continue }
    return ($name -split '_')[0].Split('.')[-1] # Microsoft.WindowsCamera_8wekyb3d8bbwe
  }
  foreach ($name in Get-KeyNames "$ConsentStore\$device\NonPackaged") {
    if ([Microsoft.Win32.Registry]::GetValue("$path\NonPackaged\$name", 'LastUsedTimeStop', 1) -ne 0) { continue }
    $exe = $name.Replace('#', '\')
    $process = [IO.Path]::GetFileNameWithoutExtension($exe)
    # A crashed app leaves its record at 0 forever.
    if ([Diagnostics.Process]::GetProcessesByName($process).Length -eq 0) { continue }
    $description = ''
    if ([IO.File]::Exists($exe)) { $description = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe).FileDescription }
    if ($description) { return $description.Trim() }
    return $process
  }
  return ''
}

function Get-KeyNames($path) {
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($path)
  if (-not $key) { return }
  try { $key.GetSubKeyNames() } finally { $key.Close() }
}

function Wait-Operation($operation, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(2000)) { throw 'Windows media request timed out' }
  $task.Result
}

function Read-Cover($reference) {
  if (-not $reference) { return '' }
  $source = Wait-Operation ($reference.OpenReadAsync()) $streamType
  $stream = $asStream.Invoke($null, @($source)) # PowerShell cannot bind this COM object by itself
  try {
    $memory = New-Object IO.MemoryStream
    $stream.CopyTo($memory)
    if ($memory.Length -eq 0 -or $memory.Length -gt 5MB) { return '' }
    'data:image/jpeg;base64,' + [Convert]::ToBase64String($memory.ToArray()) # the browser detects the real format
  } finally { $stream.Dispose() }
}

$manager = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTask = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  } | Select-Object -First 1
  $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
  $streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $asStream = [IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1
  } | Select-Object -First 1
  $manager = Wait-Operation ($managerType::RequestAsync()) $managerType
} catch { } # no media controls on this system, the device indicator still works

$read = $stdin.ReadLineAsync()
while ($true) {
  $state = [ordered]@{
    title = ''; artist = ''; playing = $false; canToggle = $false; canNext = $false; canPrevious = $false
    microphone = ''; camera = ''
  }
  try {
    $state.microphone = [string](Get-DeviceUser 'microphone')
    $state.camera = [string](Get-DeviceUser 'webcam')
  } catch { }
  $props = $null
  try {
    $session = if ($manager) { $manager.GetCurrentSession() }
    if ($session) {
      $props = Wait-Operation ($session.TryGetMediaPropertiesAsync()) $propsType
      $info = $session.GetPlaybackInfo()
      $state.title = [string]$props.Title
      $state.artist = [string]$props.Artist
      $state.playing = "$($info.PlaybackStatus)" -eq 'Playing'
      $state.canToggle = $info.Controls.IsPlayPauseToggleEnabled -or $info.Controls.IsPlayEnabled -or $info.Controls.IsPauseEnabled
      $state.canNext = $info.Controls.IsNextEnabled
      $state.canPrevious = $info.Controls.IsPreviousEnabled
    }
  } catch { } # the player closed between two calls

  $json = ConvertTo-Json $state -Compress
  if ($json -ne $last) { $last = $json; $stdout.WriteLine($json) }

  # Players often publish the cover a few seconds after the title, so keep checking for a while.
  $current = "$($state.title)|$($state.artist)"
  if ($current -ne $track) { $track = $current; $coverUntil = [DateTime]::UtcNow.AddSeconds(10) }
  if ([DateTime]::UtcNow -lt $coverUntil) {
    try { $next = if ($props) { Read-Cover $props.Thumbnail } else { '' } } catch { $next = '' }
    if ($next -ne $cover) { $cover = $next; $stdout.WriteLine("{`"cover`":`"$cover`"}") }
  }

  if (-not $read.Wait(1000)) { continue }
  $command = $read.Result
  if ($null -eq $command) { exit 0 }
  $read = $stdin.ReadLineAsync()
  try {
    $session = if ($manager) { $manager.GetCurrentSession() }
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
