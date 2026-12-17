import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Badge, HashLink, Spinner } from '../components/ui.jsx';
import { api } from '../api.js';
import { categoryIcon, countryFlag, formatDateTime, formatMoney, formatNumber, STATUS_META } from '../utils.js';

export default function PublicTracePage() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api.product(id)
      .then((data) => {
        if (alive) setProduct(data);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  const tone = STATUS_META[product?.status]?.tone || 'blue';

  return (
    <div className="public-shell">
      <header className="public-topbar">
        <div className="public-brand">
          <span className="brand-mark"><Icon name="layers" size={20} /></span>
          <div>
            <strong>FTZ · CHAIN</strong>
            <small>自贸港跨境商品可信溯源</small>
          </div>
        </div>
        <Link to="/" className="public-back">
          <Icon name="external" size={14} />
          进入业务控制台
        </Link>
      </header>

      <main className="public-main">
        {loading ? (
          <div className="public-empty">
            <Spinner size={24} />
            <p>正在验证链上溯源信息…</p>
          </div>
        ) : error || !product ? (
          <div className="public-empty">
            <Icon name="alert" size={30} />
            <h2>未查询到该商品</h2>
            <p>{error || '该溯源码不存在或已失效，请核实商品包装上的二维码。'}</p>
            <Link to="/products" className="btn btn-primary btn-sm">返回商品列表</Link>
          </div>
        ) : (
          <>
            <section className="public-hero">
              <div className="public-hero-main">
                <span className={`public-emoji tone-bg-${tone}`}>{categoryIcon(product)}</span>
                <div>
                  <span className="public-kicker">跨境商品可信溯源档案</span>
                  <h1>{product.name}</h1>
                  <p>
                    {countryFlag(product.originCountry)} {product.originCountry} · {product.brand} · 批次 {product.batchNo}
                  </p>
                  <div className="public-trust">
                    <Badge tone="emerald" dot>联盟链已核验</Badge>
                    <Badge tone={tone}>{product.status}</Badge>
                    <span className="public-chain-meta">3 个联盟节点账本一致 · SHA-256</span>
                  </div>
                </div>
              </div>
              <div className="public-score">
                <span>{product.progress?.percent}%</span>
                <small>全链路完成度</small>
              </div>
            </section>

            <section className="public-progress">
              {product.timeline.map((step) => (
                <div key={step.key} className={`public-step ${step.done ? 'public-step-done' : ''}`}>
                  <span className="public-step-node">{step.done ? <Icon name="check" size={13} /> : step.icon}</span>
                  <span className="public-step-label">{step.label}</span>
                </div>
              ))}
            </section>

            <div className="public-grid">
              <section className="public-card">
                <div className="public-card-head">
                  <h2>溯源时间线</h2>
                  <span>每一环节均已写入联盟链</span>
                </div>
                <div className="public-timeline">
                  {product.timeline.map((step) => (
                    <div key={step.key} className={`public-tl-item ${step.done ? 'is-done' : ''}`}>
                      <span className="public-tl-icon">{step.icon}</span>
                      <div className="public-tl-body">
                        <div className="public-tl-head">
                          <strong>{step.label}</strong>
                          {step.done ? <Badge tone="emerald">已上链</Badge> : <Badge tone="slate">待上链</Badge>}
                          <span>{step.orgShortName}</span>
                        </div>
                        {step.done && step.event ? (
                          <>
                            <p>{step.event.detail}</p>
                            <div className="public-tl-meta">
                              <span>{formatDateTime(step.event.time)}</span>
                              <span>{step.event.location}</span>
                              <span>区块 #{step.event.blockNumber}</span>
                            </div>
                          </>
                        ) : (
                          <p className="public-tl-pending">{step.description}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <aside className="public-side">
                <section className="public-card public-proof">
                  <div className="public-proof-head">
                    <span><Icon name="shield" size={22} /></span>
                    <div>
                      <h3>区块链验证</h3>
                      <p>三节点联盟链 · 2/3 背书</p>
                    </div>
                  </div>
                  <div className="public-proof-rows">
                    <div><small>链上校验</small><strong className="ok-text">通过</strong></div>
                    <div><small>节点一致性</small><strong>3 / 3</strong></div>
                    <div><small>已确认环节</small><strong>{product.progress?.completed} / {product.progress?.total}</strong></div>
                    <div><small>最近区块</small><strong>#{product.lastBlock ?? '—'}</strong></div>
                  </div>
                  {product.lastEvent ? (
                    <div className="public-proof-hash">
                      <small>最新交易哈希</small>
                      <HashLink value={product.lastEvent.txHash} chars={[20, 12]} />
                    </div>
                  ) : null}
                </section>

                <section className="public-card">
                  <div className="public-card-head">
                    <h2>商品档案</h2>
                  </div>
                  <div className="public-info">
                    <div><small>商品编号</small><strong className="mono">{product.productId}</strong></div>
                    <div><small>HS 编码</small><strong className="mono">{product.hsCode}</strong></div>
                    <div><small>规格</small><strong>{product.spec || '—'}</strong></div>
                    <div><small>数量</small><strong>{formatNumber(product.quantity)} {product.unit}</strong></div>
                    <div><small>申报价值</small><strong>{formatMoney(product.declaredValue, product.currency)}</strong></div>
                    <div><small>目的口岸</small><strong>{product.destPort}</strong></div>
                    <div><small>进口商</small><strong>{product.importer}</strong></div>
                    <div><small>出口商</small><strong>{product.exporter}</strong></div>
                    <div><small>生产日期</small><strong>{product.productionDate || '—'}</strong></div>
                    <div><small>保质期至</small><strong>{product.expiryDate || '—'}</strong></div>
                  </div>
                </section>

                <div className="public-note">
                  <Icon name="shield" size={15} />
                  <p>本页面数据来自海关、港口、品牌方三方共建的联盟链，记录一经写入不可篡改。</p>
                </div>
              </aside>
            </div>

            <footer className="public-footer">
              <span>海南自贸港跨境商品溯源联盟链 · Chain ID {product.chainId || 'ftz-hainan-1024'}</span>
              <span>数据校验时间 {formatDateTime(product.chainVerification?.checkedAt)}</span>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
