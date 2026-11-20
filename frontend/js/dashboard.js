"use strict";

const REQUIRED_COLUMNS = [
    "ph",
    "tds",
    "turbidity",
    "temperature",
    "bacteria",
    "orp"
];

const SENSOR_CONFIG = {
    ph: { label: "pH", unit: "", min: 6.5, max: 8.5, warningMin: 6.8, warningMax: 8.2 },
    tds: { label: "TDS (CSV reading)", unit: " ppm", max: 300, warningMax: 270 },
    turbidity: { label: "Turbidity", unit: " NTU", max: 1, warningMax: 0.8 },
    temperature: { label: "Temperature", unit: " °C", min: 5, max: 35, warningMin: 7, warningMax: 33 },
    bacteria: { label: "Bacteria", unit: " (CSV units)", max: 100, warningMax: 80 },
    orp: { label: "ORP", unit: " mV", min: 250, warningMin: 275 }
};

const MAX_CHART_POINTS = 600;
const TABLE_PREVIEW_ROWS = 100;
const numberFormat = new Intl.NumberFormat();
const chartInstances = {};
const timestamps = [];

const fileInput = document.getElementById("csvFile");
const uploadBox = document.getElementById("uploadBox");
const fileName = document.getElementById("fileName");
const uploadMessage = document.getElementById("uploadMessage");

fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (file) analyzeFile(file);
});

uploadBox.addEventListener("dragover", event => {
    event.preventDefault();
    uploadBox.classList.add("is-dragging");
});

uploadBox.addEventListener("dragleave", event => {
    if (!uploadBox.contains(event.relatedTarget)) {
        uploadBox.classList.remove("is-dragging");
    }
});

uploadBox.addEventListener("drop", event => {
    event.preventDefault();
    uploadBox.classList.remove("is-dragging");
    const file = event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) analyzeFile(file);
});

function setMessage(message, state) {
    uploadMessage.textContent = message;
    uploadMessage.dataset.state = state || "";
}

function analyzeFile(file) {
    fileName.textContent = file.name;
    fileInput.value = "";
    resetDashboard();

    if (!/\.csv$/i.test(file.name)) {
        showUploadError("Please choose a file with the .csv extension.");
        return;
    }

    if (typeof Papa === "undefined") {
        showUploadError("CSV parser did not load. Check your internet connection and reload the dashboard.");
        return;
    }

    setMessage(`Reading ${file.name}...`, "working");

    let headers = null;
    let dataRows = 0;
    let parseErrorCount = 0;
    let columnMap = null;
    let schemaError = false;
    const previewRows = [];
    const sensors = {};
    const recordCounts = { valid: 0, incomplete: 0, safe: 0, warning: 0, unsafe: 0 };

    Object.keys(SENSOR_CONFIG).forEach(key => {
        sensors[key] = {
            valid: 0,
            missing: 0,
            invalid: 0,
            sum: 0,
            min: Infinity,
            max: -Infinity,
            thresholdWarnings: 0,
            thresholdViolations: 0,
            values: []
        };
    });

    renderThresholdSummary();

    Papa.parse(file, {
        header: true,
        skipEmptyLines: "greedy",
        worker: false,
        chunkSize: 1024 * 1024,
        chunk(results, parser) {
            if (!headers) {
                headers = results.meta.fields || [];
                columnMap = resolveColumns(headers);
                const missing = REQUIRED_COLUMNS.filter(column => !columnMap[column]);
                if (missing.length) {
                    schemaError = true;
                    parser.abort();
                    showUploadError(`Missing required columns: ${missing.join(", ")}.`);
                    fileInput.value = "";
                    return;
                }
            }

            parseErrorCount += results.errors.length;
            results.data.forEach(row => {
                if (!row || !Object.values(row).some(value => String(value ?? "").trim() !== "")) {
                    return;
                }

                dataRows += 1;
                timestamps.push(String(row[columnMap.timestamp] ?? "").trim());
                if (previewRows.length < TABLE_PREVIEW_ROWS) {
                    previewRows.push(row);
                }

                let completeRecord = true;
                let hasUnsafe = false;
                let hasWarning = false;

                Object.keys(SENSOR_CONFIG).forEach(sensor => {
                    const raw = row[columnMap[sensor]];
                    const reading = parseReading(raw, sensor);
                    const stats = sensors[sensor];
                    stats.values.push(reading.value);

                    if (reading.kind === "valid") {
                        stats.valid += 1;
                        stats.sum += reading.value;
                        stats.min = Math.min(stats.min, reading.value);
                        stats.max = Math.max(stats.max, reading.value);

                        const config = SENSOR_CONFIG[sensor];
                        if ((config.min !== undefined && reading.value < config.min) ||
                            (config.max !== undefined && reading.value > config.max)) {
                            hasUnsafe = true;
                            stats.thresholdViolations += 1;
                        } else if (isNearThreshold(reading.value, config)) {
                            hasWarning = true;
                            stats.thresholdWarnings += 1;
                        }
                    } else {
                        completeRecord = false;
                        hasWarning = true;
                        stats[reading.kind] += 1;
                    }
                });

                if (completeRecord) {
                    recordCounts.valid += 1;
                } else {
                    recordCounts.incomplete += 1;
                }

                if (hasUnsafe) {
                    recordCounts.unsafe += 1;
                } else if (hasWarning) {
                    recordCounts.warning += 1;
                } else {
                    recordCounts.safe += 1;
                }
            });

            setMessage(`Analyzing ${numberFormat.format(dataRows)} records...`, "working");
        },
        complete() {
            if (schemaError) return;
            if (!headers) {
                showUploadError("The CSV is empty or could not be read.");
                return;
            }
            renderResults({
                file,
                headers,
                columnMap,
                dataRows,
                parseErrorCount,
                previewRows,
                sensors,
                recordCounts
            });
        },
        error(error) {
            showUploadError(`Could not read CSV: ${error.message || "unknown file error"}`);
        }
    });
}

