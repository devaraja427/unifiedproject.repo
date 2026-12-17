FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY backend/ ./
COPY models/ /models/
COPY dataset/ /dataset/
COPY docs/ /docs/

ENV MODEL_PATH=/models/xgb_churn_model.joblib \
    MODEL_METADATA_PATH=/models/model_metadata.json \
    KNOWLEDGE_DIR=/docs/knowledge \
    CHROMA_DIR=/data/chroma \
    PYTHONPATH=/app

RUN chmod +x /app/docker-entrypoint.sh
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD curl -fsS http://localhost:8000/api/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
