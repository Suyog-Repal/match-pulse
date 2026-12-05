# Match Pulse API. One image for Render and Hugging Face Docker Spaces.
# The server listens on $PORT (default 7860, the port Hugging Face Spaces expect).
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Hugging Face runs Spaces as user id 1000; Render is happy with the same non-root user.
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PORT=7860
WORKDIR $HOME/app

# Dependencies first, so code changes do not reinstall them.
COPY --chown=user requirements.txt .
RUN pip install --user -r requirements.txt

# Only what the server reads: the code and the processed replay data (no raw downloads, no tests).
COPY --chown=user app ./app
COPY --chown=user data/processed ./data/processed

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"7860\")}/v1/health', timeout=4)"

# Both hosts sit behind a proxy: trust its forwarded headers so the AI rate limit sees real client IPs.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port \"${PORT:-7860}\" --proxy-headers --forwarded-allow-ips='*'"]
