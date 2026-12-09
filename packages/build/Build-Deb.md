## Deb

Generate a `.deb` file that can be installed with the `apt` package manager.

## Build

```sh
node bin/build.ts --target=electron-deb --force
```

Enable `asar` packaging explicitly:

```sh
node bin/build.ts --target=electron-builder-deb --force --asar
```

The `electron-deb` target does not support `--asar`; use `electron-builder-deb` when ASAR packaging is required.

ASAR builds archive the Electron entry point. The shared Node process, static files, native modules, and extension tools stay in `app.asar.unpacked` because they require filesystem paths. Omitting `--asar` or passing `--no-asar` keeps the application unpacked.

Build the experimental memory optimized variant (see [Build-Memory-Optimized.md](./Build-Memory-Optimized.md)):

```sh
node bin/build.ts --target=electron-deb --force --memory-optimized
```

## Upgrades

Static files live in `resources/app/static/<commit hash>`. A running app loads workers, css and other assets from there lazily, so the `electron-deb` maintainer scripts keep the replaced version's static directory during an upgrade. `preinst` hard-links it into `resources/app/.previous-static` and `postinst` moves it back after dpkg removes the old files. Only the current and the previous version are kept, and `prerm` removes the previous version when the package is removed. `packages/build/scripts/github-actions/test-deb-upgrade.sh` checks this with a built package.

## Try out

```sh
sudo dpkg -i .tmp/releases/lvce-oss-amd64.deb
```

## Troubleshooting

When installing the deb locally, it might show the error `.deb' couldn't be accessed by user '_apt'. - pkgAcquire::Run (13: Permission denied)`. As a workaround, run `sudo chown _apt /var/lib/update-notifier/package-data-downloads/partial/` (see https://askubuntu.com/questions/954862/couldnt-be-accessed-by-user-apt-pkgacquirerun-13-permission-denied)

## Linting

Use [lintian](http://manpages.ubuntu.com/manpages/trusty/man1/lintian.1.html) to check the deb for errors/warnings
