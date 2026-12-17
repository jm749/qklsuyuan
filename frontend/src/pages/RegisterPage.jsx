import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Badge, Field, HashLink, useToast } from '../components/ui.jsx';
import { api } from '../api.js';
import { categoryIcon } from '../utils.js';

const EMPTY_FORM = {
  name: '',
  brand: '',
  originCountry: '',
  hsCode: '',
  batchNo: '',
  spec: '',
  importer: '',
  exporter: '',
  quantity: '',
  unit: '箱',
  declaredValue: '',
  currency: 'CNY',
  productionDate: '',
  expiryDate: '',
  destPort: '洋浦港',
};

const SAMPLE = {
  name: '越南进口猫山王榴莲冻肉',
  brand: 'Mekong Fresh',
  originCountry: '越南',
  hsCode: '0810.60.00',
  batchNo: 'VN-2026-1123',
  spec: '500g/盒',
  importer: '海南洋浦国际生鲜有限公司',
  exporter: 'Mekong Fresh Co., Ltd.',
  quantity: '3000',
  unit: '盒',
  declaredValue: '268000',
  currency: 'CNY',
  productionDate: '2026-11-18',
  expiryDate: '2027-11-18',
  destPort: '洋浦港',
};

export default function RegisterPage() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const toast = useToast();
  const navigate = useNavigate();

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    const required = ['name', 'brand', 'originCountry', 'hsCode', 'batchNo', 'importer', 'exporter', 'quantity', 'unit'];
    const missing = required.filter((key) => !String(form[key] || '').trim());
    if (missing.length) {
      toast.error('请完善必填信息', `缺少 ${missing.length} 个必填字段`);
      return;
    }
    setSubmitting(true);
    setReceipt(null);
    try {
      const result = await api.registerProduct({
        ...form,
        quantity: Number(form.quantity),
        declaredValue: Number(form.declaredValue || 0),
      });
      setReceipt(result);
      toast.success('商品备案已上链', `区块 #${result.block?.number ?? '待确认'} · 由品牌方节点签名`);
      setForm(EMPTY_FORM);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      toast.error('备案失败', error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-stack register-layout">
      <section className="card form-card">
        <div className="card-head">
          <div>
            <h3>跨境商品备案</h3>
            <p>备案信息由品牌方节点签名，经 2/3 节点背书后写入联盟链，作为后续流转与存证的唯一凭证。</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm(SAMPLE)}>
            <Icon name="sparkles" size={15} />
            填入示例
          </button>
        </div>

        <form onSubmit={submit} className="form-body">
          <div className="form-section">
            <div className="form-section-head">
              <span className="form-step">01</span>
              <div>
                <h4>商品基本信息</h4>
                <p>用于建立链上商品档案与批次标识</p>
              </div>
            </div>
            <div className="field-grid">
              <Field label="商品名称" required className="span-2">
                <input value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="如：智利进口车厘子（桑缇娜）" maxLength={80} />
              </Field>
              <Field label="品牌" required>
                <input value={form.brand} onChange={(event) => update('brand', event.target.value)} placeholder="品牌或生产商名称" maxLength={60} />
              </Field>
              <Field label="原产国 / 地区" required>
                <input value={form.originCountry} onChange={(event) => update('originCountry', event.target.value)} placeholder="如：智利" maxLength={40} />
              </Field>
              <Field label="HS 编码" required hint="海关商品编码">
                <input value={form.hsCode} onChange={(event) => update('hsCode', event.target.value)} placeholder="如：0810.10.00" maxLength={20} />
              </Field>
              <Field label="批次号" required>
                <input value={form.batchNo} onChange={(event) => update('batchNo', event.target.value)} placeholder="如：CL-2026-1108" maxLength={40} />
              </Field>
              <Field label="规格">
                <input value={form.spec} onChange={(event) => update('spec', event.target.value)} placeholder="如：5kg/箱 · J级" maxLength={60} />
              </Field>
              <Field label="生产日期">
                <input type="date" value={form.productionDate} onChange={(event) => update('productionDate', event.target.value)} />
              </Field>
              <Field label="保质期至">
                <input type="date" value={form.expiryDate} onChange={(event) => update('expiryDate', event.target.value)} />
              </Field>
            </div>
          </div>

          <div className="form-section">
            <div className="form-section-head">
              <span className="form-step">02</span>
              <div>
                <h4>贸易与申报信息</h4>
                <p>报关主体、数量与价值将一并写入链上备案记录</p>
              </div>
            </div>
            <div className="field-grid">
              <Field label="境内进口商" required>
                <input value={form.importer} onChange={(event) => update('importer', event.target.value)} placeholder="进口商企业全称" maxLength={80} />
              </Field>
              <Field label="境外出口商" required>
                <input value={form.exporter} onChange={(event) => update('exporter', event.target.value)} placeholder="境外出口商名称" maxLength={80} />
              </Field>
              <Field label="数量" required>
                <input type="number" min="1" value={form.quantity} onChange={(event) => update('quantity', event.target.value)} placeholder="如：1200" />
              </Field>
              <Field label="单位" required>
                <select value={form.unit} onChange={(event) => update('unit', event.target.value)}>
                  {['箱', '件', '瓶', '罐', '袋', '盒', '托', '千克'].map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
              </Field>
              <Field label="申报价值">
                <input type="number" min="0" value={form.declaredValue} onChange={(event) => update('declaredValue', event.target.value)} placeholder="如：368000" />
              </Field>
              <Field label="币种">
                <select value={form.currency} onChange={(event) => update('currency', event.target.value)}>
                  <option value="CNY">人民币 CNY</option>
                  <option value="USD">美元 USD</option>
                  <option value="EUR">欧元 EUR</option>
                </select>
              </Field>
              <Field label="目的口岸">
                <select value={form.destPort} onChange={(event) => update('destPort', event.target.value)}>
                  {['洋浦港', '海口港', '三亚港', '海口美兰机场'].map((port) => (
                    <option key={port} value={port}>{port}</option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          <div className="form-submit">
            <div className="submit-hint">
              <Icon name="shield" size={17} />
              <span>提交后由 <strong>跨境品牌方节点</strong> 使用 ECDSA 私钥签名，至少 2 个联盟节点背书后写入区块。</span>
            </div>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <span className="spinner" /> : <Icon name="upload" size={17} />}
              {submitting ? '正在签名与共识…' : '提交备案并上链'}
            </button>
          </div>
        </form>
      </section>

      <aside className="register-side">
        {receipt ? (
          <section className="card receipt-card">
            <div className="receipt-head">
              <span className="receipt-icon"><Icon name="checkCircle" size={22} /></span>
              <div>
                <h3>备案成功，已写入联盟链</h3>
                <p>商品编号 {receipt.product?.productId}</p>
              </div>
            </div>
            <div className="receipt-rows">
              <div><small>区块高度</small><strong>#{receipt.block?.number ?? '待确认'}</strong></div>
              <div><small>背书节点</small><strong>{receipt.block?.endorsements ?? '—'} / 3</strong></div>
              <div><small>出块节点</small><strong>{receipt.block?.proposer?.orgName || '—'}</strong></div>
              <div><small>交易签名</small><strong>ECDSA 已验证</strong></div>
            </div>
            <div className="receipt-hash">
              <small>交易哈希</small>
              <HashLink value={receipt.tx?.txHash} chars={[20, 12]} />
            </div>
            <div className="receipt-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/products/${receipt.product?.productId}`)}>
                查看溯源详情
              </button>
              <Link to={`/flow?product=${receipt.product?.productId}`} className="btn btn-ghost btn-sm">
                继续流转
                <Icon name="chevronRight" size={14} />
              </Link>
            </div>
          </section>
        ) : (
          <section className="card guide-card">
            <div className="card-head">
              <div>
                <h3>备案即上链</h3>
                <p>三步完成可信商品档案建立</p>
              </div>
            </div>
            <ol className="guide-list">
              <li>
                <span>1</span>
                <div><strong>填写商品要素</strong><p>名称、批次、HS 编码与原产地等基础信息。</p></div>
              </li>
              <li>
                <span>2</span>
                <div><strong>品牌方节点签名</strong><p>使用该机构私钥对交易哈希签名，确保来源可信。</p></div>
              </li>
              <li>
                <span>3</span>
                <div><strong>2/3 节点背书出块</strong><p>海关、港口、品牌方共同验证后写入区块，不可篡改。</p></div>
              </li>
            </ol>
            <div className="guide-note">
              <Icon name="alert" size={15} />
              <span>为避免重复，同一商品批次建议只备案一次。</span>
            </div>
          </section>
        )}

        <section className="card sample-card">
          <div className="card-head">
            <div>
              <h3>当前支持的业务闭环</h3>
              <p>7 个环节，覆盖从原产地到消费者</p>
            </div>
          </div>
          <div className="step-chips">
            {['📋 备案', '🚢 启运', '🛃 申报', '🔍 查验', '✅ 放行', '🏬 仓储', '🛒 上架'].map((step) => (
              <span key={step} className="step-chip">{step}</span>
            ))}
          </div>
          <div className="sample-product">
            <span className="sample-emoji">{categoryIcon({ name: form.name })}</span>
            <div>
              <strong>{form.name || '待备案商品'}</strong>
              <small>{form.brand || '品牌'} · {form.originCountry || '原产地'}</small>
            </div>
            <Badge tone="slate">草稿</Badge>
          </div>
        </section>
      </aside>
    </div>
  );
}
