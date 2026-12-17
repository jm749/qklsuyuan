import crypto from 'node:crypto';

/** SHA-256 十六进制摘要 */
export function sha256(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/** 稳定序列化：递归按键名排序，保证同样的对象得到同样的哈希 */
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

export function hashObject(value) {
  return sha256(stableStringify(value));
}

/** 计算 Merkle 根，空列表返回固定哨兵哈希 */
export function merkleRoot(hashes) {
  if (!hashes || hashes.length === 0) return sha256('EMPTY_MERKLE_TREE');
  let layer = [...hashes];
  while (layer.length > 1) {
    const next = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] || left;
      next.push(sha256(`${left}${right}`));
    }
    layer = next;
  }
  return layer[0];
}

/** 生成 secp256k1 密钥对（PEM） */
export function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'secp256k1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKey, privateKey };
}

/** 由公钥推导链上地址：0x + SHA-256(SPKI DER) 后 20 字节 */
export function addressFromPublicKey(publicKeyPem) {
  const key = crypto.createPublicKey(publicKeyPem);
  const der = key.export({ type: 'spki', format: 'der' });
  return `0x${sha256(der).slice(-40)}`;
}

export function sign(data, privateKeyPem) {
  return `0x${crypto.sign('sha256', Buffer.from(data), privateKeyPem).toString('hex')}`;
}

export function verify(data, signatureHex, publicKeyPem) {
  try {
    const signature = Buffer.from(String(signatureHex || '').replace(/^0x/, ''), 'hex');
    if (!signature.length) return false;
    return crypto.verify('sha256', Buffer.from(data), publicKeyPem, signature);
  } catch {
    return false;
  }
}

export function shortHash(hash = '', head = 10, tail = 8) {
  if (!hash) return '';
  if (hash.length <= head + tail + 2) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

export function nowIso(ts = Date.now()) {
  return new Date(ts).toISOString();
}

export function formatDateTime(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
