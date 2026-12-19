import io
p = r"C:\Project\WorkGo-web\web\src\components\ProgressStepper.jsx"
s = io.open(p, encoding="utf-8").read()
s = s.replace("import React from 'react';", "import React, { useState } from 'react';")
old = """export function ProgressStepper({ order, labels, status, title, hint }) {
  const index = order.indexOf(status);
  const count = order.length;
  const pct = index <= 0 || count <= 1 ? 0 : (index / (count - 1)) * 100;
  const left = count <= 1 ? 0 : 50 / count;

  return (
    <div className="stepper-block">
      {(title || hint) ? (
        <div className="stepper-head">
          <span className="eyebrow">{title}</span>
          <span className="hint-text">{hint || ''}</span>
        </div>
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
}"""
new = """export function ProgressStepper({ order, labels, status, title, hint }) {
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
}"""
if old not in s:
    raise SystemExit('old stepper block not found')
s = s.replace(old, new)
io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print('stepper updated')

p2 = r"C:\Project\WorkGo-web\web\src\styles.css"
c = io.open(p2, encoding="utf-8").read()
old_head = """.stepper-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}"""
new_head = """.stepper-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.stepper-head-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.stepper-now {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stepper-head-side {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.stepper-caret {
  width: 7px;
  height: 7px;
  border-right: 1.5px solid var(--muted);
  border-bottom: 1.5px solid var(--muted);
  transform: rotate(45deg) translateY(-2px);
  transition: transform 0.2s;
}

.stepper-block.open .stepper-caret {
  transform: rotate(-135deg) translateY(-2px);
}

/* 移动端：步骤条默认收起，点标题栏展开 */
@media (max-width: 900px) {
  .stepper-block .stepper {
    display: none;
  }
  .stepper-block.open .stepper {
    display: grid;
  }
  .stepper-head {
    padding: 8px 0;
  }
}"""
if old_head not in c:
    raise SystemExit('stepper-head rule not found')
c = c.replace(old_head, new_head)
io.open(p2, "w", encoding="utf-8", newline="\n").write(c)
print('css updated')
