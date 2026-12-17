import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { CHAIN_CONFIG, ORGS, STEPS } from './constants.js';
import { addressFromPublicKey, hashObject, merkleRoot, sign, verify } from './crypto.js';
import { ChainNode, computeBlockHash } from './chainNode.js';
import { loadOrCreateNodeKeys } from './keys.js';

const LEDGER_VERSION = 1;
const GENESIS_TIMESTAMP = Date.parse('2026-01-01T00:00:00+08:00');

/**
 * 三节点联盟链：海关 / 港口 / 品牌方
 * - PoA 轮值出块
 * - 2/3 节点背书才可提交
 * - 节点独立账本，离线节点恢复后自动追块
 */
export class ConsortiumChain {
  constructor({ dataDir }) {
    this.dataDir = dataDir;
    this.config = CHAIN_CONFIG;
    this.keys = loadOrCreateNodeKeys(dataDir);
    this.quorum = Math.ceil(ORGS.length * 2 / 3);
    this.metas = ORGS.map((org) => {
      const keys = this.keys[org.id];
      return {
        ...org,
        orgId: org.id,
        address: addressFromPublicKey(keys.publicKey),
      };
    });
    this.orgPublicKeys = Object.fromEntries(ORGS.map((org) => [org.id, this.keys[org.id].publicKey]));
    this.orgNames = Object.fromEntries(ORGS.map((org) => [org.id, org.orgName]));
    this.genesis = this.buildGenesis();
    this.nodes = this.metas.map((meta) => new ChainNode({
      meta,
      keys: this.keys[meta.id],
      config: this.config,
      orgPublicKeys: this.orgPublicKeys,
      genesis: this.genesis,
    }));
    this.nodesById = Object.fromEntries(this.nodes.map((node) => [node.meta.nodeId, node]));
    this.pendingTxs = [];
    this.paused = false;
    this.consensusFailures = 0;
    this.lastConsensusError = '';
    this.lastConsensusAt = null;
    this.lastBlockTimestamp = this.genesis.timestamp;
    this.txCounter = 0;
    this.startedAt = Date.now();
    this.leaderOrgId = 'customs';
    this.persistTimer = null;
    this.timer = setInterval(() => {
      try {
        this.flush({ force: true, reason: 'heartbeat' });
      } catch (error) {
        this.lastConsensusError = error.message;
      }
    }, this.config.blockInterval);
    if (this.timer.unref) this.timer.unref();
  }

  buildGenesis() {
    const proposer = this.metas[0];
    const header = {
      number: 0,
      parentHash: '0x' + '0'.repeat(64),
      timestamp: GENESIS_TIMESTAMP,
      txRoot: merkleRoot([]),
      proposerAddress: proposer.address,
      chainId: this.config.chainId,
      consensusRound: 0,
    };
    const hash = computeBlockHash(header);
    const block = {
      number: 0,
      hash,
      parentHash: header.parentHash,
      timestamp: header.timestamp,
      txRoot: header.txRoot,
      txCount: 0,
      transactions: [],
      proposer: {
        nodeId: proposer.nodeId,
        orgId: proposer.orgId,
        orgName: proposer.orgName,
        address: proposer.address,
      },
      endorsements: this.metas.map((meta) => ({
        nodeId: meta.nodeId,
        orgId: meta.orgId,
        orgName: meta.orgName,
        address: meta.address,
        signature: sign(hash, this.keys[meta.id].privateKey),
        signedAt: GENESIS_TIMESTAMP,
      })),
      consensusRound: 0,
      chainId: this.config.chainId,
      genesis: true,
    };
    block.size = Buffer.byteLength(JSON.stringify(block), 'utf8');
    return block;
  }

  get leader() {
    const online = this.nodes.filter((node) => node.online);
    const pool = online.length ? online : this.nodes;
    return pool.reduce((best, node) => (node.height >= best.height ? node : best), pool[0]);
  }

