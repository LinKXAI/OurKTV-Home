param([Parameter(Mandatory=$true)][string]$Jdk,[Parameter(Mandatory=$true)][string]$BuildTools,[Parameter(Mandatory=$true)][string]$AndroidJar,[string]$KeyStore)
$ErrorActionPreference='Stop'
$j=Join-Path (Resolve-Path $Jdk) 'bin'
$b=(Resolve-Path $BuildTools).Path
$a=(Resolve-Path $AndroidJar).Path
if($KeyStore){$KeyStore=(Resolve-Path $KeyStore).Path}
Push-Location $PSScriptRoot
try {
function Check-Result {if($LASTEXITCODE -ne 0){throw 'Build error'}}
New-Item -ItemType Directory -Force obj,obj/classes,out|Out-Null
& "$j\javac.exe" -encoding UTF-8 --release 8 -classpath $a -d obj/classes src/Tv.java src/Usb.java src/Lan.java src/Home.java src/Wire.java src/Panel.java src/SimpleMenu.java src/NowPlaying.java src/TrackPair.java
Check-Result
& "$j\jar.exe" cf obj/app.jar -C obj/classes .
Check-Result
& "$j\java.exe" -cp "$b/lib/d8.jar" com.android.tools.r8.D8 --lib $a --min-api 23 --output obj obj/app.jar
Check-Result
& "$b\aapt.exe" package -f -M AndroidManifest.xml -S res -A assets -I $a -F obj/base.apk
Check-Result
& "$j\jar.exe" uf obj/base.apk -C obj classes.dex
Check-Result
& "$b\zipalign.exe" -f 4 obj/base.apk obj/aligned.apk
Check-Result
if(!$KeyStore){Write-Output 'Unsigned APK: tv/obj/aligned.apk';return}
$file="out/OURKTV-TV-Home-0.7.1.apk"
& "$j\java.exe" -jar "$b/lib/apksigner.jar" sign --ks $KeyStore --out $file obj/aligned.apk
Check-Result
& "$j\java.exe" -jar "$b/lib/apksigner.jar" verify --verbose --print-certs $file
Check-Result
& "$b\aapt.exe" dump badging $file | Select-String 'package:|Version:|launchable|permission|leanback'
Check-Result
& "$b\aapt.exe" list $file
Check-Result
Get-FileHash $file





} finally { Pop-Location }
