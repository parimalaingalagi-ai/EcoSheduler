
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
            energy REAL NOT NULL,
            company TEXT NOT NULL DEFAULT 'Company A',
            arrival INTEGER NOT NULL DEFAULT 10
        )
    """)

    columns = {
        row["name"]
        for row in connection.execute(
            "PRAGMA table_info(workloads)"
        ).fetchall()
    }

    if "company" not in columns:
        connection.execute(
            "ALTER TABLE workloads "
            "ADD COLUMN company TEXT NOT NULL DEFAULT 'Company A'"
        )

    if "arrival" not in columns:
        connection.execute(
            "ALTER TABLE workloads "
            "ADD COLUMN arrival INTEGER NOT NULL DEFAULT 10"
        )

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
        company = str(data.get("company", "Company A")).strip()
        priority = data["priority"]

        deadline = float(data["deadline"])
        duration = float(data["duration"])
        energy = float(data["energy"])
        arrival = float(data.get("arrival", START_HOUR))

        if not deadline.is_integer():
            raise ValueError()

        if not duration.is_integer():
            raise ValueError()

        if not arrival.is_integer():
            raise ValueError()

        deadline = int(deadline)
        duration = int(duration)
        arrival = int(arrival)

    except (KeyError, ValueError, TypeError, OverflowError):

        return jsonify({
            "error": "Invalid workload details."
        }), 400

    if not name or len(name) > 60:

        return jsonify({
            "error": "Enter a valid workload name."
        }), 400

    if not company or len(company) > 60:

        return jsonify({
            "error": "Enter a valid company name."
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

    if arrival < START_HOUR or arrival >= max(CARBON_LOOKUP) + 1:

        return jsonify({
            "error": "Arrival must be between 10 AM and 5 PM."
        }), 400

    if not math.isfinite(energy) or not 0.1 <= energy <= 1000:

        return jsonify({
            "error": "Energy must be between 0.1 and 1000 kWh/hour."
        }), 400

    if max(START_HOUR, arrival) + duration > deadline:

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
        (name, priority, deadline, duration, energy, company, arrival)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (
        name,
        priority,
        deadline,
        duration,
        energy,
        company,
        arrival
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
        ("Company A", "AI Training", "Flexible", 17, 2, 5, 10),
        ("Company A", "Video Processing", "Flexible", 17, 2, 3, 10),
        ("Company B", "Data Backup", "Flexible", 17, 2, 2, 10),
        ("Company C", "Data Analysis", "Flexible", 17, 2, 4, 10)
    ]

    connection = get_db()

    connection.execute("DELETE FROM workloads")

    connection.executemany("""
        INSERT INTO workloads
        (company, name, priority, deadline, duration, energy, arrival)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, demo_tasks)

    connection.commit()
    connection.close()

    return jsonify({
        "message": "Demo workloads loaded."
    })


# ============================================
# CARBON-AWARE MULTI-SERVER SCHEDULING
# ============================================

SERVERS = ["Server-1", "Server-2", "Server-3"]


def calculate_emissions(task, start):

    return sum(
        task["energy"] * CARBON_LOOKUP[hour]
        for hour in range(start, start + task["duration"])
    )


def smart_scheduling(tasks, current_time=START_HOUR):

    occupied = {
        server: set()
        for server in SERVERS
    }
    company_usage = {}
    pending = [dict(task) for task in tasks]
    results = []

    def priority_key(task):

        earliest_start = max(current_time, task["arrival"])
        slack = task["deadline"] - earliest_start - task["duration"]
        waiting = max(0, current_time - task["arrival"])
        urgent = 0 if task["priority"].lower() == "urgent" else 1

        return (
            urgent,
            slack,
            company_usage.get(task["company"], 0),
            -waiting,
            -task["energy"],
            task["arrival"]
        )

    while pending:

        pending.sort(key=priority_key)
        task = pending.pop(0)
        duration = task["duration"]
        earliest_start = max(current_time, task["arrival"])
        best = None
        best_key = None

        for server in SERVERS:

            for start in sorted(CARBON_LOOKUP):

                end = start + duration
                hours = range(start, end)

                if start < earliest_start or end > task["deadline"]:
                    continue

                if any(hour not in CARBON_LOOKUP for hour in hours):
                    continue

                if any(hour in occupied[server] for hour in hours):
                    continue

                emissions = calculate_emissions(task, start)

                if task["priority"].lower() == "urgent":
                    candidate_key = (start, emissions)
                else:
                    candidate_key = (emissions, start)

                if best_key is None or candidate_key < best_key:
                    best_key = candidate_key
                    best = {
                        **task,
                        "server": server,
                        "slot": start - START_HOUR,
                        "start": start,
                        "end": end,
                        "emissions": emissions,
                        "status": "Scheduled"
                    }

        if best is None:
            results.append({
                **task,
                "server": None,
                "start": None,
                "end": None,
                "emissions": None,
                "status": "Not Scheduled",
                "reason": "Insufficient feasible capacity"
            })
            continue

        occupied[best["server"]].update(
            range(best["start"], best["end"])
        )
        company_usage[task["company"]] = (
            company_usage.get(task["company"], 0) + duration
        )
        results.append(best)

    return results


def create_baseline_schedule(schedule):

    server_end = {server: START_HOUR for server in SERVERS}
    baseline = []

    for task in sorted(
        (item for item in schedule if item["status"] == "Scheduled"),
        key=lambda item: (item["server"], item["start"])
    ):
        start = max(
            START_HOUR,
            task["arrival"],
            server_end[task["server"]]
        )
        baseline.append({
            **task,
            "start": start,
            "end": start + task["duration"],
            "emissions": calculate_emissions(task, start)
        })
        server_end[task["server"]] = start + task["duration"]

    return baseline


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

    optimized = smart_scheduling(tasks)
    scheduled = [
        task for task in optimized
        if task["status"] == "Scheduled"
    ]
    rejected = [
        task for task in optimized
        if task["status"] != "Scheduled"
    ]

    traditional = create_baseline_schedule(optimized)

    traditional_emission = sum(
        task["emissions"] for task in traditional
    )

    smart_emission = sum(
        task["emissions"] for task in scheduled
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
        for task in scheduled
    )

    deadline_rate = len(scheduled) / len(tasks) * 100

    results = sorted(
        optimized,
        key=lambda task: (
            task["start"] is None,
            task["start"] or 0
        )
    )

    return jsonify({

        "message": "Optimization completed successfully.",

        "total_tasks": len(tasks),

        "scheduled_tasks": len(scheduled),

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
