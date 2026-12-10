from flask import Flask, render_template, request, jsonify
import mysql.connector

app = Flask(__name__)

def get_db():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="YOUR_MYSQL_PASSWORD",
        database="visionvoice_ai"
    )

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/events", methods=["POST"])
def events():
    data = request.get_json() or {}

    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute(
            "INSERT INTO activity_logs(event_type, details, language) VALUES(%s,%s,%s)",
            (
                data.get("event_type", "activity"),
                data.get("details", ""),
                data.get("language", "en-US")
            )
        )

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({"saved": True})

    except mysql.connector.Error as e:
        return jsonify({"saved": False, "error": str(e)}), 503

if __name__ == "__main__":
    app.run(debug=True)