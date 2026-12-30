# QuietFit · AIML system

QuietFit combines its existing Vite/TypeScript UI, Express/JWT API and MySQL database with reproducible Python ML training and portable inference. The default deployed API executes the trained artifact directly in Node, so it does **not** require a paid LLM or a separately hosted Python service to run forecasting, exercise ranking or retrieval. SQLite is supported for local development.

## Architecture

- **Frontend**: TypeScript, Vite, responsive dashboard, clickable image-based muscle explorer, AI Studio.
- **Backend**: Express, authenticated `/api/ai/lab/*` routes; existing progress and attendance tables are preserved.
- **Training**: Python, pandas, NumPy and scikit-learn. The serialized model artifact is JSON, not unsafe pickle.
- **Occupancy**: RandomForestRegressor trained on day-of-week and hour. The bundled sample model uses 120 days of explicitly synthetic data, split chronologically 80/20; MAE and RMSE are percentage points, R² is dimensionless. These metrics are not real-world validation.
- **Recommendations**: fitted TF-IDF vectors for exercise tags; cosine similarity ranks by muscle group, equipment, experience, goal and completed-workout history; equipment and level filters are deterministic. Weekly planner uses the same ranks and a rule-based split.
- **RAG**: scikit-learn TF-IDF sparse embeddings index a curated set of exercise and general fitness education passages. Cosine similarity retrieves the top three matching snippets and abstains when no match meets the threshold. With a configured OpenRouter key, the server gives the retrieved snippets to the LLM for grounded generation. Without a key the response is explicitly retrieval-only. This is lexical vector retrieval, not a dense neural embedding model or FAISS deployment.
- **Progress**: ordinary least-squares regression fits the user's recorded workout score on distinct dates; the endpoint requires authentication and only reads the member's own progress.
- **Computer vision**: optional MediaPipe pretrained Pose Landmarker runs in the browser after explicit camera consent. Joint-angle state transitions count squats and curls. Model assets are downloaded from CDN; video is processed locally, not uploaded. It is not a medical or professional form assessment. Camera and CDN availability depend on device/network.

## Run and train locally

In two terminals, run backend and frontend as usual, or use the existing deployment documentation. To retrain:

```bash
python -m pip install -r ml/requirements.txt
python ml/train.py
```

To train on actual gym history, first export aggregate observations during a genuinely logged period (no usernames or member IDs are exported). Check for missing check-outs, closure hours, capacity changes and instrumentation gaps before training. Set DB environment variables as you already do for Express. The default gym timezone is Asia/Kolkata; override `QUIETFIT_GYM_TZ` if needed.

```bash
cd backend
node ml/export-attendance.js > ../ml/attendance.csv
cd ..
python ml/train.py --attendance ml/attendance.csv
```

The CSV must contain `date,hour,occupancy_pct`, with at least 14 complete days. Review the generated metrics and commit the resulting model artifact only if training data is authorized for use; do not commit private attendance exports. The checked-in artifact uses synthetic data.

### Optional Python inference service

```bash
uvicorn ml.app:app --host 127.0.0.1 --port 8001
```

Open `http://127.0.0.1:8001/docs` to inspect the FastAPI health, occupancy and retrieval endpoints. The production Node backend currently runs the same portable model locally; this separate Python service is an optional inference/testing interface, not a deployed dependency. Keep it private or add authentication and HTTPS before public deployment.

### Optional generative assistant

On the **backend only**, set `OPENROUTER_API_KEY` and optionally `QUIETFIT_LLM_MODEL`. Never expose the key to Vite or commit it. The assistant uses retrieved context; if generation is unavailable it returns the source passages and labels that mode.

### Tests

```bash
cd backend
npm test
cd ../frontend
npm run build
```

## Interview explanation

"I developed a full-stack AI-enabled gym management platform. I train a Random Forest regression model in Python to forecast gym occupancy, using chronological train/test evaluation. I implemented a TF-IDF vector retrieval knowledge base and content-based workout recommender, optional retrieval-augmented LLM generation, linear regression for workout-score trends, and pretrained MediaPipe computer vision for on-device rep counting. The frontend is TypeScript/Vite, the backend uses Express/JWT, and progress and attendance are persisted in MySQL. The training pipeline supports aggregate real attendance data; the demo model is evaluated on synthetic data."

Model outputs are estimates. Workout plans and nutrition guidance are general education, not personalized medical advice.
