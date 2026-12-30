# 支持的原厂固件

[返回主页](../README.md) · [使用指南](../docs/使用指南.md) · [完整文件指纹](../profiles/devices.json)

SyncPilot 0.1 按文件内容识别下列 **79 份 BIN**。表格中的版本与指纹来自离线样本，尚未进行实机刷写测试。

1. 先找机身型号，再核对相机系统后缀和硬件修订。例如 X3-S 对应 X3 的 S 项，X3Pro-S 单独列在 X3Pro 中。
2. 按对应版本从 Godox 官方渠道取得原厂固件。若下载的是 ZIP，请先解压，导入其中的 BIN。文件改名不会改变识别结果。
3. 即使版本号相同，也要核对修订标识。X2T 的 Z01、Z02 和无 Z01 分别列出，AD200Pro 的 Version A 与无 Version A 也分开识别。

## 引闪器 · 34 份

| 型号 | 相机系统或硬件修订 | 原厂版本 |
| --- | --- | --- |
| X3 | C | V1.38 |
| X3 | F | V1.21 |
| X3 | L | V1.12 |
| X3 | N | V1.27 |
| X3 | O | V1.09 |
| X3 | S | V1.25 |
| X3Pro | C | V1.22 |
| X3Pro | F、O | V1.08 |
| X3Pro | N | V1.14 |
| X3Pro | S | V1.11 |
| X2T | C Z01、S Z01 | V1.4 |
| X2T | C Z02 | V1.01 |
| X2T | C 无 Z01、S 无 Z01 | V1.4 |
| X2T | F | V1.40 |
| X2T | N Z01 | V1.33 |
| X2T | N 无 Z01 | V1.43 |
| X2T | O、P | V1.3 |
| XPro | P | V1.2 |
| XProII | C | V1.52 |
| XProII | F、O | V1.48 |
| XProII | L | V1.51 |
| XProII | N | V1.56 |
| XProII | S | V1.39 |
| iT30Pro | C、F、N | V1.02 |
| iT30Pro | L、O | V1.01 |
| iT30Pro | S | V1.07 |

## X1R、XR 与 XRS · 5 份

| 型号 | 相机系统或硬件修订 | 原厂版本 |
| --- | --- | --- |
| X1R | C | V26 |
| X1R | N | V22 |
| X1R | S | V05 |
| XR | 通用 | V1.04 |
| XRS | 通用 | V1.04 |

## V 与 TT 系列 · 28 份

| 型号 | 相机系统或硬件修订 | 原厂版本 |
| --- | --- | --- |
| V1 | C | V2.0 |
| V1 | F、O | V1.3 |
| V1 | N | V1.6 |
| V1 | P | V1.2 |
| V1 | S | V1.8 |
| V1Pro | C、N、S | V1.2 |
| V1Pro | F、O | V1.1 |
| V1mid | N | V1.01 |
| V100 | C | V1.11 |
| V100 | F | V1.03 |
| V100 | N | V1.05 |
| V100 | O | V1.04 |
| V100 | S | V1.06 |
| V480 | C、F、O、S | V1.03 |
| V480 | N | V1.04 |
| V860III | C | V1.3 |
| V860III | F、N、O、S | V1.1 |
| TT350 | P | V1.2 |

## AD 与 P 系列 · 12 份

| 型号 | 相机系统或硬件修订 | 原厂版本 |
| --- | --- | --- |
| AD100Pro | 通用 | V1.2 |
| AD200Pro | Version A | V1.6 |
| AD200Pro | 无 Version A | V1.6 |
| AD200ProII | 通用 | V1.05 |
| AD300Pro | 通用 | V1.3 |
| AD300ProII | 通用 | V1.05 |
| AD400Pro | 通用 | V1.5 |
| AD400ProII | 通用 | V1.21 |
| AD600ProII | 通用 | V1.13 |
| AD600BMII | 通用 | V1.06 |
| AD1200Pro | 通用 | V1.2 |
| P2400 | 通用 | V2.7 |

> **开发与复核**　完整测试需要本地原厂样本。将原始文件按 [devices.json](../profiles/devices.json) 的 `name` 字段加 `.bin` 命名，放入本目录。具体步骤见[验证说明](../docs/验证说明.md#build)。

Godox 原厂固件归原权利人所有。SyncPilot 的 GPL-3.0-only 许可不授予原厂文件的再分发权。
