#Requires -Version 7.4
# Instrument a separate app on an offline Android emulator. Never sign the runner with a release key.
param(
    [Parameter(Mandatory)][string]$Apk,
    [Parameter(Mandatory)][ValidatePattern('^[0-9a-fA-F]{64}$')][string]$CandidateSha,
    [Parameter(Mandatory)][ValidatePattern('^emulator-\d+$')][string]$Serial,
    [string]$Sdk = "$env:LOCALAPPDATA/Android/Sdk",
    [string]$ReportDir
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$project = Split-Path -Parent $PSScriptRoot
$apk = (Resolve-Path -LiteralPath $Apk).Path
$sha = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash.ToLowerInvariant()
if ($sha -ne $CandidateSha) { throw 'Candidate SHA mismatch' }
$tools = Join-Path $Sdk 'build-tools/36.1.0'
$adb = Join-Path $Sdk 'platform-tools/adb.exe'
$android = Join-Path $Sdk 'platforms/android-36/android.jar'
$signer = Join-Path $tools 'lib/apksigner.jar'
$testApp = 'autos.riic.lite.backcheck'
if ((& $adb -s $Serial shell getprop ro.kernel.qemu) -ne '1' -or
    (& $adb -s $Serial shell settings get global airplane_mode_on) -ne '1' -or
    (& $adb -s $Serial shell settings get global wifi_on) -ne '0') {
    throw 'Use a dedicated offline Android emulator with airplane mode on and Wi-Fi off.'
}
function Test-DraftPackageInstalled {
    $packages = & $adb -s $Serial shell pm list packages $testApp
    return ($packages -contains "package:$testApp")
}
if (Test-DraftPackageInstalled) { throw 'The isolated test package already exists.' }
if (!$ReportDir) { $ReportDir = Join-Path $project ('build/draft-' + [guid]::NewGuid().ToString('N')) }
if (Test-Path -LiteralPath $ReportDir) { throw 'Choose a new report directory.' }
& java -jar $signer verify $apk
$out = (New-Item -ItemType Directory -Path $ReportDir).FullName
$null = New-Item -ItemType Directory -Path "$out/classes","$out/dex"
Copy-Item -LiteralPath "$project/res" -Destination "$out/res" -Recurse
$null = New-Item -ItemType Directory -Path "$out/res/values-zh-rCN"
Get-ChildItem -LiteralPath "$project/res/values" -File -Filter "*.xml" | Where-Object { $_.Name -ne "theme.xml" } | Copy-Item -Destination "$out/res/values-zh-rCN"
$manifest = [xml](Get-Content -LiteralPath "$project/AndroidManifest.xml" -Raw)
$ns = 'http://schemas.android.com/apk/res/android'
$null = $manifest.manifest.application.activity.SetAttribute('name', $ns, 'autos.riic.lite.MainActivity')
$runner = $manifest.CreateElement('instrumentation')
$null = $runner.SetAttribute('name', $ns, "$testApp.DraftInstrumentation")
$null = $runner.SetAttribute('targetPackage', $ns, $testApp)
$null = $manifest.manifest.AppendChild($runner)
$manifest.Save("$out/AndroidManifest.xml")
& "$tools/aapt2.exe" compile --dir "$out/res" -o "$out/resources.zip"
& "$tools/aapt2.exe" link -o "$out/test.apk" --rename-manifest-package $testApp --manifest "$out/AndroidManifest.xml" -I $android "$out/resources.zip"
& javac -encoding UTF-8 --release 8 -Xlint:-options -classpath $android -d "$out/classes" "$PSScriptRoot/android/DraftInstrumentation.java"
& jar cf "$out/instr.jar" -C "$out/classes" .
& java -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib $android --output "$out/dex" "$out/instr.jar"
$script=@"
import sys,zipfile
origin,out,runner=sys.argv[1:]
with zipfile.ZipFile(origin) as initial, zipfile.ZipFile(out,'a') as target:
    if [k for k in initial.namelist() if k.endswith('.dex')] != ['classes.dex']:
        raise ValueError('Expected one application DEX')
    for name in initial.namelist():
        if name=='classes.dex' or name.startswith('assets/'):
            target.writestr(initial.getinfo(name),initial.read(name))
    target.write(runner,"classes2.dex")
"@
$script | python -X utf8 - "$apk" "$out/test.apk" "$out/dex/classes.dex"
& "$tools/zipalign.exe" -f 4 "$out/test.apk" "$out/aligned.apk"

$debugKey = Join-Path $out 'instrumentation.jks'
$testPassword = [guid]::NewGuid().ToString('N')
try {
    & keytool -genkeypair -keystore $debugKey -alias androiddebugkey -storepass $testPassword -keypass $testPassword -keyalg RSA -keysize 2048 -validity 1 -dname 'CN=Local Android Emulator'
    & java -jar $signer sign --ks $debugKey --ks-key-alias androiddebugkey --ks-pass "pass:$testPassword" --v4-signing-enabled false --out "$out/signed-test.apk" "$out/aligned.apk"
} finally {
    if (Test-Path -LiteralPath $debugKey) { Remove-Item -LiteralPath $debugKey }
}
$compare = @"
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as a, zipfile.ZipFile(sys.argv[2]) as b:
    pairs = [k for k in a.namelist() if k.startswith(('assets/','res/')) or k in ('classes.dex','resources.arsc')]
    for k in pairs:
        if a.read(k) != b.read(k): raise ValueError(k)
    print(len(pairs))
"@
$entries = [int]($compare | python -X utf8 - "$apk" "$out/signed-test.apk")
if ($entries -lt 200 -or (Get-FileHash -LiteralPath $apk).Hash -ne $sha) { throw 'Incomplete or changed candidate' }
if (Test-DraftPackageInstalled) { throw 'The test device is busy.' }
$report = [ordered]@{ type='android-draft-instrumentation'; candidate_sha=$sha; status='FAILED'; compared_entries=$entries; cases=@() }
$required = @('launch','offline-switch','empty','offline-update','back-closed-editor','unsaved-update-blocked',
    'draft-prompt','stay-kept-draft','back-cancelled-exit','explicit-leave')
& $adb -s $Serial install -t "$out/signed-test.apk"
try {
    $lines = & $adb -s $Serial shell am instrument -w -r "$testApp/.DraftInstrumentation" |
        Tee-Object -FilePath "$out/status.txt"
    $stages = @($lines | ForEach-Object { if ($_ -match '^INSTRUMENTATION_STATUS: stage=(.+)$') { $Matches[1] } })
    if (($stages -join ',') -ne ($required -join ',') -or
        $lines -notcontains 'INSTRUMENTATION_RESULT: status=PASSED' -or
        $lines -notcontains 'INSTRUMENTATION_CODE: -1') {
        throw 'Missing or invalid device results. See status.txt.'
    }
    $report.cases = @($stages | ForEach-Object { @{id=$_; status='passed'} })
    $report.status = 'PASSED'
} finally {
    & $adb -s $Serial uninstall $testApp
    $report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath "$out/draft.json" -Encoding utf8NoBOM
}
Write-Output "Verified $entries code and resource entries. Device results saved in $out/draft.json."
