# Memory optimized build (experimental)

The `--memory-optimized` build flag combines several processes and workers to
measure how much memory the separation costs. Regular and development builds
keep every process and worker separate.

```sh
node packages/build/bin/build.ts --target=static --memory-optimized
node packages/build/bin/build.ts --target=bundle/electron --memory-optimized
node packages/build/bin/build.ts --target=electron-deb --memory-optimized
```

Other targets reject the flag.

## Release asset

Each release also publishes a Linux x64 Debian package built with this flag,
`lvce-memory-optimized-<version>_amd64.deb`, so benchmarks can compare it with
the regular `lvce-<version>_amd64.deb` of the same version. The package is
built in a separate release job. Because the flag is experimental, a failure
in that job does not block the release; the asset is then missing for that
version. The auto updater and the Cloudsmith repository only use the regular
package.

## Workers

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

Each worker gets its own `globalThis`/`self` scope. The renderer worker and
the other workers still talk to it through message ports, using the same
handshake as for a separate worker. The renderer process does not preload
these workers. A worker loaded from a custom worker path still runs as a
separate Worker. An in-process worker cannot be terminated, so restarting it
keeps the previous instance in memory.

## Electron: main process and shared process

For `bundle/electron`, the main process and the shared process are bundled
into `packages/shared-process/dist-memory-optimized/mainProcessMain.js`, which
becomes the application entry point. Modules the shared process loads on
demand stay in lazily loaded chunks in the same directory. When the main
process forks the shared process, it starts inside the main process and
communicates through an in-process replacement of the utility process
`parentPort`. No separate shared process is launched. Errors in the shared
process code can affect the main process directly.
