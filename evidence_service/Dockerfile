FROM python:3.13-slim
WORKDIR /app
COPY evidence_service/requirements.lock /app/requirements.lock
RUN pip install --require-hashes --no-deps --no-cache-dir -r requirements.lock && useradd --uid 10001 --create-home evidence
COPY evidence_service /app/evidence_service
COPY evidence_policy.py /app/evidence_policy.py
USER evidence
EXPOSE 8080
CMD ["uvicorn", "evidence_service.main:app", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
