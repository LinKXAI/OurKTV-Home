# 使用范围与依赖

OURKTV 源码、标志和界面资源沿用项目原有使用范围，未指定开源许可证。使用者应自行准备有权使用的曲库。合成测试包仅提供测试画面、示例图标和提示音。

- 电脑端使用 CPython 3.12.10 嵌入式运行时，见安装目录 runtime/LICENSE.txt。
- opencc-python-reimplemented 0.1.7 和 pypinyin 0.55.0 的许可文件随 vendor 中对应的 dist-info 目录一并保留。
- 构建测试片时调用外部 FFmpeg，家庭版测试包不包含 FFmpeg 可执行文件。
