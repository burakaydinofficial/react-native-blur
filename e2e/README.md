# e2e — Dockerized Android-emulator test harness for the Fabric/navigation crash

This directory contains a **dedicated** React Native test app (separate from
`example/`) plus a fully containerized Android-emulator test **suite** that
exercises `@react-native-community/blur` under the **new architecture (Fabric)**
during navigation, on a pinned, reproducible toolchain.

```bash
npm run test:e2e:android        # from the repo root; needs Docker + /dev/kvm
```

## TL;DR of the investigation

The task asked us to reproduce a Yoga layout-ownership assertion
(`YGNodeGetOwner(childYogaNode) == &yogaNode_`) that supposedly crashes this
library during navigation transitions on Fabric. After building the harness and
investigating (issue-tracker search + a multi-source research pass), the
evidence says that premise is **not substantiated for this library**, and points
at a *different*, real crash:

- **The `YGNodeGetOwner` assertion is a React Native CORE regression, not a blur
  bug.** A direct search of the canonical repo (`margelo/react-native-blur`)
  returns **zero** hits for `YGNodeGetOwner`. The only confirmed source of the
  literal assertion is [facebook/react-native#52349](https://github.com/facebook/react-native/issues/52349)
  (RN 0.79.4, Android), whose public repro uses **conditional rendering of plain
  Views + @ui-kitten + react-native-svg — no blur, no `ViewGroupManager`
  children**. It is still **open / Needs-Repro** as of May 2026.
- **The real, documented blur Android+Fabric crash is
  [margelo/react-native-blur#644](https://github.com/margelo/react-native-blur/issues/644):**
  passing an iOS-only `blurType` (`"regular"`/`"prominent"`) aborts the process
  in Fabric's native prop converter. **This harness reproduces it
  deterministically** (see the `blurtype-crash` flow below) — proving the
  detection pipeline genuinely catches native crashes.
- **On RN 0.79.7 + screens 4.11.1, repeated navigation transitions with a
  BlurView mounted do NOT crash** — neither with the documented child-less usage
  *nor* with the (unsupported) children-wrap usage, even at 200 animation-
  interrupting push/pop cycles. The library's actual Android navigation symptom
  here is a **blank/white-screen render glitch**
  ([#645](https://github.com/margelo/react-native-blur/issues/645),
  [#652](https://github.com/margelo/react-native-blur/issues/652),
  [#619](https://github.com/margelo/react-native-blur/issues/619)) — not a crash.

So the harness is a **regression guard** that today is **green** for the
navigation-transition scenario and **demonstrably red-capable** via the real
#644 crash.

## The test suite (two flows)

The container boots a headless emulator, installs the release APK, and runs two
Maestro flows. **Each flow declares its expected outcome; the suite passes iff
every flow matches.** Crash = a native crash signature in that flow's logcat
*or* the app process dying (not merely a Maestro failure).

| Flow | Expected | What it does |
|---|---|---|
| `navigation-stress` | **survive** | An in-app loop runs `navigate('Blur')`→`goBack()` **200×** with an **80 ms dwell** (shorter than the slide animation, so pops interrupt pushes), a child-less `BlurView` mounted on the pushed screen, animations on. A top-level `stress-done` marker appears only if the app survives all 200 transitions. This is the task's core scenario / transition-crash guard. |
| `blurtype-crash` | **crash** | Navigates to a screen that mounts `<BlurView blurType="regular">`. On Android Fabric this aborts in `convertRawProp<AndroidBlurViewBlurType>` (#644). Proves the harness detects native crashes; if the library starts validating `blurType`, this flow stops crashing and the suite goes red, flagging the change. |

Verified locally (KVM emulator):

```
[e2e]   navigation-stress | expected=survive | actual=survive | OK
[e2e]   blurtype-crash    | expected=crash   | actual=crash   | OK
[e2e] RESULT: PASS — every flow matched its expected outcome.
```

The #644 crash backtrace the harness captures (proof the SIGABRT is the library's
Fabric prop conversion, fired while the screen is mounted during navigation):

```
F/libc  : Fatal signal 6 (SIGABRT) ... in tid NNNN (mqt_v_js), pid NNNN (rnblurfabrice2e)
#00 abort
#02 ... convertRawProp<AndroidBlurViewBlurType, AndroidBlurViewBlurType>(...)
#03 ... AndroidBlurViewProps::AndroidBlurViewProps(...)
#04 ... ConcreteShadowNode<AndroidBlurViewComponentName,...>::Props(...)
#05 ... ConcreteComponentDescriptor<...AndroidBlurView...>::cloneProps(...)
#06 ... UIManager::createNode(...)
```

## Layout

```
e2e/
  app/                          RN 0.79.7 app, Fabric on, consumes the library from source
    App.tsx                     NavigationContainer + native-stack; in-app push/pop stress loop
    src/screens/HomeScreen.tsx
    src/screens/BlurScreen.tsx       child-less absolute BlurView (documented Android usage)
    src/screens/BlurCrashScreen.tsx  <BlurView blurType="regular"> — the #644 crash repro
    .maestro/navigation-stress.yaml
    .maestro/blurtype-crash.yaml
    metro.config.js             watches <repo>; blocks the repo-root RN 0.70.1 copy
    react-native.config.js      autolinks the library from <repo> (root override)
    types/blur.d.ts             ambient types so the app's tsc is self-contained
  docker/
    Dockerfile                  pinned SDK/NDK/cmake/emulator/system-image/node/maestro; builds APK
    entrypoint.sh               boot -> install -> per-flow logcat capture -> expectation check
    wait-for-boot.sh            adb wait-for-device + sys.boot_completed poll
  scripts/run-docker.sh         docker build + docker run --device /dev/kvm
  artifacts/                    (generated) per-flow *.logcat.txt, report-*.xml, emulator.log, screenshots
.github/workflows/e2e-android.yml
```

## How the app consumes the library

The library is **not** installed into `node_modules` (its `prepare`/`bob build`
script and the repo-root RN 0.70.1 devDependency make that fragile). Instead:

- **Native (Android autolinking):** `app/react-native.config.js` points the
  dependency `root` two levels up at the repo, so the CLI builds `<repo>/android`
  directly (mirrors `example/react-native.config.js`).
- **JS (metro):** `app/metro.config.js` watches the repo root, aliases
  `@react-native-community/blur` to it, and **blocklists** `<repo>/node_modules`,
  `<repo>/example`, `<repo>/lib` so metro never resolves the old RN 0.70.1.
- **Types:** `app/types/blur.d.ts` is an ambient declaration so `tsc --noEmit`
  in the app stays self-contained.

## Pinned versions

| Component | Version | Why |
|---|---|---|
| React Native | 0.79.7 | latest 0.79.x; Fabric on by default |
| react-native-screens | 4.11.1 | newest 4.x built against RN 0.78/0.79 codegen (4.12+ target 0.80; 4.25+ require RN ≥0.82) |
| @react-navigation/native-stack | 7.16.0 | pairs with screens v4 |
| @react-navigation/native | ^7.2.5 | native-stack v7 peer |
| react-native-safe-area-context | 5.4.0 | screens/nav peer, RN 0.79 era |
| Android build-tools / platform | 35.0.0 / android-35 | RN 0.79.7 template |
| NDK / CMake | 27.1.12297006 / 3.22.1 | RN 0.79.7 template / new-arch default |
| Emulator system image | android-34 google_apis x86_64 | Maestro supports API ≤ 34 today |
| Node | 22.14.0 | matches RN 0.79 toolchain |
| Maestro CLI | 2.6.0 | pinned release zip |

> The emulator runs **API 34** while the app compiles against **SDK 35** —
> intentional: Maestro doesn't yet support API 35 emulators.

## Library change required for RN 0.79

`android/build.gradle` was modernized minimally so the library builds when
autolinked into a current app, **without** breaking the RN 0.70 `example/`:

1. Removed the hardcoded `classpath 'com.android.tools.build:gradle:3.5.3'`. A
   library subproject inherits the AGP from the consuming app; pinning it
   triggers *"Using multiple versions of the Android Gradle plugin is not
   allowed"* against RN 0.79's AGP 8.x.
2. Softened the legacy "locate React Native android sources" lookup from a hard
   `throw` to a warning. RN 0.71+ resolves `com.facebook.react:react-android`
   from Maven Central instead of a local `node_modules/react-native/android`
   repo, so that directory legitimately doesn't exist on modern apps.

## Running a single flow / iterating

```bash
# Whole suite (default):
npm run test:e2e:android

# One flow only (override; EXPECT defaults to survive):
docker run --rm --device /dev/kvm -e FLOW_PATH=/work/.maestro/blurtype-crash.yaml -e EXPECT=crash \
  -v "$PWD/e2e/artifacts:/work/artifacts" rn-blur-e2e:latest
```

First build is slow and produces a multi-GB image (downloads the SDK, NDK 27,
emulator + system image, gradle deps, then builds the APK). Subsequent runs
reuse cached layers. Results land in `e2e/artifacts/`.

## If you want to push harder on the Yoga assertion

Per the research (see citations), if you want to keep chasing the literal
`YGNodeGetOwner` assertion on this stack, the untried levers, in order, are:

1. **Enable Fabric Android view recycling** (`enableViewRecycling`, off by
   default) *and* wrap the BlurView in children — the recycled-ViewGroup-still-
   parented path ([RNS#3249](https://github.com/software-mansion/react-native-screens/issues/3249),
   fix [PR#3250](https://github.com/software-mansion/react-native-screens/pull/3250) unmerged).
2. **Mirror #52349 directly**: conditionally render/unmount a subtree (optionally
   @ui-kitten `ProgressBar` + react-native-svg) *during* the transition commit —
   this targets the actual documented assertion shape (blur incidental).
3. **Pin RN exactly to 0.79.4**, the one version with a confirmed report.
4. **transparentModal / formSheet** presentation
   ([RNS#3786](https://github.com/software-mansion/react-native-screens/issues/3786), iOS-leaning).

Note (already tested): the **children-wrap misuse alone**, at 200×/80 ms on RN
0.79.7 + screens 4.11.1, does **not** reproduce the assertion — so #1 above needs
the recycling flag, not just children. And the literal assertion is timing-
sensitive (Needs-Repro even in RN core): a single green run is not proof of
safety; vary dwell (40–80 ms) and subtree depth and run repeatedly.

## CI

`.github/workflows/e2e-android.yml` runs this same container on `ubuntu-latest`
(hardware-accelerated KVM), enabling `/dev/kvm` via the standard udev rule, and
uploads `e2e/artifacts/**` on completion.
