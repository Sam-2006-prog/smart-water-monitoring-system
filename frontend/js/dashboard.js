const ph = document.getElementById("ph");
const tds = document.getElementById("tds");
const turbidity = document.getElementById("turbidity");
const orp = document.getElementById("orp");
const temperature = document.getElementById("temperature");
const flow = document.getElementById("flow");

const updateTime = document.getElementById("updateTime");

let contaminationMode = false;


/* ================= CHART ================= */

const chartLabels = [];

for (let i = 1; i <= 30; i++) {
    chartLabels.push(i);
}


const chart = new Chart(
    document.getElementById("sensorChart"),
    {
        type: "line",

        data: {

            labels: chartLabels,

            datasets: [

                {
                    label: "pH",

                    data: chartLabels.map(() =>
                        7.0 + Math.random() * 0.4
                    ),

                    borderWidth: 2,

                    tension: 0.4,

                    pointRadius: 0
                },

                {
                    label: "Turbidity",

                    data: chartLabels.map(() =>
                        1 + Math.random() * 1.5
                    ),

                    borderWidth: 2,

                    tension: 0.4,

                    pointRadius: 0
                },

                {
                    label: "ORP / 100",

                    data: chartLabels.map(() =>
                        5.8 + Math.random() * .8
                    ),

                    borderWidth: 2,

                    tension: 0.4,

                    pointRadius: 0
                }

            ]

        },

        options: {

            responsive: true,

            maintainAspectRatio: false,

            plugins: {

                legend: {

                    labels: {

                        color: "#8caabd",

                        font: {
                            size: 10
                        }

                    }

                }

            },

            scales: {

                x: {

                    ticks: {
                        display: false
                    },

                    grid: {
                        color: "#123449"
                    }

                },

                y: {

                    ticks: {

                        color: "#6f92a6",

                        font: {
                            size: 9
                        }

                    },

                    grid: {
                        color: "#123449"
                    }

                }

            }

        }

    }
);


/* ================= NORMAL LIVE DATA ================= */

function updateSensors() {

    if (contaminationMode) {
        return;
    }


    ph.innerText =
        (7.1 + Math.random() * .25).toFixed(1);


    tds.innerText =
        Math.round(
            270 + Math.random() * 40
        );


    turbidity.innerText =
        (1 + Math.random() * .8).toFixed(1);


    orp.innerText =
        Math.round(
            590 + Math.random() * 50
        );


    temperature.innerText =
        (25.5 + Math.random() * 1.5).toFixed(1);


    flow.innerText =
        Math.round(
            39 + Math.random() * 7
        );


    updateTime.innerText =
        new Date().toLocaleTimeString();

}


/* ================= SIMULATE CONTAMINATION ================= */

document
    .getElementById("simulateRisk")
    .addEventListener(
        "click",
        simulateContamination
    );


function simulateContamination() {

    contaminationMode = true;


    /* SENSOR VALUES */

    turbidity.innerText = "8.7";

    tds.innerText = "842";

    orp.innerText = "358";


    /* STATUS */

    document.getElementById(
        "statusBadge"
    ).innerText = "UNSAFE";


    document.getElementById(
        "statusBadge"
    ).style.color = "#ff9d9d";


    document.getElementById(
        "statusBadge"
    ).style.background = "#5a2525";


    document.getElementById(
        "statusText"
    ).innerText =
        "Turbidity contamination detected";


    document.getElementById(
        "riskBar"
    ).style.width = "78%";


    document.getElementById(
        "riskBar"
    ).style.background = "#ff7777";


    document.getElementById(
        "riskMessage"
    ).innerText =
        "High contamination risk";


    /* VALVE */

    document.getElementById(
        "valve"
    ).innerText = "CLOSED";


    document.getElementById(
        "valve"
    ).style.color = "#ff8d8d";


    document.getElementById(
        "valveText"
    ).innerText = "CLOSED";


    /* AI */

    document.getElementById(
        "riskScore"
    ).innerText = "78%";


    document.getElementById(
        "classification"
    ).innerText =
        "SEDIMENT RISK";


    document.getElementById(
        "reason"
    ).innerText =
        "High turbidity pattern";


    document.getElementById(
        "action"
    ).innerText =
        "Activate sediment filter";


    /* TREATMENT */

    document.getElementById(
        "treatmentName"
    ).innerText =
        "Sediment Filter";


    document.getElementById(
        "treatmentStatus"
    ).innerText =
        "Treatment active";


    document.getElementById(
        "verificationText"
    ).innerText =
        "After treatment";


    addEvent(
        "Contamination detected",
        "High turbidity crossed safe threshold",
        "red"
    );


    /* AFTER 5 SECONDS */

    setTimeout(
        function () {

            turbidity.innerText = "1.8";

            tds.innerText = "310";

            orp.innerText = "604";


            document.getElementById(
                "statusBadge"
            ).innerText = "SAFE";


            document.getElementById(
                "statusBadge"
            ).style.color = "#39e3a0";


            document.getElementById(
                "statusBadge"
            ).style.background = "#0c493d";


            document.getElementById(
                "statusText"
            ).innerText =
                "Water quality restored";


            document.getElementById(
                "riskBar"
            ).style.width = "11%";


            document.getElementById(
                "riskBar"
            ).style.background = "#39df9e";


            document.getElementById(
                "riskMessage"
            ).innerText =
                "Low contamination risk";


            document.getElementById(
                "valve"
            ).innerText =
                "OPEN";


            document.getElementById(
                "valve"
            ).style.color =
                "#42dfab";


            document.getElementById(
                "valveText"
            ).innerText =
                "OPEN";


            document.getElementById(
                "riskScore"
            ).innerText =
                "11%";


            document.getElementById(
                "classification"
            ).innerText =
                "POST-TREATMENT SAFE";


            document.getElementById(
                "reason"
            ).innerText =
                "Parameters recovered";


            document.getElementById(
                "action"
            ).innerText =
                "Re-check passed";


            document.getElementById(
                "treatmentStatus"
            ).innerText =
                "Completed";


            document.getElementById(
                "verificationText"
            ).innerText =
                "Passed";


            addEvent(
                "Treatment verified",
                "Water released after quality re-check",
                "green"
            );


            contaminationMode = false;

        },

        5000
    );

}


/* ================= EVENTS ================= */

function addEvent(
    title,
    message,
    color
) {

    const events =
        document.getElementById(
            "events"
        );


    const event =
        document.createElement(
            "div"
        );


    event.className =
        "event";


    event.innerHTML = `

        <i class="${color === "red"
            ? "red"
            : "green"}"></i>

        <div>

            <strong>
                ${title}
            </strong>

            <small>
                ${message}
            </small>

        </div>

        <time>
            Now
        </time>

    `;


    events.prepend(event);

}


/* ================= CSV UPLOAD ================= */

document
    .getElementById("csvFile")
    .addEventListener(
        "change",
        function (event) {

            const file =
                event.target.files[0];


            if (!file) {
                return;
            }


            const reader =
                new FileReader();


            reader.onload =
                function () {

                    const rows =
                        reader.result
                            .trim()
                            .split(/\r?\n/);


                    const count =
                        Math.max(
                            0,
                            rows.length - 1
                        );


                    document.getElementById(
                        "csvResult"
                    ).innerText =
                        `Loaded ${count} sensor records from ${file.name}`;


                    addEvent(
                        "CSV data loaded",
                        "Sensor test dataset imported",
                        "green"
                    );

                };


            reader.readAsText(file);

        }
    );


/* ================= AUTO UPDATE ================= */

setInterval(
    updateSensors,
    2200
);


updateSensors();