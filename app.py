
from flask import Flask, render_template, request, jsonify
import sqlite3
import math
from pathlib import Path

app = Flask(__name__)

DATABASE = Path(__file__).resolve().parent / "ecoscheduler.db"

START_HOUR = 10

MAX_TASKS = 8

# Simulated carbon intensity in gCO2e/kWh

CARBON_DATA = [
    {"hour": 10, "intensity": 600},
    {"hour": 11, "intensity": 450},
    {"hour": 12, "intensity": 300},
    {"hour": 13, "intensity": 200},
    {"hour": 14, "intensity": 180},
    {"hour": 15, "intensity": 250},
    {"hour": 16, "intensity": 400},
    {"hour": 17, "intensity": 550}
]

ELECTRICITY_TARIFF = {
    10: 8.50,
    11: 7.80,
    12: 6.50,
    13: 5.20,
    14: 5.80,
    15: 6.00,
    16: 8.20,
    17: 9.50
}

CARBON_LOOKUP = {
    item["hour"]: item["intensity"]
    for item in CARBON_DATA
}


def calculate_electricity_cost(start, duration, energy):

    return round(
        sum(
            ELECTRICITY_TARIFF[hour] * energy
            for hour in range(start, start + duration)
        ),
        2
    )


def optimization_score(start, duration, energy, mode):

    carbon = sum(
        CARBON_LOOKUP[hour] * energy
        for hour in range(start, start + duration)
    )

    cost = calculate_electricity_cost(
        start, duration, energy
    )

    if mode == "green":
        return carbon

    if mode == "cost":
        return cost

    return (
        0.5 * (carbon / 600)
        + 0.5 * (cost / 9.5)
    )


# ============================================
# DATABASE CONNECTION
# ============================================

def get_db():

    connection = sqlite3.connect(DATABASE)

    connection.row_factory = sqlite3.Row

    return connection


