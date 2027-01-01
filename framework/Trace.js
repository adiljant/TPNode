export function renderTracePanel({ req, durationMs, sqls = [], memoryMb = 0 }) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sqlItems = sqls.length > 0
    ? sqls.map((s) => `<li><code>${esc(s.sql)}</code> <span style="color:#0f766e;">(${s.durationMs}ms)</span></li>`).join('')
    : '<li>无 SQL 查询</li>';

  return `
<div id="tpnode-trace" style="position:fixed;right:16px;bottom:16px;z-index:99999;font-family:monospace;font-size:12px;">
  <button onclick="var b=document.getElementById('tpnode-trace-body');b.style.display=b.style.display==='none'?'block':'none';"
    style="background:#0f766e;color:#fff;border:none;border-radius:6px;padding:6px 12px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.2);">
    TPNode Trace · ${durationMs}ms · ${sqls.length} SQL
  </button>
  <div id="tpnode-trace-body" style="display:none;margin-top:6px;width:460px;max-height:280px;overflow:auto;background:#1f2328;color:#e6edf3;padding:12px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.3);">
    <div><strong>请求：</strong>${esc(req.method)} ${esc(req.url)}</div>
    <div><strong>路由：</strong>${esc(req.appName)} / ${esc(req.controller)} / ${esc(req.action)}</div>
    <div><strong>耗时：</strong>${durationMs}ms &nbsp; <strong>内存：</strong>${memoryMb.toFixed(1)} MB</div>
    <hr style="border:0;border-top:1px solid #30363d;margin:8px 0;" />
    <div><strong>SQL 记录 (${sqls.length})：</strong></div>
    <ul style="margin:6px 0 0;padding-left:18px;line-height:1.5;">${sqlItems}</ul>
  </div>
</div>`;
}
