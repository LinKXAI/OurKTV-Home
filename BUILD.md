# 从源码构建

在 Windows x64 上用 PowerShell 从仓库根目录执行。下列路径可按本机环境调整。

## 电脑端和手机页面

准备 .NET Framework 4.8、CPython 3.12.10 Windows embeddable package (64-bit) 和独立的 Python 3.12。将嵌入式运行时解压到空目录 `D:\deps\runtime`，保留原始许可和 ._pth 文件。用独立 Python 将依赖装到空目录。

```powershell
py -3.12 -m pip install --no-compile --only-binary=:all: --target D:\deps\vendor opencc-python-reimplemented==0.1.7 pypinyin==0.55.0
$pc = .\home\build.ps1 -Runtime D:\deps\runtime -Vendor D:\deps\vendor
& "$pc\runtime\python.exe" -B -X utf8 .\home\test_binding.py $pc
```

输出位于 `home/build` 下的独立目录。手机页面和管理页面由电脑服务提供，无需其他进程。

## 电视端

准备 JDK 17，Android SDK Platform 35 和含 aapt、D8、zipalign、apksigner 的 Build Tools 35。签名工具会提示输入密码。省略 KeyStore 可生成未签名的 `tv/obj/aligned.apk`。覆盖安装需要相同的签名。

```powershell
$env:JAVA_HOME = 'D:\deps\jdk17'
.\tv\build.ps1 -Jdk $env:JAVA_HOME -BuildTools D:\Android\build-tools\35.0.0 -AndroidJar D:\Android\platforms\android-35\android.jar -KeyStore D:\keys\my-release.p12
py -3.12 .\tv\qa\test_tracks.py
```

## 生成并验证家庭版测试包

使用全新的构建目录、签名 APK 和支持 drawtext、libx264、AAC 的 FFmpeg。测试片文字使用 Windows 微软雅黑字体。打包前请确认依赖目录干净，且各组件的许可文件齐全。

```powershell
py -3.12 .\home\package_test.py $pc .\tv\out\OURKTV-TV-Home-0.7.1.apk D:\deps\ffmpeg.exe
```

脚本生成三段合成测试片，在临时目录回环验证手机页面、配对、点歌、媒体读取和音轨切换。成功后生成 `OURKTV-Home-0.11.1.zip`。
