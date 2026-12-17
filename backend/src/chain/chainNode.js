import { hashObject, merkleRoot, sign, verify } from './crypto.js';
import { STEP_MAP, STEP_STATUS } from './constants.js';

/** 区块头哈希：联盟链标识 + 高度 + 父哈希 + 时间戳 + 交易根 + 出块节点 */
export function computeBlockHash({ number, parentHash, timestamp, txRoot, proposerAddress, chainId, consensusRound }) {
  return hashObject({ number, parentHash, timestamp, txRoot, proposerAddress, chainId, consensusRound });
}

/** 单个联盟节点：独立账本、独立交易池、独立世界状态 */
export class ChainNode {
  constructor({ meta, keys, config, orgPublicKeys, genesis }) {
    this.meta = meta;
    this.keys = keys;
    this.config = config;
    this.orgPublicKeys = orgPublicKeys;
    this.blocks = [];
    this.mempool = [];
    this.online = true;
    this.state = { products: {}, notarizations: {}, documents: {} };
    this.lastError = null;
    this.syncing = false;
    if (genesis) {
      this.blocks.push(genesis);
      this.applyBlockState(genesis);
    }
  }

  get height() {
    return this.blocks.length ? this.blocks[this.blocks.length - 1].number : -1;
  }

  get head() {
    return this.blocks[this.blocks.length - 1] || null;
  }

  get isSynced() {
    return this.mempool.length === 0;
  }

  /** 构造候选区块 */
  createBlock({ number, timestamp, transactions, consensusRound, proposerMeta }) {
    const parentHash = this.head ? this.head.hash : '0x' + '0'.repeat(64);
    const txRoot = merkleRoot(transactions.map((tx) => tx.txHash));
    const header = {
      number,
      parentHash,
      timestamp,
      txRoot,
      proposerAddress: proposerMeta.address,
      chainId: this.config.chainId,
      consensusRound,
    };
    const hash = computeBlockHash(header);
    const block = {
      number,
      hash,
      parentHash,
      timestamp,
      txRoot,
      txCount: transactions.length,
      transactions,
      proposer: {
        nodeId: proposerMeta.nodeId,
        orgId: proposerMeta.orgId,
        orgName: proposerMeta.orgName,
        address: proposerMeta.address,
      },
      endorsements: [],
      consensusRound,
      chainId: this.config.chainId,
    };
    block.size = Buffer.byteLength(JSON.stringify(block), 'utf8');
    return block;
  }

  /** 对候选区块背书签名 */
  endorse(block) {
    return {
      nodeId: this.meta.nodeId,
      orgId: this.meta.orgId,
      orgName: this.meta.orgName,
      address: this.meta.address,
      signature: sign(block.hash, this.keys.privateKey),
      signedAt: Date.now(),
    };
  }

  validateTxSignature(tx) {
    const publicKey = this.orgPublicKeys[tx.orgId];
    if (!publicKey) return false;
    return verify(tx.txHash, tx.signature, publicKey);
  }

  /** 校验区块：哈希、父链接、交易根、交易签名、背书签名与法定人数 */
  validateBlock(block, prevBlock, quorum = 2) {
    const errors = [];
    if (!block || typeof block !== 'object') return { valid: false, errors: ['区块为空'] };
    if (block.number !== (prevBlock ? prevBlock.number + 1 : 0)) errors.push('区块高度不连续');
    if (prevBlock && block.parentHash !== prevBlock.hash) errors.push('父区块哈希不匹配');
    if (prevBlock && block.timestamp <= prevBlock.timestamp) errors.push('区块时间戳未递增');

    const expectedHash = computeBlockHash({
      number: block.number,
      parentHash: block.parentHash,
      timestamp: block.timestamp,
      txRoot: block.txRoot,
      proposerAddress: block.proposer?.address,
      chainId: block.chainId,
      consensusRound: block.consensusRound,
    });
    if (expectedHash !== block.hash) errors.push('区块哈希被篡改');

    const txs = Array.isArray(block.transactions) ? block.transactions : [];
    if (block.txCount !== txs.length) errors.push('交易数量不一致');
    if (merkleRoot(txs.map((tx) => tx.txHash)) !== block.txRoot) errors.push('Merkle 交易根不匹配');

    for (const tx of txs) {
      if (!this.validateTxSignature(tx)) {
        errors.push(`交易 ${tx.txHash?.slice(0, 12)}… 签名校验失败`);
        break;
      }
    }

    const endorsements = Array.isArray(block.endorsements) ? block.endorsements : [];
    const validEndorsers = new Set();
    for (const endorsement of endorsements) {
      const publicKey = this.orgPublicKeys[endorsement.orgId];
      if (!publicKey) continue;
      if (verify(block.hash, endorsement.signature, publicKey)) validEndorsers.add(endorsement.nodeId);
    }
    if (validEndorsers.size < quorum) {
      errors.push(`有效背书 ${validEndorsers.size}/${quorum}，未达法定人数`);
    }

    return { valid: errors.length === 0, errors };
  }

  /** 追加区块并执行状态机 */
  appendBlock(block, prevBlock, quorum = 2) {
    const result = this.validateBlock(block, prevBlock, quorum);
    if (!result.valid) return { ok: false, errors: result.errors };
    this.blocks.push(block);
    this.applyBlockState(block);
    const included = new Set(block.transactions.map((tx) => tx.txHash));
    this.mempool = this.mempool.filter((tx) => !included.has(tx.txHash));
    return { ok: true };
  }