function normalizeColumn(name) {
    return String(name).replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function resolveColumns(headers) {
    const normalized = new Map();
    headers.forEach(header => {
        const key = normalizeColumn(header);
        if (!normalized.has(key)) normalized.set(key, header);
    });

    const resolved = {};
    REQUIRED_COLUMNS.forEach(name => {
        resolved[name] = normalized.get(name) || null;
    });
    Object.keys(SENSOR_CONFIG).forEach(name => {
        resolved[name] = normalized.get(name) || null;
    });
    return resolved;
}

function parseReading(raw, sensor) {
    const value = String(raw ?? "").trim();
    if (!value) {
        return { kind: "missing", value: null };
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
        return { kind: "invalid", value: null };
    }
    if (sensor === "bacteria" && numeric === -1) {
        return { kind: "missing", value: null };
    }
    return { kind: "valid", value: numeric };
}

function isNearThreshold(value, config) {
    return (config.warningMin !== undefined && value < config.warningMin) ||
        (config.warningMax !== undefined && value > config.warningMax);
}

function resetDashboard() {
    timestamps.length = 0;
    document.getElementById("tableHead").replaceChildren();
    document.getElementById("tableBody").replaceChildren();
    document.getElementById("qualityTableBody").replaceChildren();
    document.getElementById("previewEmpty").hidden = false;
    document.getElementById("qualityEmpty").hidden = false;
    Object.values(chartInstances).forEach(chart => chart.destroy());
    Object.keys(chartInstances).forEach(key => delete chartInstances[key]);
    [
        "phChart", "tdsChart", "turbidityChart", "orpChart",
        "temperatureChart", "comparisonChart", "statusChart"
    ].forEach(id => {
        const canvas = document.getElementById(id);
        const empty = document.getElementById(`${id}Empty`);
        canvas.hidden = true;
        empty.hidden = false;
        empty.textContent = "Analyzing uploaded data...";
    });
    [
        "recordTotal", "validRecordCount", "invalidRecordCount",
        "missingReadingCount", "invalidReadingCount", "safeCount",
        "warningCount", "unsafeCount", "phValue", "tdsValue",
        "turbidityValue", "orpValue", "temperatureValue", "bacteriaValue"
    ].forEach(id => {
        document.getElementById(id).textContent = "--";
    });
    document.getElementById("analysisFile").textContent = "No file analyzed";
    document.getElementById("rowCount").textContent = "No analyzed data";
    document.getElementById("waterStatus").textContent = "Analyzing";
    document.getElementById("waterStatus").className = "status-neutral";
    document.getElementById("statusText").textContent = "Please wait";
    document.getElementById("riskTitle").textContent = "Analysis in progress";
    document.getElementById("riskReason").textContent = "Processing every non-empty CSV record.";
    document.getElementById("valveStatus").textContent = "HOLD";
    document.getElementById("valveStatus").className = "valve-danger";
    document.getElementById("recommendation").textContent = "Awaiting analysis";
    document.getElementById("actionDetails").textContent = "Keep the water flow isolated until the readings are reviewed.";
}

function renderResults(result) {
    const { file, headers, columnMap, dataRows, parseErrorCount, previewRows, sensors, recordCounts } = result;
    if (dataRows === 0) {
        showUploadError("The CSV has headers but no non-empty data records.");
        return;
    }

    const missingReadings = Object.values(sensors).reduce((sum, sensor) => sum + sensor.missing, 0);
    const invalidReadings = Object.values(sensors).reduce((sum, sensor) => sum + sensor.invalid, 0);
    setText("recordTotal", numberFormat.format(dataRows));
    setText("validRecordCount", numberFormat.format(recordCounts.valid));
    setText("invalidRecordCount", numberFormat.format(recordCounts.incomplete));
    setText("missingReadingCount", numberFormat.format(missingReadings));
    setText("invalidReadingCount", numberFormat.format(invalidReadings));
    setText("safeCount", numberFormat.format(recordCounts.safe));
    setText("warningCount", numberFormat.format(recordCounts.warning));
    setText("unsafeCount", numberFormat.format(recordCounts.unsafe));
    setText("analysisFile", file.name);
    setText("rowCount", `${numberFormat.format(dataRows)} analyzed records · showing up to ${numberFormat.format(previewRows.length)}`);

    Object.keys(SENSOR_CONFIG).forEach(sensor => {
        const stats = sensors[sensor];
        const average = stats.valid ? stats.sum / stats.valid : null;
        const target = {
            ph: "phValue",
            tds: "tdsValue",
            turbidity: "turbidityValue",
            temperature: "temperatureValue",
            orp: "orpValue",
            bacteria: "bacteriaValue"
        }[sensor];
        if (target) setText(target, formatReading(average, sensor));
    });

    renderQualityTable(sensors);
    renderPreviewTable(headers, previewRows);
    const chartsAvailable = renderCharts(sensors, dataRows, recordCounts);
    renderOverallStatus(recordCounts, sensors);

    const parserNote = parseErrorCount
        ? ` PapaParse also reported ${numberFormat.format(parseErrorCount)} malformed CSV row(s); check the preview and source file.`
        : "";
    const chartNote = chartsAvailable
        ? ""
        : " Chart.js could not load; check your internet connection and reload to enable charts.";
    setMessage(
        `Analysis complete: all ${numberFormat.format(dataRows)} non-empty records processed; all six required sensor columns recognized.${parserNote}${chartNote}`,
        !chartsAvailable ? "error" : parseErrorCount ? "working" : "success"
    );
}

function renderQualityTable(sensors) {
    const body = document.getElementById("qualityTableBody");
    document.getElementById("qualityEmpty").hidden = true;
    Object.keys(SENSOR_CONFIG).forEach(sensor => {
        const config = SENSOR_CONFIG[sensor];
        const stats = sensors[sensor];
        const average = stats.valid ? stats.sum / stats.valid : null;
        const row = document.createElement("tr");
        [
            config.label,
            numberFormat.format(stats.valid),
            numberFormat.format(stats.missing),
            numberFormat.format(stats.invalid),
            formatReading(stats.min === Infinity ? null : stats.min, sensor),
            formatReading(average, sensor),
            formatReading(stats.max === -Infinity ? null : stats.max, sensor)
        ].forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });
        body.appendChild(row);
    });
}

