import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || path.resolve(__dirname, '..', 'data');
fs.rmSync(path.join(dataDir, 'ledger.json'), { force: true });
console.log(`已清除本地账本: ${path.join(dataDir, 'ledger.json')}，下次启动将重新初始化演示数据`);