  /** 提交交易：先广播到在线节点交易池，再立即尝试共识 */
  submitTransaction({ type, payload, orgId, operator }) {
    const org = this.metas.find((item) => item.id === orgId);
    if (!org) throw new Error(`未知的联盟成员: ${orgId}`);
    const timestamp = Math.max(Date.now(), this.lastBlockTimestamp);
    const txHash = hashObject({
      nonce: randomUUID(),
      type,
      orgId,
      operator: operator || org.shortName,
      timestamp,
      payload,
    });
    const tx = {
      txHash,
      type,
      orgId,
      orgName: org.orgName,
      orgShortName: org.shortName,
      operator: operator || `${org.shortName}操作员`,
      timestamp,
      payload,
      signerAddress: org.address,
      signature: sign(txHash, this.keys[orgId].privateKey),
      status: 'PENDING',
    };
    this.pendingTxs.push(tx);
    this.broadcastToMempool(tx);
    const committed = this.flush({ force: false, reason: 'submit' });
    const block = committed?.block;
    const included = block?.transactions?.some((item) => item.txHash === txHash);
    return {
      tx: included
        ? { ...tx, status: 'CONFIRMED', blockNumber: block.number, blockHash: block.hash }
        : { ...tx, status: 'PENDING' },
      block: included ? this.summarizeBlock(block) : null,
      consensus: {
        available: Boolean(committed),
        reason: committed ? 'ok' : this.lastConsensusError || '等待共识',
      },
    };
  }

  broadcastToMempool(tx) {
    for (const node of this.nodes) {
      if (node.online) node.mempool.push(tx);
    }
  }

  selectProposer(number) {
    const startIndex = number % this.nodes.length;
    for (let offset = 0; offset < this.nodes.length; offset += 1) {
      const node = this.nodes[(startIndex + offset) % this.nodes.length];
      if (node.online) return node;
    }
    return null;
  }

  /** 尝试达成一轮共识并出块 */
  flush({ force = false, reason = 'timer' } = {}) {
    if (this.paused) {
      this.lastConsensusError = '共识已手动暂停';
      return null;
    }
    this.syncAllOnline();
    const online = this.nodes.filter((node) => node.online);
    if (online.length < this.quorum) {
      this.consensusFailures += 1;
      this.lastConsensusError = `在线节点 ${online.length}/${this.nodes.length}，低于法定人数 ${this.quorum}，交易进入等待`;
      return null;
    }
    const height = this.leader.height;
    const txs = [...this.pendingTxs]
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(0, this.config.maxTxPerBlock);
    if (!txs.length && !force) return null;

    const proposer = this.selectProposer(height + 1);
    if (!proposer) return null;

    const timestamp = Math.max(Date.now(), this.lastBlockTimestamp + 1);
    const block = proposer.createBlock({
      number: height + 1,
      timestamp,
      transactions: txs,
      consensusRound: height + 1,
      proposerMeta: proposer.meta,
    });

    for (const node of online) {
      block.endorsements.push(node.endorse(block));
    }
    const validSigners = new Set();
    for (const endorsement of block.endorsements) {
      const publicKey = this.orgPublicKeys[endorsement.orgId];
      if (publicKey && verify(block.hash, endorsement.signature, publicKey)) {
        validSigners.add(endorsement.nodeId);
      }
    }
    if (validSigners.size < this.quorum) {
      this.consensusFailures += 1;
      this.lastConsensusError = `背书不足：${validSigners.size}/${this.quorum}`;
      return null;
    }

    const prevBlock = proposer.head;
    for (const node of online) {
      if (node.head.hash !== prevBlock.hash) {
        this.lastConsensusError = `节点 ${node.meta.nodeId} 账本不一致，触发同步`;
        this.syncNode(node);
      }
    }
    block.size = Buffer.byteLength(JSON.stringify(block), 'utf8');
    for (const node of online) {
      const prev = node.blocks[block.number - 1];
      const result = node.appendBlock(block, prev, this.quorum);
      if (!result.ok) {
        this.lastConsensusError = `节点 ${node.meta.nodeId} 提交失败：${result.errors.join('；')}`;
        return null;
      }
    }

    const included = new Set(txs.map((tx) => tx.txHash));
    this.pendingTxs = this.pendingTxs.filter((tx) => !included.has(tx.txHash));
    for (const node of this.nodes) {
      node.mempool = node.mempool.filter((tx) => !included.has(tx.txHash));
    }
    this.lastBlockTimestamp = timestamp;
    this.txCounter += txs.length;
    this.lastConsensusAt = Date.now();
    this.lastConsensusError = '';
    if (txs.length) {
      for (const tx of txs) {
        tx.status = 'CONFIRMED';
        tx.blockNumber = block.number;
        tx.blockHash = block.hash;
      }
    }
    this.persist();
    return { block, reason };
  }

  summarizeBlock(block) {
    return {
      number: block.number,
      hash: block.hash,
      timestamp: block.timestamp,
      txCount: block.txCount,
      proposer: block.proposer,
      endorsements: block.endorsements.length,
    };
  }

  syncAllOnline() {
    const online = this.nodes.filter((node) => node.online);
    if (online.length < 2) return;
    const target = online.reduce((a, b) => (a.height >= b.height ? a : b), online[0]);
    for (const node of online) {
      if (node !== target && node.height < target.height) {
        this.syncFrom(node, target);
      }
    }
  }

