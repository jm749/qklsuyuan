import fs from 'node:fs';
import path from 'node:path';
import { addressFromPublicKey, generateKeyPair } from './crypto.js';
import { ORGS } from './constants.js';

/**
 * 读取或生成三个联盟节点的身份密钥（ECDSA secp256k1）。
 * 节点私钥仅保存在 data/keys.json，不进入链上数据。
 */
export function loadOrCreateNodeKeys(dataDir) {
  const file = path.join(dataDir, 'keys.json');
  let store = null;
  try {
    if (fs.existsSync(file)) {
      store = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch {
    store = null;
  }

  let changed = false;
  if (!store || !store.nodes) {
    store = { createdAt: Date.now(), nodes: {} };
    changed = true;
  }

  for (const org of ORGS) {
    const existing = store.nodes[org.id];
    if (!existing || !existing.privateKey || !existing.publicKey) {
      const keys = generateKeyPair();
      store.nodes[org.id] = {
        orgId: org.id,
        publicKey: keys.publicKey,
        privateKey: keys.privateKey,
        address: addressFromPublicKey(keys.publicKey),
      };
      changed = true;
    }
  }

  if (changed) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(store, null, 2));
  }

  return store.nodes;
}
