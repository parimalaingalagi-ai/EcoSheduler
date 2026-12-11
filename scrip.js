
// ============================================
// ECOSCHEDULER
// Carbon-Aware Data Centre Workload Scheduling
// ============================================

// Simulated carbon intensity data.
// Units: grams of CO2 equivalent per kWh.
// Each slot represents one hour.

const carbonData = [
    { hour: 10, intensity: 600 },
    { hour: 11, intensity: 450 },
    { hour: 12, intensity: 300 },
    { hour: 13, intensity: 200 },
    { hour: 14, intensity: 180 },
    { hour: 15, intensity: 250 },
    { hour: 16, intensity: 400 },
    { hour: 17, intensity: 550 }
];

const START_HOUR = 10;
const MAX_TASKS = 8;

let tasks = [];
let nextId = 1;

const $ = id => document.getElementById(id);

// ============================================
// TIME FORMATTING
// ============================================

function formatTime(hour) {

    const period = hour >= 12 ? "PM" : "AM";
    const displayHour = hour % 12 || 12;

    return `${displayHour}:00 ${period}`;
}

// ============================================
// ADD WORKLOAD
// ============================================

$("taskForm").addEventListener("submit", event => {

    event.preventDefault();

    const name = $("taskName").value.trim();
    const priority = $("priority").value;
    const deadline = Number($("deadline").value);
    const duration = Number($("duration").value);
    const energy = Number($("energy").value);

    if (tasks.length >= MAX_TASKS) {
        showMessage("Maximum 8 workloads per simulation.");
        return;
    }

    if (
        !name ||
        !Number.isInteger(duration) ||
        duration < 1 ||
        duration > 8 ||
        !Number.isFinite(energy) ||
        energy < 0.1 ||
        energy > 1000
    ) {
        showMessage("Please enter valid workload details.");
        return;
    }

    if (START_HOUR + duration > deadline) {
        showMessage("Workload cannot finish before its deadline.");
        return;
    }

    tasks.push({
        id: nextId++,
        name,
        priority,
        deadline,
        duration,
        energy
    });

    $("taskName").value = "";

    displayTasks();
    resetResults();

    showMessage("Workload added successfully!");
});

// ============================================
// DEMO WORKLOADS
// ============================================

function loadDemo() {

    tasks = [
        {
            id: nextId++,
            name: "AI Processing",
            priority: "Urgent",
            deadline: 11,
            duration: 1,
            energy: 1
        },
        {
            id: nextId++,
            name: "Data Backup",
            priority: "Flexible",
            deadline: 15,
            duration: 1,
            energy: 1
        },
        {
            id: nextId++,
            name: "Video Processing",
            priority: "Flexible",
            deadline: 17,
            duration: 1,
            energy: 1
        }
    ];

    displayTasks();
    resetResults();

    showMessage("Demo workloads loaded successfully!");
}

$("demoButton").addEventListener("click", loadDemo);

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
// DISPLAY WORKLOAD QUEUE
// ============================================

function displayTasks() {

    const table = $("taskTable");

    table.innerHTML = "";

    if (tasks.length === 0) {
        emptyTable(table, "No workloads added yet.", 6);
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

        button.addEventListener("click", () => {
            deleteTask(task.id);
        });

        action.appendChild(button);
    });

    $("totalTasks").textContent = tasks.length;
}

// ============================================
// DELETE AND CLEAR WORKLOADS
// ============================================

function deleteTask(id) {

    tasks = tasks.filter(task => task.id !== id);

    displayTasks();
    resetResults();

    showMessage("Workload deleted.");
}

$("clearButton").addEventListener("click", () => {

    tasks = [];

    displayTasks();
    resetResults();

    showMessage("All workloads cleared.");
});

// ============================================
// CARBON INTENSITY GRAPH
// ============================================

function drawCarbonChart() {

    const chart = $("carbonChart");

    chart.innerHTML = "";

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
        }

        else if (item.intensity <= 450) {
            bar.style.background =
                "linear-gradient(#facc15, #a16207)";
        }

        else {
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
        (best, current) =>
            current.intensity < best.intensity
                ? current
                : best
    );

    $("greenestTime").textContent =
        `${formatTime(greenest.hour)} ` +
        `(${greenest.intensity} gCO₂e/kWh)`;
}

// ============================================
// CARBON EMISSION CALCULATION
// ============================================

function calculateEmissions(task, startSlot) {

    let emissions = 0;

    for (
        let slot = startSlot;
        slot < startSlot + task.duration;
        slot++
    ) {
        emissions +=
            task.energy * carbonData[slot].intensity;
    }

    return emissions;
}

