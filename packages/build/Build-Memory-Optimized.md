# Memory optimized build (experimental)

The `--memory-optimized` build flag combines several processes and workers to
measure how much memory the separation costs. Development, web and server builds
keep every process and worker separate. Regular Electron builds only combine the
workers listed under [Workers](#workers).

```sh
node packages/build/bin/build.ts --target=static --memory-optimized
node packages/build/bin/build.ts --target=bundle/electron --memory-optimized
node packages/build/bin/build.ts --target=electron-deb --memory-optimized
node packages/build/bin/build.ts --target=electron-builder-mac --arch=arm64 --memory-optimized
```

Other targets reject the flag.

## Release assets

Each release also publishes two packages built with this flag, so benchmarks
can compare them with the regular packages of the same version:

- `lvce-memory-optimized-<version>_amd64.deb`, next to the regular
  `lvce-<version>_amd64.deb`
- `lvce-memory-optimized-<version>_arm64.dmg`, next to the regular
  `lvce-<version>_arm64.dmg`. It follows the regular DMG's [signing and notarization settings](Build-Macos.md#code-signing-and-notarization).
  The release checks that the app starts from the combined main process file described below.

Each package is built in a separate release job. Because the flag is
experimental, a failure in such a job does not block the release; the asset is
then missing for that version. The auto updater and the Cloudsmith repository
only use the regular packages.

The manual `macos-signing-smoke` workflow has a `memory-optimized` input to
build and verify the memory optimized dmg without a release.

## Workers

All Electron builds include this part, also without `--memory-optimized`. Static
builds only include it with the flag, and server builds never do.

These workers are bundled into the renderer worker file
(`packages/renderer-worker/dist/rendererWorkerMain.js`) and run inside the
renderer worker instead of in separate Workers:

- problems worker
- source control worker
- title bar worker
- cache worker
- main area worker
- panel worker
- activity bar worker
- extension management worker
- editor worker
- status bar worker
- icon theme worker
- explorer worker
- file system worker
- text measurement worker
- syntax highlighting worker
- clipboard worker

Each worker gets its own `globalThis`/`self` scope. The renderer worker and
the other workers still talk to it through message ports, using the same
handshake as for a separate worker. The renderer process does not preload
these workers. A worker loaded from a custom worker path still runs as a
separate Worker. An in-process worker cannot be terminated, so restarting it
keeps the previous instance in memory. The workers also share the content security
policy of the renderer worker instead of having their own.

## Electron: main process and shared process

For `bundle/electron`, the main process and the shared process are bundled
into `packages/shared-process/dist-memory-optimized/mainProcessMain.js`, which
becomes the application entry point. Modules the shared process loads on
demand stay in lazily loaded chunks in the same directory. When the main
process forks the shared process, it starts inside the main process and
communicates through an in-process replacement of the utility process
`parentPort`. No separate shared process is launched. Errors in the shared
process code can affect the main process directly.

## Electron: helper processes

The file system process and the file watcher process, which the main process
would fork as separate Electron utility processes, run inside the main process
instead. They get a `process.parentPort` like a utility process and use the
Electron message ports of the main process directly. These helpers read
`process.parentPort` and `process.argv` only while their module is evaluated:
the globals are replaced only during that evaluation, so the rest of the main
process keeps its own values. Like the shared process, their errors can affect
the main process directly, and killing such a helper only disconnects it.

These helper processes run in Node worker threads of the main process:

- search process
- process of the builtin Git extension
- the file system process and the file watcher process, when they are forked
  with a different environment

The worker gets a `process.parentPort` like a utility process, and Electron
message ports transferred to and from it are bridged to Node message ports.
Each worker keeps its own modules, globals, `process.argv` and `process.env`,
and an uncaught error only ends that worker.

Helpers which are forked with `execArgv`, e.g. for debugging, and all other
helpers, such as the pty host and extension host helper processes, still run as
utility processes. Helpers in the main process or in worker threads have no
process id of their own, so the process explorer counts their memory in the
main process.

## Builtin extensions in the renderer worker

Only with `--memory-optimized`; regular Electron builds run the extension in its
own Worker.

The builtin Git extension, an isolated extension which would run in a Worker of
its own, is bundled into the renderer worker file and runs inside the renderer
worker like the workers above. Only first-party builtin extensions are allowed
for this: the extension shares the realm of the renderer worker, its worker
content security policy does not apply, and its handlers for uncaught errors
also see errors of the renderer worker. Disposing the extension closes its
message port, but its code stays in memory.

## Electron: main process garbage collection

V8 enlarges the young generation of the main process heap during startup and
keeps it while the application is idle. Its maximum size can only be set when
the process starts, so 5 seconds after a window finished loading, the main
process runs one garbage collection which also shrinks the heap (about 50 ms).
Afterwards it checks the heap size every minute and collects again only when
the heap has grown by more than 4 MiB since.

## Electron: V8 flags

The main process and renderer processes use V8 flags which trade some speed
for memory: `--optimize-for-size` and `--gc-memory-reducer-start-delay-ms=1000`
(shrink heaps one second after activity stops instead of after the default
delay). Flags passed with `--js-flags` keep their value.

## Electron: GPU

The memory optimized build starts with `--disable-gpu`. The GPU process then
only composites in software and does not load the GPU drivers, which saves
about 30 MiB (measured locally under Xvfb: the GPU process went from 47 to 17
MiB, the renderer from 68 to 64 MiB). Rendering, scrolling and canvas drawing
are done on the CPU, and WebGL is not available. Use the regular build for
hardware accelerated rendering.
