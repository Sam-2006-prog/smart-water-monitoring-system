let running = false;
let timer = null;


/* =========================
   START MONITORING
========================= */

function startMonitoring() {

    if (running) {
        return;
    }

    running = true;

    document.getElementById("systemStatus").innerText =
        "MONITORING ACTIVE";

    document.getElementById("systemMessage").innerText =
        "Sensors are collecting water-quality readings...";

    document.getElementById("systemDot").classList.add("active");

    runPipeline();

}


/* =========================
   PIPELINE SIMULATION
========================= */

function runPipeline() {

    clearStages();

    activateStage("stage1");

    setTimeout(() => {

        activateStage("stage2");

        generateSensorValues();

    }, 1000);


    setTimeout(() => {

        activateStage("stage3");

    }, 2200);


    setTimeout(() => {

        activateStage("stage4");

        analyzeWater();

    }, 3400);


    setTimeout(() => {

        activateStage("stage5");

    }, 4800);


    setTimeout(() => {

        activateStage("stage6");

    }, 6000);


    setTimeout(() => {

        activateStage("stage7");

        finishMonitoring();

    }, 7200);

}


/* =========================
   SENSOR VALUES
========================= */

function generateSensorValues() {

    /*
       These are demonstration values.

       Later these can be replaced with
       real ESP32 / Flask values.
    */

    let ph =
        (6.8 + Math.random() * 1.4).toFixed(2);

    let tds =
        Math.floor(250 + Math.random() * 450);

    let turbidity =
        (1 + Math.random() * 7).toFixed(2);

    let orp =
        Math.floor(400 + Math.random() * 250);

    let temperature =
        (25 + Math.random() * 6).toFixed(1);


    document.getElementById("phValue").innerText =
        ph;

    document.getElementById("tdsValue").innerText =
        tds + " mg/L";

    document.getElementById("turbidityValue").innerText =
        turbidity + " NTU";

    document.getElementById("orpValue").innerText =
        orp + " mV";

    document.getElementById("tempValue").innerText =
        temperature + " °C";


    /*
       Store values for analysis.
    */

    window.waterData = {

        ph: parseFloat(ph),

        tds: tds,

        turbidity: parseFloat(turbidity),

        orp: orp,

        temperature: parseFloat(temperature)

    };

}


/* =========================
   WATER ANALYSIS
========================= */

