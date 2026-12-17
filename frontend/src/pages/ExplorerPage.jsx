import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Badge, CopyButton, HashLink, Modal, Spinner, useToast } from '../components/ui.jsx';
import { api } from '../api.js';
import { formatDateTime, formatTime, formatNumber, shortHash } from '../utils.js';

const TX_TYPE_LABEL = {
  PRODUCT_REGISTER: '商品备案',
  PRODUCT_EVENT: '流转上链',
  NOTARIZE: '存证登记',
};

const TX_TONE = {
  PRODUCT_REGISTER: 'cyan',
  PRODUCT_EVENT: 'violet',
  NOTARIZE: 'amber',
};

function txSummary(tx) {
  const payload = tx.payload || {};
  if (tx.type === 'PRODUCT_REGISTER') return `${payload.name || payload.productId} · 批次 ${payload.batchNo || '—'}`;
  if (tx.type === 'PRODUCT_EVENT') return `${payload.productId} · ${payload.step}`;
  if (tx.type === 'NOTARIZE') return `${payload.certNo} · ${payload.title}`;
  return tx.txHash;
}

export default function ExplorerPage() {
  const [searchParams] = useSearchParams();
  const [nodes, setNodes] = useState([]);
  const [nodeId, setNodeId] = useState('');
  const [blockData, setBlockData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState(null);
  const toast = useToast();

  async function loadBlocks(currentNode) {
    try {
      const [nodeResult, blockResult] = await Promise.all([
        api.nodes(),
        api.blocks({ nodeId: currentNode || undefined, limit: 16 }),
      ]);
      setNodes(nodeResult.items || []);
      setBlockData(blockResult);
      if (!currentNode && nodeResult.items?.length) {
        setNodeId((prev) => prev || nodeResult.items[0].nodeId);
      }
    } catch (error) {
      toast.error('读取链上数据失败', error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBlocks(nodeId);
    const timer = setInterval(() => loadBlocks(nodeId), 9000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId]);

  useEffect(() => {
    const height = searchParams.get('block');
    if (!height) return;
    api.block(Number(height), nodeId || undefined)
      .then((block) => setSelected(block))
      .catch((error) => toast.error('读取区块失败', error.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, nodeId]);

  async function validate() {
    setValidating(true);
    try {
      const result = await api.validateChain();
      setValidation(result);
      if (result.valid) toast.success('三节点账本校验通过', '哈希链、Merkle 根与背书签名全部一致');
      else toast.error('账本校验异常', '请检查节点同步状态');
    } catch (error) {
      toast.error('校验失败', error.message);
    } finally {
      setValidating(false);
    }
  }

  const current = useMemo(() => nodes.find((node) => node.nodeId === nodeId), [nodes, nodeId]);
  const totalTxs = blockData.items?.reduce((sum, block) => sum + block.txCount, 0) || 0;

  return (
    <div className="page-stack">
      <section className="explorer-top">
        <div className="node-tabs">
          {nodes.map((node) => (
            <button
              key={node.nodeId}
              type="button"
              className={`node-tab ${nodeId === node.nodeId ? 'node-tab-active' : ''} ${node.online ? '' : 'node-tab-offline'}`}
              style={{ '--org-color': node.color }}
              onClick={() => setNodeId(node.nodeId)}
            >
              <span className="node-tab-icon">
                <Icon name={node.orgId === 'customs' ? 'shield' : node.orgId === 'port' ? 'anchor' : 'globe'} size={17} />
              </span>
              <span>
                <strong>{node.shortName}节点</strong>
                <small>{node.nodeId}</small>
              </span>
              <em className="node-tab-height">#{formatNumber(node.height)}</em>
            </button>
          ))}
        </div>
        <div className="explorer-actions">
          <div className="explorer-summary">
            <span>本页区块 <strong>{blockData.items?.length ?? 0}</strong></span>
            <span>交易 <strong>{totalTxs}</strong></span>
            <span>总区块 <strong>{formatNumber(blockData.total)}</strong></span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={validate} disabled={validating}>
            {validating ? <span className="spinner" /> : <Icon name="shield" size={15} />}
            {validating ? '校验中…' : '校验三节点账本'}
          </button>
        </div>
      </section>

      {validation ? (
        <section className={`card validate-banner ${validation.valid ? 'validate-ok' : 'validate-bad'}`}>
          <div className="validate-head">
            <Icon name={validation.valid ? 'checkCircle' : 'alert'} size={17} />
            <strong>{validation.valid ? '三节点账本一致性校验通过' : '账本存在不一致或异常'}</strong>
            <span className="muted">校验时间 {formatDateTime(validation.checkedAt)}</span>
          </div>
          <div className="validate-grid">
            {validation.nodes?.map((node) => (
              <span key={node.nodeId} className="validate-item">
                <i className={node.valid ? 'dot-ok' : 'dot-bad'} />
                {node.orgName?.replace(/（.*）/, '')} · {node.blocks} 块 · {node.online ? '在线' : '离线'}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      <section className="card">
        <div className="card-head">
          <div>
            <h3>{current?.orgName || '联盟链'} · 账本</h3>
            <p>
              {current ? `${current.nodeName} · ${current.address}` : '按出块时间倒序展示区块'}
            </p>
          </div>
          <div className="block-head-badges">
            <Badge tone={current?.online ? 'emerald' : 'rose'} dot>{current?.statusText || '—'}</Badge>
            <Badge tone="cyan">PoA 轮值</Badge>
            <button type="button" className="icon-btn" onClick={() => loadBlocks(nodeId)} title="刷新">
              <Icon name="refresh" size={16} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="loading-block"><Spinner size={20} /><span>正在读取节点账本…</span></div>
        ) : (
          <div className="block-table">
            <div className="block-row block-head">
              <span>高度</span>
              <span>区块哈希</span>
              <span>交易</span>
              <span>出块节点</span>
              <span>背书</span>
              <span>出块时间</span>
              <span />
            </div>
            {blockData.items?.map((block) => (
              <button key={block.number} type="button" className="block-row" onClick={() => setSelected(block)}>
                <span className="block-height">
                  <span className="block-dot" />
                  #{block.number}
                </span>
                <span className="mono hash-text" title={block.hash}>{shortHash(block.hash, 16, 10)}</span>
                <span>
                  <em className="tx-count">{block.txCount}</em> 笔
                </span>
                <span className="block-proposer">
                  <i style={{ background: block.proposer?.orgId === 'customs' ? '#38bdf8' : block.proposer?.orgId === 'port' ? '#34d399' : '#a78bfa' }} />
                  {block.proposer?.orgName?.replace(/（.*）/, '') || '—'}
                </span>
                <span>
                  <Badge tone={block.endorsements?.length >= 2 ? 'emerald' : 'rose'}>{block.endorsements?.length || 0}/3</Badge>
                </span>
                <span className="mono muted">{formatTime(block.timestamp)}</span>
                <span className="block-open"><Icon name="chevronRight" size={15} /></span>
              </button>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={Boolean(selected)}
        wide
        title={selected ? `区块 #${selected.number}` : '区块详情'}
        subtitle={selected ? `${formatDateTime(selected.timestamp)} · 由 ${selected.proposer?.orgName || '—'} 出块` : ''}
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <div className="block-detail">
            <div className="block-detail-head">
              <div>
                <small>区块哈希</small>
                <HashLink value={selected.hash} chars={[26, 16]} />
              </div>
              <div>
                <small>父区块哈希</small>
                <HashLink value={selected.parentHash} chars={[22, 14]} />
              </div>
              <div>
                <small>Merkle 交易根</small>
                <HashLink value={selected.txRoot} chars={[22, 14]} />
              </div>
              <div>
                <small>区块大小 / 交易数</small>
                <strong>{selected.size ? `${(selected.size / 1024).toFixed(2)} KB` : '—'} · {selected.txCount} 笔</strong>
              </div>
            </div>

            <div className="block-detail-section">
              <h4>背书节点 {selected.endorsements?.length || 0}/3</h4>
              <div className="endorsement-list">
                {(selected.endorsements || []).map((endorsement) => (
                  <div key={endorsement.nodeId} className="endorsement-item">
                    <span className="endorsement-icon"><Icon name="checkCircle" size={14} /></span>
                    <div>
                      <strong>{endorsement.orgName}</strong>
                      <small className="mono">{endorsement.address}</small>
                    </div>
                    <CopyButton value={endorsement.signature} compact />
                  </div>
                ))}
              </div>
            </div>

            <div className="block-detail-section">
              <h4>区块内交易 {selected.transactions?.length || 0} 笔</h4>
              {selected.transactions?.length ? (
                <div className="block-tx-list">
                  {selected.transactions.map((tx) => (
                    <div key={tx.txHash} className="block-tx">
                      <div className="block-tx-head">
                        <Badge tone={TX_TONE[tx.type] || 'blue'}>{TX_TYPE_LABEL[tx.type] || tx.type}</Badge>
                        <strong>{txSummary(tx)}</strong>
                        <span className="mono muted">{formatTime(tx.timestamp)}</span>
                      </div>
                      <div className="block-tx-meta">
                        <span>签名节点 {tx.orgName}</span>
                        <span className="mono">tx {shortHash(tx.txHash, 20, 12)}</span>
                        <CopyButton value={tx.txHash} compact />
                      </div>
                      <pre className="tx-payload">{JSON.stringify(tx.payload, null, 2)}</pre>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="chart-empty">该区块为心跳空块，不包含业务交易。</div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
