# 自贸港跨境商品溯源与存证系统

基于三节点联盟链的跨境商品全链路溯源与单据存证系统，用于《区块链技术原理及应用》课程考核。

- 线上系统：https://37lge9dtry5wk6it0ak.traesite.cn
- 后端接口：https://37lge9dtry5wk6it0ak.traesite.cn/api/health
- 联盟链：海关、港口、品牌方三个业务方，各 1 个节点，共 3 个节点组成联盟链

## 一、系统架构

```text
┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│  node-customs │      │   node-port   │      │  node-brand  │
│  洋浦海关      │      │ 自贸港港口集团 │      │  跨境品牌方   │
│  PoA 出块/背书 │◄────►│  PoA 出块/背书 │◄────►│  PoA 出块/背书 │
└──────┬───────┘      └──────┬───────┘      └──────┬───────┘
       │                     │                     │
       └────────────── 同一份联盟账本 ──────────────┘
                    区块 / 交易 / 世界状态
                              │
                    Express REST API (:8000)
                              │
                 React 18 + Vite 前端（同进程托管）
```

- 共识：PoA 轮值出块 + 2/3 节点背书（3 节点时 quorum = 2）
- 密码学：SHA-256 区块哈希与 Merkle 根、ECDSA secp256k1 交易签名与背书签名
- 账本：每个节点独立保存区块、交易池与世界状态；离线节点恢复后自动追块
- 防篡改：任一块哈希、Merkle 根、交易签名或背书数量异常都会被全链校验发现

## 二、业务闭环

商品备案 → 海外启运 → 到港申报 → 海关查验 → 海关放行 → 保税仓储 → 上架销售

| 环节 | 责任机构 | 产物 |
| --- | --- | --- |
| 商品备案 | 品牌方 | 商品档案、批次、HS 编码、申报价值 |
| 海外启运 | 品牌方 | 提单号、冷链信息 |
| 到港申报 | 港口 | 到港申报单 |
| 海关查验 | 海关 | 查验记录单 |
| 海关放行 | 海关 | 电子放行通知 |
| 保税仓储 | 港口 | 库位、温控、库存 |
| 上架销售 | 港口 | 消费者溯源码 |

系统同时支持单据存证与哈希验真：文件在浏览器内计算 SHA-256，仅摘要上链，原文留在链下。

## 三、目录结构

```text
qklsuyuan/
├── backend/                 # Node.js 22 + Express API + 三节点联盟链内核
│   ├── src/chain/           # 区块、交易、共识、节点、密钥
│   ├── src/services/        # 溯源与存证业务、演示数据
│   ├── src/app.js           # REST API + 前端静态托管
│   ├── public/              # 前端构建产物（线上静态资源）
│   └── data/                # 本地账本与节点密钥（运行后生成）
├── frontend/                # React 18 + Vite 5
│   ├── src/pages/           # 驾驶舱、商品、流程、存证、浏览器、节点、公开溯源页
│   └── src/styles/          # 深色科技风样式
└── contracts/               # FISCO BCOS 合约与三机构三节点搭建脚本
    ├── ProductTrace.sol
    └── fisco/
        ├── build_chain_3nodes.sh
        └── README.md
```

## 四、本地运行

### 后端

```bash
cd backend
npm install
npm start          # http://127.0.0.1:8000
```

首次启动自动生成演示数据：7 件商品、31 条流转事件、8 份存证。

重置账本：

```bash
npm run reset && npm start
```

### 前端

```bash
cd frontend
npm install
npm run dev        # http://127.0.0.1:5173，/api 代理到 8000
```

生产构建：

```bash
npm run build
# 将 frontend/dist 复制到 backend/public 后，由后端同进程托管
```

## 五、主要接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查、块高、在线节点 |
| GET | `/api/overview` | 驾驶舱聚合数据 |
| GET | `/api/chain/info` | 链参数与创世块 |
| GET | `/api/chain/validate` | 全链哈希、签名、背书校验 |
| GET | `/api/nodes` | 三节点状态与同步进度 |
| POST | `/api/nodes/:nodeId/status` | 模拟节点离线/上线 |
| POST | `/api/consensus` | 暂停/恢复共识 |
| GET | `/api/blocks` | 账本区块列表 |
| GET | `/api/blocks/:number` | 区块详情（哈希、Merkle 根、背书） |
| GET | `/api/products` | 商品列表（搜索/状态/分页） |
| POST | `/api/products` | 商品备案 |
| GET | `/api/products/:id` | 商品全链路详情 |
| POST | `/api/products/:id/events` | 追加流转环节 |
| GET | `/api/trace/:id` | 消费者溯源查询 |
| GET | `/api/notarizations` | 存证记录 |
| POST | `/api/notarizations` | 发起单据存证 |
| POST | `/api/verify` | 哈希验真 |

## 六、FISCO BCOS 真实联盟链

`contracts/ProductTrace.sol` 提供与线上接口同构的 Solidity 合约，`contracts/fisco/build_chain_3nodes.sh` 一键生成三机构三节点联盟链。部署与调用步骤见 [contracts/fisco/README.md](contracts/fisco/README.md)。

> 线上演示环境只支持 Node.js 进程，无法运行 FISCO BCOS 二进制，因此线上使用同构的三节点联盟链引擎；本地答辩可按上述脚本启动真实 FISCO BCOS 链并部署合约。

## 七、答辩演示脚本

1. 打开驾驶舱，介绍三节点拓扑、块高、2/3 背书与链参数。
2. 进入「联盟节点」，将品牌方节点模拟下线，观察在线节点变为 2/3、仍能出块；恢复上线后自动追块。
3. 在「商品溯源」搜索 `FTZ-2026-0001`，展示 7 个环节、每环节的交易哈希、签名地址与区块高度。
4. 在商品详情点击单据「验真」，展示链上哈希一致；修改任一字符后验真失败。
5. 在「单据存证」上传文件，浏览器计算 SHA-256 并上链，再用哈希查询验证。
6. 在「区块浏览器」打开最新区块，展示父哈希、Merkle 根、出块节点、3 个背书签名。
7. 打开消费者公开页 `/trace/FTZ-2026-0001`，展示扫码溯源效果。
8. 执行「校验全链」，说明篡改区块会破坏父哈希与 Merkle 根。
