import React, { useState } from 'react';

/**
 * 通用步骤条：视觉沿用 Nothing 点阵设计（圆点 + 连线 + 红色当前节点）。
 *  - order  : 状态 key 的固定顺序
 *  - labels : { key: 中文标签 }
 *  - status : 当前状态 key
 *  - title  : 左上角的 eyebrow 标题（如 FLOW / 工单）
 *  - hint   : 右上角的小字（如当前节点序号）
 */
export function ProgressStepper({ order, labels, status, title, hint }) {
  const [open, setOpen] = useState(false);
  const index = order.indexOf(status);
  const count = order.length;
  const pct = index <= 0 || count <= 1 ? 0 : (index / (count - 1)) * 100;
  const left = count <= 1 ? 0 : 50 / count;
  const current = labels[status] || status || '—';

  return (
    <div className={`stepper-block${open ? ' open' : ''}`}>
      {(title || hint) ? (
        <button
          type="button"
          className="stepper-head"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="stepper-head-main">
            <span className="eyebrow">{title}</span>
            <span className="stepper-now">{current}</span>
          </span>
          <span className="stepper-head-side">
            <span className="hint-text">{hint || ''}</span>
            <span className="stepper-caret" aria-hidden="true" />
          </span>
        </button>
      ) : null}
      <div
        className={`stepper ${count > 6 ? 'compact' : ''}`}
        data-status={status}
        style={{ '--stepper-count': count }}
      >
        <div className="stepper-track" style={{ left: `${left}%`, right: `${left}%` }} aria-hidden="true">
          <div className="stepper-fill" style={{ width: `${pct}%` }} />
        </div>
        {order.map((s, i) => {
          const state = i < index ? 'done' : i === index ? 'now' : 'todo';
          return (
            <div key={s} className={`step ${state}`} title={labels[s] || s}>
              <span className="step-dot" />
              <span className="step-label">{labels[s] || s}</span>
              <span className="step-no">{String(i + 1).padStart(2, '0')}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
