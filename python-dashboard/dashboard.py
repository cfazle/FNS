import streamlit as st
import pandas as pd
import json
from datetime import datetime
import altair as alt
from streamlit_autorefresh import st_autorefresh

# ---------------- CONFIG ----------------
FILE_PATH = "report-dashboard/src/data/cypress-all-test-results.json"
REFRESH_INTERVAL = 5  # seconds

st.set_page_config(layout="wide", page_title="NMS Monitor Dashboard")
st.title("🛠 NMS Monitor Dashboard")

# Auto refresh (IMPORTANT FIX)
st_autorefresh(interval=REFRESH_INTERVAL * 1000, key="data_refresh")

# ---------------- HELPER FUNCTIONS ----------------
def load_data():
    try:
        with open(FILE_PATH, "r") as f:
            return json.load(f)
    except:
        return None

def flatten_results(results):
    rows = []
    for r in results:
        timestamp = r.get("timestamp")
        env = r.get("environment")

        for t in r.get("testResults", []):
            rows.append({
                "specName": t.get("file", "Unknown Spec"),
                "environment": env,
                "timestamp": timestamp,
                "title": t.get("title"),
                "state": t.get("state"),
                "duration": t.get("duration", 0),
                "reason": t.get("reason", "N/A"),
                "passed": 1 if t.get("state") == "passed" else 0,
                "failed": 1 if t.get("state") == "failed" else 0
            })

    return pd.DataFrame(rows)

def highlight_failed(val):
    return "color: red; font-weight: bold" if val > 0 else ""

def highlight_failed_reason(row):
    if row["failed"] > 0 and row["reason"] != "N/A":
        return [
            "background-color: #ffcccc; font-weight: bold"
            if col in ["failed", "reason"] else ""
            for col in row.index
        ]
    return [""] * len(row)

# ---------------- LOAD DATA ----------------
data = load_data()

if not data:
    st.warning("Waiting for test results...")
    st.stop()

results = data.get("results", [])

if not results:
    st.warning("No test data yet...")
    st.stop()

df = flatten_results(results)
df["timestamp"] = pd.to_datetime(df["timestamp"])

# ---------------- FILTERS ----------------
st.subheader("🔍 Filters")

col1, col2, col3 = st.columns(3)

with col1:
    env_filter = st.multiselect(
        "Environment",
        df["environment"].unique(),
        default=df["environment"].unique(),
        key="env_filter_main"
    )

with col2:
    spec_filter = st.multiselect(
        "Specs",
        df["specName"].unique(),
        default=df["specName"].unique(),
        key="spec_filter_main"
    )

with col3:
    status_filter = st.multiselect(
        "Status",
        ["passed", "failed"],
        default=["passed", "failed"],
        key="status_filter_main"
    )

filtered_df = df[
    df["environment"].isin(env_filter) &
    df["specName"].isin(spec_filter) &
    df["state"].isin(status_filter)
]

# ---------------- SUMMARY ----------------
st.subheader("📊 Summary")

total_tests = len(filtered_df)
total_passed = filtered_df["passed"].sum()
total_failed = filtered_df["failed"].sum()
pass_rate = (total_passed / total_tests * 100) if total_tests else 0

col1, col2, col3, col4 = st.columns(4)

col1.metric("Total Tests", total_tests)
col2.metric("Passed", total_passed)
col3.metric("Failed", total_failed)
col4.metric("Pass Rate (%)", f"{pass_rate:.2f}")

# ---------------- ENV BREAKDOWN ----------------
st.subheader("🌎 Environment Breakdown")

env_df = filtered_df.groupby("environment")[["passed", "failed"]].sum().reset_index()
st.dataframe(env_df.style.map(highlight_failed, subset=["failed"]))

# ---------------- SPEC PERFORMANCE ----------------
st.subheader("📁 Spec Performance")

spec_df = filtered_df.groupby("specName")[["passed", "failed"]].sum().reset_index()
st.dataframe(spec_df.style.map(highlight_failed, subset=["failed"]))

# ---------------- FAILURE HEATMAP ----------------
st.subheader("🔥 Failure Heatmap")

heatmap_df = filtered_df.pivot_table(
    index="specName",
    columns="environment",
    values="failed",
    aggfunc="sum"
).fillna(0)

heatmap_long = heatmap_df.reset_index().melt(
    id_vars="specName",
    var_name="environment",
    value_name="failed"
)

heatmap_chart = alt.Chart(heatmap_long).mark_rect().encode(
    x="environment:N",
    y="specName:N",
    color=alt.Color("failed:Q", scale=alt.Scale(scheme="reds")),
    tooltip=["specName", "environment", "failed"]
).properties(height=300)

st.altair_chart(heatmap_chart, width="content")

# ---------------- TEST TREND ----------------
st.subheader("📈 Test Trend")

trend_df = filtered_df.groupby("timestamp").agg({
    "passed": "sum",
    "failed": "sum"
}).reset_index()

trend_df["pass_rate"] = (
    trend_df["passed"] / (trend_df["passed"] + trend_df["failed"])
) * 100

trend_df = trend_df.sort_values("timestamp")

# Count trend
chart_count = alt.Chart(trend_df).transform_fold(
    fold=["passed", "failed"],
    as_=["TestType", "Count"]
).mark_line(point=True).encode(
    x=alt.X("timestamp:T", title="Time"),
    y=alt.Y("Count:Q", title="Tests"),
    color=alt.Color(
        "TestType:N",
        scale=alt.Scale(domain=["passed", "failed"], range=["green", "red"])
    ),
    tooltip=["timestamp:T", "TestType:N", "Count:Q"]
)

st.altair_chart(chart_count, width="content")

# Pass rate trend
chart_rate = alt.Chart(trend_df).mark_line(point=True, color="blue").encode(
    x="timestamp:T",
    y=alt.Y("pass_rate:Q", title="Pass Rate (%)"),
    tooltip=["timestamp:T", alt.Tooltip("pass_rate:Q", format=".2f")]
)

st.altair_chart(chart_rate, width="content")

# ---------------- RECENT RUNS ----------------
st.subheader("🕒 Recent Runs")

st.dataframe(
    filtered_df.sort_values("timestamp", ascending=False).head(20)
    .style.apply(highlight_failed_reason, axis=1)
)

# ---------------- DOWNLOAD ----------------
st.subheader("💾 Download Data")

csv = filtered_df.to_csv(index=False)
st.download_button(
    "Download CSV",
    csv,
    file_name="filtered_test_results.csv"
)