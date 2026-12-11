FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends inkscape poppler-utils fonts-noto-cjk \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY bench.mjs ./
USER node
ENV PORT=10000
EXPOSE 10000
CMD ["node","bench.mjs"]