  applyBlockState(block) {
    for (const tx of block.transactions || []) {
      try {
        this.applyTx(tx, block);
      } catch (error) {
        this.lastError = error.message;
      }
    }
  }

  applyTx(tx, block) {
    if (tx.type === 'PRODUCT_REGISTER') {
      const p = tx.payload || {};
      if (!p.productId) return;
      this.state.products[p.productId] = {
        productId: p.productId,
        name: p.name,
        brand: p.brand,
        originCountry: p.originCountry,
        hsCode: p.hsCode,
        batchNo: p.batchNo,
        spec: p.spec,
        importer: p.importer,
        exporter: p.exporter,
        quantity: p.quantity,
        unit: p.unit,
        declaredValue: p.declaredValue,
        currency: p.currency || 'CNY',
        productionDate: p.productionDate,
        expiryDate: p.expiryDate,
        destPort: p.destPort || '洋浦港',
        createdAt: p.registeredAt || tx.timestamp,
        ownerOrgId: tx.orgId,
        status: STEP_STATUS.REGISTER,
        lastStep: 'REGISTER',
        events: [],
      };
      this.state.products[p.productId].events.push(this.buildEvent(tx, block, 'REGISTER'));
      return;
    }

    if (tx.type === 'PRODUCT_EVENT') {
      const p = tx.payload || {};
      const product = this.state.products[p.productId];
      if (!product) return;
      const step = p.step;
      if (!STEP_MAP[step]) return;
      if (product.events.some((event) => event.step === step)) return;
      product.events.push(this.buildEvent(tx, block, step));
      product.lastStep = step;
      product.status = STEP_STATUS[step] || product.status;
      return;
    }

    if (tx.type === 'NOTARIZE') {
      const p = tx.payload || {};
      if (!p.certNo || !p.fileHash) return;
      const record = {
        certNo: p.certNo,
        docType: p.docType,
        title: p.title,
        issuer: p.issuer,
        subjectId: p.subjectId || '',
        fileName: p.fileName || '',
        fileHash: String(p.fileHash).toLowerCase(),
        issuedAt: p.issuedAt || tx.timestamp,
        remark: p.remark || '',
        orgId: tx.orgId,
        orgName: tx.orgName,
        operator: tx.operator,
        signerAddress: tx.signerAddress,
        txHash: tx.txHash,
        blockNumber: block.number,
        blockHash: block.hash,
        createdAt: tx.timestamp,
      };
      this.state.notarizations[record.txHash] = record;
      const key = record.fileHash;
      if (!this.state.documents[key]) this.state.documents[key] = [];
      this.state.documents[key].push(record);
    }
  }

  buildEvent(tx, block, stepKey) {
    const step = STEP_MAP[stepKey] || {};
    const payload = tx.payload || {};
    return {
      step: stepKey,
      label: step.label || stepKey,
      icon: step.icon || '•',
      orgId: tx.orgId,
      orgName: tx.orgName,
      operator: tx.operator,
      location: payload.location || step.location || '',
      time: payload.time || tx.timestamp,
      detail: payload.detail || step.description || '',
      documents: Array.isArray(payload.documents) ? payload.documents : [],
      txHash: tx.txHash,
      blockNumber: block.number,
      blockHash: block.hash,
      signature: tx.signature,
      signerAddress: tx.signerAddress,
      timestamp: tx.timestamp,
    };
  }

  getProducts() {
    return Object.values(this.state.products)
      .map((product) => ({
        ...product,
        events: [...product.events].sort((a, b) => a.time - b.time),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  getProduct(productId) {
    const product = this.state.products[productId];
    if (!product) return null;
    return { ...product, events: [...product.events].sort((a, b) => a.time - b.time) };
  }

  getNotarizations() {
    return Object.values(this.state.notarizations).sort((a, b) => b.createdAt - a.createdAt);
  }

  findDocumentsByHash(hash) {
    return this.state.documents[String(hash || '').toLowerCase()] || [];
  }

  /** 校验本节点完整账本 */
  validateChain(quorum = 2) {
    const errors = [];
    let prev = null;
    for (const block of this.blocks) {
      const result = this.validateBlock(block, prev, quorum);
      if (!result.valid) {
        errors.push(`#${block.number}: ${result.errors.join('；')}`);
      }
      prev = block;
    }
    return { valid: errors.length === 0, height: this.height, blocks: this.blocks.length, errors };
  }

  getStatus() {
    return {
      nodeId: this.meta.nodeId,
      orgId: this.meta.orgId,
      nodeName: this.meta.nodeName,
      orgName: this.meta.orgName,
      shortName: this.meta.shortName,
      role: this.meta.role,
      color: this.meta.color,
      host: this.meta.host,
      port: this.meta.port,
      address: this.meta.address,
      online: this.online,
      height: this.height,
      headHash: this.head?.hash || '',
      lastBlockTime: this.head?.timestamp || null,
      mempool: this.mempool.length,
      stateProducts: Object.keys(this.state.products).length,
      stateNotarizations: Object.keys(this.state.notarizations).length,
      lastError: this.lastError,
    };
  }
}
