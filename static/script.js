const $ = id => document.getElementById(id);

let tasks = [];
let carbonData = [];
let carbonForecastIndex = 0;
let carbonForecastPlaying = true;
let carbonForecastTimer = null;

// ============================================
// BACKEND API CONNECTION
// ============================================

async function apiRequest(url, options = {}) {

    try {

        const response = await fetch(url, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {})
            }
        });

        const text = await response.text();

        if (!response.ok) {
            throw new Error(
                `Server error: ${response.status} - ${text}`
            );
        }

        if (!text.trim()) {
            if (response.status === 204) {
                return null;
            }

            throw new Error(
                "Backend returned an empty response: " + url
            );
        }

        try {
            return JSON.parse(text);
        } catch {
            throw new Error(
                "Invalid JSON response from: " + url
            );
        }

    } catch (error) {

        console.error("API Error:", error);

        const message = $("message");

        if (message) {
            message.textContent = error.message;
            message.style.color = "#f87171";
        }

        throw error;
    }
}

async function api(url, method = "GET", data = null) {
    const options = { method };

    if (data !== null) {
        options.body = JSON.stringify(data);
    }

    return apiRequest(url, options);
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

        company: $("company").value.trim(),

        name: $("taskName").value.trim(),

        priority: $("priority").value,

        arrival: Number($("arrival").value),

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
            8
        );
    }

    tasks.forEach(task => {

        const row = table.insertRow();

        addCell(row, task.company);

        addCell(row, task.name);

        addCell(
            row,
            task.priority,
            task.priority.toLowerCase()
        );

        addCell(row, formatTime(task.arrival));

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

function getCarbonBand(intensity) {
    if (intensity <= 50) {
        return {
            level: "very-low",
            label: "Very low",
            advice: "Excellent window: recommended for flexible workloads."
        };
    }

    if (intensity <= 250) {
        return {
            level: "low",
            label: "Low",
            advice: "Cleaner window: recommended for flexible workloads."
        };
    }

    if (intensity <= 400) {
        return {
            level: "moderate",
            label: "Moderate",
            advice: "Execute if necessary; consider a cleaner slot for flexible work."
        };
    }

    if (intensity <= 500) {
        return {
            level: "high",
            label: "High",
            advice: "Prefer rescheduling flexible workloads to a cleaner period."
        };
    }

    return {
        level: "very-high",
        label: "Very high",
        advice: "Avoid flexible workloads if deadlines permit. Urgent workloads can still execute."
    };
}

function drawCarbonChart() {

    const chart = $("carbonChart");

    chart.innerHTML = "";

    if (carbonData.length === 0) return;

    const maxIntensity = Math.max(
        ...carbonData.map(item => item.intensity)
    );
    const currentForecast = getCurrentCarbonForecast();

    carbonData.forEach((item, index) => {

        const column = document.createElement("div");

        column.className = "chart-column";
        column.dataset.hour = item.hour;
        column.dataset.forecastIndex = index;
        column.setAttribute("role", "button");
        column.setAttribute("tabindex", "0");
        column.setAttribute(
            "aria-label",
            `Show forecast for ${formatTime(item.hour)}, ${item.intensity} gCO₂e per kWh`
        );
        if (currentForecast && item.hour === currentForecast.hour) {
            column.classList.add("current-hour");
        }
        column.addEventListener("click", () => {
            carbonForecastIndex = index;
            updateCarbonBackground();
        });
        column.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                carbonForecastIndex = index;
                updateCarbonBackground();
            }
        });

        const value = document.createElement("span");

        value.className = "chart-value";

        value.textContent = item.intensity;

        const bar = document.createElement("div");

        bar.className = "chart-bar";
        const band = getCarbonBand(item.intensity);
        bar.classList.add("carbon-bar", band.level);

        bar.style.height =
            `${item.intensity / maxIntensity * 200}px`;

        bar.title =
            `${formatTime(item.hour)}: ` +
            `${item.intensity} gCO₂e/kWh — ${band.label}`;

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

function getCurrentCarbonForecast() {
    if (carbonData.length === 0) return null;
    return carbonData[carbonForecastIndex];
}

function updateCarbonBackground() {
    const forecast = getCurrentCarbonForecast();
    if (!forecast) return;

    const band = getCarbonBand(forecast.intensity);

    document.body.classList.remove(
        "carbon-very-low",
        "carbon-low",
        "carbon-moderate",
        "carbon-high",
        "carbon-very-high"
    );
    document.body.classList.add(`carbon-${band.level}`);
    document.body.dataset.carbonIntensity = forecast.intensity;
    document.body.dataset.carbonLevel = band.level;

    if ($("carbonPeriod")) {
        $("carbonPeriod").textContent =
            `Forecast period · ${formatTime(forecast.hour)}`;
    }

    if ($("carbonStatus")) {
        $("carbonStatus").textContent =
            `${forecast.intensity} gCO₂e/kWh · ${band.label}`;
    }

    if ($("carbonRecommendation")) {
        $("carbonRecommendation").textContent = band.advice;
    }

    document.querySelectorAll("#carbonChart .chart-column").forEach(column => {
        column.classList.toggle(
            "current-hour",
            Number(column.dataset.hour) === forecast.hour
        );
    });
}

function startCarbonForecastPlayback() {
    if (carbonData.length === 0) return;

    carbonForecastIndex = 0;
    updateCarbonBackground();

    if (carbonForecastTimer !== null) {
        window.clearInterval(carbonForecastTimer);
    }

    carbonForecastTimer = window.setInterval(() => {
        if (!carbonForecastPlaying) return;

        carbonForecastIndex =
            (carbonForecastIndex + 1) % carbonData.length;
        updateCarbonBackground();
    }, 5000);
}

const forecastPauseButton = $("forecastPauseButton");

if (forecastPauseButton) {
    forecastPauseButton.addEventListener("click", function () {
        carbonForecastPlaying = !carbonForecastPlaying;
        this.textContent = carbonForecastPlaying
            ? "Pause forecast"
            : "Resume forecast";
        this.setAttribute("aria-pressed", String(!carbonForecastPlaying));
    });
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

        addCell(row, task.company);

        addCell(row, task.name);

        addCell(row, task.server || "—");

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

        const tasksInSlot = results.filter(task =>
            item.hour >= task.start &&
            item.hour < task.end
        );

        if (tasksInSlot.length > 0) {

            content.textContent = tasksInSlot
                .map(task => `${task.name} (${task.server})`)
                .join(" · ");

            content.classList.add("occupied");

            if (tasksInSlot.some(task => task.priority === "Urgent")) {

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
        8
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
        startCarbonForecastPlayback();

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

const sidebarToggle = $("sidebarToggle");
const sidebarLinks = document.querySelectorAll(".sidebar-menu a");

function setSidebarExpanded(expanded) {
    if (!sidebarToggle) return;

    document.body.classList.toggle("sidebar-collapsed", !expanded);
    sidebarToggle.setAttribute("aria-expanded", String(expanded));
    sidebarToggle.setAttribute(
        "aria-label",
        expanded ? "Hide sidebar" : "Show sidebar"
    );
    sidebarToggle.textContent = expanded ? "◀ Hide menu" : "☰ Show menu";
}

if (sidebarToggle) {
    sidebarToggle.addEventListener("click", function () {
        const isExpanded = this.getAttribute("aria-expanded") === "true";
        setSidebarExpanded(!isExpanded);
    });
}

function updateSidebarActiveLink() {
    const currentPage = window.location.hash || "#dashboard";

    sidebarLinks.forEach(link => {
        link.classList.toggle(
            "active",
            link.getAttribute("href") === currentPage
        );
    });
}

sidebarLinks.forEach(link => {
    link.addEventListener("click", () => {
        if (window.innerWidth <= 600) {
            setSidebarExpanded(false);
        }
    });
});

window.addEventListener("hashchange", updateSidebarActiveLink);
updateSidebarActiveLink();

if (!window.location.hash && $("dashboard")) {
    $("dashboard").scrollIntoView({ behavior: "instant" });
}

