import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Badge, EmptyState, Field, HashLink, Modal, Spinner, useToast } from '../components/ui.jsx';
import { api } from '../api.js';
import { formatDate, formatDateTime, sha256File, shortHash } from '../utils.js';

const EMPTY_FORM = {
  docType: 'ORIGIN_CERT',
  title: '',
  issuer: '',
  subjectId: '',
  fileHash: '',
  fileName: '',
  issuedAt: new Date().toISOString().slice(0, 10),
  remark: '',
  orgId: 'port',
};

export default function NotarizationsPage() {
  const [items, setItems] = useState([]);
  const [docTypes, setDocTypes] = useState([]);
  const [keyword, setKeyword] = useState('');
  const [docType, setDocType] = useState('');
  const [loading, setLoading] = useState(true);
  const [verifyHash, setVerifyHash] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [hashing, setHashing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const params = {};
      if (keyword.trim()) params.keyword = keyword.trim();
      if (docType) params.docType = docType;
      const result = await api.notarizations(params);
      setItems(result.items || []);
    } catch (error) {
      toast.error('读取存证列表失败', error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    api.docTypes().then((result) => setDocTypes(result.items || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(load, 260);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword, docType]);

  async function runVerify(event) {
    event?.preventDefault();
    if (!verifyHash.trim()) {
      toast.error('请输入待核验的 SHA-256 哈希');
      return;
    }
    setVerifying(true);
    setVerifyError('');
    setVerifyResult(null);
    try {
      const result = await api.verify(verifyHash.trim());
      setVerifyResult(result);
    } catch (error) {
      setVerifyError(error.message);
    } finally {
      setVerifying(false);
    }
  }

  async function handleFile(file) {
    if (!file) return;
    setHashing(true);
    try {
      const hash = await sha256File(file);
      setForm((prev) => ({ ...prev, fileHash: hash, fileName: file.name }));
      toast.success('已计算 SHA-256', `${hash.slice(0, 18)}…`);
    } catch (error) {
      toast.error('文件读取失败', error.message);
    } finally {
      setHashing(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    if (!form.title.trim() || !form.issuer.trim() || !form.fileHash) {
      toast.error('请完善存证信息', '标题、签发机构与文件哈希为必填项');
      return;
    }
    setSubmitting(true);
    try {
      const result = await api.createNotarization(form);
      setReceipt(result);
      setForm(EMPTY_FORM);
      toast.success('存证已上链', `存证编号 ${result.record?.certNo}`);
      load();
    } catch (error) {
      toast.error('存证登记失败', error.message);
    } finally {
      setSubmitting(false);
    }
  }

  function useRecordHash(hash) {
    setVerifyHash(hash);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="page-stack">
      <section className="card verify-hero">
        <div className="verify-hero-copy">
          <span className="eyebrow">EVIDENCE · NOTARIZATION</span>
          <h2>文件哈希上链，一键核验真伪</h2>
          <p>输入任意单证材料的 SHA-256 摘要，系统会在三节点账本中检索存证记录，返回区块高度、交易哈希与背书节点。</p>
          <form className="verify-form" onSubmit={runVerify}>
            <div className="verify-input">
              <Icon name="hash" size={17} />
              <input
                value={verifyHash}
                onChange={(event) => setVerifyHash(event.target.value)}
                placeholder="粘贴 64 位 SHA-256 哈希，例如 9f2c…"
                spellCheck={false}
              />
              {verifyHash ? (
                <button type="button" className="search-clear" onClick={() => setVerifyHash('')} aria-label="清空">
                  <Icon name="x" size={14} />
                </button>
              ) : null}
            </div>
            <button type="submit" className="btn btn-primary" disabled={verifying}>
              {verifying ? <span className="spinner" /> : <Icon name="scan" size={17} />}
              {verifying ? '检索中…' : '链上验真'}
            </button>
          </form>
        </div>
        <div className="verify-hero-art">
          <span className="verify-art-icon"><Icon name="certificate" size={42} /></span>
          <div className="verify-art-ring" />
        </div>
      </section>

      {verifyError ? (
        <div className="inline-alert"><Icon name="alert" size={15} /><span>{verifyError}</span></div>
      ) : null}

      {verifyResult ? (
        <section className="card verify-outcome">
          <div className={`verify-result ${verifyResult.found ? 'verify-found' : 'verify-missing'}`}>
            <Icon name={verifyResult.found ? 'checkCircle' : 'alert'} size={24} />
            <div>
              <strong>{verifyResult.found ? '验真通过，链上记录与文件摘要一致' : '未在联盟链中找到该哈希'}</strong>
              <p>
                {verifyResult.found
                  ? `命中 ${verifyResult.matches.length} 条记录，账本完整性校验${verifyResult.chainVerification?.valid ? '通过' : '异常'}。`
                  : '请确认文件未被修改，或先通过右下角「发起存证」登记材料。'}
              </p>
            </div>
          </div>
          {verifyResult.matches?.length ? (
            <div className="verify-matches">
              {verifyResult.matches.map((match) => (
                <div key={`${match.txHash}-${match.certNo}`} className="verify-match">
                  <div className="verify-match-head">
                    <strong>{match.title}</strong>
                    <Badge tone="cyan">{match.category === 'notarization' ? '存证单据' : '流转材料'}</Badge>
                  </div>
                  <p>{match.detail}</p>
                  <div className="verify-match-meta">
                    <span><Icon name="layers" size={12} /> 区块 #{match.blockNumber}</span>
                    <span><Icon name="building" size={12} /> {match.orgName}</span>
                    <span className="mono">tx {shortHash(match.txHash, 12, 8)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="notary-layout">
        <section className="card">
          <div className="card-head">
            <div>
              <h3>存证记录</h3>
              <p>原产地证、卫生证、提单、报关单等材料摘要已写入联盟链</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
              <Icon name="plus" size={15} />
              发起存证
            </button>
          </div>

          <div className="notary-filters">
            <div className="search-box">
              <Icon name="search" size={16} />
              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="搜索存证编号、标题、签发机构或哈希…"
              />
            </div>
            <select value={docType} onChange={(event) => setDocType(event.target.value)}>
              <option value="">全部单据类型</option>
              {docTypes.map((type) => (
                <option key={type.key} value={type.key}>{type.label}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="loading-block"><Spinner size={20} /><span>正在读取链上存证…</span></div>
          ) : items.length === 0 ? (
            <EmptyState icon="certificate" title="暂无存证记录" description="点击「发起存证」上传材料并计算哈希，即可写入联盟链。" />
          ) : (
            <div className="notary-table">
              <div className="notary-row notary-head">
                <span>存证编号 / 标题</span>
                <span>类型 / 签发机构</span>
                <span>文件哈希</span>
                <span>链上位置</span>
                <span>操作</span>
              </div>
              {items.map((item) => (
                <div key={item.txHash} className="notary-row">
                  <div className="notary-cell">
                    <strong>{item.title}</strong>
                    <small className="mono">{item.certNo}</small>
                  </div>
                  <div className="notary-cell">
                    <Badge tone="violet">{item.docTypeLabel}</Badge>
                    <small>{item.issuer}</small>
                  </div>
                  <div className="notary-cell">
                    <span className="mono hash-text" title={item.fileHash}>{shortHash(item.fileHash, 12, 8)}</span>
                    <small>{item.fileName || '—'}</small>
                  </div>
                  <div className="notary-cell">
                    <span>区块 #{item.blockNumber}</span>
                    <small>{formatDateTime(item.createdAt)}</small>
                  </div>
                  <div className="notary-cell notary-actions">
                    <button type="button" className="link-btn" onClick={() => useRecordHash(item.fileHash)}>
                      验真
                    </button>
                    <span className="mono muted">{shortHash(item.txHash, 6, 6)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="notary-side">
          {receipt ? (
            <section className="card receipt-card">
              <div className="receipt-head">
                <span className="receipt-icon"><Icon name="checkCircle" size={22} /></span>
                <div>
                  <h3>存证成功</h3>
                  <p>{receipt.record?.certNo}</p>
                </div>
              </div>
              <div className="receipt-rows">
                <div><small>区块高度</small><strong>#{receipt.block?.number}</strong></div>
                <div><small>背书节点</small><strong>{receipt.block?.endorsements} / 3</strong></div>
                <div><small>签发机构</small><strong>{receipt.record?.issuer}</strong></div>
                <div><small>存证时间</small><strong>{formatDate(receipt.record?.createdAt)}</strong></div>
              </div>
              <div className="receipt-hash">
                <small>文件哈希</small>
                <HashLink value={receipt.record?.fileHash} chars={[18, 12]} />
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => useRecordHash(receipt.record?.fileHash)}>
                立即验真
              </button>
            </section>
          ) : null}

          <section className="card">
            <div className="card-head">
              <div>
                <h3>存证工作原理</h3>
                <p>链上只存摘要，不存文件本体</p>
              </div>
            </div>
            <div className="principle-list">
              <div><span>1</span><p>在浏览器本地计算文件 SHA-256，原始文件不出本机。</p></div>
              <div><span>2</span><p>哈希、单据类型、签发机构写入联盟链存证交易。</p></div>
              <div><span>3</span><p>验真时只比对哈希，任何内容改动都会导致不匹配。</p></div>
              <div><span>4</span><p>记录同时存在于海关、港口、品牌方三个节点。</p></div>
            </div>
          </section>

          <section className="card doctype-card">
            <div className="card-head">
              <div>
                <h3>常见单据</h3>
                <p>已支持 7 类跨境单证</p>
              </div>
            </div>
            <div className="doc-type-chips">
              {docTypes.map((type) => (
                <button
                  key={type.key}
                  type="button"
                  className="doc-type-chip"
                  onClick={() => {
                    setForm((prev) => ({ ...prev, docType: type.key }));
                    setCreateOpen(true);
                  }}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <Modal
        open={createOpen}
        wide
        title="发起链上存证"
        subtitle="计算材料哈希并提交至联盟链，由所选联盟成员签名"
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={submit} className="form-body">
          <div className="field-grid">
            <Field label="单据类型" required>
              <select value={form.docType} onChange={(event) => setForm((prev) => ({ ...prev, docType: event.target.value }))}>
                {docTypes.map((type) => (
                  <option key={type.key} value={type.key}>{type.label}</option>
                ))}
              </select>
            </Field>
            <Field label="关联商品编号" hint="可选">
              <input
                value={form.subjectId}
                onChange={(event) => setForm((prev) => ({ ...prev, subjectId: event.target.value }))}
                placeholder="如：FTZ-2026-0001"
              />
            </Field>
            <Field label="存证标题" required className="span-2">
              <input
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                placeholder="如：智利车厘子原产地证书"
                maxLength={80}
              />
            </Field>
            <Field label="签发机构" required>
              <input
                value={form.issuer}
                onChange={(event) => setForm((prev) => ({ ...prev, issuer: event.target.value }))}
                placeholder="如：智利农业部（SAG）"
                maxLength={80}
              />
            </Field>
            <Field label="签发日期">
              <input type="date" value={form.issuedAt} onChange={(event) => setForm((prev) => ({ ...prev, issuedAt: event.target.value }))} />
            </Field>
            <Field label="提交节点">
              <select value={form.orgId} onChange={(event) => setForm((prev) => ({ ...prev, orgId: event.target.value }))}>
                <option value="customs">洋浦海关（监管方）</option>
                <option value="port">自贸港港口集团（运营方）</option>
                <option value="brand">跨境品牌方（发起方）</option>
              </select>
            </Field>
            <Field label="材料文件" required hint="本地计算 SHA-256">
              <label className="file-drop">
                <Icon name="upload" size={18} />
                <span>{hashing ? '计算中…' : form.fileName || '点击选择文件'}</span>
                <input type="file" onChange={(event) => handleFile(event.target.files?.[0])} />
              </label>
            </Field>
            <Field label="文件 SHA-256" required className="span-2">
              <input
                value={form.fileHash}
                onChange={(event) => setForm((prev) => ({ ...prev, fileHash: event.target.value }))}
                placeholder="选择文件后自动填充，也可手动粘贴"
                className="mono"
              />
            </Field>
            <Field label="备注" className="span-2">
              <textarea
                rows={2}
                value={form.remark}
                onChange={(event) => setForm((prev) => ({ ...prev, remark: event.target.value }))}
                placeholder="补充说明，将随存证一并上链"
                maxLength={300}
              />
            </Field>
          </div>
          <div className="modal-submit">
            <button type="button" className="btn btn-ghost" onClick={() => setCreateOpen(false)}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={submitting || hashing}>
              {submitting ? <span className="spinner" /> : <Icon name="upload" size={16} />}
              {submitting ? '正在共识…' : '签名并存证上链'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
