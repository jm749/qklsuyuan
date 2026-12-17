# FISCO BCOS 三机构三节点联盟链

本目录提供课程答辩用的真实联盟链底座：三个业务方各运行一个节点，三个节点加入同一群组、共同维护一份账本，并使用 PoA 轮值出块与多节点共识。

| 机构 | 角色 | 业务职责 | 节点目录 |
| --- | --- | --- | --- |
| 洋浦海关 `customs` | 监管方 | 到港申报审核、查验、放行 | `nodes/127.0.0.1/node0` |
| 自贸港港口集团 `port` | 运营方 | 到港作业、保税仓储、上架销售 | `nodes/127.0.0.1/node1` |
| 跨境品牌方 `brand` | 发起方 | 商品备案、海外启运 | `nodes/127.0.0.1/node2` |

## 1. 环境要求

- Linux / macOS，或 Windows + WSL2
- `bash`、`curl`、`openssl`
- 至少 4 GB 可用内存；三个节点默认使用 30300/30301/30302（p2p）、20200/20201/20202（channel）、8545/8546/8547（jsonrpc）

> 公网演示环境（Trae 部署）无法运行 FISCO BCOS 二进制，因此线上系统内置了同构的三节点联盟链引擎（PoA 轮值 + 2/3 背书 + SHA-256 + ECDSA），接口行为与本合约一致。本目录的合约与脚本用于本地/答辩机上的真实 FISCO BCOS 部署展示。

## 2. 一键搭建并启动

```bash
bash contracts/fisco/build_chain_3nodes.sh
```

脚本会：

1. 下载 FISCO BCOS 2.8.0 的 `build_chain.sh`；
2. 按 `ipconf` 生成 3 个机构、3 个节点、同一群组 `group.1`；
3. 生成机构证书、节点证书与创世配置；
4. 启动全部节点并输出 PID / 端口。

常用命令：

```bash
# 查看节点进程
ps -ef | grep fisco-bcos

# 查看 node0 日志
tail -f contracts/fisco/chain/nodes/127.0.0.1/node0/log/log.log

# 停止 / 重启
bash contracts/fisco/chain/nodes/127.0.0.1/stop_all.sh
bash contracts/fisco/chain/nodes/127.0.0.1/start_all.sh
```

## 3. 部署合约

下载与链版本匹配的 console：

```bash
curl -#LO https://github.com/FISCO-BCOS/console/releases/download/v2.8.0/console.tar.gz
tar -xzf console.tar.gz
cd console
cp conf/config-example.toml conf/config.toml
cp ../contracts/fisco/chain/nodes/127.0.0.1/sdk/* conf/
mkdir -p contracts/solidity
cp ../contracts/ProductTrace.sol contracts/solidity/
bash start.sh
```

进入 console 后部署：

```text
[group:1]> deploy ProductTrace
contract address: 0x...（记下该地址）
```

把三个机构各自的链账户地址登记到合约（仅部署者/owner 可执行）：

```text
[group:1]> call ProductTrace 0x合约地址 configureOrg 0x品牌方账户地址 brand
[group:1]> call ProductTrace 0x合约地址 configureOrg 0x港口账户地址 port
[group:1]> call ProductTrace 0x合约地址 configureOrg 0x海关账户地址 customs
```

> 三个账户分别对应三个机构节点。实际部署时，用各机构自己的私钥签名发送交易，链上 `msg.sender` 即写入方身份，合约据此校验环节责任机构，任何一方都无法代替其他机构上链。

## 4. 业务调用示例

商品备案（品牌方）。扩展字段以 JSON 字符串 `meta` 上链，核心字段单独建索引：

```text
[group:1]> call ProductTrace 0x合约地址 registerProduct FTZ-2026-0001 "智利进口车厘子（桑缇娜）" "Andes Harvest" '{"originCountry":"智利","batchNo":"CL-2026-1101","hsCode":"0809290000","spec":"5kg/箱","quantity":1200,"unit":"箱","importer":"海南鲜达供应链","exporter":"Andes Harvest SpA","destPort":"洋浦港","declaredValue":96000,"currency":"CNY","productionDate":"2026-11-01","expiryDate":"2026-12-15"}'
```

