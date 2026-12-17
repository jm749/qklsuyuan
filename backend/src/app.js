import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ConsortiumChain } from './chain/consortium.js';
import { createTraceabilityService } from './services/traceability.js';
import { seedDemoData } from './services/seed.js';
import { ApiError } from './errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export function createApp() {
  const dataDir = process.env.DATA_DIR || path.join(ROOT, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  if (process.env.RESET_LEDGER === '1') {
    fs.rmSync(path.join(dataDir, 'ledger.json'), { force: true });
  }

  const chain = new ConsortiumChain({ dataDir });
  const service = createTraceabilityService(chain);
  const loaded = chain.loadPersistedLedger();
  if (!loaded) {
    seedDemoData(chain, service);
    chain.persist();
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();

  api.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'ftz-chain-api',
      chainHeight: chain.leader.height,
      nodes: chain.nodes.length,
      onlineNodes: chain.nodes.filter((node) => node.online).length,
      uptimeSeconds: Math.floor(process.uptime()),
      time: Date.now(),
    });
  });

  api.get('/overview', (req, res) => {
    res.json({ ...chain.getOverview(), orgs: service.getOrgs() });
  });

  api.get('/chain/info', (req, res) => {
    const overview = chain.getOverview();
    res.json({
      ...overview.chain,
      genesis: {
        number: chain.genesis.number,
        hash: chain.genesis.hash,
        timestamp: chain.genesis.timestamp,
        txRoot: chain.genesis.txRoot,
      },
    });
  });

  api.get('/chain/validate', (req, res) => {
    res.json(chain.validateAll());
  });

  api.get('/nodes', (req, res) => {
    res.json({ items: chain.getNodeStatuses(), quorum: chain.quorum, paused: chain.paused });
  });

  api.post('/nodes/:nodeId/status', (req, res) => {
    const { online } = req.body || {};
    if (typeof online !== 'boolean') throw new ApiError('online 必须为布尔值');
    const status = chain.toggleNode(req.params.nodeId, online);
    res.json({ ok: true, node: status, overview: { nodes: chain.getNodeStatuses() } });
  });

  api.post('/consensus', (req, res) => {
    const { paused } = req.body || {};
    if (typeof paused !== 'boolean') throw new ApiError('paused 必须为布尔值');
    res.json({ ok: true, ...chain.setPaused(paused) });
  });

  api.get('/blocks', (req, res) => {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    res.json(chain.getBlocks({ nodeId: req.query.nodeId, limit, offset }));
  });

  api.get('/blocks/:number', (req, res) => {
    const number = Number(req.params.number);
    const block = chain.getBlock(number, req.query.nodeId);
    if (!block) throw new ApiError('区块不存在', 404, 'NOT_FOUND');
    res.json(block);
  });

  api.get('/transactions', (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    res.json({ items: chain.getTransactions({ limit, type: req.query.type }) });
  });

  api.get('/steps', (req, res) => {
    res.json({ items: service.getSteps() });
  });

  api.get('/orgs', (req, res) => {
    res.json({ items: service.getOrgs() });
  });

  api.get('/doc-types', (req, res) => {
    res.json({ items: service.getDocTypes() });
  });

  api.get('/products', (req, res) => {
    res.json(service.listProducts(req.query));
  });

  api.post('/products', (req, res) => {
    const receipt = service.registerProduct(req.body || {});
    res.status(201).json(receipt);
  });

  api.get('/products/:id', (req, res) => {
    res.json(service.getProduct(req.params.id));
  });

  api.post('/products/:id/events', (req, res) => {
    const receipt = service.addEvent(req.params.id, req.body || {});
    res.status(201).json(receipt);
  });

  api.get('/trace/:id', (req, res) => {
    res.json(service.getProduct(req.params.id));
  });

  api.get('/notarizations', (req, res) => {
    res.json({ items: service.listNotarizations(req.query) });
  });

  api.post('/notarizations', (req, res) => {
    const receipt = service.createNotarization(req.body || {});
    res.status(201).json(receipt);
  });

  api.post('/verify', (req, res) => {
    const hash = req.body?.hash ?? req.body?.fileHash;
    res.json(service.verifyHash(hash));
  });

  app.use('/api', api);

  const publicDir = path.resolve(__dirname, '..', 'public');
  const devDist = path.resolve(ROOT, '..', 'frontend', 'dist');
  const staticDir = fs.existsSync(publicDir) ? publicDir : devDist;
  app.use(express.static(staticDir, { maxAge: '1h', index: false }));

  app.get(/^(?!\/api).*/, (req, res, next) => {
    const indexFile = path.join(staticDir, 'index.html');
    if (fs.existsSync(indexFile)) {
      res.sendFile(indexFile);
      return;
    }
    next();
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: '接口或页面不存在' });
  });

  app.use((error, req, res, next) => {
    if (error instanceof ApiError) {
      res.status(error.status).json({ error: error.code, message: error.message });
      return;
    }
    console.error('[api-error]', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: error.message || '服务器内部错误' });
  });

  return { app, chain, service, dataDir };
}
