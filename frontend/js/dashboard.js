function loadCSV() {

    const fileInput =
        document.getElementById("csvFile");

    const file = fileInput.files[0];

    if (!file) {

        alert("Please select a CSV file.");

        return;
    }


    const reader = new FileReader();


    reader.onload = function(event) {

        const text = event.target.result;

        processCSV(text);

    };


    reader.readAsText(file);

}


function processCSV(text) {

    const rows =
        text.trim().split("\n");


    if (rows.length < 2) {

        alert("CSV file does not contain enough data.");

        return;

    }


    const headers =
        rows[0].split(",")
        .map(header => header.trim().toLowerCase());


    const data = [];


    for (let i = 1; i < rows.length; i++) {

        const values =
            rows[i].split(",");

        const row = {};

        headers.forEach((header, index) => {

            row[header] =
                values[index]
                ? values[index].trim()
                : "";

        });

        data.push(row);

    }


    displayLatestData(data);

    displayTable(headers, data);

}


function getValue(row, names) {

    for (const name of names) {

        if (row[name] !== undefined) {

            return parseFloat(row[name]);

        }

    }

    return NaN;

}


function displayLatestData(data) {

    const latest =
        data[data.length - 1];


    const ph =
        getValue(latest, ["ph"]);

    const tds =
        getValue(latest, ["tds"]);

    const turbidity =
        getValue(latest, ["turbidity"]);

    const temperature =
        getValue(
            latest,
            ["temperature", "temp"]
        );

    const orp =
        getValue(latest, ["orp"]);


    document.getElementById("ph").innerText =
        isNaN(ph) ? "--" : ph;

    document.getElementById("tds").innerText =
        isNaN(tds) ? "--" : tds;

    document.getElementById("turbidity").innerText =
        isNaN(turbidity) ? "--" : turbidity;

    document.getElementById("temperature").innerText =
        isNaN(temperature) ? "--" : temperature;

    document.getElementById("orp").innerText =
        isNaN(orp) ? "--" : orp;


    /*
       Example demonstration limits.
       Adjust these values according to
       your project's selected standards.
    */

    const unsafe =
        (!isNaN(ph) &&
            (ph < 6.5 || ph > 8.5))

        ||

        (!isNaN(tds) &&
            tds > 600)

        ||

        (!isNaN(turbidity) &&
            turbidity > 5);


    const waterStatus =
        document.getElementById("waterStatus");

    const action =
        document.getElementById("action");

    const systemStatus =
        document.getElementById("systemStatus");


    systemStatus.innerText =
        "CSV DATA LOADED";


    if (unsafe) {

        waterStatus.innerText =
            "⚠ ABNORMAL";

        waterStatus.className =
            "danger-text";


        action.innerText =
            "Treatment / Flow Control";

        action.className =
            "danger-text";

    }

    else {

        waterStatus.innerText =
            "✓ WITHIN SET LIMITS";

        waterStatus.className =
            "safe-text";


        action.innerText =
            "Continue Monitoring";

        action.className =
            "safe-text";

    }

}


function displayTable(headers, data) {

    let html = "<table>";

    html += "<thead><tr>";


    headers.forEach(header => {

        html +=
            `<th>${header}</th>`;

    });


    html += "</tr></thead>";

    html += "<tbody>";


    data.forEach(row => {

        html += "<tr>";


        headers.forEach(header => {

            html +=
                `<td>${row[header] || ""}</td>`;

        });


        html += "</tr>";

    });


    html += "</tbody></table>";


    document.getElementById(
        "tableContainer"
    ).innerHTML = html;

}