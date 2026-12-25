FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN useradd -u 1000 -m app
WORKDIR /app
COPY app/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ .
COPY LICENSE licenses/ /licenses/
USER 1000:1000
EXPOSE 8982
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8982/health')"]
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8982", "--no-proxy-headers", "--no-access-log", "--limit-concurrency", "200"]
