[![SyncPilot · Godox G3 无线同步字配置工具](docs/images/syncpilot.svg)](https://flashpilot-labs.github.io/Godox_SyncPilot/)

<p align="center">
  <img src="docs/images/badges.svg" alt="SyncPilot 0.1 · 79 份固件 · 中文与英文 · GPL-3.0-only">
</p>

<p align="center">
  <a href="https://flashpilot-labs.github.io/Godox_SyncPilot/"><b>🌐 打开 SyncPilot</b></a> ·
  <a href="https://github.com/FlashPilot-Labs/Godox_SyncPilot/archive/refs/heads/main.zip">下载离线包</a> ·
  <a href="docs/使用指南.md">使用指南</a> ·
  <a href="vendor/">原厂固件</a> ·
  <a href="https://github.com/FlashPilot-Labs/Godox_SyncPilot/issues">问题反馈</a>
</p>

## ⚡ 关于 SyncPilot

在同一个影棚里，两套灯都用 CH 5、ID 01，别人的引闪器也可能触发你的灯。**SyncPilot** 让你保留习惯使用的频道和 ID，为自己的引闪器和接收灯配置一套新的无线同步字，降低同频道串闪的风险。

填入最常用的几个 ID，就能看到它们和原厂设备、本套其他 ID 有多接近。选好方案后，一次导入整套设备的原厂固件，SyncPilot 会为每个型号分别生成文件。以后加灯，导入保存的方案就能沿用同一套设置。

**不导入固件也能试算。** 在线版和离线版都在浏览器本地处理文件。网页不会上传 BIN 或方案，也不会连接或刷写设备。

> [!WARNING]
> **SyncPilot 0.1 仅通过离线验证。** 尚未实测 G3 写入、设备启动和无线互通。修改同步字无法保证消除串闪。刷写前请保留原厂 BIN，确认每台设备都能进入官方恢复模式。

## 📦 支持设备

| 系列 | 已收录的型号 | BIN |
| --- | --- | ---: |
| X&nbsp;/&nbsp;iT | X3、X3Pro、X2T、XPro、XProII、X1R、XR、XRS、iT30Pro | 39 |
| V&nbsp;/&nbsp;TT | V1、V1Pro、V1mid、V100、V480、V860III、TT350 | 28 |
| AD&nbsp;/&nbsp;P | AD100Pro、AD200Pro、AD200ProII、AD300Pro、AD300ProII、AD400Pro、AD400ProII、AD600ProII、AD600BMII、AD1200Pro、P2400 | 12 |

**[原厂固件库](vendor/) 收录 79 份 BIN。** 点击[型号与版本对照表](vendor/README.md)中的文件链接，核对版本后选择 **Download raw file**。同一型号的相机系统、硬件修订或版本不同，文件也可能不同。可在网页顶部「支持固件」中同时搜索型号和版本，例如 `AD300ProII V1.05`。当前不接受 FlashPilot 等第三方改版。

## 🛠️ 开始使用

1. **打开工具**　点击 [在线使用](https://flashpilot-labs.github.io/Godox_SyncPilot/)。如果网页打不开，可[下载离线包](https://github.com/FlashPilot-Labs/Godox_SyncPilot/archive/refs/heads/main.zip)，解压后双击其中的 `SyncPilot.html`。只想下载单个网页时，在 [SyncPilot.html](SyncPilot.html) 文件页点击 **Download raw file**。
2. **选择常用 ID**　保留「智能推荐」，按使用频率添加 ID。最重要的放第一行。只想体验时，填入 `01` 和 `25` 即可。
3. **比较并保存**　先看「常用 ID 最小位差」，尽量让它达到 **2 位**。点击「对比方案」可以同时查看当前方案和两个备选。选用后常数固定，点击「保存当前方案」导出 JSON，供以后加灯使用。
4. **导出固件**　将引闪器和接收灯各自的原厂 BIN 一起拖入网页，点击「检查并导出固件」。单份下载为 BIN，多份打包为 ZIP。解压后按机型逐一核对。

<details>
<summary><b>为什么要同时处理引闪器和接收灯？</b></summary>

同步字由常数和无线 ID 共同决定。若只改一端，即使两台设备显示相同的频道和 ID，也可能无法通信。请让整套设备使用同一个常数，并在机身上设好相同的频道和 ID。网页填写的 ID 只用于推荐和比较。

</details>

<details>
<summary><b>「8 / 16 位变化」和「相差 4 位」该看哪个？</b></summary>

选方案时看**常用 ID 最小位差**。「冲突检查」会找出最接近的原厂 ID 和本套其他 ID，即使编号不同也会比较。「同一 ID 的同步字变化」只比较同一个 ID 修改前后的变化。多个 ID 并列时，每个 ID 的位差单独计算。

[查看带数字的示例和位差判断表](docs/使用指南.md#comparison)

</details>

<details>
<summary><b>新买的灯怎样加入现有方案？</b></summary>

在「方案管理 → 导入方案」中选择原来的 JSON，核对常数后，只导入新灯对应的原厂 BIN。没有 JSON 时，可从旧文件名的 `_sync数字` 找回常数，切到「手动输入」复用。重新推荐可能产生不同的常数。

</details>

<details>
<summary><b>如何恢复原厂？</b></summary>

优先使用事先保留的原厂 BIN。也可以导入 SyncPilot 生成的 BIN，选「还原原厂」并导出，工具会核对原厂 SHA-256。恢复机身仍需用官方升级入口和 G3。

[首次实机验证与恢复](docs/使用指南.md#recovery)

</details>

## 💬 问题反馈

请先查看[常见问题](docs/使用指南.md#faq)。如果仍未解决，可在 [Issues](https://github.com/FlashPilot-Labs/Godox_SyncPilot/issues/new) 提供设备型号、硬件修订、原厂版本、浏览器、操作步骤、预期结果和实际提示。

**公开反馈前请遮挡同步常数、常用 ID、文件名中的 `_sync数字` 和个人路径。** 请勿上传个人方案或固件。复现界面问题时可使用指南里的示例数值。

## 🔧 开发者指南

使用 Python 3.11 或更新版本，在仓库根目录执行以下命令。构建网页和验证常数范围均无需原厂 BIN。

```sh
python tools/build.py
python tests/range.py
```

- [网页源码](src/) · [设备指纹](profiles/devices.json) · [逐文件验证记录](docs/evidence.json)
- [推荐算法与接收模型](docs/验证说明.md) · [完整测试与网页部署](docs/验证说明.md#build)

---

**Ha.** · [FlashPilot Labs](https://github.com/FlashPilot-Labs) · [GNU GPL 第 3 版，仅限此版本（GPL-3.0-only）](LICENSE)

SyncPilot 是独立开发的第三方工具。许可覆盖本项目的原创代码和文档。[vendor/](vendor/) 中的 Godox 原厂 BIN 由原权利人保留权利，不适用本项目的 GPL 许可。商标归各自权利人所有。
