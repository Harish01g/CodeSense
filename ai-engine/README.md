# CodeSense AI Engine

The Python service exposes `POST /analyze` on port 8000. It uses Gemini to return structured findings in the API contract format.

## Run locally on Windows

From the `ai-engine` folder, create and activate a virtual environment, then install dependencies:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Copy `.env.example` to `.env` in this folder and enter your key in `.env` locally. Keep that file private; the repository ignores `.env` files. Then start the service:

```powershell
Copy-Item .env.example .env
uvicorn main:app --host 127.0.0.1 --port 8000
```

The default model is `gemini-3.8-flash`; override it with `GEMINI_MODEL` if needed. The service does not persist source code. The Node backend stores submitted code in PostgreSQL and sends it to Gemini for analysis when configured.