function renderPreviewTable(headers, rows) {
    const head = document.getElementById("tableHead");
    const body = document.getElementById("tableBody");
    document.getElementById("previewEmpty").hidden = true;
    const headerRow = document.createElement("tr");
    headers.forEach(header => {
        const cell = document.createElement("th");
        cell.textContent = header;
        headerRow.appendChild(cell);
    });
    const statusHeader = document.createElement("th");
    statusHeader.textContent = "Screening";
    headerRow.appendChild(statusHeader);
    head.appendChild(headerRow);

    rows.forEach(row => {
        const tableRow = document.createElement("tr");
        let unsafe = false;
        let warning = false;
        Object.keys(SENSOR_CONFIG).forEach(sensor => {
            const reading = parseReading(row[headers.find(header => normalizeColumn(header) === sensor)], sensor);
            const config = SENSOR_CONFIG[sensor];
            if (reading.kind !== "valid") {
                warning = true;
            } else if ((config.min !== undefined && reading.value < config.min) ||
                (config.max !== undefined && reading.value > config.max)) {
                unsafe = true;
            } else if (isNearThreshold(reading.value, config)) {
                warning = true;
            }
        });

        headers.forEach(header => {
            const cell = document.createElement("td");
            const value = row[header];
            cell.textContent = value === undefined || String(value).trim() === "" ? "—" : String(value);
            tableRow.appendChild(cell);
        });
        const statusCell = document.createElement("td");
        statusCell.textContent = unsafe ? "Unsafe" : warning ? "Warning" : "Safe";
        statusCell.className = unsafe ? "status-unsafe" : warning ? "status-warning" : "status-safe";
        tableRow.appendChild(statusCell);
        body.appendChild(tableRow);
    });
}

