"""SmartWater backend - analyses the CSV uploaded from the dashboard.
Run:  pip install -r requirements.txt   then   python app.py   (http://localhost:5000)"""
import numpy as np
import pandas as pd
from flask import Flask, jsonify, request

app = Flask(__name__, static_folder="../frontend", static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024

# Safe limits (same as the website). None = no limit on that side.
LIMITS = {"ph": (6.5, 8.5), "tds": (None, 300), "turbidity": (None, 1),
          "temperature": (5, 35), "bacteria": (None, 100), "orp": (250, None)}
ALIASES = {"temp": "temperature", "turb": "turbidity", "bacterial": "bacteria",
           "bacteria_count": "bacteria", "bacterial_count": "bacteria",
           "time": "timestamp", "datetime": "timestamp", "contaminated": "lab_contaminated",
           "lab_result": "lab_contaminated", "actual": "lab_contaminated",
           "system_flag": "detected", "alert": "detected"}
RAW = {"raw", "before", "inlet", "input", "untreated"}
TREATED = {"treated", "after", "outlet", "output"}
FLAGS = {"1": 1, "true": 1, "yes": 1, "unsafe": 1, "contaminated": 1,
         "0": 0, "false": 0, "no": 0, "safe": 0, "clean": 0}

num = lambda x: None if x is None or pd.isna(x) else round(float(x), 2)
pct = lambda a, b: None if not b else round(100 * a / b, 1)
flag = lambda s: s.astype(str).str.strip().str.lower().map(FLAGS)


def series(s, n=200):
    v = s.dropna().tolist()
    return [round(x, 3) for x in v[::max(1, len(v) // n)]]


def limit_text(lo, hi):
    if lo is not None and hi is not None:
        return f"{lo} - {hi}"
    return f"<= {hi}" if hi is not None else f">= {lo}"


def analyze(df):
    df.columns = [ALIASES.get(c, c) for c in
                  (str(c).strip().lower().replace(" ", "_") for c in df.columns)]
    df = df.loc[:, ~df.columns.duplicated()].copy()
    params = [p for p in LIMITS if p in df.columns]
    if not params:
        raise ValueError("No sensor columns found. Expected some of: " + ", ".join(LIMITS))
    warnings = []
    for p in params:
        df[p] = pd.to_numeric(df[p], errors="coerce")

    # 1 = reading within limit, 0 = outside limit, NaN = missing
    ok = pd.DataFrame(index=df.index)
    for p in params:
        lo, hi = LIMITS[p]
        v, good = df[p], pd.Series(True, index=df.index)
        if lo is not None: good &= v >= lo
        if hi is not None: good &= v <= hi
        ok[p] = good.astype(float).where(v.notna())
    df["unsafe"] = (ok == 0).any(axis=1)

    if "stage" in df:
        s = df["stage"].astype(str).str.strip().str.lower()
        df["stage"] = np.select([s.isin(RAW), s.isin(TREATED)], ["raw", "treated"], "other")
    else:
        df["stage"] = "raw"
        warnings.append("No 'stage' column: all rows treated as raw water, so treatment cannot be compared.")
    r, t = df[df.stage == "raw"], df[df.stage == "treated"]

    out = {}
    for p in params:
        rm, tm = num(r[p].mean()), num(t[p].mean())
        rok, tok = num(ok.loc[r.index, p].mean() * 100), num(ok.loc[t.index, p].mean() * 100)
        status = ("n/a" if rok is None or tok is None else "improved" if tok > rok + .5
                  else "worse" if tok < rok - .5 else "same")
        out[p] = {"limit": limit_text(*LIMITS[p]), "raw_mean": rm, "treated_mean": tm,
                  "change_pct": num((tm - rm) / rm * 100) if rm and tm is not None else None,
                  "raw_ok": rok, "treated_ok": tok, "status": status,
                  "raw_series": series(r[p]), "treated_series": series(t[p])}

    # ---- Is treatment better? (raw vs treated unsafe-reading rate)
    ru, tu = num(r.unsafe.mean() * 100), num(t.unsafe.mean() * 100)
    if ru is None or tu is None:
        trt = {"level": "info", "title": "Not compared",
               "message": "Need both raw and treated rows (column 'stage') to judge the treatment."}
    else:
        if tu <= 5 and ru - tu > 0:
            lv, ti = "good", "Treatment is better"
        elif ru <= 5 and tu <= 5:
            lv, ti = "good", "Raw water was already within limits; treatment kept it safe"
        elif ru - tu > 0:
            lv, ti = "warn", "Treatment helps, but water is still unsafe at times"
        else:
            lv, ti = "bad", "Treatment is not improving the water"
        trt = {"level": lv, "title": ti,
               "message": f"Unsafe readings: {ru}% before treatment -> {tu}% after treatment."}
    trt.update(raw_unsafe=ru, treated_unsafe=tu)

    # ---- Do the sensors detect contamination correctly? (needs lab truth)
    det = {"level": "info", "title": "Not verified",
           "message": "Add a 'lab_contaminated' column (0/1 from lab tests) to check the sensors against the truth."}
    if "lab_contaminated" in df:
        y = flag(df["lab_contaminated"])
        if "detected" in df:
            yhat, src = flag(df["detected"]), "'detected' column"
        else:
            yhat, src = df["unsafe"].astype(float), "website limits"
        m = y.notna() & yhat.notna()
        y, yhat = y[m] == 1, yhat[m] == 1
        tp, tn = int((y & yhat).sum()), int((~y & ~yhat).sum())
        fp, fn = int((~y & yhat).sum()), int((y & ~yhat).sum())
        n = tp + tn + fp + fn
        if n:
            acc, rec = pct(tp + tn, n), pct(tp, tp + fn)
            lv, ti = (("good", "Sensors detect contamination correctly") if acc >= 90 and (rec is None or rec >= 90)
                      else ("warn", "Detection is only partly correct") if acc >= 75
                      else ("bad", "Detection is not reliable"))
            det = {"level": lv, "title": ti, "source": src, "tp": tp, "tn": tn, "fp": fp, "fn": fn,
                   "accuracy": acc, "precision": pct(tp, tp + fp), "recall": rec,
                   "message": f"{tp + tn} of {n} readings matched the lab result; "
                              f"{fn} contamination(s) missed, {fp} false alarm(s)."}
        else:
            det["message"] = "Could not read 'lab_contaminated' values (use 0/1 or safe/unsafe)."

    return {"rows": int(len(df)), "columns_used": params + [c for c in ("stage", "lab_contaminated", "detected") if c in df],
            "counts": {k: int((df.stage == k).sum()) for k in ("raw", "treated", "other")},
            "warnings": warnings, "parameters": out, "treatment": trt, "detection": det}


@app.after_request
def cors(resp):  # lets the frontend run from Live Server / file://
    resp.headers["Access-Control-Allow-Origin"] = "*"
    return resp


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.get("/api/health")
def health():
    return jsonify(status="ok")


@app.post("/api/analyze")
def api_analyze():
    f = request.files.get("file")
    if not f:
        return jsonify(error="No file uploaded (form field 'file')."), 400
    try:
        df = pd.read_csv(f)
        return jsonify(analyze(df))
    except ValueError as e:
        return jsonify(error=str(e)), 400
    except Exception as e:
        return jsonify(error=f"Could not read CSV: {e}"), 400


if __name__ == "__main__":
    app.run(port=5000, debug=True)
