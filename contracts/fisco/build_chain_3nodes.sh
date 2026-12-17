#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# 自贸港跨境商品溯源联盟链 —— 三机构三节点一键搭建
#
# 机构与节点：
#   agency_customs  洋浦海关（监管方）    node0
#   agency_port     自贸港港口集团（运营） node1
#   agency_brand    跨境品牌方（发起方）   node2
#
# 依赖：Linux / macOS / WSL，curl、openssl、bash
# 用法：bash build_chain_3nodes.sh
# ---------------------------------------------------------------------------
set -euo pipefail

FISCO_VERSION="${FISCO_VERSION:-2.8.0}"
PORT_BASE="${PORT_BASE:-30300}"          # p2p 端口起点
CHANNEL_PORT="${CHANNEL_PORT:-20200}"    # channel 端口起点
JSONRPC_PORT="${JSONRPC_PORT:-8545}"     # jsonrpc 端口起点
BASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK_DIR="${WORK_DIR:-${BASE_DIR}/chain}"

if ! command -v curl >/dev/null 2>&1; then
  echo "[error] 需要 curl，请先安装" >&2
  exit 1
fi
if ! command -v openssl >/dev/null 2>&1; then
  echo "[error] 需要 openssl，请先安装" >&2
  exit 1
fi

echo "[1/5] 工作目录: ${WORK_DIR}"
mkdir -p "${WORK_DIR}"
cd "${WORK_DIR}"

if [ ! -x build_chain.sh ]; then
  echo "[2/5] 下载 FISCO BCOS v${FISCO_VERSION} build_chain.sh"
  curl -#fLO "https://github.com/FISCO-BCOS/FISCO-BCOS/releases/download/v${FISCO_VERSION}/build_chain.sh"
  chmod +x build_chain.sh
else
  echo "[2/5] 已存在 build_chain.sh，跳过下载"
fi

echo "[3/5] 生成三机构配置 ipconf"
cat > ipconf <<EOF
# ip:节点数 机构名 所属群组
127.0.0.1:1 agency_customs 1
127.0.0.1:1 agency_port 1
127.0.0.1:1 agency_brand 1
EOF

echo "[4/5] 生成证书与节点目录（p2p ${PORT_BASE}，channel ${CHANNEL_PORT}，jsonrpc ${JSONRPC_PORT}）"
./build_chain.sh -f ipconf -p "${PORT_BASE},${CHANNEL_PORT},${JSONRPC_PORT}" -o nodes

echo "[5/5] 启动全部节点"
bash nodes/127.0.0.1/start_all.sh

sleep 2
echo
echo "==================== 节点状态 ===================="
for dir in nodes/127.0.0.1/node*; do
  name="$(basename "${dir}")"
  port="$(grep -E '^listen_port' "${dir}/config.ini" 2>/dev/null | head -1 | tr -d ' ' || true)"
  pid="$(cat "${dir}/node.pid" 2>/dev/null || echo '-')"
  echo "${name}  ${port:-listen_port=?}  pid=${pid}"
done
echo "=================================================="
echo "查看日志: tail -f ${WORK_DIR}/nodes/127.0.0.1/node0/log/log.log"
echo "停止节点: bash ${WORK_DIR}/nodes/127.0.0.1/stop_all.sh"
echo
echo "下一步：使用 console 部署 contracts/ProductTrace.sol，详见同目录 README.md"
