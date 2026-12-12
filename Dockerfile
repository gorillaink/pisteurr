FROM debian:bookworm-slim AS whisper-build
ARG DEBIAN_FRONTEND=noninteractive
ARG WHISPER_CPP_TAG=v1.9.6
ARG WHISPER_CPP_COMMIT=96ec4d9823e9d0211944172da35f9f29134af990
COPY tools/whisper-language-probe.cpp /tmp/whisper-language-probe.cpp
RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential ca-certificates cmake curl git \
    && rm -rf /var/lib/apt/lists/*
RUN git clone --quiet --depth 1 --branch "${WHISPER_CPP_TAG}" https://github.com/ggml-org/whisper.cpp.git /src/whisper.cpp \
    && test "$(git -C /src/whisper.cpp rev-parse HEAD)" = "${WHISPER_CPP_COMMIT}" \
    && cp /tmp/whisper-language-probe.cpp /src/whisper.cpp/examples/cli/ \
    && printf '%s\n' \
        'add_executable(pisteurr-whisper-language-probe whisper-language-probe.cpp)' \
        'include(DefaultTargetOptions)' \
        'target_link_libraries(pisteurr-whisper-language-probe PRIVATE whisper ${CMAKE_THREAD_LIBS_INIT})' \
        >> /src/whisper.cpp/examples/cli/CMakeLists.txt \
    && cmake -S /src/whisper.cpp -B /src/whisper.cpp/build \
        -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=OFF \
        -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON -DWHISPER_BUILD_SERVER=OFF \
    && cmake --build /src/whisper.cpp/build --target whisper-cli parakeet pisteurr-whisper-language-probe --parallel 2 \
    && cmake --install /src/whisper.cpp/build --prefix /out/usr/local \
    && install -D /src/whisper.cpp/build/bin/pisteurr-whisper-language-probe /out/pisteurr-whisper-language-probe \
    && mkdir -p /out/models \
    && curl --fail --location --retry 3 \
        https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin \
        -o /out/models/ggml-base.bin \
    && echo '465707469ff3a37a2b9b8d8f89f2f99de7299dac  /out/models/ggml-base.bin' | sha1sum --check

FROM python:3.12-slim-bookworm AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg libgomp1 libstdc++6 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=whisper-build /out/usr/local/lib/ /usr/local/lib/
RUN ldconfig
COPY --from=whisper-build /out/pisteurr-whisper-language-probe /usr/local/bin/pisteurr-whisper-language-probe
COPY --from=whisper-build /out/models/ggml-base.bin /opt/whisper/ggml-base.bin
WORKDIR /app
RUN mkdir -p /media/source /media/output
COPY app.py media.py ./
COPY web/ ./web/
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    PISTE_BIND=0.0.0.0 PISTE_PORT=8080 \
    PISTE_SOURCE=/media/source PISTE_OUTPUT=/media/output \
    PISTEUR_WHISPER_BIN=/usr/local/bin/pisteurr-whisper-language-probe \
    PISTEUR_WHISPER_MODEL=/opt/whisper/ggml-base.bin
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/healthz', timeout=2).close()"]
CMD ["python", "app.py"]
