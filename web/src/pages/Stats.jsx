import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { fmtShortDate, ROLE } from '../utils.js';

function Bars({ rows, accent }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="bar-row" key={r.value}>
          <div className="bar-lbl">
            <span>{r.label || r.value}</span>
            <span className="n">{String(r.count).padStart(2, '0')}</span>
          </div>
          <div className="bar-track">
            <div
              className={`bar-fill ${r.accent || accent ? 'red' : ''}`}
              style={{ width: `${(r.count / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Stats() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.stats().then(setData).catch((e) => setError(e.message || '加载失败'));
  }, []);

  if (error) return <div className="panel" style={{ padding: 24, color: '#ff8b90' }}>{error}</div>;
  if (!data) {
    return (
      <div className="panel" style={{ padding: 40, textAlign: 'center' }}>
        <div className="dot-glyph">··</div>
        <p className="hint-text">正在汇总数据…</p>
      </div>
    );
  }

  const totals = data.totals;
  const openTotal = totals.fresh + totals.working;
  const peak = Math.max(1, ...data.series.map((d) => Math.max(d.created, d.resolved)));

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">OVERVIEW / 02</p>
          <div className="title"><h1>数据看板</h1></div>
        </div>
        <div className="page-actions">
          <span className="hint-text">统计周期 · 最近 14 天</span>
        </div>
      </header>

      <div className="stat-grid">
        <div className="stat-cell">
          <div className="lbl"><span>TOTAL TICKETS</span><span>工单总量</span></div>
          <div className="val dot-num">{String(totals.total).padStart(3, '0')}</div>
          <div className="hint">累计创建 · 全部状态</div>
        </div>
        <div className="stat-cell">
          <div className="lbl"><span>OPEN</span><span>未完结</span></div>
          <div className="val dot-num">{String(openTotal).padStart(2, '0')}</div>
          <div className="hint">待受理 {totals.fresh} · 处理中 {totals.working}</div>
        </div>
        <div className="stat-cell red">
          <div className="lbl"><span>URGENT OPEN</span><span>紧急未完结</span></div>
          <div className="val dot-num">{String(totals.urgent_open).padStart(2, '0')}</div>
          <div className="hint">需要优先响应</div>
        </div>
        <div className="stat-cell">
          <div className="lbl"><span>AVG RESOLVE</span><span>平均解决时长</span></div>
          <div className="val dot-num">{data.avgResolutionHours == null ? '—' : data.avgResolutionHours}</div>
          <div className="hint">小时 · 已解决 {data.resolvedCount} 单</div>
        </div>
      </div>

      <div className="stats-cols">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel">
            <div className="panel-head">
              <span className="eyebrow">FLOW / 14 DAYS</span>
              <span className="hint-text">新建 vs 解决</span>
            </div>
            <div className="chart">
              {data.series.map((d) => (
                <div className="chart-col" key={d.date} title={`${d.date} 新建 ${d.created} / 解决 ${d.resolved}`}>
                  <div className="bars2">
                    <div className="c" style={{ height: `${(d.created / peak) * 100}%` }} />
                    <div className="r" style={{ height: `${(d.resolved / peak) * 100}%` }} />
                  </div>
                  <div className="d">{fmtShortDate(d.date)}</div>
                </div>
              ))}
            </div>
            <div className="legend">
              <span><i style={{ background: '#3a3a3a' }} />新建</span>
              <span><i style={{ background: '#d71921' }} />解决</span>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="eyebrow">CATEGORY</span>
              <span className="hint-text">分类分布</span>
            </div>
            <Bars rows={data.category.map((c) => ({ value: c.value, label: c.value, count: c.count }))} />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel">
            <div className="panel-head">
              <span className="eyebrow">STATUS</span>
              <span className="hint-text">状态分布</span>
            </div>
            <Bars
              rows={data.status.map((s) => ({
                value: s.value,
                label: s.label,
                count: s.count,
                accent: s.value === 'processing',
              }))}
            />
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="eyebrow">WORKLOAD</span>
              <span className="hint-text">用户负载</span>
            </div>
            {data.agents.length === 0 ? (
              <p className="hint-text" style={{ padding: 16 }}>还没有用户</p>
            ) : (
              <div className="meta-list">
                {data.agents.map((a) => (
                  <div className="meta-row" key={a.id}>
                    <dt style={{ letterSpacing: 0 }}>
                      {a.display_name}
                      <span style={{ marginLeft: 8, color: '#4f4f4d' }}>{ROLE[a.role] || a.role}</span>
                    </dt>
                    <dd className="mono">{String(a.open_count || 0).padStart(2, '0')} 单在办</dd>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="eyebrow">NOTES</span>
              <span className="hint-text">口径</span>
            </div>
            <p className="hint-text" style={{ padding: '12px 16px', lineHeight: 1.7 }}>
              未完结 = 待受理 + 已受理 + 处理中；平均解决时长只统计已解决工单，按创建到解决的自然小时计算。
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