function renderCharts(sensors, totalRows, recordCounts) {
    if (typeof Chart === "undefined") {
        [
            "phChart", "tdsChart", "turbidityChart", "orpChart",
            "temperatureChart", "comparisonChart", "statusChart"
        ].forEach(id => showChartEmpty(id, "Charts could not load. Check your internet connection and reload."));
        return false;
    }

    if (sensors.ph.valid) {
        renderPhChart(sensors.ph);
    } else {
        showChartEmpty("phChart", "No valid pH readings in this file.");
    }

    renderTdsChart(sensors.tds);
    renderTurbidityChart(sensors.turbidity);
    renderOrpChart(sensors.orp);
    renderTemperatureHistogram(sensors.temperature);
    renderSensorComparison(sensors);
    renderStatusChart(recordCounts, totalRows);
    return true;
}

function renderPhChart(stats) {
    const phIndices = sampleIndices(stats.values.length);
    const phLabels = phIndices.map(index => chartLabel(index));
    const phValues = phIndices.map(index => stats.values[index]);
    const phRangeValues = value => phIndices.map(() => value);

    showChart("phChart", "ph", {
        type: "line",
        data: {
            labels: phLabels,
            datasets: [
                {
                    label: `Lower pH limit (${SENSOR_CONFIG.ph.min})`,
                    data: phRangeValues(SENSOR_CONFIG.ph.min),
                    borderColor: "transparent",
                    borderWidth: 0,
                    pointRadius: 0,
                    fill: false
                },
                {
                    label: `Upper pH limit (${SENSOR_CONFIG.ph.max})`,
                    data: phRangeValues(SENSOR_CONFIG.ph.max),
                    borderColor: "transparent",
                    borderWidth: 0,
                    pointRadius: 0,
                    backgroundColor: "rgba(37, 99, 235, 0.12)",
                    fill: { target: "-1", above: "rgba(37, 99, 235, 0.12)" }
                },
                {
                    label: "pH reading",
                    data: phValues,
                    borderColor: "#2563eb",
                    backgroundColor: "#2563eb",
                    borderWidth: 2,
                    pointRadius: 0,
                    tension: 0.2,
                    spanGaps: false
                }
            ]
        },
        options: timeSeriesOptions("pH")
    });
}

