import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Badge, EmptyState, ProgressBar, Spinner } from '../components/ui.jsx';
import { api } from '../api.js';
import { categoryIcon, countryFlag, formatNumber, timeAgo, STATUS_META } from '../utils.js';

const FILTERS = ['全部', '在途', '已申报', '查验中', '已放行', '保税仓储', '在售', '已备案'];

export default function ProductsPage() {
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('全部');
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = { pageSize: 24 };
        if (keyword.trim()) params.keyword = keyword.trim();
        if (status !== '全部') params.status = status;
        const result = await api.products(params);
        if (alive) setData(result);
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setLoading(false);
      }
    }, 260);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [keyword, status]);

  const summary = useMemo(() => {
    const items = data.items || [];
    const done = items.filter((item) => item.progress?.percent === 100).length;
    return { done };
  }, [data]);

  return (
    <div className="page-stack">
      <section className="card toolbar-card">
        <div className="toolbar">
          <div className="search-box">
            <Icon name="search" size={17} />
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索商品名称、批次号、品牌、原产国或商品编号…"
              aria-label="搜索商品"
            />
            {keyword ? (
              <button type="button" className="search-clear" onClick={() => setKeyword('')} aria-label="清空">
                <Icon name="x" size={14} />
              </button>
            ) : null}
          </div>
          <div className="toolbar-meta">
            <span>共 <strong>{formatNumber(data.total)}</strong> 件商品</span>
            <span className="toolbar-divider" />
            <span>{summary.done} 件已完成全链路</span>
            <Link to="/register" className="btn btn-primary btn-sm">
              <Icon name="plus" size={15} />
              新增备案
            </Link>
          </div>
        </div>
        <div className="filter-chips">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              className={`chip ${status === item ? 'chip-active' : ''}`}
              onClick={() => setStatus(item)}
            >
              {item}
              {item !== '全部' ? (
                <em className={`chip-dot seg-${STATUS_META[item]?.tone || 'blue'}`} />
              ) : null}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="loading-block">
          <Spinner size={22} />
          <span>正在从联盟链读取商品数据…</span>
        </div>
      ) : error ? (
        <EmptyState icon="alert" title="读取失败" description={error} />
      ) : data.items.length === 0 ? (
        <EmptyState icon="box" title="没有匹配的商品" description="换个关键词或状态筛选试试，也可以先发起一笔商品备案。" />
      ) : (
        <section className="product-grid">
          {data.items.map((product) => {
            const tone = STATUS_META[product.status]?.tone || 'blue';
            return (
              <Link to={`/products/${product.productId}`} key={product.productId} className="product-card">
                <div className="product-top">
                  <span className={`product-emoji tone-bg-${tone}`}>{categoryIcon(product)}</span>
                  <div className="product-title">
                    <strong>{product.name}</strong>
                    <small>
                      {product.brand} · {product.productId}
                    </small>
                  </div>
                  <Badge tone={tone}>{product.status}</Badge>
                </div>

                <div className="product-meta">
                  <span>
                    {countryFlag(product.originCountry)} {product.originCountry}
                  </span>
                  <span>批次 {product.batchNo}</span>
                  <span>{product.spec || `${product.quantity} ${product.unit}`}</span>
                </div>

                <div className="product-progress">
                  <div className="product-progress-head">
                    <span>
                      全链路进度 <strong>{product.progress?.completed}/{product.progress?.total}</strong>
                    </span>
                    <span>{product.progress?.percent}%</span>
                  </div>
                  <ProgressBar value={product.progress?.percent || 0} tone={tone} />
                </div>

                <div className="product-foot">
                  <span className="product-last">
                    {product.lastEvent?.icon} {product.lastEvent?.label}
                    <em>{timeAgo(product.lastEvent?.time)}</em>
                  </span>
                  <span className="product-link">
                    查看溯源 <Icon name="chevronRight" size={14} />
                  </span>
                </div>
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}
