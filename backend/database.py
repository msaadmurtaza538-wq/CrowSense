from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import List

from schemas import SessionRecord

DB_PATH = Path(__file__).parent / "crowdsense.db"


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                context TEXT NOT NULL,
                camera_label TEXT NOT NULL,
                started_at TEXT NOT NULL,
                duration_minutes INTEGER NOT NULL,
                unique_impressions INTEGER NOT NULL,
                avg_engagement INTEGER NOT NULL,
                avg_attention INTEGER NOT NULL,
                net_valence INTEGER NOT NULL,
                avg_dwell_sec REAL NOT NULL,
                avg_fps REAL NOT NULL,
                avg_latency_ms INTEGER NOT NULL,
                id_switches INTEGER NOT NULL,
                quality_gated_pct REAL NOT NULL,
                dominant_expression TEXT NOT NULL,
                notes TEXT NOT NULL,
                trend_json TEXT NOT NULL
            )
            """
        )
        conn.commit()


def list_sessions() -> List[SessionRecord]:
    init_db()
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM sessions ORDER BY started_at DESC"
        ).fetchall()
    return [
        SessionRecord(
            id=r["id"],
            title=r["title"],
            context=r["context"],
            cameraLabel=r["camera_label"],
            startedAt=r["started_at"],
            durationMinutes=r["duration_minutes"],
            uniqueImpressions=r["unique_impressions"],
            avgEngagement=r["avg_engagement"],
            avgAttention=r["avg_attention"],
            netValence=r["net_valence"],
            avgDwellSec=r["avg_dwell_sec"],
            avgFps=r["avg_fps"],
            avgLatencyMs=r["avg_latency_ms"],
            idSwitches=r["id_switches"],
            qualityGatedPct=r["quality_gated_pct"],
            dominantExpression=r["dominant_expression"],
            notes=r["notes"],
            trend=json.loads(r["trend_json"]),
        )
        for r in rows
    ]


def save_session(record: SessionRecord) -> SessionRecord:
    init_db()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO sessions (
                id, title, context, camera_label, started_at, duration_minutes,
                unique_impressions, avg_engagement, avg_attention, net_valence,
                avg_dwell_sec, avg_fps, avg_latency_ms, id_switches,
                quality_gated_pct, dominant_expression, notes, trend_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record.id,
                record.title,
                record.context,
                record.cameraLabel,
                record.startedAt,
                record.durationMinutes,
                record.uniqueImpressions,
                record.avgEngagement,
                record.avgAttention,
                record.netValence,
                record.avgDwellSec,
                record.avgFps,
                record.avgLatencyMs,
                record.idSwitches,
                record.qualityGatedPct,
                record.dominantExpression,
                record.notes,
                json.dumps([p.model_dump() for p in record.trend]),
            ),
        )
        conn.commit()
    return record
