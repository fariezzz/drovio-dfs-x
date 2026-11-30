# Image master node DFS-X (hanya standard library Python tanpa pip install).
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

COPY common/ /app/common/
COPY master/ /app/master/

RUN mkdir -p /data

EXPOSE 9100

CMD ["python", "/app/master/app.py"]
