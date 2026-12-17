import { sha256 } from '../chain/crypto.js';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

function docHash(label) {
  return sha256(`FTZ-DOC::${label}`);
}

/**
 * 初始化演示数据：覆盖备案、在途、申报、查验、放行、保税仓储、在售等完整状态，
 * 每个环节都会真实经过三节点共识后写入区块。
 */
export function seedDemoData(chain, service) {
  const now = Date.now();
  const at = (daysAgo, hourOffset = 0) => now - daysAgo * DAY + hourOffset * HOUR;

  const products = [
    {
      input: {
        productId: 'FTZ-2026-0001',
        name: '智利进口车厘子（桑缇娜）',
        brand: 'Andes Premium',
        originCountry: '智利',
        hsCode: '0810.10.00',
        batchNo: 'CL-2026-1108',
        spec: '5kg/箱 · J级',
        importer: '海南洋浦国际冷链有限公司',
        exporter: 'Andes Fruit S.A.',
        quantity: 1200,
        unit: '箱',
        declaredValue: 368000,
        currency: 'CNY',
        productionDate: '2026-11-05',
        expiryDate: '2026-12-25',
        destPort: '洋浦港',
      },
      startDaysAgo: 9,
      steps: ['REGISTER', 'SHIP', 'ARRIVE', 'INSPECT', 'RELEASE', 'WAREHOUSE', 'SHELF'],
      highlights: {
        SHIP: '集装箱 MSKU4821 冷藏柜装船启运，海运提单号 MAEU-2026-118207',
        ARRIVE: '到港申报单号 YPG-2026-1120-018，申报品名与随附单证一致',
        INSPECT: '海关实施单证审核与抽样查验，农药残留、检疫性有害生物检测均合格',
        RELEASE: '查验合格，海关签发电子放行指令，放行编号 JK-2026-1121-093',
        WAREHOUSE: '入保税仓 A-03-12 库位，全程冷链 0~4℃，库存 1200 箱',
        SHELF: '上架跨境商品体验店，消费者扫码即可查询全链路溯源信息',
      },
    },
    {
      input: {
        productId: 'FTZ-2026-0002',
        name: '法国波尔多 AOC 干红葡萄酒',
        brand: 'Château Belle-Vue',
        originCountry: '法国',
        hsCode: '2204.21.00',
        batchNo: 'FR-2026-1021',
        spec: '750ml×6/箱',
        importer: '海南免税品有限公司',
        exporter: 'Belle-Vue Export SAS',
        quantity: 800,
        unit: '箱',
        declaredValue: 512000,
        currency: 'CNY',
        productionDate: '2025-09-12',
        expiryDate: '2030-09-12',
        destPort: '洋浦港',
      },
      startDaysAgo: 6,
      steps: ['REGISTER', 'SHIP', 'ARRIVE', 'INSPECT', 'RELEASE'],
      highlights: {
        SHIP: '整柜装船，温控 12~18℃，提单号 CMAU-2026-448120',
        ARRIVE: '到港申报，随附原产地证书与卫生证书',
        INSPECT: '海关核对酒精度、标签标识与中文背标，抽检合格',
        RELEASE: '放行编号 JK-2026-1119-041，准予进入保税仓',
      },
    },
    {
      input: {
        productId: 'FTZ-2026-0003',
        name: '日本 SK-II 神仙水精华',
        brand: 'SK-II',
        originCountry: '日本',
        hsCode: '3304.99.00',
        batchNo: 'JP-2026-1112',
        spec: '230ml/瓶',
        importer: '海南跨境优选供应链有限公司',
        exporter: 'P&G Japan K.K.',
        quantity: 2400,
        unit: '瓶',
        declaredValue: 1680000,
        currency: 'CNY',
        productionDate: '2026-09-01',
        expiryDate: '2029-09-01',
        destPort: '洋浦港',
      },
      startDaysAgo: 4,
      steps: ['REGISTER', 'SHIP', 'ARRIVE'],
      highlights: {
        SHIP: '空运至海口美兰机场后转关洋浦，运单号 NH-2026-1108-77',
        ARRIVE: '转关到港申报，等待海关单证审核',
      },
    },
    {
      input: {
        productId: 'FTZ-2026-0004',
        name: '泰国金枕头榴莲（冷冻果肉）',
        brand: 'Siam Garden',
        originCountry: '泰国',
        hsCode: '0810.60.00',
        batchNo: 'TH-2026-1115',
        spec: '1kg/袋',
        importer: '海南热带果蔬贸易有限公司',
        exporter: 'Siam Garden Co., Ltd.',
        quantity: 5000,
        unit: '袋',
        declaredValue: 425000,
        currency: 'CNY',
        productionDate: '2026-11-10',
        expiryDate: '2027-11-10',
        destPort: '洋浦港',
      },
      startDaysAgo: 2,
      steps: ['REGISTER', 'SHIP'],
      highlights: {
        SHIP: '冷冻柜装船启运，-18℃全程冷链，提单号 ONEY-2026-90211',
      },
    },
    {
      input: {
        productId: 'FTZ-2026-0005',
        name: '新西兰 a2 至初婴幼儿配方奶粉',
        brand: 'a2',
        originCountry: '新西兰',
        hsCode: '1901.10.00',
        batchNo: 'NZ-2026-1030',
        spec: '900g/罐 · 3 段',
        importer: '海南母婴跨境供应链有限公司',
        exporter: 'The a2 Milk Company',
        quantity: 3600,
        unit: '罐',
        declaredValue: 936000,
        currency: 'CNY',
        productionDate: '2026-08-18',
        expiryDate: '2028-08-18',
        destPort: '洋浦港',
      },
      startDaysAgo: 12,
      steps: ['REGISTER', 'SHIP', 'ARRIVE', 'INSPECT', 'RELEASE', 'WAREHOUSE', 'SHELF'],
      highlights: {
        SHIP: '整柜海运，恒温 15~25℃，提单号 MSCU-2026-771230',
        ARRIVE: '到港申报，随附新西兰初级产业部卫生证书',
        INSPECT: '海关抽样送检，蛋白质、微生物、标签标识全部合格',
        RELEASE: '放行编号 JK-2026-1115-012',
        WAREHOUSE: '入保税仓 B-01-08 库位，库存 3600 罐',
        SHELF: '上架母婴跨境体验店，扫码可查看新西兰原产地证书',
      },
    },
    {
      input: {
        productId: 'FTZ-2026-0006',
        name: '意大利特级初榨橄榄油',
        brand: 'Frantoio Oro',
        originCountry: '意大利',
        hsCode: '1509.10.00',
        batchNo: 'IT-2026-1102',
        spec: '500ml/瓶',
        importer: '海南洋浦国际贸易有限公司',
        exporter: 'Frantoio Oro S.p.A.',
        quantity: 6000,
        unit: '瓶',
        declaredValue: 540000,
        currency: 'CNY',
        productionDate: '2026-07-20',
        expiryDate: '2028-01-20',
        destPort: '洋浦港',
      },
      startDaysAgo: 8,
      steps: ['REGISTER', 'SHIP', 'ARRIVE', 'INSPECT', 'RELEASE', 'WAREHOUSE'],
      highlights: {
        SHIP: '装船启运，避光常温运输，提单号 HLCU-2026-330912',
        ARRIVE: '到港申报，随附意大利商会原产地证书',
        INSPECT: '酸度、过氧化值检测合格，标签符合国标',
        RELEASE: '放行编号 JK-2026-1118-027',
        WAREHOUSE: '入保税仓 C-02-05 库位，库存 6000 瓶',
      },
    },
    {
      input: {
        productId: 'FTZ-2026-0007',
        name: '澳大利亚麦卢卡蜂蜜 MGO 250+',
        brand: 'BeeVale',
        originCountry: '澳大利亚',
        hsCode: '0409.00.00',
        batchNo: 'AU-2026-1118',
        spec: '500g/罐',
        importer: '海南跨境食品有限公司',
        exporter: 'BeeVale Pty Ltd',
        quantity: 1800,
        unit: '罐',
        declaredValue: 720000,
        currency: 'CNY',
        productionDate: '2026-06-30',
        expiryDate: '2029-06-30',
        destPort: '洋浦港',
      },
      startDaysAgo: 1,
      steps: ['REGISTER'],
      highlights: {},
    },
  ];

  const stepDocuments = {
    REGISTER: [{ name: '商品备案信息表', fileName: 'product-registration.pdf' }],
    SHIP: [{ name: '海运提单', fileName: 'bill-of-lading.pdf' }],
    ARRIVE: [{ name: '到港申报单', fileName: 'arrival-declaration.pdf' }],
    INSPECT: [{ name: '查验记录单', fileName: 'inspection-record.pdf' }],
    RELEASE: [{ name: '电子放行通知', fileName: 'release-notice.pdf' }],
    WAREHOUSE: [{ name: '保税仓入库单', fileName: 'warehouse-receipt.pdf' }],
    SHELF: [{ name: '上架销售凭证', fileName: 'shelf-record.pdf' }],
  };

  for (const item of products) {
    service.registerProduct({
      ...item.input,
      registeredAt: at(item.startDaysAgo),
    });
    item.steps.forEach((stepKey, index) => {
      if (stepKey === 'REGISTER') return;
      service.addEvent(item.input.productId, {
        step: stepKey,
        time: at(item.startDaysAgo - index * 0.6),
        detail: item.highlights[stepKey],
        documents: (stepDocuments[stepKey] || []).map((doc) => ({
          name: doc.name,
          fileName: `${item.input.productId}-${doc.fileName}`,
          hash: docHash(`${item.input.productId}-${stepKey}-${doc.fileName}`),
        })),
      });
    });
  }

  const notarizations = [
    {
      docType: 'ORIGIN_CERT',
      title: '智利车厘子原产地证书',
      issuer: '智利农业部（SAG）',
      subjectId: 'FTZ-2026-0001',
      fileName: 'origin-cert-CL-2026-1108.pdf',
      fileHash: docHash('origin-cert-cherry'),
      issuedAt: '2026-11-06',
      orgId: 'brand',
      remark: '证明该批次车厘子原产于智利中部产区',
    },
    {
      docType: 'HEALTH_CERT',
      title: '泰国榴莲卫生检疫证书',
      issuer: '泰国农业部检疫司',
      subjectId: 'FTZ-2026-0004',
      fileName: 'health-cert-TH-2026-1115.pdf',
      fileHash: docHash('health-cert-durian'),
      issuedAt: '2026-11-12',
      orgId: 'brand',
      remark: '植物检疫合格，准予出口中国',
    },
    {
      docType: 'BILL_OF_LADING',
      title: 'SK-II 空运转关运单',
      issuer: '全日空航空货运',
      subjectId: 'FTZ-2026-0003',
      fileName: 'air-waybill-NH-2026-1108-77.pdf',
      fileHash: docHash('bill-skii'),
      issuedAt: '2026-11-09',
      orgId: 'port',
      remark: '海口美兰机场转关洋浦港',
    },
    {
      docType: 'INSPECTION_REPORT',
      title: 'a2 婴幼儿奶粉质量检测报告',
      issuer: 'SGS 新西兰检测中心',
      subjectId: 'FTZ-2026-0005',
      fileName: 'sgs-report-NZ-2026-1030.pdf',
      fileHash: docHash('inspection-a2'),
      issuedAt: '2026-11-14',
      orgId: 'brand',
      remark: '蛋白质、微生物、重金属检测均符合中国国标',
    },
    {
      docType: 'CUSTOMS_DECLARATION',
      title: '波尔多葡萄酒进口报关单',
      issuer: '洋浦海关',
      subjectId: 'FTZ-2026-0002',
      fileName: 'customs-declaration-FR-2026-1021.pdf',
      fileHash: docHash('customs-wine'),
      issuedAt: '2026-11-18',
      orgId: 'customs',
      remark: '报关单号 YPG-2026-1118-006',
    },
    {
      docType: 'RELEASE_NOTICE',
      title: '波尔多葡萄酒电子放行通知',
      issuer: '洋浦海关',
      subjectId: 'FTZ-2026-0002',
      fileName: 'release-notice-FR-2026-1021.pdf',
      fileHash: docHash('release-wine'),
      issuedAt: '2026-11-19',
      orgId: 'customs',
      remark: '放行编号 JK-2026-1119-041',
    },
    {
      docType: 'OTHER',
      title: '保税仓入库单（橄榄油）',
      issuer: '自贸港港口集团',
      subjectId: 'FTZ-2026-0006',
      fileName: 'warehouse-receipt-IT-2026-1102.pdf',
      fileHash: docHash('warehouse-oil'),
      issuedAt: '2026-11-18',
      orgId: 'port',
      remark: 'C-02-05 库位，入库 6000 瓶',
    },
    {
      docType: 'ORIGIN_CERT',
      title: '意大利橄榄油原产地证书',
      issuer: '意大利商会',
      subjectId: 'FTZ-2026-0006',
      fileName: 'origin-cert-IT-2026-1102.pdf',
      fileHash: docHash('origin-oil'),
      issuedAt: '2026-11-05',
      orgId: 'brand',
      remark: '欧盟原产地保护认证（PDO）',
    },
  ];

  for (const item of notarizations) {
    service.createNotarization(item);
  }

  return {
    products: products.length,
    notarizations: notarizations.length,
    blocks: chain.leader.height + 1,
  };
}
