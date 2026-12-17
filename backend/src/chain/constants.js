/** 联盟链三个业务方 —— 三个节点 */
export const ORGS = [
  {
    id: 'customs',
    nodeId: 'node-customs',
    nodeName: 'Node-海关',
    orgName: '洋浦海关（监管方）',
    shortName: '海关',
    role: '监管方',
    color: '#38bdf8',
    icon: 'shield',
    host: '127.0.0.1',
    port: 7101,
    description: '负责口岸申报受理、查验、放行与监管类存证上链',
  },
  {
    id: 'port',
    nodeId: 'node-port',
    nodeName: 'Node-港口',
    orgName: '自贸港港口集团（运营方）',
    shortName: '港口',
    role: '运营方',
    color: '#34d399',
    icon: 'anchor',
    host: '127.0.0.1',
    port: 7102,
    description: '负责到港作业、保税仓储、上架销售等物流环节上链',
  },
  {
    id: 'brand',
    nodeId: 'node-brand',
    nodeName: 'Node-品牌方',
    orgName: '跨境品牌方（发起方）',
    shortName: '品牌方',
    role: '发起方',
    color: '#a78bfa',
    icon: 'globe',
    host: '127.0.0.1',
    port: 7103,
    description: '负责商品备案、原产地与质量证明等源头信息上链',
  },
];

export const CHAIN_CONFIG = {
  name: '海南自贸港跨境商品溯源联盟链',
  chainId: 'ftz-hainan-1024',
  groupId: 'group-1',
  version: '1.0.0',
  consensus: 'PoA 轮值出块 + 2/3 节点背书',
  hashAlgorithm: 'SHA-256',
  signatureAlgorithm: 'ECDSA secp256k1',
  blockInterval: 10 * 1000,
  maxTxPerBlock: 20,
};

/** 溯源业务全流程（完整闭环） */
export const STEPS = [
  {
    key: 'REGISTER',
    label: '商品备案',
    orgId: 'brand',
    icon: '📋',
    status: '已备案',
    location: '海外原产地',
    description: '品牌方提交商品、批次、原产地与报关要素，完成链上备案',
  },
  {
    key: 'SHIP',
    label: '海外启运',
    orgId: 'brand',
    icon: '🚢',
    status: '在途',
    location: '起运港',
    description: '货物装船启运，登记提单号与集装箱信息',
  },
  {
    key: 'ARRIVE',
    label: '到港申报',
    orgId: 'port',
    icon: '🛃',
    status: '已申报',
    location: '自贸港口岸',
    description: '港口方向海关提交到港申报，生成申报单存证',
  },
  {
    key: 'INSPECT',
    label: '海关查验',
    orgId: 'customs',
    icon: '🔍',
    status: '查验中',
    location: '海关查验区',
    description: '海关实施单证审核与现场查验，查验结果上链',
  },
  {
    key: 'RELEASE',
    label: '海关放行',
    orgId: 'customs',
    icon: '✅',
    status: '已放行',
    location: '自贸港口岸',
    description: '查验合格，海关签发电子放行指令并存证',
  },
  {
    key: 'WAREHOUSE',
    label: '保税仓储',
    orgId: 'port',
    icon: '🏬',
    status: '保税仓储',
    location: '保税仓',
    description: '货物入保税仓，登记库位、温控与库存数量',
  },
  {
    key: 'SHELF',
    label: '上架销售',
    orgId: 'port',
    icon: '🛒',
    status: '在售',
    location: '免税/跨境商品体验店',
    description: '商品上架销售，消费者扫码即可查询全链路溯源信息',
  },
];

export const STEP_MAP = Object.fromEntries(STEPS.map((step) => [step.key, step]));

export const STEP_STATUS = Object.fromEntries(STEPS.map((step) => [step.key, step.status]));

/** 存证单据类型 */
export const DOC_TYPES = [
  { key: 'ORIGIN_CERT', label: '原产地证书' },
  { key: 'HEALTH_CERT', label: '卫生检疫证书' },
  { key: 'BILL_OF_LADING', label: '海运提单' },
  { key: 'INSPECTION_REPORT', label: '质量检测报告' },
  { key: 'CUSTOMS_DECLARATION', label: '报关单' },
  { key: 'RELEASE_NOTICE', label: '放行通知' },
  { key: 'OTHER', label: '其他存证材料' },
];

export const DOC_TYPE_MAP = Object.fromEntries(DOC_TYPES.map((item) => [item.key, item.label]));
