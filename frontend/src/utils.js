export function pad(value) {
  return String(value).padStart(2, '0');
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function timeAgo(value) {
  if (!value) return '—';
  const diff = Date.now() - new Date(value).getTime();
  if (Number.isNaN(diff)) return '—';
  if (diff < 5_000) return '刚刚';
  if (diff < 60_000) return `${Math.floor(diff / 1000)} 秒前`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return `${Math.floor(diff / 86_400_000)} 天前`;
}

export function shortHash(value, head = 10, tail = 8) {
  if (!value) return '—';
  const text = String(value);
  if (text.length <= head + tail + 1) return text;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}

export function formatMoney(value, currency = 'CNY') {
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '¥';
  const number = Number(value || 0);
  return `${symbol}${number.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`;
}

export function formatNumber(value) {
  const number = Number(value || 0);
  return number.toLocaleString('zh-CN');
}

export const STATUS_META = {
  已备案: { tone: 'blue', hint: '已完成商品与报关要素备案' },
  在途: { tone: 'cyan', hint: '货物已启运，正在跨境运输途中' },
  已申报: { tone: 'violet', hint: '已向海关提交到港申报' },
  查验中: { tone: 'amber', hint: '海关正在实施查验' },
  已放行: { tone: 'teal', hint: '海关查验合格并放行' },
  保税仓储: { tone: 'emerald', hint: '货物已入保税仓存储' },
  在售: { tone: 'emerald', hint: '已上架销售，可扫码溯源' },
};

export const ORG_TONE = {
  customs: '#38bdf8',
  port: '#34d399',
  brand: '#a78bfa',
};

export const COUNTRY_FLAG = {
  智利: '🇨🇱',
  法国: '🇫🇷',
  日本: '🇯🇵',
  泰国: '🇹🇭',
  新西兰: '🇳🇿',
  意大利: '🇮🇹',
  澳大利亚: '🇦🇺',
  中国: '🇨🇳',
  韩国: '🇰🇷',
  德国: '🇩🇪',
  美国: '🇺🇸',
};

export function countryFlag(country) {
  return COUNTRY_FLAG[country] || '🌐';
}

export function categoryIcon(product = {}) {
  const text = `${product.name || ''}${product.brand || ''}`;
  if (/酒|wine|葡萄酒/i.test(text)) return '🍷';
  if (/奶粉|婴儿|a2|milk/i.test(text)) return '🍼';
  if (/榴莲|车厘子|果|水果|cherry|durian/i.test(text)) return '🍒';
  if (/橄榄油|油|oil/i.test(text)) return '🫒';
  if (/蜂蜜|honey/i.test(text)) return '🍯';
  if (/美妆|精华|SK-II|护肤/i.test(text)) return '🧴';
  if (/保健|维|health/i.test(text)) return '💊';
  if (/海鲜|鱼|虾|crab/i.test(text)) return '🦐';
  if (/咖啡|coffee/i.test(text)) return '☕';
  return '📦';
}

export async function sha256File(file) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function sha256Text(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function classNames(...names) {
  return names.filter(Boolean).join(' ');
}