function renderTdsChart(stats) {
    if (!stats.valid) {
        showChartEmpty("tdsChart", "No valid TDS readings in this file.");
        return;
    }
    const tdsIndices = sampleIndices(stats.values.length);
    const tdsLabels = tdsIndices.map(index => chartLabel(index));
    const tdsValues = tdsIndices.map(index => stats.values[index]);
    showChart("tdsChart", "tds", {
        type: "bar",
        data: {
            labels: tdsLabels,
            datasets: [{
                label: "CSV-reported TDS (ppm)",
                data: tdsValues,
                backgroundColor: tdsValues.map(value =>
                    value !== null && value > SENSOR_CONFIG.tds.max ? "#dc5a55" : "#7c3aed"),
                borderRadius: 3
            }]
        },
        options: {
            ...timeSeriesOptions("ppm"),
            plugins: {
                legend: { display: true },
                tooltip: {
                    callbacks: {
                        afterLabel: () => "If calculated from electrical conductivity, this TDS value is an estimate."
                    }
                }
            }
        }
    });
}

function renderTurbidityChart(stats) {
    if (!stats.valid) {
        showChartEmpty("turbidityChart", "No valid turbidity readings in this file.");
        return;
    }
    const turbidityIndices = sampleIndices(
        stats.values.length,
        MAX_CHART_POINTS,
        index => stats.values[index] !== null &&
            stats.values[index] > SENSOR_CONFIG.turbidity.max
    );
    const turbidityLabels = turbidityIndices.map(index => chartLabel(index));
    const turbidityValues = turbidityIndices.map(index => stats.values[index]);
    const safeTurbidity = turbidityValues.map(value =>
        value !== null && value <= SENSOR_CONFIG.turbidity.max ? value : null);
    const highTurbidity = turbidityValues.map(value =>
        value !== null && value > SENSOR_CONFIG.turbidity.max ? value : null);
    showChart("turbidityChart", "turbidity", {
        type: "line",
        data: {
            labels: turbidityLabels,
            datasets: [
                {
                    label: "Within configured limit",
                    data: safeTurbidity,
                    borderColor: "#06a6a6",
                    backgroundColor: "rgba(6, 166, 166, 0.16)",
                    borderWidth: 2,
                    pointRadius: 0,
                    tension: 0.2,
                    spanGaps: false,
                    fill: "origin"
                },
                {
                    label: "Above configured limit",
                    data: highTurbidity,
                    showLine: false,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    pointBackgroundColor: "#dc3545",
                    pointBorderColor: "#ffffff",
                    pointBorderWidth: 1
                },
                {
                    label: `Limit (${SENSOR_CONFIG.turbidity.max} NTU)`,
                    data: turbidityValues.map(() => SENSOR_CONFIG.turbidity.max),
                    borderColor: "#dc3545",
                    borderDash: [6, 4],
                    borderWidth: 1,
                    pointRadius: 0,
                    fill: false
                }
            ]
        },
        options: timeSeriesOptions("NTU")
    });
}

function renderOrpChart(stats) {
    if (!stats.valid) {
        showChartEmpty("orpChart", "No valid ORP readings in this file.");
        return;
    }
    const orpIndices = sampleIndices(stats.values.length);
    showChart("orpChart", "orp", {
        type: "line",
        data: {
            labels: orpIndices.map(index => chartLabel(index)),
            datasets: [{
                label: "ORP reading (mV)",
                data: orpIndices.map(index => stats.values[index]),
                borderColor: "#f97316",
                backgroundColor: "rgba(249, 115, 22, 0.12)",
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.2,
                spanGaps: false,
                fill: true
            }]
        },
        options: timeSeriesOptions("mV")
    });
}

