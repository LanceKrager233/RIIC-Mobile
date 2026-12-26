param(
    [string] $WebRoot = ""
)
$ErrorActionPreference = "Stop"
$argsList = @((Join-Path $PSScriptRoot "sync-icons.cjs"))
if ($WebRoot) {
    $argsList += @("--web-root", $WebRoot)
}
& node @argsList
if ($LASTEXITCODE -ne 0) { throw "sync-icons.cjs exited with $LASTEXITCODE" }
