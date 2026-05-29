# syntax=docker/dockerfile:1
#
# Fully pinned, headless Android-emulator test environment for the
# @react-native-community/blur Fabric navigation-crash repro.
#
# Build context MUST be the repo root (see e2e/scripts/run-docker.sh) so the
# library sources at <repo>/{src,android,package.json} and the test app at
# <repo>/e2e/app can both be copied in with the same relative layout the app's
# react-native.config.js expects ("../.." -> repo root).
#
# The release APK is built at image-build time for reproducibility; `docker run`
# only boots the emulator and runs the flow. Run with --device /dev/kvm.
FROM eclipse-temurin:17-jdk-jammy

# ---- pinned versions (see e2e/README.md for the rationale) ----
ARG NODE_VERSION=22.14.0
ARG CMDLINE_TOOLS=11076708
ARG MAESTRO_VERSION=2.6.0
ARG ANDROID_PLATFORM=android-35
ARG ANDROID_BUILD_TOOLS=35.0.0
ARG ANDROID_NDK=27.1.12297006
ARG ANDROID_CMAKE=3.22.1
ARG SYSTEM_IMAGE=system-images;android-34;google_apis;x86_64
ARG AVD_DEVICE=pixel_6

ENV DEBIAN_FRONTEND=noninteractive \
    ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk

# ---- OS deps + emulator runtime libraries ----
RUN apt-get update && apt-get install -y --no-install-recommends \
      curl unzip git ca-certificates xz-utils \
      libpulse0 libnss3 libxcomposite1 libxcursor1 libxdamage1 libxi6 \
      libxtst6 libgl1 libglu1-mesa libasound2 \
    && rm -rf /var/lib/apt/lists/*

# ---- Node.js (pinned tarball) ----
RUN curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" -o /tmp/node.tar.xz \
    && tar -xJf /tmp/node.tar.xz -C /opt \
    && ln -s "/opt/node-v${NODE_VERSION}-linux-x64/bin/node" /usr/local/bin/node \
    && ln -s "/opt/node-v${NODE_VERSION}-linux-x64/bin/npm" /usr/local/bin/npm \
    && ln -s "/opt/node-v${NODE_VERSION}-linux-x64/bin/npx" /usr/local/bin/npx \
    && rm /tmp/node.tar.xz

# ---- Android SDK command-line tools ----
RUN mkdir -p "${ANDROID_HOME}/cmdline-tools" \
    && curl -fsSL "https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS}_latest.zip" -o /tmp/cmdline.zip \
    && unzip -q /tmp/cmdline.zip -d "${ANDROID_HOME}/cmdline-tools" \
    && mv "${ANDROID_HOME}/cmdline-tools/cmdline-tools" "${ANDROID_HOME}/cmdline-tools/latest" \
    && rm /tmp/cmdline.zip
ENV PATH=${PATH}:${ANDROID_HOME}/cmdline-tools/latest/bin:${ANDROID_HOME}/platform-tools:${ANDROID_HOME}/emulator

# ---- SDK packages (licenses + pinned components) ----
RUN yes | sdkmanager --licenses >/dev/null \
    && sdkmanager --install \
        "platform-tools" \
        "platforms;${ANDROID_PLATFORM}" \
        "build-tools;${ANDROID_BUILD_TOOLS}" \
        "ndk;${ANDROID_NDK}" \
        "cmake;${ANDROID_CMAKE}" \
        "emulator" \
        "${SYSTEM_IMAGE}" >/dev/null

# ---- Create the AVD (baked into the image) ----
RUN echo "no" | avdmanager create avd -n test -k "${SYSTEM_IMAGE}" -d "${AVD_DEVICE}" --force \
    && printf '\nhw.ramSize=3072\nvm.heapSize=512\ndisk.dataPartition.size=4096M\nhw.keyboard=yes\n' \
        >> "${HOME}/.android/avd/test.avd/config.ini"

# ---- Maestro (pinned release) ----
RUN curl -fsSL "https://github.com/mobile-dev-inc/maestro/releases/download/cli-${MAESTRO_VERSION}/maestro.zip" -o /tmp/maestro.zip \
    && unzip -q /tmp/maestro.zip -d /opt \
    && rm /tmp/maestro.zip
ENV PATH=/opt/maestro/bin:${PATH}

# ---- Copy library sources + test app, preserving the repo layout ----
# react-native.config.js in the app points at "../.." => /work/repo (this dir).
WORKDIR /work/repo
COPY package.json ./package.json
COPY src ./src
COPY android ./android
COPY e2e/app ./e2e/app

# ---- Install JS deps + build the release APK (x86_64 only, matches emulator) ----
WORKDIR /work/repo/e2e/app
RUN npm ci --no-audit --no-fund
RUN cd android \
    && ./gradlew :app:assembleRelease --no-daemon -PreactNativeArchitectures=x86_64

# ---- Stage artifacts + harness for the run stage ----
RUN cp android/app/build/outputs/apk/release/app-release.apk /work/app.apk \
    && mkdir -p /work/.maestro \
    && cp .maestro/*.yaml /work/.maestro/
COPY e2e/docker/entrypoint.sh /work/entrypoint.sh
COPY e2e/docker/wait-for-boot.sh /work/wait-for-boot.sh
RUN chmod +x /work/entrypoint.sh /work/wait-for-boot.sh

ENV APP_ID=com.rnblurfabrice2e
WORKDIR /work
ENTRYPOINT ["/work/entrypoint.sh"]
