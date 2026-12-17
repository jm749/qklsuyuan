import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { copyText } from '../utils.js';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const counter = useRef(0);

  const push = useCallback((type, message, detail) => {
    counter.current += 1;
    const id = counter.current;
    setToasts((items) => [...items, { id, type, message, detail }]);
    setTimeout(() => {
      setToasts((items) => items.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const value = useMemo(
    () => ({
      success: (message, detail) => push('success', message, detail),
      error: (message, detail) => push('error', message, detail),
      info: (message, detail) => push('info', message, detail),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            <span className="toast-icon">
              <Icon name={toast.type === 'error' ? 'alert' : toast.type === 'success' ? 'checkCircle' : 'sparkles'} size={18} />
            </span>
            <span className="toast-body">
              <strong>{toast.message}</strong>
              {toast.detail ? <small>{toast.detail}</small> : null}
            </span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast 必须在 ToastProvider 内使用');
  return ctx;
}

export function Badge({ children, tone = 'blue', dot = false, className = '' }) {
  return (
    <span className={`badge badge-${tone} ${className}`}>
      {dot ? <i className="badge-dot" /> : null}
      {children}
    </span>
  );
}

export function ProgressBar({ value = 0, tone = 'teal', height = 6, animated = false }) {
  return (
    <div className="progress" style={{ height }}>
      <div
        className={`progress-inner progress-${tone} ${animated ? 'progress-animated' : ''}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function CopyButton({ value, label = '复制', className = '', compact = false }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  return (
    <button
      type="button"
      className={`copy-btn ${compact ? 'copy-btn-compact' : ''} ${className}`}
      title={label}
      onClick={async () => {
        const ok = await copyText(value);
        if (ok) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } else {
          toast.error('复制失败，请手动选择文本');
        }
      }}
    >
      <Icon name={copied ? 'check' : 'copy'} size={compact ? 13 : 15} />
      {compact ? null : <span>{copied ? '已复制' : label}</span>}
    </button>
  );
}

export function Modal({ open, title, subtitle, onClose, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const handler = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handler);
    document.body.classList.add('modal-open');
    return () => {
      window.removeEventListener('keydown', handler);
      document.body.classList.remove('modal-open');
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-mask" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
      <div className={`modal-card ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Spinner({ size = 18 }) {
  return <span className="spinner" style={{ width: size, height: size }} />;
}

export function EmptyState({ icon = 'box', title = '暂无数据', description = '' }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={26} />
      </span>
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
    </div>
  );
}

export function SectionHead({ eyebrow, title, description, actions }) {
  return (
    <div className="section-head">
      <div>
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="section-actions">{actions}</div> : null}
    </div>
  );
}

export function Field({ label, hint, required, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">
        {label}
        {required ? <i className="required">*</i> : null}
        {hint ? <em>{hint}</em> : null}
      </span>
      {children}
    </label>
  );
}

export function HashLink({ value, label = '', chars = [12, 10] }) {
  if (!value) return <span className="mono muted">—</span>;
  return (
    <span className="hash-inline">
      {label ? <span className="hash-label">{label}</span> : null}
      <span className="mono hash-value" title={value}>
        {value.length > chars[0] + chars[1] + 2 ? `${value.slice(0, chars[0])}…${value.slice(-chars[1])}` : value}
      </span>
      <CopyButton value={value} compact />
    </span>
  );
}

export function ConfirmButton({ children, className = 'btn btn-ghost', icon, onClick, ...rest }) {
  return (
    <button type="button" className={className} onClick={onClick} {...rest}>
      {icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </button>
  );
}

export function DataRow({ label, children, mono = false }) {
  return (
    <div className="data-row">
      <span className="data-label">{label}</span>
      <span className={`data-value ${mono ? 'mono' : ''}`}>{children ?? '—'}</span>
    </div>
  );
}
