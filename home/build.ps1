param([Parameter(Mandatory=$true)][string]$Runtime,[Parameter(Mandatory=$true)][string]$Vendor)
$ErrorActionPreference='Stop'
$Runtime=(Resolve-Path -LiteralPath $Runtime).Path
$out=Join-Path $PSScriptRoot ("build\Home-"+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path "$out\runtime" -Force | Out-Null
foreach($name in Get-Content "$PSScriptRoot\runtime.txt"){
    if($name){ Copy-Item -LiteralPath (Join-Path $Runtime $name) -Destination "$out\runtime" }
}
foreach($name in 'server0111.py','library09.py','mounts.py','identity011.py','assets','assets11','admin0111'){
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $out -Recurse
}
New-Item -Type Directory "$out\vendor" -Force | Out-Null
foreach($name in 'opencc','opencc_python_reimplemented-0.1.7.dist-info','pypinyin','pypinyin-0.55.0.dist-info'){
    Copy-Item -LiteralPath (Join-Path $Vendor $name) -Destination "$out\vendor" -Recurse
}
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$PSScriptRoot\Home.ico" "/out:$out\OURKTV-Home-0.11.1.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "$PSScriptRoot\Home.cs" "$PSScriptRoot\Interface.cs"
if($LASTEXITCODE){throw 'Compilation failed'}
Write-Output $out
