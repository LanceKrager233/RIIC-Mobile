param(
    [string] $Sdk = "$env:LOCALAPPDATA\Android\Sdk",
    [string] $BuildTools = "36.1.0",
    [string] $OutDir = "$PSScriptRoot\dist",
    [int] $RequiredNativeCode = 0,
    [string] $UsageOrigin = "",
    [switch] $SitePackage,
    [switch] $SyncIcons,
    [string] $WebRoot = ""
)
$ErrorActionPreference = "Stop"
if ($UsageOrigin) {
    if ($UsageOrigin.Length -gt 260 -or $UsageOrigin -cnotmatch '^https://(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}\z') {
        throw "UsageOrigin must be an HTTPS origin with a DNS name only. Omit it to disable reporting."
    }
    $UsageOrigin = $UsageOrigin.ToLowerInvariant()
}
$tools = Join-Path $Sdk "build-tools\$BuildTools"
$android = Join-Path $Sdk "platforms\android-36\android.jar"
$signer = Join-Path $tools "lib\apksigner.jar"
$work = Join-Path $PSScriptRoot ("build\" + [Guid]::NewGuid().ToString("N"))
$store = Join-Path $env:LOCALAPPDATA "RIIC-Mobile\signing"
$key = Join-Path $store "mobile.p12"
$protected = Join-Path $store "password.dpapi"
$aliasName = "riic-mobile"

function Invoke-BuildTool([string]$File, [string[]]$Arguments) {
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$File exited with $LASTEXITCODE" }
}

function Get-LocalSigningPassword {
    if (Test-Path -LiteralPath $protected) {
        if (!(Test-Path -LiteralPath $key)) { throw "Signing key missing. Restore the local key first." }
        $secret = ConvertTo-SecureString (Get-Content -LiteralPath $protected -Raw).Trim()
        return [System.Management.Automation.PSCredential]::new("mobile", $secret).GetNetworkCredential().Password
    }
    if (Test-Path -LiteralPath $key) { throw "Signing password missing. Restore the local signing files first." }
    $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $bytes = New-Object byte[] 32
    try { $random.GetBytes($bytes) } finally { $random.Dispose() }
    $password = [Convert]::ToBase64String($bytes)
    $sealedValue = ConvertFrom-SecureString (ConvertTo-SecureString $password -AsPlainText -Force)
    $env:RIIC_LITE_KS_PASS = $password
    Invoke-BuildTool "keytool" @("-genkeypair", "-alias", $aliasName, "-keyalg", "RSA", "-keysize", "3072",
        "-validity", "10950", "-storetype", "PKCS12", "-keystore", $key,
        "-storepass:env", "RIIC_LITE_KS_PASS", "-keypass:env", "RIIC_LITE_KS_PASS",
        "-dname", "CN=RIIC Mobile Local, O=Local Build, C=CN", "-noprompt") | Out-Host
    [System.IO.File]::WriteAllText($protected, $sealedValue, [System.Text.Encoding]::ASCII)
    return $password
}

$manifest = [xml](Get-Content -LiteralPath (Join-Path $PSScriptRoot 'AndroidManifest.xml') -Raw)
$versionCode = [int]$manifest.manifest.versionCode
$versionName = $manifest.manifest.versionName
if ($versionCode -lt 1) { throw "Invalid Android versionCode." }
# Default to requiring this APK. Only UI-only releases may target an older shell.
if ($RequiredNativeCode -eq 0) {
    $RequiredNativeCode = $versionCode
} elseif ($RequiredNativeCode -lt 9 -or $RequiredNativeCode -gt $versionCode) {
    throw "RequiredNativeCode must be 0 or an Android versionCode from 9 through $versionCode."
}
if ($RequiredNativeCode -lt 29) { throw "The built-in Endfield client requires native code 29 or newer." }
if ($SyncIcons -or $WebRoot) {
    $syncArgs = @("$PSScriptRoot\tools\sync-icons.cjs")
    if ($WebRoot) { $syncArgs += @("--web-root", $WebRoot) }
    Invoke-BuildTool "node" $syncArgs
} elseif (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot "assets\icons\manifest.tsv"))) {
    Write-Warning "assets\icons\manifest.tsv not found; building APK without bundled offline icons."
}
New-Item -ItemType Directory -Force -Path @("$work\gen","$work\classes","$work\tool-classes","$work\dex",$OutDir,$store) | Out-Null
$OutDir = (Resolve-Path -LiteralPath $OutDir).Path
$apk = Join-Path $OutDir ("RIIC-Mobile-v" + $versionName + ".apk")
$ui = Join-Path $OutDir "RIIC-Mobile.ui"
Push-Location -LiteralPath $PSScriptRoot
try {
    Invoke-BuildTool "node" @("tools/release-notes.cjs", $versionName, "$work\RELEASE.md")
    # Stage once so the APK and separately signed UI ship identical bytes.
    $stagedAssets = Join-Path $work "assets"
    New-Item -ItemType Directory -Path $stagedAssets | Out-Null
    Get-ChildItem -LiteralPath "assets" -Force | Where-Object { $_.Name -ne "guide" } |
        Copy-Item -Destination $stagedAssets -Recurse
    # Keep the original PNGs in source control. Only lossless, pixel-checked WebPs go into the APK.
    $guideArgs = @("tools/stage-guide.mjs", "assets\guide", "$stagedAssets\guide")
    if ($WebRoot) { $guideArgs += $WebRoot }
    Invoke-BuildTool "node" $guideArgs
    $stageArgs = @("tools/stage-mobile-css.mjs", "assets\mobile.css", "$stagedAssets\mobile.css")
    if ($WebRoot) { $stageArgs += $WebRoot }
    Invoke-BuildTool "node" $stageArgs
    $clientArgs = @("tools/build-endfield.mjs", "$work\embedded\assets\endfield")
    if ($WebRoot) { $clientArgs += $WebRoot }
    Invoke-BuildTool "node" $clientArgs
    # Keep one source for Simplified Chinese. Android otherwise prefers a
    # secondary English locale to unqualified strings during a cold start.
    Copy-Item -LiteralPath "res" -Destination "$work\res" -Recurse
    New-Item -ItemType Directory -Path "$work\res\values-zh-rCN" | Out-Null
    Get-ChildItem -LiteralPath "res\values" -File -Filter "*.xml" | Where-Object { $_.Name -ne "theme.xml" } |
        Copy-Item -Destination "$work\res\values-zh-rCN"
    Invoke-BuildTool "$tools\aapt2.exe" @("compile", "--dir", "$work\res", "-o", "$work\resources.zip")
    Invoke-BuildTool "$tools\aapt2.exe" @("link", "-o", "$work\package.apk", "--manifest", "AndroidManifest.xml",
        "-I", $android, "-A", $stagedAssets, "--java", "$work\gen", "$work\resources.zip")
    # The reporting host is fixed by the APK. Web content cannot select or change it.
    [IO.File]::WriteAllText("$work\gen\UsageConfig.java",
        'package autos.riic.lite; final class UsageConfig { static final String ORIGIN = "' + $UsageOrigin + '"; }')
    $sources = @(Get-ChildItem -Path "src","$work\gen" -Recurse -Filter "*.java" | ForEach-Object { $_.FullName })
    Invoke-BuildTool "javac" (@("-encoding", "UTF-8", "--release", "8", "-classpath", $android,
        "-d", "$work\classes") + $sources)
    Invoke-BuildTool "jar" @("cf", "$work\classes.jar", "-C", "$work\classes", ".")
    Invoke-BuildTool "java" @("-cp", "$tools\lib\d8.jar", "com.android.tools.r8.D8", "--release",
        "--min-api", "26", "--lib", $android, "--output", "$work\dex", "$work\classes.jar")
    Invoke-BuildTool "jar" @("uf", "$work\package.apk", "-C", "$work\dex", "classes.dex",
        "-C", "$work\embedded", "assets/endfield")
    # Keep the desktop packer outside the classes directory passed to D8.
    Invoke-BuildTool "javac" @("-encoding", "UTF-8", "--release", "8", "-d", "$work\tool-classes",
        "src\autos\riic\lite\UiBundle.java", "tools\PackUi.java", "tools\NormalizeApkZip.java")
    # Windows aapt2 -A stores nested assets with '\' separators; normalize before zipalign and signing.
    Invoke-BuildTool "java" @("-cp", "$work\tool-classes", "autos.riic.lite.NormalizeApkZip",
        "$work\package.apk", "$work\normalized.apk")
    Invoke-BuildTool "$tools\zipalign.exe" @("-f", "4", "$work\normalized.apk", "$work\aligned.apk")
    try {
        $env:RIIC_LITE_KS_PASS = Get-LocalSigningPassword
        Invoke-BuildTool "java" @("-jar", $signer, "sign", "--ks", $key, "--ks-key-alias", $aliasName,
            "--ks-pass", "env:RIIC_LITE_KS_PASS", "--key-pass", "env:RIIC_LITE_KS_PASS",
            "--v4-signing-enabled", "false", "--out", "$work\signed.apk", "$work\aligned.apk")
        Invoke-BuildTool "java" @("-cp", "$work\tool-classes", "autos.riic.lite.PackUi", $key, $aliasName,
            $versionCode, $RequiredNativeCode, $versionName, $stagedAssets, "$work\RIIC-Mobile.ui", "$work\signed.apk")
    } finally {
        $env:RIIC_LITE_KS_PASS = $null
    }
    Invoke-BuildTool "java" @("-jar", $signer, "verify", "--verbose", "--print-certs", "$work\signed.apk")
    Invoke-BuildTool "$tools\zipalign.exe" @("-c", "4", "$work\signed.apk")
    Invoke-BuildTool "$tools\aapt.exe" @("dump", "permissions", "$work\signed.apk")
    Invoke-BuildTool "node" @("tools/check-endfield-package.cjs", "$work\signed.apk", "--aapt2", "$tools\aapt2.exe",
        "--expected-dir", "$work\embedded\assets\endfield")
    $guideCheck = @("tools/stage-guide.mjs", "--check-apk", "$work\signed.apk")
    if ($WebRoot) { $guideCheck += $WebRoot }
    Invoke-BuildTool "node" $guideCheck
    $uiBytes = (Get-Item -LiteralPath "$work\RIIC-Mobile.ui").Length
    if ($uiBytes -ge 0.95 * 524288) {
        Write-Warning "Mobile UI is near the signed size limit ($uiBytes / 524288 bytes)."
    }
    Copy-Item -LiteralPath "$work\RELEASE.md" -Destination "$OutDir\RELEASE.md" -Force
    Copy-Item -LiteralPath "$work\signed.apk" -Destination $apk -Force
    Copy-Item -LiteralPath "$work\RIIC-Mobile.ui" -Destination $ui -Force
    Get-Item -LiteralPath $apk,$ui | Select-Object FullName, Length
    if ($SitePackage) {
        # Only the two signed files belong to the public site directory.
        $site = New-Item -ItemType Directory -Path "$work\site"
        $public = New-Item -ItemType Directory -Path "$site\mobile"
        Copy-Item -LiteralPath $apk,$ui -Destination $public
        Copy-Item -LiteralPath 'deploy\install.py','deploy\mobile.nginx.conf','deploy\README.md' -Destination $site
        $hashes = foreach ($file in @($apk, $ui)) {
            $name = Split-Path -Leaf $file
            $hash = (Get-FileHash -LiteralPath "$public\$name" -Algorithm SHA256).Hash.ToLowerInvariant()
            "$hash  mobile/$name"
        }
        [IO.File]::WriteAllText("$site\SHA256SUMS.txt", ($hashes -join "`n") + "`n", [Text.Encoding]::ASCII)
        $archive = Join-Path $OutDir "RIIC-Mobile-site-v$versionName.zip"
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::CreateFromDirectory($site.FullName, "$work\site.zip",
            [IO.Compression.CompressionLevel]::Fastest, $false)
        Copy-Item -LiteralPath "$work\site.zip" -Destination $archive -Force
        Get-Item -LiteralPath $archive | Select-Object FullName, Length
    }
} finally {
    Pop-Location
}
