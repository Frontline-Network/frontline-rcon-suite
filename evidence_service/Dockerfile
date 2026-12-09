FROM python:3.13-slim
WORKDIR /app
COPY evidence_service/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 10001 --create-home evidence
COPY evidence_service /app/evidence_service
COPY evidence_policy.py /app/evidence_policy.py
USER evidence
EXPOSE 8080
CMD ["uvicorn", "evidence_service.main:app", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
