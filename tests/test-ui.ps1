# Requires PowerShell 7 and JDK 21. Test keys live only in a fresh temporary directory.
param([switch]$BundleOnly)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$dir = Join-Path $tempRoot ('riic-ui-test-' + [guid]::NewGuid().ToString('N'))
$testPassword = [guid]::NewGuid().ToString('N')

function Invoke-UiTestProcess([string]$Program, [string[]]$Arguments) {
    $start = [System.Diagnostics.ProcessStartInfo]::new($Program)
    $start.WorkingDirectory = $root
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $start.Environment['RIIC_LITE_KS_PASS'] = $testPassword
    if ($null -ne $start.ArgumentList) {
        foreach ($argument in $Arguments) { $start.ArgumentList.Add($argument) }
    } else {
        $quoted = foreach ($argument in $Arguments) {
            if ($argument -match '[\s"]') { '"' + ($argument -replace '"', '\"') + '"' } else { $argument }
        }
        $start.Arguments = $quoted -join ' '
    }
    $child = [System.Diagnostics.Process]::Start($start)
    try {
        # Windows may not inherit a console in a headless build. Drain both
        # streams concurrently so a failing assertion reaches the QA log.
        $output = $child.StandardOutput.ReadToEndAsync()
        $errors = $child.StandardError.ReadToEndAsync()
        $child.WaitForExit()
        $log = ($output.GetAwaiter().GetResult() + $errors.GetAwaiter().GetResult()).Trim()
        if ($child.ExitCode -ne 0) { throw "$Program failed with exit code $($child.ExitCode)`n$log" }
        if ($Program -eq 'java' -and $log) { Write-Output $log }
    } finally {
        $child.Dispose()
    }
}

New-Item -ItemType Directory -Path $dir | Out-Null
try {
    $tests = @('UiBundle')
    if (-not $BundleOnly) { $tests += 'UpdateSource', 'UiStore', 'UpdateClient', 'PendingApk', 'OfflineIcons', 'ExportNames', 'PendingExport', 'EndfieldRoutes', 'WorkspaceReturn' }
    $sources = @('tools/PackUi.java')
    foreach ($test in $tests) {
        if ($test -eq 'OfflineIcons') {
            $sources += 'src/autos/riic/lite/IconManifest.java', 'tests/OfflineIconsTest.java'
        } else {
            $sources += "src/autos/riic/lite/$test.java", "tests/$($test)Test.java"
        }
    }
    Invoke-UiTestProcess 'javac' (@('-encoding', 'UTF-8', '--release', '8', '-d', $dir) + $sources)
    Invoke-UiTestProcess 'keytool' @('-genkeypair', '-storetype', 'PKCS12', '-keystore', (Join-Path $dir 'fixture.p12'),
        '-alias', 'fixture', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '1', '-dname', 'CN=UI Test',
        '-storepass:env', 'RIIC_LITE_KS_PASS', '-keypass:env', 'RIIC_LITE_KS_PASS', '-noprompt')
    foreach ($test in $tests) {
        Invoke-UiTestProcess 'java' @('-ea', '-cp', $dir, "autos.riic.lite.$($test)Test", $dir)
    }
    Write-Output "Java suites passed: $($tests.Count)"
} finally {
    $resolved = (Resolve-Path -LiteralPath $dir).ProviderPath
    if ($resolved -eq $dir -and (Split-Path -Leaf $resolved) -match '^riic-ui-test-[0-9a-f]{32}$') {
        Remove-Item -Recurse -Force -LiteralPath $resolved
    }
}
