import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Badge, Field, HashLink, Spinner, useToast } from '../components/ui.jsx';
import { api } from '../api.js';
import { categoryIcon, countryFlag, formatDateTime, sha256File, STATUS_META } from '../utils.js';

function nowLocalInput() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export default function FlowPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [productId, setProductId] = useState(searchParams.get('product') || '');
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ location: '', detail: '', time: nowLocalInput() });
  const [documents, setDocuments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const toast = useToast();

  useEffect(() => {
    api.products({ pageSize: 50 })
      .then((result) => {
        setProducts(result.items || []);
        if (!productId && result.items?.length) {
          const preferred = result.items.find((item) => item.progress?.nextStep) || result.items[0];
          setProductId(preferred.productId);
        }
      })
      .catch((error) => toast.error('读取商品失败', error.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!productId) return;
    let alive = true;
    setReceipt(null);
    api.product(productId)
      .then((data) => {
        if (!alive) return;
        setProduct(data);
        setForm({
          location: data.progress?.nextStep ? '' : data.destPort || '',
          detail: data.progress?.nextStep?.description || '',
          time: nowLocalInput(),
        });
        setDocuments([]);
      })
      .catch((error) => toast.error('读取溯源详情失败', error.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const nextStep = product?.progress?.nextStep;
  const tone = STATUS_META[product?.status]?.tone || 'blue';

  const pendingProducts = useMemo(
    () => products.filter((item) => item.progress?.nextStep).length,
    [products],
  );

  function pickProduct(id) {
    setProductId(id);
    setSearchParams({ product: id });
  }

  function updateDocument(index, patch) {
    setDocuments((items) => items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  async function handleFile(index, file) {
    if (!file) return;
    updateDocument(index, { computing: true, fileName: file.name, name: documents[index]?.name || file.name.replace(/\.[^.]+$/, '') });
    try {
      const hash = await sha256File(file);
      updateDocument(index, { hash, computing: false });
      toast.success('文件哈希计算完成', `SHA-256 ${hash.slice(0, 16)}…`);
    } catch (error) {
      updateDocument(index, { computing: false });
      toast.error('文件读取失败', error.message);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!product || !nextStep || submitting) return;
    setSubmitting(true);
    setReceipt(null);
    try {
      const result = await api.addEvent(product.productId, {
        step: nextStep.key,
        location: form.location || undefined,
        detail: form.detail || undefined,
        time: form.time ? new Date(form.time).getTime() : Date.now(),
        documents: documents
          .filter((doc) => doc.name && doc.hash)
          .map((doc) => ({ name: doc.name, fileName: doc.fileName, hash: doc.hash })),
      });
      setReceipt(result);
      setProduct(result.product);
      toast.success(`「${nextStep.label}」已上链`, `区块 #${result.block?.number ?? '待确认'} · ${result.block?.endorsements ?? 0} 个节点背书`);
    } catch (error) {
      toast.error('上链失败', error.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="loading-block">
        <Spinner size={22} />
        <span>正在加载可流转商品…</span>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <section className="card selector-card">
        <div className="selector-left">
          <span className="selector-label">选择商品</span>
          <select value={productId} onChange={(event) => pickProduct(event.target.value)}>
            {products.map((item) => (
              <option key={item.productId} value={item.productId}>
                {item.productId} · {item.name}
              </option>
            ))}
          </select>
          <span className="selector-hint">{pendingProducts} 件商品仍有待办环节</span>
        </div>
        {product ? (
          <Link to={`/products/${product.productId}`} className="btn btn-ghost btn-sm">
            查看完整溯源
            <Icon name="chevronRight" size={14} />
          </Link>
        ) : null}
      </section>

      {product ? (
        <>
          <section className="card flow-product-card">
            <div className="flow-product-head">
              <span className={`detail-emoji tone-bg-${tone}`}>{categoryIcon(product)}</span>
              <div className="flow-product-title">
                <div>
                  <h2>{product.name}</h2>
                  <Badge tone={tone} dot>{product.status}</Badge>
                </div>
                <p>
                  {countryFlag(product.originCountry)} {product.originCountry} · {product.brand} · 批次 {product.batchNo} · 已上链 {product.eventCount} 个环节
                </p>
              </div>
              <div className="flow-node-hint">
                <small>当前责任节点</small>
                <strong>{nextStep ? nextStep.orgName : '全部完成'}</strong>
              </div>
            </div>

            <div className="flow-steps">
              {product.timeline.map((step, index) => {
                const isNext = nextStep?.key === step.key;
                return (
                  <div
                    key={step.key}
                    className={`flow-step ${step.done ? 'flow-step-done' : ''} ${isNext ? 'flow-step-next' : ''}`}
                  >
                    <span className="flow-step-dot">{step.done ? <Icon name="check" size={14} /> : step.icon}</span>
                    <span className="flow-step-label">{step.label}</span>
                    <small>{step.orgShortName}</small>
                    {index < product.timeline.length - 1 ? <span className="flow-step-line" /> : null}
                  </div>
                );
              })}
            </div>
          </section>

          {nextStep ? (
            <div className="flow-layout">
              <section className="card form-card">
                <div className="card-head">
                  <div>
                    <h3>{nextStep.icon} 执行「{nextStep.label}」</h3>
                    <p>{nextStep.description}</p>
                  </div>
                  <Badge tone="violet">第 {product.progress.currentIndex + 2} / 7 步</Badge>
                </div>

                <form onSubmit={submit} className="form-body">
                  <div className="field-grid">
                    <Field label="作业地点">
                      <input
                        value={form.location}
                        onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
                        placeholder={`如：${nextStep.description.includes('仓') ? '保税仓 A-03-12' : '洋浦港口岸'}`}
                        maxLength={60}
                      />
                    </Field>
                    <Field label="作业时间">
                      <input
                        type="datetime-local"
                        value={form.time}
                        onChange={(event) => setForm((prev) => ({ ...prev, time: event.target.value }))}
                      />
                    </Field>
                    <Field label="环节说明" className="span-2" hint="将写入链上事件详情">
                      <textarea
                        rows={3}
                        value={form.detail}
                        onChange={(event) => setForm((prev) => ({ ...prev, detail: event.target.value }))}
                        placeholder="描述本环节的作业结果，如查验结论、库位、温度等"
                        maxLength={500}
                      />
                    </Field>
                  </div>

                  <div className="doc-upload">
                    <div className="doc-upload-head">
                      <div>
                        <h4>随附单证（可选）</h4>
                        <p>在浏览器本地计算 SHA-256，仅将哈希与文件名上链，原始文件不出本地。</p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setDocuments((items) => [...items, { name: '', fileName: '', hash: '', computing: false }])}
                      >
                        <Icon name="plus" size={15} />
                        添加材料
                      </button>
                    </div>
                    {documents.length === 0 ? (
                      <div className="doc-empty">尚未添加材料，可直接提交本环节。</div>
                    ) : (
                      documents.map((doc, index) => (
                        <div key={index} className="doc-row">
                          <input
                            className="doc-name"
                            value={doc.name}
                            onChange={(event) => updateDocument(index, { name: event.target.value })}
                            placeholder="材料名称，如：查验记录单"
                            maxLength={60}
                          />
                          <label className="file-pick">
                            <Icon name="upload" size={14} />
                            <span>{doc.fileName || '选择文件计算哈希'}</span>
                            <input type="file" onChange={(event) => handleFile(index, event.target.files?.[0])} />
                          </label>
                          <span className="doc-hash mono">
                            {doc.computing ? <Spinner size={13} /> : doc.hash ? `${doc.hash.slice(0, 12)}…${doc.hash.slice(-8)}` : '待计算'}
                          </span>
                          {doc.hash ? <Icon name="checkCircle" size={16} className="ok-icon" /> : null}
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setDocuments((items) => items.filter((_, idx) => idx !== index))}
                            aria-label="移除材料"
                          >
                            <Icon name="x" size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="form-submit">
                    <div className="submit-hint">
                      <Icon name="shield" size={17} />
                      <span>本环节由 <strong>{nextStep.orgName}</strong> 节点签名，经 2/3 节点背书写入区块。</span>
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={submitting}>
                      {submitting ? <span className="spinner" /> : <Icon name="upload" size={17} />}
                      {submitting ? '共识中…' : `提交「${nextStep.label}」上链`}
                    </button>
                  </div>
                </form>
              </section>

              <aside className="flow-side">
                {receipt ? (
                  <section className="card receipt-card">
                    <div className="receipt-head">
                      <span className="receipt-icon"><Icon name="checkCircle" size={22} /></span>
                      <div>
                        <h3>上链成功</h3>
                        <p>{product.name} · {nextStep.label}</p>
                      </div>
                    </div>
                    <div className="receipt-rows">
                      <div><small>区块高度</small><strong>#{receipt.block?.number}</strong></div>
                      <div><small>背书节点</small><strong>{receipt.block?.endorsements} / 3</strong></div>
                      <div><small>出块节点</small><strong>{receipt.block?.proposer?.orgName}</strong></div>
                      <div><small>当前状态</small><strong>{product.status}</strong></div>
                    </div>
                    <div className="receipt-hash">
                      <small>交易哈希</small>
                      <HashLink value={receipt.tx?.txHash} chars={[20, 12]} />
                    </div>
                    <div className="receipt-actions">
                      <Link to={`/products/${product.productId}`} className="btn btn-primary btn-sm">查看溯源</Link>
                      <Link to="/explorer" className="btn btn-ghost btn-sm">链浏览器</Link>
                    </div>
                  </section>
                ) : null}

                <section className="card">
                  <div className="card-head">
                    <div>
                      <h3>流程规则</h3>
                      <p>联盟链内置顺序校验，不允许跳跃或重复上链</p>
                    </div>
                  </div>
                  <ul className="rule-list">
                    <li><Icon name="checkCircle" size={15} /><span>仅允许执行「{nextStep.label}」，其余环节将被拒绝。</span></li>
                    <li><Icon name="shield" size={15} /><span>该环节只能由 <strong>{nextStep.orgName}</strong> 签名提交。</span></li>
                    <li><Icon name="layers" size={15} /><span>至少 2 个节点在线并背书，区块才会被提交。</span></li>
                    <li><Icon name="clock" size={15} /><span>离线节点恢复后会自动追平账本高度。</span></li>
                  </ul>
                </section>

                <section className="card mini-history">
                  <div className="card-head">
                    <div>
                      <h3>最近环节</h3>
                      <p>链上已完成记录</p>
                    </div>
                  </div>
                  {[...product.events].reverse().slice(0, 3).map((event) => (
                    <div key={event.txHash} className="mini-history-item">
                      <span>{event.icon}</span>
                      <div>
                        <strong>{event.label}</strong>
                        <small>{formatDateTime(event.time)}</small>
                      </div>
                      <span className="mono">#{event.blockNumber}</span>
                    </div>
                  ))}
                </section>
              </aside>
            </div>
          ) : (
            <section className="card all-done-card">
              <span className="all-done-icon"><Icon name="checkCircle" size={30} /></span>
              <div>
                <h3>全部环节已完成</h3>
                <p>该商品已完成 7 个环节的可信上链，消费者扫码即可查看完整溯源记录。</p>
              </div>
              <Link to={`/products/${product.productId}`} className="btn btn-primary">
                查看溯源详情
                <Icon name="chevronRight" size={15} />
              </Link>
            </section>
          )}
        </>
      ) : (
        <div className="loading-block">
          <Spinner size={20} />
          <span>请选择商品</span>
        </div>
      )}
    </div>
  );
}