function sampleIndices(length, limit = MAX_CHART_POINTS, prioritize) {
    if (!length) return [];
    if (length <= limit) return Array.from({ length }, (_, index) => index);

    let sampledPriorities = [];
    if (prioritize) {
        const priorityIndices = [];
        for (let index = 0; index < length; index += 1) {
            if (prioritize(index)) priorityIndices.push(index);
        }
        const priorityLimit = Math.floor(limit * 0.3);
        sampledPriorities = priorityIndices.length <= priorityLimit
            ? priorityIndices
            : Array.from({ length: priorityLimit }, (_, point) =>
                priorityIndices[Math.floor(point * (priorityIndices.length - 1) / Math.max(priorityLimit - 1, 1))]);
    }
    const regularLimit = limit - sampledPriorities.length;
    const selected = new Set(sampledPriorities);
    for (let point = 0; point < regularLimit; point += 1) {
        selected.add(Math.floor(point * (length - 1) / Math.max(regularLimit - 1, 1)));
    }
    return [...selected].sort((left, right) => left - right);
}

function chartLabel(index) {
    return timestamps[index] || `Reading ${index + 1}`;
}

function timeSeriesOptions(yAxisTitle) {
    return {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
            legend: { display: true, labels: { usePointStyle: true, boxWidth: 8 } },
            tooltip: { enabled: true }
        },
        scales: {
            x: {
                title: { display: true, text: "Timestamp / reading number" },
                ticks: { autoSkip: true, maxTicksLimit: 8, maxRotation: 0 }
            },
            y: {
                beginAtZero: false,
                title: { display: true, text: yAxisTitle }
            }
        }
    };
}

function showChart(canvasId, key, config) {
    const canvas = document.getElementById(canvasId);
    const empty = document.getElementById(`${canvasId}Empty`);
    const data = config.data.datasets.flatMap(dataset => dataset.data);
    if (!data.some(value => value !== null && Number.isFinite(value))) {
        showChartEmpty(canvasId, `No valid ${SENSOR_CONFIG[key]?.label || "sensor"} readings in this file.`);
        return;
    }
    empty.hidden = true;
    canvas.hidden = false;
    chartInstances[key] = new Chart(canvas, config);
}

function showChartEmpty(canvasId, message) {
    document.getElementById(canvasId).hidden = true;
    const empty = document.getElementById(`${canvasId}Empty`);
    empty.textContent = message;
    empty.hidden = false;
}

function showUploadError(message) {
    setMessage(message, "error");
    document.getElementById("waterStatus").textContent = "ERROR";
    document.getElementById("waterStatus").className = "danger-text";
    document.getElementById("statusText").textContent = "Upload could not be analyzed";
    document.getElementById("riskTitle").textContent = "Analysis could not be completed";
    document.getElementById("riskReason").textContent = message;
    document.getElementById("valveStatus").textContent = "HOLD";
    document.getElementById("valveStatus").className = "valve-danger";
    document.getElementById("recommendation").textContent = "Choose a compatible CSV file";
    document.getElementById("actionDetails").textContent = "No water-quality result was produced from this upload.";
    [
        "phChart", "tdsChart", "turbidityChart", "orpChart",
        "temperatureChart", "comparisonChart", "statusChart"
    ].forEach(id => showChartEmpty(id, "Upload a compatible CSV to display this chart."));
}

function renderTemperatureHistogram(stats) {
    const values = stats.values.filter(Number.isFinite);
    if (!values.length) {
        showChartEmpty("temperatureChart", "No valid temperature readings in this file.");
        return;
    }

    const minimum = stats.min;
    const maximum = stats.max;
    const binCount = minimum === maximum
        ? 1
        : Math.min(40, Math.max(1, Math.ceil(Math.log2(values.length) + 1)));
    const padding = minimum === maximum ? Math.max(Math.abs(minimum) * 0.05, 0.5) : 0;
    const start = minimum - padding;
    const end = maximum + padding;
    const binWidth = (end - start) / binCount;
    const frequencies = Array(binCount).fill(0);
    values.forEach(value => {
        const bin = Math.min(binCount - 1, Math.floor((value - start) / binWidth));
        frequencies[bin] += 1;
    });
    const labels = frequencies.map((_, index) => {
        const from = start + index * binWidth;
        const to = from + binWidth;
        return `${from.toFixed(1)}–${to.toFixed(1)} °C`;
    });

    showChart("temperatureChart", "temperature", {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Valid readings",
                data: frequencies,
                backgroundColor: "rgba(139, 92, 246, 0.72)",
                borderColor: "#7c3aed",
                borderWidth: 1,
                borderRadius: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: { legend: { display: true } },
            scales: {
                x: {
                    title: { display: true, text: "Temperature (°C)" },
                    ticks: { autoSkip: true, maxTicksLimit: 8, maxRotation: 0 }
                },
                y: {
                    beginAtZero: true,
                    title: { display: true, text: "Frequency" }
                }
            }
        }
    });
}

