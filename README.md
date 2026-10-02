# SmartWater – Pipeline Contamination Monitoring

```
smart-water-monitoring/
├── frontend/   index.html (front page) → architecture.html → dashboard.html (+ CSV upload at bottom)
│   ├── css/style.css
│   └── js/dashboard.js
├── backend/    app.py (Flask API), requirements.txt
└── docs/       flowchart.mermaid
```

## How to use
1. Install Python 3.9+ and open a terminal in `backend/`.
2. `pip install -r requirements.txt`
3. `python app.py`
4. Open **http://localhost:5000** (Flask also serves the frontend). You can instead open `frontend/index.html` with VS Code Live Server – the backend just has to be running.
5. Go Home → Proposed Architecture → Dashboard, scroll to the bottom, choose your CSV, click **Analyze CSV**.

## CSV format (your own data – no sample data is included)
Header names are case-insensitive. Use any sensor columns you have.

| Column | Meaning |
|---|---|
| `timestamp` | optional |
| `stage` | `raw` (before) or `treated` (after) – needed for the treatment check |
| `ph` `tds` `turbidity` `temperature` `bacteria` `orp` | sensor readings |
| `lab_contaminated` | lab truth, `0/1` or `safe/unsafe` – needed for the sensor-accuracy check |
| `detected` | optional: the ESP32's own 0/1 decision. If missing, the website limits below are used |

Safe limits (edit `LIMITS` in `backend/app.py`): pH 6.5–8.5, TDS ≤ 300 ppm, turbidity ≤ 1 NTU, temperature 5–35 °C, bacteria ≤ 100, ORP ≥ 250 mV.

## How results are decided
- **Water change**: per parameter, mean raw vs treated, % change, % of readings within limit.
- **Treatment better**: unsafe-reading rate raw vs treated. "Better" = it dropped and treated is ≤ 5 % unsafe.
- **Sensors correct**: confusion matrix vs `lab_contaminated`. "Correct" = accuracy ≥ 90 % and recall ≥ 90 % (missed contamination is the dangerous error).

API: `POST /api/analyze` (multipart field `file`), `GET /api/health`.

Troubleshooting: "Cannot reach the backend" → run `python app.py`. Treatment/detection shows "Not compared / Not verified" → add the `stage` / `lab_contaminated` column.
