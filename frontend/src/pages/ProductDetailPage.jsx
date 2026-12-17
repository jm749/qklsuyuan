import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import Icon from '../components/Icon.jsx';
import { Badge, CopyButton, EmptyState, HashLink, Modal, Spinner, useToast } from '../components/ui.jsx';
import { api } from '../api.js';
import {
  categoryIcon,
  countryFlag,
  formatDateTime,
  formatMoney,
  formatNumber,
  shortHash,
  STATUS_META,
} from '../utils.js';

const ORG_LABEL = {
  customs: '洋浦海关（监管方）',
  port: '自贸港港口集团（运营方）',
  brand: '跨境品牌方（发起方）',
};

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [verifyState, setVerifyState] = useState({ open: false, loading: false, hash: '', result: null, error: '' });

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const data = await api.product(id);
        if (alive) {
          setProduct(data);
          setError('');
        }
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setLoading(false);
      }
    }
    load();
    const timer = setInterval(load, 12000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id]);

  const traceLink = useMemo(() => `${window.location.origin}/trace/${id}`, [id]);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(traceLink, {
      width: 640,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#071120', light: '#ffffff' },
    })
      .then((url) => {
        if (alive) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [traceLink]);

  async function verifyDocument(hash) {
    setVerifyState({ open: true, loading: true, hash, result: null, error: '' });
    try {
      const result = await api.verify(hash);
      setVerifyState({ open: true, loading: false, hash, result, error: '' });
    } catch (err) {
      setVerifyState({ open: true, loading: false, hash, result: null, error: err.message });
    }
  }

  if (loading) {
    return (
      <div className="loading-block">
        <Spinner size={22} />
        <span>正在从三个节点读取链上溯源记录…</span>
      </div>
    );
  }

  if (error || !product) {
    return <EmptyState icon="alert" title="未找到该商品" description={error || '商品编号不存在，请返回列表重新选择。'} />;
  }

  const tone = STATUS_META[product.status]?.tone || 'blue';
  const valid = product.chainVerification?.valid;

  return (
    <div className="page-stack">
      <section className="detail-hero">
        <div className="detail-ident">
          <span className={`detail-emoji tone-bg-${tone}`}>{categoryIcon(product)}</span>
          <div>
            <div className="detail-title-line">
              <h2>{product.name}</h2>
              <Badge tone={tone} dot>{product.status}</Badge>
            </div>
            <div className="detail-meta-line">
              <span>{product.brand}</span>
              <span>·</span>
              <span className="mono">{product.productId}</span>
              <span>·</span>
              <span>批次 {product.batchNo}</span>
              <span>·</span>
              <span>{countryFlag(product.originCountry)} {product.originCountry}</span>
            </div>
            <div className="detail-tags">
              <span className="tag">HS {product.hsCode}</span>
              <span className="tag">{product.spec || `${product.quantity} ${product.unit}`}</span>
              <span className="tag">{formatMoney(product.declaredValue, product.currency)}</span>
              <span className="tag">目的口岸 {product.destPort}</span>
            </div>
          </div>
        </div>
        <div className="detail-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQrOpen(true)}>
            <Icon name="qr" size={16} />
            溯源二维码
          </button>
          <Link to={`/flow?product=${encodeURIComponent(product.productId)}`} className="btn btn-primary btn-sm">
            <Icon name="flow" size={16} />
            {product.progress?.nextStep ? `继续流转 · ${product.progress.nextStep.label}` : '查看流转控制台'}
          </Link>
        </div>
      </section>

      <div className="detail-layout">
        <div className="detail-main">
          <section className="card">
            <div className="card-head">
              <div>
                <h3>全链路溯源时间线</h3>
                <p>每个环节由对应联盟节点签名上链，链接指向真实区块与交易哈希</p>
              </div>
              <Badge tone="cyan">{product.progress?.completed}/{product.progress?.total} 已完成</Badge>
            </div>

            <div className="timeline">
              {product.timeline.map((step, index) => (
                <div key={step.key} className={`timeline-item ${step.done ? 'timeline-done' : 'timeline-pending'}`}>
                  <div className="timeline-rail">
                    <span className="timeline-node" style={{ '--step-color': step.done ? undefined : '#334155' }}>
                      {step.icon}
                    </span>
                    {index < product.timeline.length - 1 ? <span className="timeline-line" /> : null}
                  </div>
                  <div className="timeline-content">
                    <div className="timeline-head">
                      <strong>{step.label}</strong>
                      {step.done ? (
                        <Badge tone="emerald" dot>已上链</Badge>
                      ) : (
                        <Badge tone="slate">待上链</Badge>
                      )}
                      <span className="timeline-org" style={{ color: step.orgId === 'customs' ? '#38bdf8' : step.orgId === 'port' ? '#34d399' : '#a78bfa' }}>
                        {step.orgName}
                      </span>
                    </div>
                    {step.done && step.event ? (
                      <>
                        <p className="timeline-detail">{step.event.detail}</p>
                        <div className="timeline-meta">
                          <span>
                            <Icon name="clock" size={13} /> {formatDateTime(step.event.time)}
                          </span>
                          <span>
                            <Icon name="globe" size={13} /> {step.event.location}
                          </span>
                          <span>
                            <Icon name="shield" size={13} /> {step.event.operator}
                          </span>
                        </div>
                        {step.event.documents?.length ? (
                          <div className="doc-list">
                            {step.event.documents.map((doc) => (
                              <div key={`${doc.name}-${doc.hash}`} className="doc-item">
                                <span className="doc-icon">
                                  <Icon name="certificate" size={14} />
                                </span>
                                <div className="doc-info">
                                  <strong>{doc.name}</strong>
                                  <small className="mono">{doc.fileName || shortHash(doc.hash, 10, 8)}</small>
                                </div>
                                {doc.hash ? (
                                  <>
                                    <button type="button" className="link-btn" onClick={() => verifyDocument(doc.hash)}>
                                      验真
                                    </button>
                                    <CopyButton value={doc.hash} compact />
                                  </>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        ) : null}
                        <div className="timeline-chain">
                          <span>
                            区块 <Link className="chain-link" to={`/explorer?block=${step.event.blockNumber}`}>#{step.event.blockNumber}</Link>
                          </span>
                          <span className="timeline-tx">
                            tx <HashLink value={step.event.txHash} chars={[14, 10]} />
                          </span>
                          <span className="timeline-signer">签名地址 {shortHash(step.event.signerAddress, 8, 6)}</span>
                        </div>
                      </>
                    ) : (
                      <p className="timeline-detail muted">
                        {step.description} —— 等待 {step.orgShortName} 节点执行并上链
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h3>商品与贸易档案</h3>
                <p>备案信息已写入联盟链，作为全链路溯源的基础数据</p>
              </div>
              <span className="mono muted">{product.productId}</span>
            </div>
            <div className="info-grid">
              <div><small>商品名称</small><strong>{product.name}</strong></div>
              <div><small>品牌 / 出口商</small><strong>{product.brand}</strong></div>
              <div><small>原产国 / 地区</small><strong>{countryFlag(product.originCountry)} {product.originCountry}</strong></div>
              <div><small>HS 编码</small><strong className="mono">{product.hsCode}</strong></div>
              <div><small>批次号</small><strong className="mono">{product.batchNo}</strong></div>
              <div><small>规格</small><strong>{product.spec || '—'}</strong></div>
              <div><small>进口商</small><strong>{product.importer}</strong></div>
              <div><small>境外出口商</small><strong>{product.exporter}</strong></div>
              <div><small>数量</small><strong>{formatNumber(product.quantity)} {product.unit}</strong></div>
              <div><small>申报价值</small><strong>{formatMoney(product.declaredValue, product.currency)}</strong></div>
              <div><small>生产日期</small><strong>{product.productionDate || '—'}</strong></div>
              <div><small>保质期至</small><strong>{product.expiryDate || '—'}</strong></div>
              <div><small>目的口岸</small><strong>{product.destPort}</strong></div>
              <div><small>备案主体</small><strong>{ORG_LABEL[product.ownerOrgId] || product.ownerOrgId}</strong></div>
              <div><small>备案时间</small><strong>{formatDateTime(product.createdAt)}</strong></div>
              <div><small>上链交易</small><strong className="mono">{product.eventCount} 笔</strong></div>
            </div>
          </section>
        </div>

        <aside className="detail-side">
          <section className={`card proof-card ${valid ? 'proof-ok' : 'proof-bad'}`}>
            <div className="proof-head">
              <span className="proof-icon">
                <Icon name={valid ? 'shield' : 'alert'} size={22} />
              </span>
              <div>
                <h3>{valid ? '链上数据校验通过' : '链上校验异常'}</h3>
                <p>{valid ? '三节点账本一致，溯源记录未被篡改' : '请检查节点状态或账本一致性'}</p>
              </div>
            </div>
            <div className="proof-rows">
              <div>
                <small>最近上链区块</small>
                <strong>#{product.lastBlock ?? '—'}</strong>
              </div>
              <div>
                <small>已确认环节</small>
                <strong>{product.progress?.completed} / {product.progress?.total}</strong>
              </div>
              <div>
                <small>联盟节点一致性</small>
                <strong>{product.chainVerification?.consistent ? '3/3 一致' : '待同步'}</strong>
              </div>
              <div>
                <small>校验时间</small>
                <strong>{formatDateTime(product.chainVerification?.checkedAt)}</strong>
              </div>
            </div>
            {product.lastEvent ? (
              <div className="proof-last">
                <small>最新链上交易</small>
                <HashLink value={product.lastEvent.txHash} chars={[18, 12]} />
              </div>
            ) : null}
          </section>

          <section className="card qr-card">
            <div className="card-head">
              <div>
                <h3>消费者扫码溯源</h3>
                <p>印在商品包装上的可信溯源入口</p>
              </div>
            </div>
            <div className="qr-box">
              {qrUrl ? <img src={qrUrl} alt="商品溯源二维码" /> : <Spinner size={20} />}
            </div>
            <div className="qr-link mono">{traceLink}</div>
            <div className="qr-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQrOpen(true)}>
                <Icon name="qr" size={15} />
                放大展示
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`/trace/${product.productId}`)}>
                <Icon name="external" size={15} />
                消费者视角
              </button>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h3>下一步操作</h3>
                <p>由流程规则自动确定责任节点</p>
              </div>
            </div>
            {product.progress?.nextStep ? (
              <div className="next-step">
                <span className="next-icon">{product.progress.nextStep.icon}</span>
                <div>
                  <strong>{product.progress.nextStep.label}</strong>
                  <p>{product.progress.nextStep.description}</p>
                  <small>执行节点：{product.progress.nextStep.orgName}</small>
                </div>
                <Link to={`/flow?product=${product.productId}`} className="btn btn-primary btn-sm">
                  去上链
                  <Icon name="chevronRight" size={14} />
                </Link>
              </div>
            ) : (
              <div className="all-done">
                <Icon name="checkCircle" size={22} />
                <div>
                  <strong>全流程已完成</strong>
                  <p>该商品已上架销售，消费者可扫码查看完整溯源记录。</p>
                </div>
              </div>
            )}
          </section>
        </aside>
      </div>

      <Modal open={qrOpen} title="商品溯源二维码" subtitle={product.name} onClose={() => setQrOpen(false)}>
        <div className="qr-modal">
          {qrUrl ? <img src={qrUrl} alt="溯源二维码" /> : <Spinner size={24} />}
          <div className="qr-modal-info">
            <p>消费者扫码后可查看该商品从海外原产地到上架销售的全部链上记录。</p>
            <div className="qr-link mono">{traceLink}</div>
            <div className="qr-modal-actions">
              <CopyButton value={traceLink} label="复制溯源链接" />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`/trace/${product.productId}`)}>
                打开消费者页面
              </button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={verifyState.open}
        title="存证材料链上验真"
        subtitle="通过 SHA-256 摘要比对定位链上存证记录"
        onClose={() => setVerifyState({ ...verifyState, open: false })}
      >
        <div className="verify-body">
          <div className="verify-hash">
            <small>待核验哈希（SHA-256）</small>
            <HashLink value={verifyState.hash} chars={[24, 16]} />
          </div>
          {verifyState.loading ? (
            <div className="loading-block">
              <Spinner size={20} />
              <span>正在三节点账本中检索…</span>
            </div>
          ) : verifyState.error ? (
            <div className="inline-alert"><Icon name="alert" size={15} /><span>{verifyState.error}</span></div>
          ) : verifyState.result ? (
            <>
              <div className={`verify-result ${verifyState.result.found ? 'verify-found' : 'verify-missing'}`}>
                <Icon name={verifyState.result.found ? 'checkCircle' : 'alert'} size={22} />
                <div>
                  <strong>{verifyState.result.found ? '验真通过：链上存在一致记录' : '未找到匹配的存证记录'}</strong>
                  <p>
                    {verifyState.result.found
                      ? `共命中 ${verifyState.result.matches.length} 条链上记录，材料未被篡改。`
                      : '该文件哈希未在联盟链存证中登记，请确认文件或先发起存证。'}
                  </p>
                </div>
              </div>
              {verifyState.result.matches?.map((match) => (
                <div key={match.txHash} className="verify-match">
                  <div className="verify-match-head">
                    <strong>{match.title}</strong>
                    <Badge tone="cyan">{match.category === 'notarization' ? '存证单据' : '流转材料'}</Badge>
                  </div>
                  <p>{match.detail}</p>
                  <div className="verify-match-meta">
                    <span>区块 #{match.blockNumber}</span>
                    <span>节点 {match.orgName}</span>
                    <span className="mono">tx {shortHash(match.txHash, 10, 8)}</span>
                  </div>
                </div>
              ))}
              <div className="verify-chain">
                <span>全链校验：{verifyState.result.chainVerification?.valid ? '通过' : '异常'}</span>
                <span>节点一致：{verifyState.result.chainVerification?.consistent ? '是' : '否'}</span>
              </div>
            </>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
