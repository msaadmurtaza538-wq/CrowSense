from __future__ import annotations

import asyncio
import json
import math
import os
from pathlib import Path
import random
import time
from datetime import datetime
from typing import Dict, List, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from database import init_db, list_sessions, save_session
from inference.aggregator import build_telemetry_frame
from inference.expression import BatchedExpressionClassifier
from inference.head_pose import HeadPoseEstimator
from schemas import (
    ProductContext,
    S4WebhookPayload,
    SessionRecord,
)
from vision.detector import RawDetection, YOLOv8FaceDetector
from vision.ingest import VideoIngestor
from vision.preprocessing import extract_normalized_crop, passes_quality_gate
from vision.tracker import ByteTrackStyleTracker

app = FastAPI(
    title="CrowdSense API",
    version="1.0.0",
    description="Layer A/B Vision, Inference, and SQLite Aggregation Backend for CyMax CrowdSense",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configurable model paths via environment variables
YOLO_WEIGHTS = os.getenv("CROWDSENSE_YOLO_WEIGHTS")
FER_ONNX_PATH = os.getenv("CROWDSENSE_FER_ONNX")
VIDEO_SOURCE = os.getenv("CROWDSENSE_VIDEO_SOURCE")  # RTSP URI, file path, or webcam index

detector = YOLOv8FaceDetector(weights_path=YOLO_WEIGHTS)
classifier = BatchedExpressionClassifier(onnx_path=FER_ONNX_PATH, interval_k=3)
pose_estimator = HeadPoseEstimator()
webhook_log: List[S4WebhookPayload] = []


@app.on_event("startup")
def _startup() -> None:
    init_db()


@app.get("/api/v1/health")
def health() -> Dict[str, object]:
    return {
        "status": "ok",
        "service": "crowdsense-backend",
        "schemaVersion": "1.0.0",
        "detector": "YOLOv8-Face" if detector.model is not None else "OpenCV-Haar-Fallback",
        "classifier": "ONNX-MobileNetV3" if classifier.session is not None else "Heuristic-Fallback",
        "videoSource": VIDEO_SOURCE or "headless-synthetic",
    }


@app.get("/api/v1/sessions", response_model=List[SessionRecord])
def get_sessions() -> List[SessionRecord]:
    return list_sessions()


@app.post("/api/v1/sessions", response_model=SessionRecord)
def create_session(record: SessionRecord) -> SessionRecord:
    return save_session(record)


@app.post("/api/v1/webhooks/s4")
def receive_s4_webhook(payload: S4WebhookPayload) -> Dict[str, object]:
    webhook_log.append(payload)
    if len(webhook_log) > 100:
        webhook_log.pop(0)
    return {"accepted": True, "totalReceived": len(webhook_log)}


@app.get("/api/v1/webhooks/s4")
def get_s4_webhooks() -> List[S4WebhookPayload]:
    return webhook_log


@app.post("/api/v1/viva-cache")
def save_viva_cache(payload: Dict[str, object]) -> Dict[str, object]:
    out_path = Path(__file__).resolve().parent.parent / "public" / "viva-demo-cache.json"
    out_path.write_text(json.dumps(payload), encoding="utf-8")
    return {"saved": True, "path": str(out_path)}


def _synthetic_detections(tick: int, count: int = 12) -> List[RawDetection]:
    """Generates smooth crowd detections when running headless without a physical camera."""
    dets: List[RawDetection] = []
    for i in range(count):
        phase = tick * 0.08 + i * 0.65
        x = 0.08 + ((i * 0.075 + 0.04 * math.sin(phase)) % 0.80)
        y = 0.16 if i < 2 else 0.28 + ((i * 0.05 + 0.03 * math.cos(phase)) % 0.48)
        w = 0.024 if i < 2 else 0.055 + (i % 3) * 0.01
        h = w * 1.25
        conf = 0.48 if i < 2 else round(0.76 + 0.18 * abs(math.sin(phase)), 2)
        px = int(w * 720 * 0.55)
        dets.append(RawDetection(x=x, y=y, w=w, h=h, confidence=conf, pixel_size=px))
    return dets


@app.websocket("/ws/stream")
async def websocket_stream(websocket: WebSocket, context: ProductContext = "s4") -> None:
    await websocket.accept()
    tracker = ByteTrackStyleTracker()
    ingestor: Optional[VideoIngestor] = None

    if VIDEO_SOURCE is not None:
        src: object = int(VIDEO_SOURCE) if VIDEO_SOURCE.isdigit() else VIDEO_SOURCE
        ingestor = VideoIngestor(source=src)

    frame_index = 0
    try:
        while True:
            t0 = time.perf_counter()
            frame_index += 1
            now_mono = time.monotonic()

            has_real_frame = False
            frame_bgr = None
            if ingestor is not None:
                has_real_frame, frame_bgr = ingestor.read_frame()

            if has_real_frame and frame_bgr is not None:
                raw_dets = detector.detect(frame_bgr)
            else:
                raw_dets = _synthetic_detections(frame_index, count=14)

            tracked = tracker.update(raw_dets, now=now_mono)

            # Batched expression inference every K-th frame
            if classifier.should_run(frame_index):
                valid_states = [
                    st for st in tracked if passes_quality_gate(st.pixel_size, st.confidence)
                ]
                if has_real_frame and frame_bgr is not None and valid_states:
                    crops = [
                        extract_normalized_crop(frame_bgr, st.x, st.y, st.w, st.h)
                        for st in valid_states
                    ]
                    preds = classifier.predict_batch(crops)
                    for st, (expr, conf) in zip(valid_states, preds):
                        st.cached_expression = expr
                        st.cached_expr_conf = conf
                else:
                    # Synthetic expression dynamics when headless
                    for idx, st in enumerate(valid_states):
                        if random.random() < 0.20:
                            pool = (
                                ["Neutral", "Neutral", "Happy", "Sad", "Angry", "Surprised"]
                                if context == "s4"
                                else ["Happy", "Happy", "Neutral", "Surprised", "Sad"]
                            )
                            st.cached_expression = random.choice(pool)  # type: ignore[assignment]
                            st.cached_expr_conf = round(0.72 + random.random() * 0.22, 2)

            elapsed_ms = max(12, int((time.perf_counter() - t0) * 1000))
            fps = min(30.0, 1000.0 / max(33.0, elapsed_ms))

            source_id = (
                str(VIDEO_SOURCE)
                if VIDEO_SOURCE
                else f"rtsp://s4-nvr.cymax.local:554/{context}_cam"
            )
            telemetry, zones = build_telemetry_frame(
                tracks_state=tracked,
                frame_index=frame_index,
                source_id=source_id,
                context=context,
                unique_impressions=tracker.unique_impressions,
                fps=fps,
                latency_ms=elapsed_ms,
                pose_estimator=pose_estimator,
                now_monotonic=now_mono,
            )

            await websocket.send_json(
                {
                    "type": "telemetry",
                    "frame": telemetry.model_dump(),
                    "zones": [z.model_dump() for z in zones],
                    "serverTime": datetime.now().strftime("%H:%M:%S"),
                }
            )

            # Check if client sent a context update (non-blocking)
            try:
                msg = await asyncio.wait_for(websocket.receive_json(), timeout=0.45)
                if isinstance(msg, dict) and msg.get("context") in ("s4", "marketing", "edusphere"):
                    context = msg["context"]
            except asyncio.TimeoutError:
                pass
    except WebSocketDisconnect:
        pass
    finally:
        if ingestor is not None:
            ingestor.release()