// ============================================
// RESOURCE AVAILABILITY CHECK
// ============================================

function isAvailable(occupied, start, duration) {

    if (start + duration > carbonData.length) {
        return false;
    }

    for (let i = start; i < start + duration; i++) {

        if (occupied[i]) {
            return false;
        }
    }

    return true;
}

function markSlots(occupied, start, duration, value) {

    for (let i = start; i < start + duration; i++) {
        occupied[i] = value;
    }
}

function createResult(task, startSlot) {

    return {
        ...task,
        slot: startSlot,
        start: START_HOUR + startSlot,
        end: START_HOUR + startSlot + task.duration,
        emissions: calculateEmissions(task, startSlot),
        status: "Scheduled"
    };
}

// ============================================
// TRADITIONAL SCHEDULING
// Earliest available slot, priority first.
// ============================================

function traditionalScheduling() {

    const occupied = new Array(carbonData.length).fill(false);

    const orderedTasks = [...tasks].sort((a, b) => {

        if (a.priority !== b.priority) {
            return a.priority === "Urgent" ? -1 : 1;
        }

        return a.deadline - b.deadline;
    });

    const scheduled = [];
    const rejected = [];

    orderedTasks.forEach(task => {

        let assigned = false;

        for (
            let start = 0;
            start <= carbonData.length - task.duration;
            start++
        ) {

            const endHour =
                START_HOUR + start + task.duration;

            if (endHour > task.deadline) {
                continue;
            }

            if (!isAvailable(occupied, start, task.duration)) {
                continue;
            }

            markSlots(
                occupied,
                start,
                task.duration,
                true
            );

            scheduled.push(createResult(task, start));

            assigned = true;
            break;
        }

        if (!assigned) {

            rejected.push({
                ...task,
                start: null,
                end: null,
                emissions: null,
                status: "Not Scheduled"
            });
        }
    });

    return { scheduled, rejected };
}

// ============================================
// SMART CARBON-AWARE SCHEDULING
//
// Preserve urgent workload execution times.
//
// Explore feasible execution slots for flexible
// workloads and select the lowest total emissions.
//
// Uses the same accepted workload set as the
// traditional scheduler for a fair comparison.
// ============================================

function smartScheduling(baseline) {

    const occupied = new Array(carbonData.length).fill(false);

    const urgentTasks = baseline.filter(
        task => task.priority === "Urgent"
    );

    const flexibleTasks = baseline.filter(
        task => task.priority === "Flexible"
    ).sort((a, b) => {

        return a.deadline - b.deadline ||
               b.duration - a.duration;
    });

    let bestSchedule = baseline.map(task => ({ ...task }));

    let bestEmission = baseline.reduce(
        (sum, task) => sum + task.emissions,
        0
    );

    let urgentEmission = 0;

    urgentTasks.forEach(task => {

        markSlots(
            occupied,
            task.slot,
            task.duration,
            true
        );

        urgentEmission += task.emissions;
    });

    function search(index, currentSchedule, currentEmission) {

        // All remaining emissions are non-negative.
        // Stop exploring branches that cannot improve the result.

        if (currentEmission >= bestEmission) {
            return;
        }

        if (index === flexibleTasks.length) {

            bestEmission = currentEmission;

            bestSchedule = [
                ...urgentTasks,
                ...currentSchedule
            ].map(task => ({ ...task }));

            return;
        }

        const task = flexibleTasks[index];

        const candidates = [];

        for (
            let start = 0;
            start <= carbonData.length - task.duration;
            start++
        ) {

            const endHour =
                START_HOUR + start + task.duration;

            if (endHour > task.deadline) {
                continue;
            }

            if (!isAvailable(occupied, start, task.duration)) {
                continue;
            }

            candidates.push({
                start,
                emissions: calculateEmissions(task, start)
            });
        }

        // Explore cleaner electricity periods first.

        candidates.sort(
            (a, b) => a.emissions - b.emissions
        );

        candidates.forEach(candidate => {

            const start = candidate.start;

            markSlots(
                occupied,
                start,
                task.duration,
                true
            );

            currentSchedule.push(
                createResult(task, start)
            );

            search(
                index + 1,
                currentSchedule,
                currentEmission + candidate.emissions
            );

            currentSchedule.pop();

            markSlots(
                occupied,
                start,
                task.duration,
                false
            );
        });
    }

    search(0, [], urgentEmission);

    return bestSchedule;
}

