import { DOC_TYPES, DOC_TYPE_MAP, ORGS, STEPS, STEP_MAP } from '../chain/constants.js';
import { ApiError, requireFields } from '../errors.js';

const OPERATORS = {
  brand: '林嘉怡（品牌合规专员）',
  port: '陈海涛（港口运营主管）',
  customs: '王振国（海关关员）',
};

const ORG_MAP = Object.fromEntries(ORGS.map((org) => [org.id, org]));

function normalizeHash(hash) {
  return String(hash || '').trim().replace(/^0x/i, '').toLowerCase();
}

function assertHash(hash, label = '文件哈希') {
  const value = normalizeHash(hash);
  if (!/^[a-f0-9]{64}$/.test(value)) {
    throw new ApiError(`${label}格式不正确，应为 64 位 SHA-256 十六进制字符串`);
  }
  return value;
}

export function createTraceabilityService(chain) {
  let validationCache = { at: 0, result: null };

  function getValidation() {
    if (Date.now() - validationCache.at < 3000 && validationCache.result) return validationCache.result;
    const result = chain.validateAll();
    validationCache = { at: Date.now(), result };
    return result;
  }

  function nextProductId() {
    const year = new Date().getFullYear();
    const existing = new Set(chain.leader.getProducts().map((product) => product.productId));
    let seq = existing.size + 1;
    let productId = `FTZ-${year}-${String(seq).padStart(4, '0')}`;
    while (existing.has(productId)) {
      seq += 1;
      productId = `FTZ-${year}-${String(seq).padStart(4, '0')}`;
    }
    return productId;
  }

  function productProgress(product) {
    const done = new Set(product.events.map((event) => event.step));
    const currentIndex = STEPS.findIndex((step) => step.key === product.lastStep);
    const next = currentIndex >= 0 ? STEPS[currentIndex + 1] : STEPS.find((step) => !done.has(step.key));
    return {
      currentIndex: Math.max(currentIndex, 0),
      completed: done.size,
      total: STEPS.length,
      percent: Math.round((done.size / STEPS.length) * 100),
      nextStep: next
        ? {
            key: next.key,
            label: next.label,
            icon: next.icon,
            orgId: next.orgId,
            orgName: ORG_MAP[next.orgId]?.orgName || next.orgId,
            description: next.description,
          }
        : null,
    };
  }

  function enrichProduct(product) {
    const progress = productProgress(product);
    const first = product.events[0];
    const last = product.events[product.events.length - 1];
    return {
      ...product,
      progress,
      eventCount: product.events.length,
      firstBlock: first?.blockNumber ?? null,
      lastBlock: last?.blockNumber ?? null,
      lastEvent: last || null,
      timeline: STEPS.map((step) => {
        const event = product.events.find((item) => item.step === step.key);
        return {
          key: step.key,
          label: step.label,
          icon: step.icon,
          description: step.description,
          orgId: step.orgId,
          orgName: ORG_MAP[step.orgId]?.orgName || step.orgId,
          orgShortName: ORG_MAP[step.orgId]?.shortName || step.orgId,
          location: step.location,
          done: Boolean(event),
          event: event || null,
        };
      }),
    };
  }

  function listProducts({ keyword = '', status = '', page = 1, pageSize = 12 } = {}) {
    const products = chain.leader.getProducts();
    const kw = String(keyword || '').trim().toLowerCase();
    const filtered = products.filter((product) => {
      if (status && product.status !== status) return false;
      if (!kw) return true;
      return [product.productId, product.name, product.brand, product.batchNo, product.originCountry, product.importer]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(kw));
    });
    const pageNum = Math.max(1, Number(page) || 1);
    const size = Math.min(50, Math.max(1, Number(pageSize) || 12));
    const start = (pageNum - 1) * size;
    return {
      total: filtered.length,
      page: pageNum,
      pageSize: size,
      items: filtered.slice(start, start + size).map(enrichProduct),
    };
  }

  function getProduct(productId) {
    const product = chain.leader.getProduct(productId);
    if (!product) throw new ApiError(`未找到商品 ${productId}`, 404, 'NOT_FOUND');
    const validation = getValidation();
    return {
      ...enrichProduct(product),
      chainVerification: {
        valid: validation.valid,
        consistent: validation.consistent,
        checkedAt: validation.checkedAt,
      },
    };
  }

  function registerProduct(input = {}) {
    requireFields(input, ['name', 'brand', 'originCountry', 'hsCode', 'batchNo', 'importer', 'exporter', 'quantity', 'unit'], '商品备案');
    const quantity = Number(input.quantity);
    const declaredValue = Number(input.declaredValue || 0);
    if (!Number.isFinite(quantity) || quantity <= 0) throw new ApiError('数量必须为大于 0 的数字');
    if (!Number.isFinite(declaredValue) || declaredValue < 0) throw new ApiError('申报价值必须为非负数字');
    const payload = {
      productId: input.productId || nextProductId(),
      name: String(input.name).trim(),
      brand: String(input.brand).trim(),
      originCountry: String(input.originCountry).trim(),
      hsCode: String(input.hsCode).trim(),
      batchNo: String(input.batchNo).trim(),
      spec: String(input.spec || '').trim(),
      importer: String(input.importer).trim(),
      exporter: String(input.exporter).trim(),
      quantity,
      unit: String(input.unit).trim(),
      declaredValue,
      currency: String(input.currency || 'CNY').trim(),
      productionDate: input.productionDate || '',
      expiryDate: input.expiryDate || '',
      destPort: String(input.destPort || '洋浦港').trim(),
      registeredAt: Number(input.registeredAt) || Date.now(),
      time: Number(input.registeredAt) || Date.now(),
    };
    const receipt = chain.submitTransaction({
      type: 'PRODUCT_REGISTER',
      payload,
      orgId: 'brand',
      operator: OPERATORS.brand,
    });
    const product = chain.leader.getProduct(payload.productId);
    return { ...receipt, product: product ? enrichProduct(product) : null };
  }

  function addEvent(productId, input = {}) {
    const product = chain.leader.getProduct(productId);
    if (!product) throw new ApiError(`未找到商品 ${productId}`, 404, 'NOT_FOUND');
    const stepKey = input.step;
    const step = STEP_MAP[stepKey];
    if (!step) throw new ApiError(`未知的流转环节: ${stepKey || '空'}`);
    const currentIndex = STEPS.findIndex((item) => item.key === product.lastStep);
    const expected = STEPS[currentIndex + 1];
    if (!expected) throw new ApiError('该商品已完成全部流转环节');
    if (input.step !== expected.key) {
      throw new ApiError(`流程校验失败：当前应执行「${expected.label}」，不允许跳跃或重复上链`);
    }
    const documents = Array.isArray(input.documents)
      ? input.documents
          .filter((doc) => doc && doc.name)
          .map((doc) => ({
            name: String(doc.name).slice(0, 60),
            fileName: String(doc.fileName || '').slice(0, 120),
            hash: doc.hash ? assertHash(doc.hash, `材料「${doc.name}」哈希`) : '',
          }))
      : [];
    const payload = {
      productId,
      step: stepKey,
      location: String(input.location || step.location).trim(),
      detail: String(input.detail || step.description).trim().slice(0, 500),
      time: Number(input.time) || Date.now(),
      documents,
    };
    const receipt = chain.submitTransaction({
      type: 'PRODUCT_EVENT',
      payload,
      orgId: step.orgId,
      operator: input.operator || OPERATORS[step.orgId],
    });
    const updated = chain.leader.getProduct(productId);
    return { ...receipt, product: updated ? enrichProduct(updated) : null };
  }

  function listNotarizations({ keyword = '', docType = '', limit = 50 } = {}) {
    const records = chain.leader.getNotarizations();
    const kw = String(keyword || '').trim().toLowerCase();
    return records
      .filter((record) => {
        if (docType && record.docType !== docType) return false;
        if (!kw) return true;
        return [record.certNo, record.title, record.issuer, record.fileName, record.fileHash, record.subjectId]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(kw));
      })
      .slice(0, Math.min(200, Number(limit) || 50))
      .map((record) => ({ ...record, docTypeLabel: DOC_TYPE_MAP[record.docType] || record.docType }));
  }

  function nextCertNo() {
    const today = new Date();
    const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const prefix = `DZ-${stamp}-`;
    const count = chain.leader.getNotarizations().filter((record) => record.certNo.startsWith(prefix)).length;
    return `${prefix}${String(count + 1).padStart(3, '0')}`;
  }

  function createNotarization(input = {}) {
    requireFields(input, ['docType', 'title', 'issuer', 'fileHash'], '存证登记');
    if (!DOC_TYPES.some((item) => item.key === input.docType)) throw new ApiError('未知的存证单据类型');
    const fileHash = assertHash(input.fileHash);
    const orgId = ORG_MAP[input.orgId] ? input.orgId : 'port';
    const payload = {
      certNo: input.certNo || nextCertNo(),
      docType: input.docType,
      title: String(input.title).trim(),
      issuer: String(input.issuer).trim(),
      subjectId: String(input.subjectId || '').trim(),
      fileName: String(input.fileName || '').slice(0, 120),
      fileHash,
      issuedAt: input.issuedAt || new Date().toISOString().slice(0, 10),
      remark: String(input.remark || '').slice(0, 300),
      time: Date.now(),
    };
    const receipt = chain.submitTransaction({
      type: 'NOTARIZE',
      payload,
      orgId,
      operator: input.operator || OPERATORS[orgId],
    });
    const record = chain.leader.getNotarizations().find((item) => item.txHash === receipt.tx.txHash);
    return { ...receipt, record: record ? { ...record, docTypeLabel: DOC_TYPE_MAP[record.docType] } : null };
  }

  function verifyHash(rawHash) {
    const hash = assertHash(rawHash);
    const matches = [];
    for (const record of chain.leader.findDocumentsByHash(hash)) {
      matches.push({
        category: 'notarization',
        title: record.title,
        certNo: record.certNo,
        orgName: record.orgName,
        blockNumber: record.blockNumber,
        blockHash: record.blockHash,
        txHash: record.txHash,
        time: record.createdAt,
        detail: `${DOC_TYPE_MAP[record.docType] || record.docType} · ${record.issuer}`,
        record,
      });
    }
    for (const product of chain.leader.getProducts()) {
      for (const event of product.events) {
        for (const doc of event.documents || []) {
          if (doc.hash && normalizeHash(doc.hash) === hash) {
            matches.push({
              category: 'event-document',
              title: doc.name || '流转材料',
              certNo: product.productId,
              orgName: event.orgName,
              blockNumber: event.blockNumber,
              blockHash: event.blockHash,
              txHash: event.txHash,
              time: event.time,
              detail: `${product.name} · ${event.label}`,
              productId: product.productId,
              productName: product.name,
            });
          }
        }
      }
    }
    const validation = getValidation();
    return {
      found: matches.length > 0,
      hash,
      hashAlgorithm: 'SHA-256',
      matches,
      chainVerification: { valid: validation.valid, consistent: validation.consistent },
      checkedAt: Date.now(),
    };
  }

  function getSteps() {
    return STEPS.map((step) => ({
      ...step,
      orgName: ORG_MAP[step.orgId]?.orgName || step.orgId,
      orgShortName: ORG_MAP[step.orgId]?.shortName || step.orgId,
      color: ORG_MAP[step.orgId]?.color || '#94a3b8',
    }));
  }

  function getDocTypes() {
    return DOC_TYPES;
  }

  function getOrgs() {
    return ORGS.map((org) => ({
      ...org,
      address: chain.metas.find((meta) => meta.id === org.id)?.address,
    }));
  }

  return {
    listProducts,
    getProduct,
    registerProduct,
    addEvent,
    listNotarizations,
    createNotarization,
    verifyHash,
    getSteps,
    getDocTypes,
    getOrgs,
  };
}
