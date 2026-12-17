import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Badge, CopyButton, HashLink, ProgressBar, useToast } from '../components/ui.jsx';
import { api } from '../api.js';
import { formatDateTime, formatNumber, formatTime, shortHash } from '../utils.js';

const ORG_ICON = { customs: 'shield', port: 'anchor', brand: 'globe' };

export default function NodesPage() {
  const [overview, setOverview] = useState(null);
  const [busy, setBusy] = useState('');
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState(null);
  const [pausing, setPausing] = useState(false);
  const toast = useToast();

  async function load() {
    try {
      setOverview(await api.overview());
    } catch (error) {
      toast.error('读取联盟节点失败', error.message);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggle(node) {
    setBusy(node.nodeId);
    try {
      await api.toggleNode(node.nodeId, !node.online);
      await load();
      toast.success(`${node.orgName} ${node.online ? '已模拟下线' : '已恢复在线'}`, node.online ? '联盟进入 2/3 临界状态，仍可出块' : '已自动同步缺失区块');
    } catch (error) {
      toast.error('节点操作失败', error.message);
    } finally {
      setBusy('');
    }
  }

  async function toggleConsensus() {
    if (!overview) return;
    setPausing(true);
    try {
      await api.setConsensus(!overview.chain.paused);
      await load();
      toast.info(overview.chain.paused ? '共识已恢复' : '共识已暂停', overview.chain.paused ? '联盟重新开始轮值出块' : '用于演示共识失效：交易将滞留待处理');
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
      toast[result.valid ? 'success' : 'error'](result.valid ? '三节点账本一致' : '账本校验异常');
    } catch (error) {
      toast.error('校验失败', error.message);
    } finally {
      setValidating(false);
    }
  }

  const chain = overview?.chain;
  const nodes = overview?.nodes || [];
  const online = nodes.filter((node) => node.online).length;

  return (
    <div className="page-stack">
      <section className="consortium-banner">
        <div className="consortium-copy">
          <span className="eyebrow">CONSORTIUM GOVERNANCE</span>
          <h2>海关 · 港口 · 品牌方共建的三节点联盟链</h2>
          <p>
            三个业务方各运行一个独立节点，各自持有完整账本副本与机构私钥。交易需经对应机构签名，
            并由至少 2 个节点背书后才会提交，任何单方无法篡改历史记录。
          </p>
          <div className="consortium-tags">
            <span><i className="dot-ok" /> 在线节点 {online}/3</span>
            <span><i className={chain?.consensusAvailable ? 'dot-ok' : 'dot-bad'} /> {chain?.consensusAvailable ? '共识可用' : '共识受限'}</span>
            <span><i className="dot-ok" /> 法定人数 {chain?.quorum}/3</span>
          </div>
        </div>
        <div className="consortium-diagram">
          <div className="diagram-api">
            <Icon name="scan" size={18} />
            <span>溯源 API</span>
          </div>
          <div className="diagram-lines">
            <span /><span /><span />
          </div>
          <div className="diagram-nodes">
            {nodes.map((node) => (
              <div key={node.nodeId} className={`diagram-node ${node.online ? '' : 'diagram-node-offline'}`} style={{ '--org-color': node.color }}>
                <Icon name={ORG_ICON[node.orgId]} size={17} />
                <strong>{node.shortName}</strong>
                <small>#{node.height}</small>
              </div>
            ))}
          </div>
          <div className="diagram-quorum">
            <Icon name="checkCircle" size={14} />
            2/3 背书后出块
          </div>
        </div>
      </section>

      <section className="node-grid">
        {nodes.map((node) => (
          <article key={node.nodeId} className={`node-card ${node.online ? '' : 'node-card-offline'}`} style={{ '--org-color': node.color }}>
            <div className="node-card-head">
              <span className="node-card-icon">
                <Icon name={ORG_ICON[node.orgId]} size={22} />
              </span>
              <div className="node-card-title">
                <strong>{node.orgName}</strong>
                <small>{node.nodeName} · {node.role}</small>
              </div>
              <Badge tone={node.online ? (node.lag > 0 ? 'amber' : 'emerald') : 'rose'} dot>
                {node.statusText}
              </Badge>
            </div>

            <div className="node-height">
              <div>
                <small>账本高度</small>
                <strong>#{formatNumber(node.height)}</strong>
              </div>
              <div>
                <small>最近出块</small>
                <strong>{formatTime(node.lastBlockTime)}</strong>
              </div>
              <div>
                <small>交易池</small>
                <strong>{node.mempool}</strong>
              </div>
            </div>

            <div className="node-sync">
              <div className="node-sync-head">
                <span>区块同步</span>
                <span>{node.syncPercent}%</span>
              </div>
              <ProgressBar value={node.syncPercent} tone={node.online ? 'teal' : 'rose'} />
            </div>

            <div className="node-rows">
              <div><span>链上地址</span><HashLink value={node.address} chars={[12, 8]} /></div>
              <div><span>最新区块</span><HashLink value={node.headHash} chars={[12, 8]} /></div>
              <div><span>节点端口</span><code>{node.host}:{node.port}</code></div>
              <div><span>本地状态</span><strong>{node.stateProducts} 商品 / {node.stateNotarizations} 存证</strong></div>
            </div>

            <div className="node-card-foot">
              <div className="node-keys">
                <Icon name="hash" size={13} />
                <span className="mono">ECDSA secp256k1</span>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${node.online ? 'btn-danger-ghost' : 'btn-primary-ghost'}`}
                onClick={() => toggle(node)}
                disabled={busy === node.nodeId}
              >
                <Icon name="power" size={14} />
                {node.online ? '模拟下线' : '恢复上线'}
              </button>
            </div>
          </article>
        ))}
      </section>

      <div className="nodes-layout">
        <section className="card">
          <div className="card-head">
            <div>
              <h3>联盟链运行参数</h3>
              <p>链配置、共识与密码学参数</p>
            </div>
            <Badge tone="cyan">v{chain?.version || '1.0.0'}</Badge>
          </div>
          <div className="param-grid">
            <div><small>链名称</small><strong>{chain?.name || '—'}</strong></div>
            <div><small>Chain ID</small><strong className="mono">{chain?.chainId}</strong></div>
            <div><small>群组</small><strong className="mono">{chain?.groupId}</strong></div>
            <div><small>共识机制</small><strong>{chain?.consensus}</strong></div>
            <div><small>哈希算法</small><strong>{chain?.hashAlgorithm}</strong></div>
            <div><small>签名算法</small><strong>{chain?.signatureAlgorithm}</strong></div>
            <div><small>出块间隔</small><strong>{chain?.blockInterval ? `${chain.blockInterval / 1000} 秒` : '—'}</strong></div>
            <div><small>背书法定人数</small><strong>{chain?.quorum} / {chain?.totalNodes}</strong></div>
            <div><small>累计交易</small><strong>{formatNumber(chain?.txCount)} 笔</strong></div>
            <div><small>共识失败次数</small><strong>{chain?.consensusFailures ?? 0}</strong></div>
          </div>
          <div className="genesis-box">
            <small>创世区块哈希</small>
            <HashLink value={chain?.genesisHash} chars={[30, 20]} />
            <span className="muted">创世时间 {formatDateTime(overview?.recentBlocks?.slice(-1)?.[0]?.timestamp || chain?.lastBlockTime)}</span>
          </div>
        </section>

        <aside className="nodes-side">
          <section className="card">
            <div className="card-head">
              <div>
                <h3>共识运行控制</h3>
                <p>用于答辩演示节点故障与共识失效</p>
              </div>
            </div>
            <div className="control-list">
              <div className="control-item">
                <div>
                  <strong>暂停 / 恢复出块</strong>
                  <small>暂停后交易进入等待，恢复后自动打包</small>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={toggleConsensus} disabled={pausing}>
                  <Icon name={chain?.paused ? 'play' : 'pause'} size={14} />
                  {chain?.paused ? '恢复' : '暂停'}
                </button>
              </div>
              <div className="control-item">
                <div>
                  <strong>校验三节点账本</strong>
                  <small>重算哈希链、Merkle 根与全部背书签名</small>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={validate} disabled={validating}>
                  <Icon name="shield" size={14} />
                  {validating ? '校验中' : '执行'}
                </button>
              </div>
            </div>
            {chain?.lastConsensusError ? (
              <div className="inline-alert"><Icon name="alert" size={15} /><span>{chain.lastConsensusError}</span></div>
            ) : null}
            {validation ? (
              <div className={`validate-panel ${validation.valid ? 'validate-ok' : 'validate-bad'}`}>
                <div className="validate-head">
                  <Icon name={validation.valid ? 'checkCircle' : 'alert'} size={16} />
                  <strong>{validation.valid ? '全链校验通过' : '校验异常'}</strong>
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
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h3>联盟治理职责</h3>
                <p>三方各司其职，共同维护可信账本</p>
              </div>
            </div>
            <div className="governance-list">
              {nodes.map((node) => (
                <div key={node.nodeId} className="governance-item">
                  <span className="governance-icon" style={{ color: node.color }}>
                    <Icon name={ORG_ICON[node.orgId]} size={17} />
                  </span>
                  <div>
                    <strong>{node.orgName}</strong>
                    <small>{node.role} · 负责{node.orgId === 'customs' ? '申报受理、查验放行' : node.orgId === 'port' ? '到港、仓储与上架' : '备案与源头证明'}</small>
                  </div>
                  <CopyButton value={node.address} compact />
                </div>
              ))}
            </div>
            <p className="governance-note">
              每个节点均保存完整账本副本；单个节点被篡改会导致该节点校验失败，其他节点仍保持一致，可用于演示区块链防篡改特性。
            </p>
          </section>
        </aside>
      </div>

      <section className="card node-log-card">
        <div className="card-head">
          <div>
            <h3>节点同步与账本摘要</h3>
            <p>各节点当前最新区块与健康状态，离线节点恢复后自动追块</p>
          </div>
          <Badge tone={online === 3 ? 'emerald' : online === 2 ? 'amber' : 'rose'}>{online} 个在线</Badge>
        </div>
        <div className="node-log">
          {nodes.map((node) => (
            <div key={node.nodeId} className="node-log-row">
              <span className="node-log-org" style={{ color: node.color }}>
                <Icon name={ORG_ICON[node.orgId]} size={15} />
                {node.shortName}
              </span>
              <span className={`status-inline ${node.online ? 'on' : 'off'}`}>{node.online ? '在线' : '离线'}</span>
              <span>高度 #{formatNumber(node.height)}</span>
              <span className="mono">head {shortHash(node.headHash, 10, 8)}</span>
              <span>滞后 {node.lag} 块</span>
              <span className="mono muted">{node.lastError || '无异常'}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
