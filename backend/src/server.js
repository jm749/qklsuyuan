import { createApp } from './app.js';

const port = Number(process.env.PORT) || 8000;
const { app, chain, dataDir } = createApp();

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`[ftz-chain] API & web listening on http://0.0.0.0:${port}`);
  console.log(`[ftz-chain] data dir: ${dataDir}`);
  console.log(`[ftz-chain] consortium nodes: ${chain.nodes.length}, quorum: ${chain.quorum}, height: ${chain.leader.height}`);
});

function shutdown() {
  chain.persist();
  chain.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
