# CrowdSense

Real-time crowd emotion, engagement, and video upscaling analytics dashboard built for our Software Engineering project.

## Architecture

- **Frontend (`src/`)**: React 18, TypeScript, Tailwind CSS, Recharts, `@vladmandic/face-api`, TensorFlow.js, and UpscalerJS (`upscaler` / `@upscalerjs/esrgan-slim`).
- **Backend (`backend/`)**: FastAPI, Uvicorn, Pydantic, OpenCV, NumPy, ONNX Runtime, and SQLite (`crowdsense.db`).
  - `backend/vision/` — frame ingestion, preprocessing, face detection, and tracking
  - `backend/inference/` — expression classification, head pose estimation, and analytics aggregation
- **Upscaler Lab (`upscaler-lab/`)**: Standalone Vite + React workspace for experimenting with image/video super-resolution (`upscaleEngine.ts`).

## Getting Started

### Frontend

```bash
npm install
npm run dev
```

### Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload
```

### Upscaler Lab

```bash
cd upscaler-lab
npm install
npm run dev
```

## Contributors

- **Saad Murtaza** (`msaadmurtaza538-wq`)
- **Aizaz Wajid** (`Aizaz-Wajid`)
