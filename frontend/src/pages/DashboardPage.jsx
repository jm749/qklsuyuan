import { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Badge, useToast } from '../components/ui.jsx';
import { api } from '../api.js';
import { formatNumber, formatTime, timeAgo, shortHash, countryFlag, STATUS_META } from '../utils.js';

function HeroNetwork({ nodes = [] }) {
  const positions = [
    { x: 48, y: 44 },
    { x: 272, y: 58 },
    { x: 160, y: 168 },
  ];
  return (
    <svg className="hero-network" viewBox="0 0 320 220" role="img" aria-label="三节点联盟链拓扑">
      <defs>
        <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      <g className="net-links" stroke="url(#lineGrad)" strokeWidth="1.2" fill="none">
        <path d="M48 44 272 58" />
        <path d="M48 44 160 168" />
        <path d="M272 58 160 168" />
      </g>
      <circle cx="160" cy="90" r="32" className="net-core" />
      <text x="160" y="86" className="net-core-label" textAnchor="middle">BLOCK</text>
      <text x="160" y="102" className="net-core-sub" textAnchor="middle">2/3 背书</text>
      {positions.map((pos, index) => {
        const node = nodes[index];
        return (
          <g key={index} className="net-node">
            <circle cx={pos.x} cy={pos.y} r="19" className={`net-node-ring ring-${index}`} />
            <circle cx={pos.x} cy={pos.y} r="5" className="net-node-dot" />
            <text x={pos.x} y={pos.y + 36} textAnchor="middle" className="net-node-label">
              {node?.shortName || ['海关', '港口', '品牌方'][index]}
            </text>
            <text x={pos.x} y={pos.y + 50} textAnchor="middle" className="net-node-sub">
              #{node?.height ?? 0}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ActivityChart({ blocks = [] }) {
  const data = useMemo(() => [...blocks].reverse().slice(-24), [blocks]);
  if (data.length < 2) return <div className="chart-empty">正在采集链上活动…</div>;
  const width = 640;
  const height = 190;
  const padX = 20;
  const padY = 24;
  const max = Math.max(1, ...data.map((block) => block.txCount));
  const points = data.map((block, index) => {
    const x = padX + (index / (data.length - 1)) * (width - padX * 2);
    const y = height - padY - (block.txCount / max) * (height - padY * 2);
    return { x, y, block };
  });
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const area = `${line} L${points[points.length - 1].x},${height - padY} L${points[0].x},${height - padY} Z`;
  return (
    <svg className="activity-chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="lineStroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2dd4bf" />
          <stop offset="100%" stopColor="#60a5fa" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((ratio) => (
        <line
          key={ratio}
          x1={padX}
          x2={width - padX}
          y1={padY + ratio * (height - padY * 2)}
          y2={padY + ratio * (height - padY * 2)}
          className="chart-grid-line"
        />
      ))}
      <path d={area} fill="url(#areaFill)" />
      <path d={line} fill="none" stroke="url(#lineStroke)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((point) => (
        <circle key={point.block.number} cx={point.x} cy={point.y} r="2.6" className="chart-dot">
          <title>
            #{point.block.number} · {point.block.txCount} 笔交易
          </title>
        </circle>
      ))}
    </svg>
  );
}

function StatCard({ icon, label, value, suffix, hint, tone = 'cyan', trend }) {
  return (
    <div className={`stat-card tone-${tone}`}>
      <div className="stat-card-top">
        <span className="stat-icon">
          <Icon name={icon} size={19} />
        </span>
        {trend ? <span className="stat-trend">{trend}</span> : null}
      </div>
      <div className="stat-value">
        {value}
        {suffix ? <em>{suffix}</em> : null}
      </div>
      <div className="stat-label">{label}</div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  );
}

export default function DashboardPage() {
  const { overview: contextOverview, refreshOverview } = useOutletContext();
  const [overview, setOverview] = useState(contextOverview);
  const [blocks, setBlocks] = useState([]);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState(null);
  const [busyNode, setBusyNode] = useState('');
  const [pausing, setPausing] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (contextOverview) setOverview(contextOverview);
  }, [contextOverview]);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const [data, blockData] = await Promise.all([api.overview(), api.blocks({ limit: 24 })]);
        if (!alive) return;
        setOverview(data);
        setBlocks(blockData.items || []);
      } catch {
        /* Layout 顶部会显示连接状态 */
      }
    }
    load();
    const timer = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const nodes = overview?.nodes || [];
  const chain = overview?.chain;
  const stats = overview?.stats || {};
  const onlineNodes = nodes.filter((node) => node.online).length;

  async function toggleNode(node) {
    setBusyNode(node.nodeId);
    try {
      await api.toggleNode(node.nodeId, !node.online);
      await refreshOverview();
      setOverview(await api.overview());
      toast.success(`${node.shortName}节点已${node.online ? '下线' : '恢复上线'}`, node.online ? '在线节点减少，注意 2/3 法定人数' : '已自动同步缺失区块');
    } catch (error) {
      toast.error('节点操作失败', error.message);
    } finally {
      setBusyNode('');
    }
  }

  async function toggleConsensus() {
    if (!chain) return;
    setPausing(true);
    try {
      await api.setConsensus(!chain.paused);
      setOverview(await api.overview());
      toast.info(chain.paused ? '共识已恢复' : '共识已暂停', chain.paused ? '轮值出块重新开始' : '演示共识失效：交易将进入等待');
    } catch (error) {
      toast.error('操作失败', error.message);
    } finally {
      setPausing(false);
    }
  }

  async function validate() {
    setValidating(true);
    try {
      const result = await api.validateChain();
      setValidation(result);
      if (result.valid) toast.success('全链校验通过', `3 个节点账本哈希一致，共校验 ${result.nodes?.[0]?.blocks ?? 0} 个区块`);
      else toast.error('账本校验未通过', '请查看节点校验明细');
    } catch (error) {
      toast.error('校验失败', error.message);
    } finally {
      setValidating(false);
    }
  }

  const statusEntries = Object.entries(stats.byStatus || {});
  const statusTotal = statusEntries.reduce((sum, [, count]) => sum + count, 0) || 1;

  return (
    <div className="page-stack">
      <section className="hero-band">
        <div className="hero-copy">
          <span className="eyebrow">CONSORTIUM CHAIN · LIVE</span>
          <h2>
            三节点联盟链，让每一件跨境商品
            <span className="grad-text"> 来源可查、去向可追、责任可究</span>
          </h2>
          <p>
            海关、港口、品牌方三方共建联盟链，商品备案、启运、申报、查验、放行、仓储、上架全流程上链；
            关键单证以 SHA-256 摘要存证，任何篡改都会导致链上校验失败。
          </p>
          <div className="hero-tags">
            <span>SHA-256</span>
            <span>ECDSA secp256k1</span>
            <span>Merkle Tree</span>
            <span>PoA 轮值</span>
            <span>2/3 背书</span>
          </div>
          <div className="hero-actions">
            <Link to="/products" className="btn btn-primary">
              <Icon name="scan" size={17} />
              进入溯源查询
            </Link>
            <Link to="/register" className="btn btn-ghost">
              <Icon name="plus" size={17} />
              商品备案
            </Link>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-visual-head">
            <span className="pulse-dot pulse-ok" />
            <span>联盟网络拓扑</span>
            <Badge tone={onlineNodes >= 2 ? 'emerald' : 'rose'}>{onlineNodes}/3 节点在线</Badge>
          </div>
          <HeroNetwork nodes={nodes} />
          <div className="hero-visual-foot">
            <div>
              <small>共识机制</small>
              <strong>PoA · 2/3 背书</strong>
            </div>
            <div>
              <small>最新出块</small>
              <strong>{chain ? formatTime(chain.lastBlockTime) : '—'}</strong>
            </div>
            <div>
              <small>平均 TPS</small>
              <strong>{chain?.tps ?? 0}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="stat-grid">
        <StatCard
          icon="box"
          tone="cyan"
          label="链上溯源商品"
          value={formatNumber(stats.products)}
          suffix=" 件"
          hint={`覆盖 ${stats.countries || 0} 个原产国 / 地区`}
          trend={`${stats.onSale || 0} 件在售`}
        />
        <StatCard
          icon="flow"
          tone="violet"
          label="全流程上链环节"
          value={formatNumber(stats.events)}
          suffix=" 条"
          hint={`在途 ${stats.inTransit || 0} · 已放行 ${stats.cleared || 0}`}
          trend="7 环节闭环"
        />
        <StatCard
          icon="certificate"
          tone="amber"
          label="存证单证材料"
          value={formatNumber(stats.notarizations)}
          suffix=" 份"
          hint="原产地证 / 卫生证 / 提单 / 报关单"
          trend="哈希上链"
        />
        <StatCard
          icon="layers"
          tone="emerald"
          label="联盟链当前块高"
          value={formatNumber(chain?.height)}
          hint={`累计 ${formatNumber(chain?.txCount)} 笔交易 · ${chain?.onlineNodes ?? 0}/3 节点`}
          trend={chain?.paused ? '共识暂停' : '正常出块'}
        />
      </section>

      <section className="dash-grid">
        <div className="card chart-card">
          <div className="card-head">
            <div>
              <h3>链上活动趋势</h3>
              <p>最近 {blocks.length} 个区块的交易数量，越高代表溯源与存证业务越活跃</p>
            </div>
            <Badge tone="cyan" dot>实时</Badge>
          </div>
          <ActivityChart blocks={blocks} />
          <div className="chart-foot">
            <span>区块高度 #{chain?.height ?? '—'}</span>
            <span>最近出块 {chain ? timeAgo(chain.lastBlockTime) : '—'}</span>
            <span>待共识交易 {chain?.pendingTxs ?? 0} 笔</span>
          </div>
        </div>

        <div className="card consensus-card">
          <div className="card-head">
            <div>
              <h3>共识与账本</h3>
              <p>任一时刻至少 2 个节点在线才能出块</p>
            </div>
            <Badge tone={chain?.consensusAvailable ? 'emerald' : 'rose'}>{chain?.consensusAvailable ? '共识正常' : '共识受限'}</Badge>
          </div>

          <div className="quorum-visual">
            {nodes.map((node) => (
              <button
                key={node.nodeId}
                type="button"
                className={`quorum-node ${node.online ? 'quorum-online' : 'quorum-offline'}`}
                style={{ '--org-color': node.color }}
                onClick={() => toggleNode(node)}
                disabled={busyNode === node.nodeId}
                title={node.online ? '点击模拟节点离线' : '点击恢复节点'}
              >
                <span className="quorum-ring">
                  <Icon name={node.orgId === 'customs' ? 'shield' : node.orgId === 'port' ? 'anchor' : 'globe'} size={18} />
                </span>
                <strong>{node.shortName}</strong>
                <small>#{node.height}</small>
                <i className="quorum-state">{node.online ? '在线' : '离线'}</i>
              </button>
            ))}
          </div>

          <div className="consensus-metrics">
            <div>
              <small>法定人数</small>
              <strong>{chain?.quorum ?? 2} / 3</strong>
            </div>
            <div>
              <small>输出块高</small>
              <strong>#{formatNumber(chain?.height)}</strong>
            </div>
            <div>
              <small>最新区块</small>
              <strong className="mono">{shortHash(chain?.lastBlockHash, 8, 6)}</strong>
            </div>
          </div>

          {chain?.lastConsensusError ? (
            <div className="inline-alert">
              <Icon name="alert" size={15} />
              <span>{chain.lastConsensusError}</span>
            </div>
          ) : null}

          <div className="consensus-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={toggleConsensus} disabled={pausing}>
              <Icon name={chain?.paused ? 'play' : 'pause'} size={15} />
              {chain?.paused ? '恢复共识' : '暂停共识'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={validate} disabled={validating}>
              <Icon name="shield" size={15} />
              {validating ? '校验中…' : '校验全链'}
            </button>
          </div>

          {validation ? (
            <div className={`validate-panel ${validation.valid ? 'validate-ok' : 'validate-bad'}`}>
              <div className="validate-head">
                <Icon name={validation.valid ? 'checkCircle' : 'alert'} size={16} />
                <strong>{validation.valid ? '全链校验通过' : '链上数据存在异常'}</strong>
              </div>
              <div className="validate-grid">
                {validation.nodes?.map((node) => (
                  <span key={node.nodeId} className="validate-item">
                    <i className={node.valid ? 'dot-ok' : 'dot-bad'} />
                    {node.orgName?.replace(/（.*）/, '')} · {node.blocks} 块
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="dash-grid">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>最近上链动态</h3>
              <p>由对应联盟节点签名并经 2/3 背书后写入区块</p>
            </div>
            <Link to="/explorer" className="link-btn">
              查看链浏览器 <Icon name="chevronRight" size={14} />
            </Link>
          </div>
          <div className="event-list">
            {(overview?.recentEvents || []).map((event) => (
              <Link to={`/products/${event.productId}`} key={event.txHash} className="event-item">
                <span className="event-icon">{event.icon}</span>
                <div className="event-main">
                  <div className="event-line">
                    <strong>{event.productName}</strong>
                    <span className="event-step">{event.label}</span>
                  </div>
                  <div className="event-sub">
                    <span>{event.orgName}</span>
                    <span>·</span>
                    <span>区块 #{event.blockNumber}</span>
                    <span>·</span>
                    <span>{timeAgo(event.time)}</span>
                  </div>
                </div>
                <span className="event-hash mono">{shortHash(event.txHash, 8, 6)}</span>
              </Link>
            ))}
            {(overview?.recentEvents || []).length === 0 ? <div className="chart-empty">暂无上链动态</div> : null}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h3>商品状态分布</h3>
              <p>全链路各节点当前所处的业务状态</p>
            </div>
            <Badge tone="violet">{statusTotal} 件</Badge>
          </div>
          <div className="status-bar">
            {statusEntries.map(([status, count]) => (
              <span
                key={status}
                className={`status-seg seg-${STATUS_META[status]?.tone || 'blue'}`}
                style={{ flex: count }}
                title={`${status} ${count} 件`}
              />
            ))}
          </div>
          <div className="status-legend">
            {statusEntries.map(([status, count]) => (
              <div key={status} className="status-legend-item">
                <i className={`legend-dot seg-${STATUS_META[status]?.tone || 'blue'}`} />
                <span>{status}</span>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
          <div className="country-block">
            <div className="country-title">原产地覆盖</div>
            <div className="country-chips">
              {(stats.countryList || []).map((country) => (
                <span key={country} className="country-chip">
                  {countryFlag(country)} {country}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
