# Image data node DFS-X (identitas dan kapasitas diatur via environment).
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

COPY common/ /app/common/
COPY datanode/ /app/datanode/

RUN mkdir -p /data/chunks

EXPOSE 9101

CMD ["python", "/app/datanode/app.py"]
