import io
p = r"C:\Project\WorkGo-web\web\src\styles.css"
s = io.open(p, encoding="utf-8").read()
extra = """

/* ---------- mobile polish (<= 900px) ---------- */
@media (max-width: 900px) {
  html { -webkit-text-size-adjust: 100%; }
  body { overscroll-behavior-y: none; }
  .trow { -webkit-tap-highlight-color: transparent; }
  .trow:active { background: #121212; }
  .btn:active, .seg button:active, .nav-item:active { opacity: .85; }
  .filters { gap: 8px; }
  .filters .select { flex: 1 1 calc(33.33% - 8px); min-width: 0; }
  .filters .search { min-width: 0; }
  .filters .search input { font-size: 16px; }
  .seg { width: 100%; }
  .seg button { flex: 1 0 auto; }
  .table:not(.utable) .trow { padding: 13px 12px; }
  .t-title { min-width: 0; }
  .t-title .txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .page-actions { gap: 8px; }
  .page-actions .btn { flex: 1 1 auto; }
  .input, .select, .textarea { font-size: 16px; }
  .filters .select { font-size: 13px; }
  .row-actions { flex-wrap: wrap; }
  .detail .row-actions .btn { flex: 1 1 auto; }
  .meta-list .meta-row { gap: 10px; }
  .rail {
    padding-top: calc(10px + env(safe-area-inset-top));
  }
  .trow { -webkit-touch-callout: none; }
}
@media (max-width: 600px) {
  .main { padding: 14px 12px calc(40px + env(safe-area-inset-bottom)); }
  .filters .select { flex: 1 1 calc(50% - 8px); }
  .kpi-grid { grid-template-columns: minmax(0, 1fr); }
  .panel-head { padding: 12px 14px; }
  .page-head { margin-bottom: 16px; padding-bottom: 14px; }
  .seg button { padding: 0 9px; font-size: 12px; }
}
"""
if "mobile polish" not in s:
    s = s + extra
    io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("mobile polish added:", "mobile polish" in s)