  syncNode(node) {
    const sources = this.nodes.filter((item) => item !== node && item.online);
    if (!sources.length) return;
    const source = sources.reduce((a, b) => (a.height >= b.height ? a : b), sources[0]);
    this.syncFrom(node, source);
  }

  syncFrom(target, source) {
    if (source.height <= target.height) return;
    target.syncing = true;
    try {
      for (let number = target.height + 1; number <= source.height; number += 1) {
        const block = source.blocks[number];
        const prev = target.blocks[number - 1];
        const result = target.appendBlock(block, prev, this.quorum);
        if (!result.ok) {
          target.lastError = `同步失败：${result.errors.join('；')}`;
          break;
        }
      }
    } finally {
      target.syncing = false;
    }
  }

  toggleNode(nodeId, online) {
    const node = this.nodesById[nodeId];
    if (!node) throw new Error(`节点不存在: ${nodeId}`);
    node.online = Boolean(online);
    if (node.online) {
      this.syncNode(node);
      for (const tx of this.pendingTxs) {
        if (!node.mempool.some((item) => item.txHash === tx.txHash)) node.mempool.push(tx);
      }
    } else {
      node.lastError = '节点已主动离线';
    }
    return node.getStatus();
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) this.lastConsensusError = '共识已手动暂停';
    else this.lastConsensusError = '';
    return { paused: this.paused };
  }

  getBlock(number, nodeId) {
    const node = nodeId ? this.nodesById[nodeId] : this.leader;
    if (!node) return null;
    return node.blocks[number] || null;
  }

  getBlocks({ nodeId, limit = 20, offset = 0 } = {}) {
    const node = nodeId ? this.nodesById[nodeId] : this.leader;
    if (!node) return { total: 0, items: [] };
    const ordered = [...node.blocks].reverse();
    return {
      total: ordered.length,
      nodeId: node.meta.nodeId,
      items: ordered.slice(offset, offset + limit).map((block) => ({
        ...block,
        transactions: block.transactions.map((tx) => ({
          txHash: tx.txHash,
          type: tx.type,
          orgId: tx.orgId,
          orgName: tx.orgName,
          operator: tx.operator,
          timestamp: tx.timestamp,
          payload: tx.payload,
          signerAddress: tx.signerAddress,
        })),
      })),
    };
  }

  getTransactions({ limit = 20, type } = {}) {
    const leader = this.leader;
    const txs = [];
    for (let i = leader.blocks.length - 1; i >= 0; i -= 1) {
      const block = leader.blocks[i];
      for (let j = block.transactions.length - 1; j >= 0; j -= 1) {
        const tx = block.transactions[j];
        if (type && tx.type !== type) continue;
        txs.push({
          ...tx,
          blockNumber: block.number,
          blockHash: block.hash,
        });
        if (txs.length >= limit) return txs;
      }
    }
    return txs;
  }

  getNodeStatuses() {
    const maxHeight = Math.max(...this.nodes.map((node) => node.height));
    return this.nodes.map((node) => {
      const status = node.getStatus();
      const lag = maxHeight - node.height;
      return {
        ...status,
        lag,
        status: !node.online ? 'OFFLINE' : lag > 0 ? 'SYNCING' : 'NORMAL',
        statusText: !node.online ? '节点离线' : lag > 0 ? '同步中' : '运行正常',
        syncPercent: maxHeight > 0 ? Math.min(100, Math.round((node.height / maxHeight) * 100)) : 100,
      };
    });
  }

  getStats() {
    const products = this.leader.getProducts();
    const notarizations = this.leader.getNotarizations();
    const events = products.reduce((sum, product) => sum + product.events.length, 0);
    const byStatus = products.reduce((acc, product) => {
      acc[product.status] = (acc[product.status] || 0) + 1;
      return acc;
    }, {});
    const countries = [...new Set(products.map((product) => product.originCountry).filter(Boolean))];
    return {
      products: products.length,
      events,
      notarizations: notarizations.length,
      countries: countries.length,
      countryList: countries,
      inTransit: (byStatus['在途'] || 0) + (byStatus['已申报'] || 0) + (byStatus['查验中'] || 0),
      cleared: (byStatus['已放行'] || 0) + (byStatus['保税仓储'] || 0),
      onSale: byStatus['在售'] || 0,
      registered: byStatus['已备案'] || 0,
      byStatus,
    };
  }

  getRecentEvents(limit = 8) {
    const events = [];
    for (const product of this.leader.getProducts()) {
      for (const event of product.events) {
        events.push({
          ...event,
          productId: product.productId,
          productName: product.name,
          brand: product.brand,
          productStatus: product.status,
        });
      }
    }
    return events.sort((a, b) => b.time - a.time).slice(0, limit);
  }

  getOverview() {
    const leader = this.leader;
    const nodes = this.getNodeStatuses();
    const totalTxs = leader.blocks.reduce((sum, block) => sum + block.transactions.length, 0);
    const lastBlock = leader.head;
    const stats = this.getStats();
    const consensusAvailable = !this.paused && nodes.filter((node) => node.online).length >= this.quorum;
    return {
      chain: {
        name: this.config.name,
        chainId: this.config.chainId,
        groupId: this.config.groupId,
        version: this.config.version,
        consensus: this.config.consensus,
        hashAlgorithm: this.config.hashAlgorithm,
        signatureAlgorithm: this.config.signatureAlgorithm,
        blockInterval: this.config.blockInterval,
        quorum: this.quorum,
        totalNodes: this.nodes.length,
        onlineNodes: nodes.filter((node) => node.online).length,
        height: leader.height,
        txCount: totalTxs,
        tps: this.computeTps(),
        paused: this.paused,
        consensusAvailable,
        consensusFailures: this.consensusFailures,
        lastConsensusError: this.lastConsensusError,
        lastBlockTime: lastBlock?.timestamp || null,
        lastBlockHash: lastBlock?.hash || '',
        genesisHash: this.genesis.hash,
        pendingTxs: this.pendingTxs.length,
        uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      },
      nodes,
      stats,
      recentEvents: this.getRecentEvents(8),
      recentBlocks: [...leader.blocks].reverse().slice(0, 6).map((block) => this.summarizeBlock(block)),
      steps: STEPS,
    };
  }

  computeTps() {
    const leader = this.leader;
    const now = Date.now();
    const windowStart = now - 60 * 1000;
    let txs = 0;
    for (let i = leader.blocks.length - 1; i >= 0; i -= 1) {
      const block = leader.blocks[i];
      if (block.timestamp < windowStart) break;
      txs += block.transactions.length;
    }
    return Math.round((txs / 60) * 100) / 100;
  }

  validateAll() {
    const results = this.nodes.map((node) => ({
      ...node.validateChain(this.quorum),
      nodeId: node.meta.nodeId,
      orgName: node.meta.orgName,
      online: node.online,
    }));
    const heights = new Set(this.nodes.map((node) => node.height));
    const heads = new Set(this.nodes.map((node) => node.head?.hash));
    return {
      valid: results.every((item) => item.valid) && heights.size === 1 && heads.size === 1,
      nodes: results,
      consistent: heights.size === 1 && heads.size === 1,
      checkedAt: Date.now(),
    };
  }

  persist() {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const leader = this.leader;
      const payload = {
        version: LEDGER_VERSION,
        chainId: this.config.chainId,
        savedAt: Date.now(),
        blocks: leader.blocks,
      };
      fs.writeFileSync(path.join(this.dataDir, 'ledger.json'), JSON.stringify(payload));
    } catch (error) {
      this.lastConsensusError = `账本持久化失败：${error.message}`;
    }
  }

  /**
   * 启动时加载本地账本；返回是否加载成功。
   */
  loadPersistedLedger() {
    const file = path.join(this.dataDir, 'ledger.json');
    if (!fs.existsSync(file)) return false;
    try {
      const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (payload.version !== LEDGER_VERSION) return false;
      if (payload.chainId !== this.config.chainId) return false;
      const blocks = payload.blocks;
      if (!Array.isArray(blocks) || blocks.length < 1) return false;
      if (blocks[0].hash !== this.genesis.hash) return false;
      for (const node of this.nodes) {
        node.blocks = [];
        node.state = { products: {}, notarizations: {}, documents: {} };
      }
      for (const block of blocks) {
        for (const node of this.nodes) {
          const prev = node.blocks[block.number - 1] || null;
          const result = node.appendBlock(block, prev, this.quorum);
          if (!result.ok) throw new Error(`账本校验失败 #${block.number}: ${result.errors.join('；')}`);
        }
      }
      this.lastBlockTimestamp = this.nodes[0].head.timestamp;
      return true;
    } catch {
      for (const node of this.nodes) {
        node.blocks = [this.genesis];
        node.state = { products: {}, notarizations: {}, documents: {} };
        node.applyBlockState(this.genesis);
      }
      return false;
    }
  }

  close() {
    if (this.timer) clearInterval(this.timer);
    if (this.persistTimer) clearTimeout(this.persistTimer);
  }
}