// ============================================
// MAIN OPTIMIZATION
// ============================================

function optimizeSchedule() {

    if (tasks.length === 0) {

        showMessage("Please add at least one workload.");

        return;
    }

    const traditional = traditionalScheduling();

    const optimized = smartScheduling(
        traditional.scheduled
    );

    const traditionalEmission =
        traditional.scheduled.reduce(
            (sum, task) => sum + task.emissions,
            0
        );

    const smartEmission = optimized.reduce(
        (sum, task) => sum + task.emissions,
        0
    );

    const carbonSaved = Math.max(
        0,
        traditionalEmission - smartEmission
    );

    const reduction = traditionalEmission > 0
        ? carbonSaved / traditionalEmission * 100
        : 0;

    const energyUsed = optimized.reduce(
        (sum, task) =>
            sum + task.energy * task.duration,
        0
    );

    const deadlineRate =
        optimized.length / tasks.length * 100;

    const results = [
        ...optimized,
        ...traditional.rejected
    ];

    displaySchedule(results);

    drawTimeline(optimized);

    updateDashboard(
        optimized.length,
        carbonSaved,
        reduction,
        energyUsed,
        deadlineRate
    );

    updateComparison(
        traditionalEmission,
        smartEmission
    );

    generateRecommendation(
        carbonSaved,
        reduction,
        traditional.rejected.length,
        optimized.length
    );

    showMessage("Carbon-aware optimization completed!");

    $("results").scrollIntoView({
        behavior: "smooth"
    });
}

$("optimizeButton").addEventListener(
    "click",
    optimizeSchedule
);

// ============================================
// DISPLAY OPTIMIZED EXECUTION SCHEDULE
// ============================================

function displaySchedule(results) {

    const table = $("scheduleTable");

    table.innerHTML = "";

    const sorted = [...results].sort(
        (a, b) =>
            (a.start ?? Infinity) -
            (b.start ?? Infinity)
    );

    sorted.forEach(task => {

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
        }

        else {

            content.textContent = "Idle";
        }

        slot.appendChild(time);
        slot.appendChild(content);

        timeline.appendChild(slot);
    });
}

// ============================================
// DASHBOARD STATISTICS
// ============================================

function updateDashboard(
    scheduledCount,
    saved,
    reduction,
    energy,
    deadlineRate
) {

    $("totalTasks").textContent = tasks.length;

    $("carbonSaved").textContent =
        `${saved.toFixed(1)} g`;

    $("reduction").textContent =
        `${reduction.toFixed(1)}%`;

    $("scheduledTasks").textContent =
        scheduledCount;

    $("savingPercent").textContent =
        `${reduction.toFixed(1)}%`;

    $("kgSaved").textContent =
        `${(saved / 1000).toFixed(3)} kg`;

    $("energyUsed").textContent =
        `${energy.toFixed(1)} kWh`;

    $("deadlineRate").textContent =
        `${deadlineRate.toFixed(1)}%`;
}

// ============================================
// TRADITIONAL VS SMART COMPARISON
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
// SUSTAINABILITY RECOMMENDATION
// ============================================

function generateRecommendation(
    saved,
    reduction,
    rejected,
    scheduled
) {

    let message = "";

    if (saved > 0.001) {

        message =
            `🌿 EcoScheduler estimates a saving of ` +
            `${saved.toFixed(1)} g CO₂e, achieving a ` +
            `${reduction.toFixed(1)}% emission reduction. ` +
            `Flexible workloads are shifted to cleaner ` +
            `electricity periods while preserving urgent tasks.`;
    }

    else {

        message =
            "No additional carbon savings are available " +
            "for the accepted workloads under the current " +
            "deadline and resource constraints.";
    }

    if (rejected > 0) {

        message +=
            ` ${rejected} workload(s) were not accepted ` +
            `by the baseline scheduler. Try extending ` +
            `deadlines or reducing workload duration.`;
    }

    else {

        message +=
            ` All ${scheduled} workloads meet their deadlines.`;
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

    updateDashboard(0, 0, 0, 0, 0);

    updateComparison(0, 0);

    drawTimeline([]);

    $("recommendation").textContent =
        "Add workloads and optimize the schedule " +
        "to view sustainability insights.";
}

// ============================================
// NOTIFICATIONS
// ============================================

function showMessage(message) {

    $("message").textContent = message;
}

// ============================================
// INITIALIZE WEBSITE
// ============================================

drawCarbonChart();
displayTasks();
resetResults();