function analyzeWater() {

    let data = window.waterData;


    let unsafe = false;

    let treatment = "Normal monitoring";


    /* pH */

    if (data.ph < 6.5 || data.ph > 8.5) {

        unsafe = true;

        document.getElementById("phStatus").innerText =
            "UNSAFE";

        document.getElementById("phStatus").className =
            "sensor-status danger";

    } else {

        document.getElementById("phStatus").innerText =
            "SAFE";

        document.getElementById("phStatus").className =
            "sensor-status safe";

    }


    /* TDS */

    if (data.tds > 500) {

        unsafe = true;

        treatment = "RO Treatment";

        document.getElementById("tdsStatus").innerText =
            "HIGH";

        document.getElementById("tdsStatus").className =
            "sensor-status danger";

    } else {

        document.getElementById("tdsStatus").innerText =
            "NORMAL";

        document.getElementById("tdsStatus").className =
            "sensor-status safe";

    }


    /* Turbidity */

    if (data.turbidity > 5) {

        unsafe = true;

        treatment =
            "Sediment + Activated Carbon";

        document.getElementById("turbidityStatus").innerText =
            "HIGH";

        document.getElementById("turbidityStatus").className =
            "sensor-status danger";

    } else {

        document.getElementById("turbidityStatus").innerText =
            "NORMAL";

        document.getElementById("turbidityStatus").className =
            "sensor-status safe";

    }


    /* ORP */

    if (data.orp < 450) {

        unsafe = true;

        treatment =
            "UV / Chlorination";

        document.getElementById("orpStatus").innerText =
            "LOW";

        document.getElementById("orpStatus").className =
            "sensor-status warning";

    } else {

        document.getElementById("orpStatus").innerText =
            "NORMAL";

        document.getElementById("orpStatus").className =
            "sensor-status safe";

    }


    /* Temperature */

    document.getElementById("tempStatus").innerText =
        "MONITORED";


    /* FINAL DECISION */

    if (unsafe) {

        document.getElementById("decisionTitle").innerText =
            "Contamination Detected";

        document.getElementById("decisionText").innerText =
            "One or more water-quality parameters are outside the demonstration safe limits. Treatment is activated before supply.";

        document.getElementById("detectionResult").innerText =
            "DANGER";

        document.getElementById("detectionResult").className =
            "danger-text";

        document.getElementById("treatmentResult").innerText =
            treatment;

        document.getElementById("decisionValve").innerText =
            "CLOSED";

        document.getElementById("decisionValve").className =
            "danger-text";


        document.getElementById("valveStatus").innerText =
            "CLOSED";

        document.getElementById("valveStatus").className =
            "stage-status danger";

        document.getElementById("systemMessage").innerText =
            "Unsafe water detected. Treatment activated and smart valve closed.";

    }

    else {

        document.getElementById("decisionTitle").innerText =
            "Water Quality Normal";

        document.getElementById("decisionText").innerText =
            "All demonstration parameters are within the configured monitoring limits.";

        document.getElementById("detectionResult").innerText =
            "SAFE";

        document.getElementById("detectionResult").className =
            "safe-text";

        document.getElementById("treatmentResult").innerText =
            "Not required";

        document.getElementById("decisionValve").innerText =
            "OPEN";

        document.getElementById("decisionValve").className =
            "safe-text";


        document.getElementById("valveStatus").innerText =
            "OPEN";

        document.getElementById("valveStatus").className =
            "stage-status safe";

        document.getElementById("systemMessage").innerText =
            "Water quality is within the configured monitoring limits.";
    }

}


/* =========================
   FINISH
========================= */

function finishMonitoring() {

    document.getElementById("systemStatus").innerText =
        "MONITORING COMPLETE";

    document.getElementById("systemDot").classList.add("active");

    running = false;

}


/* =========================
   ACTIVATE STAGE
========================= */

function activateStage(id) {

    let stage =
        document.getElementById(id);

    if (!stage) {
        return;
    }

    stage.classList.add("active");

    let status =
        stage.querySelector(".stage-status");

    if (status) {

        status.innerText =
            "ACTIVE";

        status.className =
            "stage-status active";

    }

}


/* =========================
   CLEAR STAGES
========================= */

function clearStages() {

    for (let i = 1; i <= 7; i++) {

        let stage =
            document.getElementById("stage" + i);

        if (stage) {

            stage.classList.remove("active");

            let status =
                stage.querySelector(".stage-status");

            if (status) {

                status.innerText =
                    "Waiting";

                status.className =
                    "stage-status";

            }

        }

    }

}


/* =========================
   RESET
========================= */

function resetSystem() {

    clearTimeout(timer);

    running = false;

    clearStages();


    document.getElementById("systemStatus").innerText =
        "SYSTEM READY";


    document.getElementById("systemMessage").innerText =
        'Press "Start Monitoring" to begin.';


    document.getElementById("systemDot").classList.remove("active");


    document.getElementById("phValue").innerText =
        "--";

    document.getElementById("tdsValue").innerText =
        "--";

    document.getElementById("turbidityValue").innerText =
        "--";

    document.getElementById("orpValue").innerText =
        "--";

    document.getElementById("tempValue").innerText =
        "--";


    document.getElementById("decisionTitle").innerText =
        "Waiting for sensor data";


    document.getElementById("decisionText").innerText =
        "The system will analyze the sensor readings after monitoring starts.";


    document.getElementById("detectionResult").innerText =
        "--";


    document.getElementById("treatmentResult").innerText =
        "--";


    document.getElementById("decisionValve").innerText =
        "--";

}