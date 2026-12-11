Keep your previous HTML code. Replace the CSS link with:

```
<link rel="stylesheet"
      href="{{ url_for('static', filename='style.css') }}">
```

Replace the JavaScript link at the bottom with:

```
<script src="{{ url_for('static', filename='script.js') }}"></script>
```

No changes are required in your previous `style.css`. All the background images and website designs will remain the same.

## **6. Updated **`script.js`
Replace your entire previous JavaScript code with this. It connects the website to the Flask backend.

```
const $ = id => document.getElementById(id);

let tasks = [];
let carbonData = [];

// ============================================
// BACKEND API CONNECTION
// ============================================

async function api(url, method = "GET", data = null) {

    const options = {
        method: method,
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (data !== null) {

        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);

    const result = await response.json();

    if (!response.ok) {

        throw new Error(
            result.error || "Server request failed."
        );
    }

    return result;
}

// ============================================
// TIME FORMAT
// ============================================

function formatTime(hour) {

    return `${hour % 12 || 12}:00 ${
        hour >= 12 ? "PM" : "AM"
    }`;
}

// ============================================
// NOTIFICATION
// ============================================

function showMessage(message) {

    $("message").textContent = message;
}

// ============================================
// LOAD WORKLOADS FROM DATABASE
// ============================================

async function loadTasks() {

    tasks = await api("/api/tasks");

    displayTasks();
    resetResults();
}

// ============================================
// ADD WORKLOAD
// ============================================

$("taskForm").addEventListener("submit", async event => {

    event.preventDefault();

    const task = {

        name: $("taskName").value.trim(),

        priority: $("priority").value,

        deadline: Number($("deadline").value),

        duration: Number($("duration").value),

        energy: Number($("energy").value)

    };

    try {

        const result = await api(
            "/api/tasks",
            "POST",
            task
        );

        $("taskName").value = "";

        await loadTasks();

        showMessage(result.message);

    } catch (error) {

        showMessage(error.message);
    }
});

// ============================================
// LOAD DEMO
// ============================================

$("demoButton").addEventListener("click", async () => {

    try {

        const result = await api(
            "/api/demo",
            "POST"
        );

        await loadTasks();

        showMessage(result.message);

    } catch (error) {

        showMessage(error.message);
    }
});

// ============================================
// DELETE WORKLOAD
// ============================================

async function deleteTask(id) {

    try {

        const result = await api(
            `/api/tasks/${id}`,
            "DELETE"
        );

        await loadTasks();

        showMessage(result.message);

    } catch (error) {

        showMessage(error.message);
    }
}

// ============================================
// CLEAR ALL
// ============================================

$("clearButton").addEventListener("click", async () => {

    try {

        const result = await api(
            "/api/tasks",
            "DELETE"
        );

        await loadTasks();

        showMessage(result.message);

    } catch (error) {

        showMessage(error.message);
    }
});

// ============================================
// TABLE UTILITIES
// ============================================

function addCell(row, value, className = "") {

    const cell = row.insertCell();

    cell.textContent = value;
    cell.className = className;

    return cell;
}

function emptyTable(table, message, columns) {

    const row = table.insertRow();

    const cell = row.insertCell();

    cell.colSpan = columns;
    cell.textContent = message;
    cell.style.textAlign = "center";
    cell.style.color = "#91a79c";
}

// ============================================
// DISPLAY WORKLOADS
// ============================================

function displayTasks() {

    const table = $("taskTable");

    table.innerHTML = "";

    if (tasks.length === 0) {

        emptyTable(
            table,
            "No workloads added yet.",
            6
        );
    }

    tasks.forEach(task => {

        const row = table.insertRow();

        addCell(row, task.name);

        addCell(
            row,
            task.priority,
            task.priority.toLowerCase()
        );

        addCell(row, formatTime(task.deadline));

        addCell(row, `${task.duration} hr`);

        addCell(row, `${task.energy} kWh`);

        const action = row.insertCell();

        const button = document.createElement("button");

        button.className = "delete-btn";

        button.textContent = "Delete";

        button.onclick = () => deleteTask(task.id);

        action.appendChild(button);
    });

    $("totalTasks").textContent = tasks.length;
}

// ============================================
// CARBON INTENSITY GRAPH
// ============================================

function drawCarbonChart() {

    const chart = $("carbonChart");

    chart.innerHTML = "";

    if (carbonData.length === 0) return;

    const maxIntensity = Math.max(
        ...carbonData.map(item => item.intensity)
    );

    carbonData.forEach(item => {

        const column = document.createElement("div");

        column.className = "chart-column";

        const value = document.createElement("span");

        value.className = "chart-value";

        value.textContent = item.intensity;

        const bar = document.createElement("div");

        bar.className = "chart-bar";

        bar.style.height =
            `${item.intensity / maxIntensity * 200}px`;

        if (item.intensity <= 250) {

            bar.style.background =
                "linear-gradient(#4ade80, #15803d)";

        } else if (item.intensity <= 450) {

            bar.style.background =
                "linear-gradient(#facc15, #a16207)";

        } else {

            bar.style.background =
                "linear-gradient(#f87171, #b91c1c)";
        }

        bar.title =
            `${formatTime(item.hour)}: ` +
            `${item.intensity} gCO₂e/kWh`;

        const label = document.createElement("span");

        label.className = "chart-label";

        label.textContent =
            `${item.hour % 12 || 12}` +
            `${item.hour >= 12 ? "PM" : "AM"}`;

        column.appendChild(value);
        column.appendChild(bar);
        column.appendChild(label);

        chart.appendChild(column);
    });

    const greenest = carbonData.reduce(
        (best, item) =>
            item.intensity < best.intensity
                ? item
                : best
    );

    $("greenestTime").textContent =
        `${formatTime(greenest.hour)} ` +
        `(${greenest.intensity} gCO₂e/kWh)`;
}

// ============================================
// OPTIMIZE USING PYTHON BACKEND
// ============================================

$("optimizeButton").addEventListener("click", async () => {

    const button = $("optimizeButton");

    button.disabled = true;

    button.textContent = "Optimizing...";

    try {

        const result = await api(
            "/api/optimize",
            "POST"
        );

        displaySchedule(result.schedule);

        drawTimeline(
            result.schedule.filter(
                task => task.status === "Scheduled"
            )
        );

        updateDashboard(result);

        updateComparison(
            result.traditional_emissions,
            result.smart_emissions
        );

        generateRecommendation(result);

        showMessage(result.message);

        $("results").scrollIntoView({
            behavior: "smooth"
        });

    } catch (error) {

        showMessage(error.message);

    } finally {

        button.disabled = false;

        button.textContent = "⚡ Optimize Schedule";
    }
});

// ============================================
// DISPLAY SCHEDULE
// ============================================

function displaySchedule(results) {

    const table = $("scheduleTable");

    table.innerHTML = "";

    results.forEach(task => {

        const row = table.insertRow();

        addCell(row, task.name);

        addCell(
            row,
            task.priority,
            task.priority.toLowerCase()
        );

        addCell(
            row,
            task.start !== null
                ? formatTime(task.start)
                : "—"
        );

        addCell(
            row,
            task.end !== null
                ? formatTime(task.end)
                : "—"
        );

        addCell(
            row,
            task.emissions !== null
                ? `${task.emissions.toFixed(1)} g`
                : "—"
        );

        addCell(
            row,
            task.status,
            task.status === "Scheduled"
                ? "success"
                : "failed"
        );
    });
}

// ============================================
// EXECUTION TIMELINE
// ============================================

function drawTimeline(results) {

    const timeline = $("timeline");

    timeline.innerHTML = "";

    carbonData.forEach(item => {

        const slot = document.createElement("div");

        slot.className = "time-slot";

        const time = document.createElement("small");

        time.textContent = formatTime(item.hour);

        const content = document.createElement("div");

        content.className = "slot-content";

        const task = results.find(task =>

            item.hour >= task.start &&
            item.hour < task.end
        );

        if (task) {

            content.textContent = task.name;

            content.classList.add("occupied");

            if (task.priority === "Urgent") {

                content.classList.add("urgent-slot");
            }

        } else {

            content.textContent = "Idle";
        }

        slot.appendChild(time);
        slot.appendChild(content);

        timeline.appendChild(slot);
    });
}

// ============================================
// UPDATE DASHBOARD
// ============================================

function updateDashboard(result) {

    $("totalTasks").textContent =
        result.total_tasks;

    $("scheduledTasks").textContent =
        result.scheduled_tasks;

    $("carbonSaved").textContent =
        `${result.carbon_saved.toFixed(1)} g`;

    $("reduction").textContent =
        `${result.reduction.toFixed(1)}%`;

    $("savingPercent").textContent =
        `${result.reduction.toFixed(1)}%`;

    $("kgSaved").textContent =
        `${(result.carbon_saved / 1000).toFixed(3)} kg`;

    $("energyUsed").textContent =
        `${result.energy_used.toFixed(1)} kWh`;

    $("deadlineRate").textContent =
        `${result.deadline_rate.toFixed(1)}%`;
}

// ============================================
// EMISSION COMPARISON
// ============================================

function updateComparison(traditional, smart) {

    const maximum = Math.max(
        traditional,
        smart,
        1
    );

    $("traditionalBar").style.width =
        `${traditional / maximum * 100}%`;

    $("smartBar").style.width =
        `${smart / maximum * 100}%`;

    $("traditionalValue").textContent =
        `${traditional.toFixed(1)} g CO₂e`;

    $("smartValue").textContent =
        `${smart.toFixed(1)} g CO₂e`;
}

// ============================================
// RECOMMENDATION
// ============================================

function generateRecommendation(result) {

    let message =
        `EcoScheduler estimates a carbon saving of ` +
        `${result.carbon_saved.toFixed(1)} g CO₂e ` +
        `with a ${result.reduction.toFixed(1)}% reduction. `;

    if (result.rejected_tasks > 0) {

        message +=
            `${result.rejected_tasks} workload(s) ` +
            `were not accepted by the baseline scheduler. ` +
            `Try extending deadlines or reducing duration.`;

    } else {

        message +=
            "All workloads meet their deadlines.";
    }

    $("recommendation").textContent = message;
}

// ============================================
// RESET RESULTS
// ============================================

function resetResults() {

    $("scheduleTable").innerHTML = "";

    emptyTable(
        $("scheduleTable"),
        "Click Optimize Schedule to generate results.",
        6
    );

    updateDashboard({

        total_tasks: tasks.length,
        scheduled_tasks: 0,
        carbon_saved: 0,
        reduction: 0,
        energy_used: 0,
        deadline_rate: 0

    });

    updateComparison(0, 0);

    drawTimeline([]);

    $("recommendation").textContent =
        "Add workloads and optimize the schedule " +
        "to view sustainability insights.";
}

// ============================================
// INITIALIZE APPLICATION
// ============================================

async function initialize() {

    try {

        carbonData = await api("/api/carbon");

        drawCarbonChart();

        await loadTasks();

        const health = await api("/api/health");

        showMessage(
            `Backend ${health.status} | ` +
            `Database: ${health.database}`
        );

    } catch (error) {

        showMessage(
            "Unable to connect to backend: " +
            error.message
        );
    }
}

initialize();
```

## **7. How to run in VS Code**
Open your EcoScheduler folder in VS Code and open a new terminal.

**Step 1: Create a virtual environment**

```
python -m venv .venv
```

**Step 2: Install Flask**

```
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

**Step 3: Run the backend**

```
.\.venv\Scripts\python.exe app.py
```