海外启运（品牌方）：

```text
[group:1]> call ProductTrace 0x合约地址 addEvent FTZ-2026-0001 SHIP "林嘉怡" "瓦尔帕莱索港" "冷藏集装箱装船，-1℃全程冷链"
```

到港申报（港口）：

```text
[group:1]> call ProductTrace 0x合约地址 addEvent FTZ-2026-0001 ARRIVE "陈海涛" "洋浦港口岸" "提交到港申报单，等待海关审核"
```

海关查验 / 放行（海关）：

```text
[group:1]> call ProductTrace 0x合约地址 addEvent FTZ-2026-0001 INSPECT "王振国" "海关查验区" "核对原产地证、植检证与中文标签，抽检合格"
[group:1]> call ProductTrace 0x合约地址 addEvent FTZ-2026-0001 RELEASE "王振国" "洋浦港口岸" "签发电子放行指令"
```

保税仓储 / 上架销售（港口）：

```text
[group:1]> call ProductTrace 0x合约地址 addEvent FTZ-2026-0001 WAREHOUSE "陈海涛" "保税仓 A-03" "入仓 1200 箱，库温 -1℃"
[group:1]> call ProductTrace 0x合约地址 addEvent FTZ-2026-0001 SHELF "陈海涛" "跨境商品体验店" "上架销售，生成消费者溯源码"
```

为某个环节补充单据摘要（仅该环节责任机构可写）：

```text
[group:1]> call ProductTrace 0x合约地址 addDocument FTZ-2026-0001 1 "海运提单" 9f2c...（64 位 SHA-256）
```

单据存证与验真：

```text
[group:1]> call ProductTrace 0x合约地址 notarize 9f2c...（64 位 SHA-256） BILL_OF_LADING "bill-of-lading.pdf" "海运提单存证"
[group:1]> call ProductTrace 0x合约地址 verifyHash 9f2c...（64 位 SHA-256）
```

查询：

```text
[group:1]> call ProductTrace 0x合约地址 getProduct FTZ-2026-0001
[group:1]> call ProductTrace 0x合约地址 getEventCount FTZ-2026-0001
[group:1]> call ProductTrace 0x合约地址 getEventCore FTZ-2026-0001 3
[group:1]> call ProductTrace 0x合约地址 getEventDetail FTZ-2026-0001 3
[group:1]> call ProductTrace 0x合约地址 getDocument FTZ-2026-0001 1 0
[group:1]> call ProductTrace 0x合约地址 getNotarizationCount
```

## 5. 与线上系统的对应关系

| 合约方法 | 线上 REST 接口 | 说明 |
| --- | --- | --- |
| `registerProduct` | `POST /api/products` | 品牌方商品备案 |
| `addEvent` | `POST /api/products/:id/events` | 7 环节顺序流转 |
| `notarize` | `POST /api/notarizations` | 单据哈希存证 |
| `verifyHash` | `POST /api/verify` | 哈希反查验真 |
| `getProduct` | `GET /api/products/:id` | 商品档案与链路 |
| `getEventCore` / `getEventDetail` | 商品详情 `timeline` | 环节明细与签名 |
| `getBlockNumber` | `GET /api/blocks` | 账本浏览 |

线上引擎的区块结构包含：区块哈希、父哈希、Merkle 交易根、出块节点、共识轮次、3 个节点背书签名；任一节点被篡改或离线时，可通过 `GET /api/chain/validate` 与节点面板观察一致性变化。

## 6. 常见问题

- **端口被占用**：修改脚本里的 `PORT_BASE`，或先停止已有节点。
- **节点启动失败**：查看 `node*/log/log.log`，常见原因是端口占用、证书目录权限、内存不足。
- **console 连接失败**：确认 `conf/config.toml` 的 channel 端口为 20200，且 SDK 证书已从 `nodes/127.0.0.1/sdk/` 拷贝到 `console/conf/`。
- **交易被拒绝 `caller is not the responsible org`**：当前发交易的账户未通过 `configureOrg` 绑定到对应机构，或该环节不属于该机构。
- **`step out of order`**：必须按 REGISTER → SHIP → ARRIVE → INSPECT → RELEASE → WAREHOUSE → SHELF 顺序写入。