function normalizedMarginScore(sensor, average) {
    const config = SENSOR_CONFIG[sensor];
    let score;
    if (config.min !== undefined && config.max !== undefined) {
        const margin = (config.max - config.min) / 2;
        score = Math.min(average - config.min, config.max - average) / margin * 100;
    } else if (config.max !== undefined) {
        score = (config.max - average) / (config.max * 0.5) * 100;
    } else {
        score = (average - config.min) / (config.min * 0.5) * 100;
    }
    return Math.max(0, Math.min(100, score));
}

function renderSensorComparison(sensors) {
    const available = Object.keys(SENSOR_CONFIG)
        .filter(sensor => sensors[sensor].valid > 0)
        .map(sensor => ({
            sensor,
            average: sensors[sensor].sum / sensors[sensor].valid,
            score: normalizedMarginScore(sensor, sensors[sensor].sum / sensors[sensor].valid)
        }));
    if (!available.length) {
        showChartEmpty("comparisonChart", "No valid sensor averages are available.");
        return;
    }

    const colors = ["#2563eb", "#7c3aed", "#06a6a6", "#f97316", "#db2777", "#0891b2"];
    showChart("comparisonChart", "comparison", {
        type: "bar",
        data: {
            labels: available.map(item => SENSOR_CONFIG[item.sensor].label),
            datasets: [{
                label: "Threshold-margin score (0–100)",
                data: available.map(item => item.score),
                backgroundColor: available.map((_, index) => colors[index % colors.length]),
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: {
                legend: { display: true },
                tooltip: {
                    callbacks: {
                        label(context) {
                            const item = available[context.dataIndex];
                            return [
                                `Margin score: ${item.score.toFixed(1)} / 100`,
                                `Valid-reading average: ${formatReading(item.average, item.sensor)}`
                            ];
                        }
                    }
                }
            },
            scales: {
                x: { title: { display: true, text: "Sensor parameter" } },
                y: {
                    min: 0,
                    max: 100,
                    title: { display: true, text: "Normalized threshold margin (0–100)" }
                }
            }
        }
    });
}

function renderStatusChart(counts, totalRows) {
    if (!counts || !totalRows) {
        showChartEmpty("statusChart", "No classified records are available.");
        return;
    }
    showChart("statusChart", "status", {
        type: "doughnut",
        data: {
            labels: ["Safe", "Warning", "Unsafe"],
            datasets: [{
                label: "Records",
                data: [counts.safe, counts.warning, counts.unsafe],
                backgroundColor: ["#15936a", "#e3a008", "#dc3545"],
                borderColor: "#ffffff",
                borderWidth: 3,
                hoverOffset: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            cutout: "62%",
            plugins: {
                legend: { position: "bottom" },
                tooltip: {
                    callbacks: {
                        label(context) {
                            return `${context.label}: ${numberFormat.format(context.raw)} records`;
                        }
                    }
                }
            }
        }
    });
}

function renderOverallStatus(counts, sensors) {
    const status = document.getElementById("waterStatus");
    const valve = document.getElementById("valveStatus");
    const knownProblems = [];

    Object.keys(SENSOR_CONFIG).forEach(sensor => {
        const config = SENSOR_CONFIG[sensor];
        const stats = sensors[sensor];
        const name = config.label;
        if (!stats.valid) {
            knownProblems.push(`${name} has no valid readings`);
            return;
        }
        if (config.min !== undefined && stats.min < config.min) {
            knownProblems.push(`${name} fell below ${config.min}${config.unit}`);
        }
        if (config.max !== undefined && stats.max > config.max) {
            knownProblems.push(`${name} exceeded ${config.max}${config.unit}`);
        }
        if (stats.thresholdViolations) {
            knownProblems.push(`${name} exceeded its configured limit in ${numberFormat.format(stats.thresholdViolations)} reading(s)`);
        }
        if (stats.thresholdWarnings) {
            knownProblems.push(`${name} was near a configured limit in ${numberFormat.format(stats.thresholdWarnings)} reading(s)`);
        }
        if (stats.missing || stats.invalid) {
            knownProblems.push(`${name} has ${numberFormat.format(stats.missing)} missing and ${numberFormat.format(stats.invalid)} invalid reading(s)`);
        }
    });

    if (counts.unsafe > 0) {
        status.textContent = "UNSAFE";
        status.className = "danger-text";
        document.getElementById("statusText").textContent = `${numberFormat.format(counts.unsafe)} record(s) exceed a project threshold`;
        document.getElementById("riskTitle").textContent = "Threshold exceedance detected";
        valve.textContent = "HOLD";
        valve.className = "valve-danger";
    } else if (counts.warning > 0) {
        status.textContent = "WARNING";
        status.className = "status-warning";
        document.getElementById("statusText").textContent = "Incomplete or near-threshold measurements";
        document.getElementById("riskTitle").textContent = "Review warnings before release";
        valve.textContent = "HOLD";
        valve.className = "valve-danger";
    } else if (counts.safe > 0) {
        status.textContent = "WITHIN LIMITS";
        status.className = "safe-text";
        document.getElementById("statusText").textContent = "All analyzed records complete and within project limits";
        document.getElementById("riskTitle").textContent = "No configured threshold exceedances";
        valve.textContent = "READY";
        valve.className = "valve-safe";
    } else {
        status.textContent = "INSUFFICIENT DATA";
        status.className = "status-warning";
        document.getElementById("statusText").textContent = "No records available for classification";
        document.getElementById("riskTitle").textContent = "Insufficient data for screening";
        valve.textContent = "HOLD";
        valve.className = "valve-danger";
    }

    document.getElementById("riskReason").textContent = knownProblems.length
        ? knownProblems.join(". ") + "."
        : "All six sensor measurements were present and remained within the configured project limits.";

    document.getElementById("recommendation").textContent = counts.unsafe
        ? "Investigate threshold exceedances"
        : counts.warning
            ? "Review missing data and near-limit readings"
            : "Continue monitoring; confirm through laboratory testing";
    document.getElementById("actionDetails").textContent =
        "Project screening thresholds only. Keep flow isolated for unsafe or incomplete records and confirm water safety with accredited laboratory tests.";
}

function formatReading(value, sensor) {
    if (value === null || !Number.isFinite(value)) return "—";
    const digits = sensor === "ph" || sensor === "turbidity" ? 3 : 2;
    return `${value.toFixed(digits)}${SENSOR_CONFIG[sensor].unit}`;
}

function renderThresholdSummary() {
    const descriptions = Object.keys(SENSOR_CONFIG).map(sensor => {
        const config = SENSOR_CONFIG[sensor];
        const limit = config.min !== undefined && config.max !== undefined
            ? `${config.min}–${config.max}`
            : config.min !== undefined ? `≥ ${config.min}` : `≤ ${config.max}`;
        const warning = config.warningMin !== undefined && config.warningMax !== undefined
            ? `warning < ${config.warningMin} or > ${config.warningMax}`
            : config.warningMin !== undefined ? `warning < ${config.warningMin}` : `warning > ${config.warningMax}`;
        return `${config.label}: ${limit}${config.unit} (${warning})`;
    });
    setText("thresholdSummary", `Configurable project screening thresholds: ${descriptions.join("; ")}. These are demonstration settings, not a declaration of regulatory compliance.`);
}

function setText(id, value) {
    document.getElementById(id).textContent = value;
}

renderThresholdSummary();
