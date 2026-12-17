import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from './Icon.jsx';
import { api } from '../api.js';
import { formatNumber, shortHash, formatTime } from '../utils.js';

const NAV = [
  { to: '/', label: '总览驾驶舱', icon: 'dashboard', exact: true },
  { to: '/products', label: '商品溯源', icon: 'box' },
  { to: '/register', label: '商品备案', icon: 'plus' },
  { to: '/flow', label: '流转上链', icon: 'flow' },
  { to: '/notarizations', label: '存证中心', icon: 'certificate' },
  { to: '/explorer', label: '链浏览器', icon: 'layers' },
  { to: '/nodes', label: '联盟节点', icon: 'network' },
];

function pageTitle(pathname) {
  if (pathname === '/') return { title: '总览驾驶舱', desc: '三节点联盟链运行态势与跨境商品全链路概览' };
  if (pathname.startsWith('/products/')) return { title: '溯源详情', desc: '商品全生命周期链上记录与存证核验' };
  if (pathname.startsWith('/products')) return { title: '商品溯源', desc: '检索跨境商品，查看可验证的全链路溯源信息' };
  if (pathname.startsWith('/register')) return { title: '商品备案', desc: '向联盟链提交商品与原产地信息，完成链上备案' };
  if (pathname.startsWith('/flow')) return { title: '流转上链', desc: '按业务顺序推进程碑，每一环节由对应联盟节点签名上链' };
  if (pathname.startsWith('/notarizations')) return { title: '存证中心', desc: '单证材料哈希上链、链上核验与防篡改证明' };
  if (pathname.startsWith('/explorer')) return { title: '链浏览器', desc: '查看三节点账本、区块、交易与背书签名' };
  if (pathname.startsWith('/nodes')) return { title: '联盟节点', desc: '联盟成员治理、节点状态与共识运行控制' };
  return { title: '自贸港跨境溯源', desc: '' };
}

export default function Layout() {
  const location = useLocation();
  const [overview, setOverview] = useState(null);
  const [offline, setOffline] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const timer = useRef(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const data = await api.overview();
        if (alive) {
          setOverview(data);
          setOffline(false);
        }
      } catch {
        if (alive) setOffline(true);
      }
    }
    load();
    timer.current = setInterval(load, 6000);
    const tick = setInterval(() => setClock(new Date()), 1000);
    return () => {
      alive = false;
      clearInterval(timer.current);
      clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  const meta = pageTitle(location.pathname);
  const chain = overview?.chain;
  const nodes = overview?.nodes || [];
  const onlineNodes = nodes.filter((node) => node.online).length;
  const consensusOk = chain?.consensusAvailable && !offline;

  const statusPills = useMemo(
    () => [
      {
        key: 'height',
        label: '当前块高',
        value: chain ? `#${formatNumber(chain.height)}` : '—',
        tone: 'cyan',
      },
      {
        key: 'nodes',
        label: '在线节点',
        value: `${onlineNodes}/3`,
        tone: onlineNodes === 3 ? 'emerald' : onlineNodes >= 2 ? 'amber' : 'rose',
      },
      {
        key: 'consensus',
        label: '共识状态',
        value: offline ? '连接中断' : consensusOk ? '正常出块' : '共识受限',
        tone: offline ? 'rose' : consensusOk ? 'emerald' : 'amber',
      },
    ],
    [chain, onlineNodes, consensusOk, offline],
  );

  return (
    <div className="app-shell">
      <aside className={`sidebar ${navOpen ? 'sidebar-open' : ''}`}>
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Icon name="layers" size={22} />
          </span>
          <span className="brand-text">
            <strong>FTZ · CHAIN</strong>
            <small>自贸港跨境溯源联盟链</small>
          </span>
        </Link>

        <div className="side-section-label">业务控制台</div>
        <nav className="nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.exact}
              className={({ isActive }) => `nav-item ${isActive ? 'nav-active' : ''}`}
            >
              <span className="nav-icon">
                <Icon name={item.icon} size={18} />
              </span>
              <span>{item.label}</span>
              {item.to === '/explorer' && chain ? <em className="nav-tag">#{chain.height}</em> : null}
            </NavLink>
          ))}
        </nav>

        <div className="side-divider" />
        <div className="side-section-label">联盟链信息</div>
        <div className="side-meta">
          <div className="side-meta-row">
            <span>链标识</span>
            <code>{chain?.chainId || 'ftz-hainan-1024'}</code>
          </div>
          <div className="side-meta-row">
            <span>共识机制</span>
            <strong>PoA · 2/3 背书</strong>
          </div>
          <div className="side-meta-row">
            <span>哈希 / 签名</span>
            <strong>SHA-256 / ECDSA</strong>
          </div>
          <div className="side-meta-row">
            <span>创世块</span>
            <code title={chain?.genesisHash}>{shortHash(chain?.genesisHash, 8, 6)}</code>
          </div>
        </div>

        <div className="side-footer">
          <span className={`pulse-dot ${consensusOk ? 'pulse-ok' : 'pulse-warn'}`} />
          <div>
            <strong>{offline ? '接口连接中断' : consensusOk ? '联盟网络运行中' : '共识能力受限'}</strong>
            <small>{chain ? `最新出块 ${formatTime(chain.lastBlockTime)}` : '正在连接节点…'}</small>
          </div>
        </div>
      </aside>

      {navOpen ? <div className="nav-mask" onClick={() => setNavOpen(false)} /> : null}

      <div className="main-area">
        <header className="topbar">
          <button type="button" className="icon-btn menu-btn" onClick={() => setNavOpen((value) => !value)} aria-label="菜单">
            <Icon name="menu" size={20} />
          </button>
          <div className="topbar-title">
            <h1>{meta.title}</h1>
            <p>{meta.desc}</p>
          </div>
          <div className="topbar-right">
            <div className="status-pills">
              {statusPills.map((pill) => (
                <span key={pill.key} className={`status-pill pill-${pill.tone}`}>
                  <i />
                  <span className="pill-label">{pill.label}</span>
                  <strong>{pill.value}</strong>
                </span>
              ))}
            </div>
            <div className="clock-box">
              <Icon name="clock" size={15} />
              <span>{clock.toLocaleTimeString('zh-CN', { hour12: false })}</span>
            </div>
          </div>
        </header>

        <main className="content">
          <Outlet context={{ overview, offline, refreshOverview: () => api.overview().then(setOverview) }} />
        </main>
      </div>
    </div>
  );
}