def init_db():

    connection = get_db()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS workloads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            priority TEXT NOT NULL,
            deadline INTEGER NOT NULL,
            duration INTEGER NOT NULL,
            energy REAL NOT NULL
        )
    """)

    connection.commit()
    connection.close()


def get_workloads():

    connection = get_db()

    rows = connection.execute(
        "SELECT * FROM workloads ORDER BY id"
    ).fetchall()

    connection.close()

    return [dict(row) for row in rows]


# ============================================
# HOME PAGE
# ============================================

@app.route("/")
def home():

    return render_template("index.html")


# ============================================
# CARBON INTENSITY API
# ============================================

@app.route("/api/carbon", methods=["GET"])
def carbon_intensity():

    return jsonify(CARBON_DATA)


# ============================================
# GET ALL WORKLOADS
# ============================================

@app.route("/api/tasks", methods=["GET"])
def get_tasks():

    return jsonify(get_workloads())


# ============================================
# ADD WORKLOAD
# ============================================

@app.route("/api/tasks", methods=["POST"])
def add_task():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):

        return jsonify({
            "error": "Invalid workload data."
        }), 400

    try:

        name = str(data.get("name", "")).strip()
        priority = data["priority"]

        deadline = float(data["deadline"])
        duration = float(data["duration"])
        energy = float(data["energy"])

        if not deadline.is_integer():
            raise ValueError()

        if not duration.is_integer():
            raise ValueError()

        deadline = int(deadline)
        duration = int(duration)

    except (KeyError, ValueError, TypeError, OverflowError):

        return jsonify({
            "error": "Invalid workload details."
        }), 400

    if not name or len(name) > 60:

        return jsonify({
            "error": "Enter a valid workload name."
        }), 400

    if priority not in ["Urgent", "Flexible"]:

        return jsonify({
            "error": "Invalid priority."
        }), 400

    if deadline < 11 or deadline > 18:

        return jsonify({
            "error": "Deadline must be between 11 AM and 6 PM."
        }), 400

    if duration < 1 or duration > 8:

        return jsonify({
            "error": "Duration must be between 1 and 8 hours."
        }), 400

    if not math.isfinite(energy) or not 0.1 <= energy <= 1000:

        return jsonify({
            "error": "Energy must be between 0.1 and 1000 kWh/hour."
        }), 400

    if START_HOUR + duration > deadline:

        return jsonify({
            "error": "Workload cannot finish before its deadline."
        }), 400

    connection = get_db()

    connection.execute("BEGIN IMMEDIATE")

    count = connection.execute(
        "SELECT COUNT(*) FROM workloads"
    ).fetchone()[0]

    if count >= MAX_TASKS:

        connection.close()

        return jsonify({
            "error": "Maximum 8 workloads allowed."
        }), 400

    cursor = connection.execute("""
        INSERT INTO workloads
        (name, priority, deadline, duration, energy)
        VALUES (?, ?, ?, ?, ?)
    """, (
        name,
        priority,
        deadline,
        duration,
        energy
    ))

    task_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return jsonify({
        "message": "Workload added successfully.",
        "id": task_id
    }), 201


# ============================================
# DELETE WORKLOAD
# ============================================

@app.route("/api/tasks/<int:task_id>", methods=["DELETE"])
def delete_task(task_id):

    connection = get_db()

    cursor = connection.execute(
        "DELETE FROM workloads WHERE id = ?",
        (task_id,)
    )

    deleted = cursor.rowcount

    connection.commit()
    connection.close()

    if deleted == 0:

        return jsonify({
            "error": "Workload not found."
        }), 404

    return jsonify({
        "message": "Workload deleted successfully."
    })


# ============================================
# CLEAR ALL WORKLOADS
# ============================================

@app.route("/api/tasks", methods=["DELETE"])
def clear_tasks():

    connection = get_db()

    connection.execute("DELETE FROM workloads")

    connection.commit()
    connection.close()

    return jsonify({
        "message": "All workloads cleared."
    })


# ============================================
# LOAD DEMO WORKLOADS
# ============================================

@app.route("/api/demo", methods=["POST"])
def load_demo():

    demo_tasks = [
        ("AI Processing", "Urgent", 11, 1, 1),
        ("Data Backup", "Flexible", 15, 1, 1),
        ("Video Processing", "Flexible", 17, 1, 1)
    ]

    connection = get_db()

    connection.execute("DELETE FROM workloads")

    connection.executemany("""
        INSERT INTO workloads
        (name, priority, deadline, duration, energy)
        VALUES (?, ?, ?, ?, ?)
    """, demo_tasks)

    connection.commit()
    connection.close()

    return jsonify({
        "message": "Demo workloads loaded."
    })


# ============================================
# CARBON EMISSION CALCULATION
# ============================================

def calculate_emissions(task, start):

    emissions = 0

    for slot in range(start, start + task["duration"]):

        emissions += (
            task["energy"] *
            CARBON_DATA[slot]["intensity"]
        )

    return emissions


# ============================================
# RESOURCE AVAILABILITY
# ============================================

def is_available(occupied, start, duration):

    if start + duration > len(CARBON_DATA):

        return False

    return not any(
        occupied[start:start + duration]
    )


def mark_slots(occupied, start, duration, value):

    for slot in range(start, start + duration):

        occupied[slot] = value


def create_result(task, start):

    return {
        **task,
        "slot": start,
        "start": START_HOUR + start,
        "end": START_HOUR + start + task["duration"],
        "emissions": calculate_emissions(task, start),
        "status": "Scheduled"
    }


# ============================================
# TRADITIONAL SCHEDULING
# ============================================

def traditional_scheduling(tasks):

    occupied = [False] * len(CARBON_DATA)

    ordered_tasks = sorted(
        tasks,
        key=lambda task: (
            task["priority"] != "Urgent",
            task["deadline"],
            task["id"]
        )
    )

    scheduled = []
    rejected = []

    for task in ordered_tasks:

        assigned = False

        for start in range(
            len(CARBON_DATA) - task["duration"] + 1
        ):

            end = START_HOUR + start + task["duration"]

            if end > task["deadline"]:

                continue

            if not is_available(
                occupied,
                start,
                task["duration"]
            ):

                continue

            mark_slots(
                occupied,
                start,
                task["duration"],
                True
            )

            scheduled.append(
                create_result(task, start)
            )

            assigned = True

            break

        if not assigned:

            rejected.append({
                **task,
                "start": None,
                "end": None,
                "emissions": None,
                "status": "Not Scheduled"
            })

    return scheduled, rejected


# ============================================
# SMART CARBON-AWARE SCHEDULING
# ============================================

def smart_scheduling(baseline):

    occupied = [False] * len(CARBON_DATA)

    urgent_tasks = [
        task for task in baseline
        if task["priority"] == "Urgent"
    ]

    flexible_tasks = sorted(
        [
            task for task in baseline
            if task["priority"] == "Flexible"
        ],
        key=lambda task: (
            task["deadline"],
            -task["duration"]
        )
    )

    best_schedule = [
        dict(task) for task in baseline
    ]

    best_emission = sum(
        task["emissions"] for task in baseline
    )

    urgent_emission = 0

    for task in urgent_tasks:

        mark_slots(
            occupied,
            task["slot"],
            task["duration"],
            True
        )

        urgent_emission += task["emissions"]

    # Backtracking optimization

    def search(index, current_schedule, current_emission):

        nonlocal best_schedule, best_emission

        if current_emission >= best_emission:

            return

        if index == len(flexible_tasks):

            best_emission = current_emission

            best_schedule = [
                dict(task)
                for task in urgent_tasks + current_schedule
            ]

            return

        task = flexible_tasks[index]

        candidates = []

        for start in range(
            len(CARBON_DATA) - task["duration"] + 1
        ):

            end = START_HOUR + start + task["duration"]

            if end > task["deadline"]:

                continue

            if not is_available(
                occupied,
                start,
                task["duration"]
            ):

                continue

            emission = calculate_emissions(
                task,
                start
            )

            candidates.append((emission, start))

        candidates.sort()

        for emission, start in candidates:

            mark_slots(
                occupied,
                start,
                task["duration"],
                True
            )

            current_schedule.append(
                create_result(task, start)
            )

            search(
                index + 1,
                current_schedule,
                current_emission + emission
            )

            current_schedule.pop()

            mark_slots(
                occupied,
                start,
                task["duration"],
                False
            )

    search(0, [], urgent_emission)

    return best_schedule


# ============================================
# OPTIMIZATION API
# ============================================

@app.route("/api/optimize", methods=["POST"])
def optimize():

    tasks = get_workloads()

    if not tasks:

        return jsonify({
            "error": "Please add at least one workload."
        }), 400

    traditional, rejected = traditional_scheduling(tasks)

    optimized = smart_scheduling(traditional)

    traditional_emission = sum(
        task["emissions"] for task in traditional
    )

    smart_emission = sum(
        task["emissions"] for task in optimized
    )

    carbon_saved = max(
        0,
        traditional_emission - smart_emission
    )

    reduction = (
        carbon_saved / traditional_emission * 100
        if traditional_emission > 0
        else 0
    )

    energy_used = sum(
        task["energy"] * task["duration"]
        for task in optimized
    )

    deadline_rate = len(optimized) / len(tasks) * 100

    results = sorted(
        optimized + rejected,
        key=lambda task: (
            task["start"] is None,
            task["start"] or 0
        )
    )

    return jsonify({

        "message": "Optimization completed successfully.",

        "total_tasks": len(tasks),

        "scheduled_tasks": len(optimized),

        "rejected_tasks": len(rejected),

        "traditional_emissions": traditional_emission,

        "smart_emissions": smart_emission,

        "carbon_saved": carbon_saved,

        "reduction": reduction,

        "energy_used": energy_used,

        "deadline_rate": deadline_rate,

        "traditional_schedule": traditional,

        "schedule": results

    })


# ============================================
# HEALTH CHECK
# ============================================

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "success",
        "message": "EcoScheduler backend is running"
    })


# ============================================
# ELECTRICITY TARIFF API
# ============================================

@app.route("/api/tariff", methods=["GET"])
def get_tariff():

    return jsonify([
        {
            "hour": hour,
            "price": price
        }
        for hour, price in ELECTRICITY_TARIFF.items()
    ])


# ============================================
# START SERVER
# ============================================

init_db()

if __name__ == "__main__":
    app.run(debug=True, port=5000)
