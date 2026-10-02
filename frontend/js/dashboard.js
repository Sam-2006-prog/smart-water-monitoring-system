// Backend address: same origin when served by Flask (port 5000), otherwise localhost:5000
const API = location.port === "5000" ? "" : "http://localhost:5000";
const NAMES = {ph: ["pH", ""], tds: ["TDS", "ppm"], turbidity: ["Turbidity", "NTU"],
  temperature: ["Temperature", "°C"], bacteria: ["Bacterial count", ""], orp: ["ORP", "mV"]};
const $ = id => document.getElementById(id);
const f = v => (v === null || v === undefined) ? "–" : v;

function spark(raw, tr) {
  const all = [...raw, ...tr];
  if (all.length < 2) return "";
  const min = Math.min(...all), rg = (Math.max(...all) - min) || 1;
  const line = (a, c) => a.length < 2 ? "" : `<polyline fill="none" stroke="${c}" stroke-width="1.6" points="${
    a.map((v, i) => `${(i / (a.length - 1) * 200).toFixed(1)},${(38 - (v - min) / rg * 34).toFixed(1)}`).join(" ")}"/>`;
  return `<svg class="sp" viewBox="0 0 200 40" preserveAspectRatio="none">${line(raw, "#e0673b")}${line(tr, "#139b6d")}</svg>`;
}

function render(d) {
  $("empty").hidden = true; $("results").hidden = false;
  const t = d.treatment, s = d.detection, c = d.counts;
  const cm = s.tp === undefined ? "" : `<table class="cm"><tr><th></th><th>Sensor: unsafe</th><th>Sensor: safe</th></tr>
    <tr><th>Lab: contaminated</th><td>${s.tp}</td><td class="bad">${s.fn}</td></tr>
    <tr><th>Lab: clean</th><td class="bad">${s.fp}</td><td>${s.tn}</td></tr></table>
    <small>Accuracy ${f(s.accuracy)}% · Precision ${f(s.precision)}% · Recall ${f(s.recall)}% (source: ${s.source})</small>`;
  $("summary").innerHTML = `
    <div class="verdict ${t.level}"><h3>Is the treatment better?</h3><strong>${t.title}</strong><p>${t.message}</p></div>
    <div class="verdict ${s.level}"><h3>Do sensors detect contamination correctly?</h3><strong>${s.title}</strong><p>${s.message}</p>${cm}</div>
    <div class="verdict info"><h3>Data loaded</h3><strong>${d.rows} rows</strong>
      <p>Raw: ${c.raw} · Treated: ${c.treated} · Other: ${c.other}<br>Columns used: ${d.columns_used.join(", ")}</p>
      ${d.warnings.map(w => `<p>⚠ ${w}</p>`).join("")}</div>`;
  $("params").innerHTML = Object.entries(d.parameters).map(([k, p]) => `
    <div class="reading"><div class="reading-title">${NAMES[k][0]}<span>${NAMES[k][1]}</span></div>
      <div class="ba"><div><small>Before</small><strong>${f(p.raw_mean)}</strong></div><span>→</span>
      <div><small>After</small><strong>${f(p.treated_mean)}</strong></div></div>
      <small>Change: ${p.change_pct === null ? "–" : p.change_pct + "%"} · Within limit: ${f(p.raw_ok)}% → ${f(p.treated_ok)}%</small><br>
      <span class="badge ${p.status}">${p.status === "n/a" ? "not comparable" : p.status}</span>
      ${spark(p.raw_series, p.treated_series)}<small class="key">Safe limit: ${p.limit}</small></div>`).join("");
}

const msg = (m, err) => { $("msg").textContent = m; $("msg").className = err ? "err" : ""; };
$("file").onchange = e => $("fname").textContent = "📄 " + (e.target.files[0]?.name || "Click to choose a CSV file");
$("go").onclick = async () => {
  const file = $("file").files[0];
  if (!file) return msg("Choose a CSV file first.", true);
  msg("Analyzing…");
  const fd = new FormData(); fd.append("file", file);
  try {
    const r = await fetch(API + "/api/analyze", {method: "POST", body: fd});
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "Server error");
    render(d); msg(`Done: ${d.rows} rows analyzed.`);
    $("results").scrollIntoView({behavior: "smooth"});
  } catch (e) {
    msg(e instanceof TypeError ? "Cannot reach the backend. Start it with: python app.py" : e.message, true);
  }
};
