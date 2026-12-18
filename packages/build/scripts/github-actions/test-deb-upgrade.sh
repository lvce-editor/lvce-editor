#!/bin/bash
# Upgrades from a previous version to the built Debian package in a temporary
# dpkg root. Windows that still run the previous version must be able to load
# its static files after the upgrade.
set -euo pipefail

deb_path=$(realpath "$1")
package=$(dpkg-deb --field "$deb_path" Package)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

root="$tmp/root"
mkdir -p "$root/var/lib/dpkg/info" "$root/var/lib/dpkg/updates"
touch "$root/var/lib/dpkg/status"
static_dir="$root/usr/lib/$package/resources/app/static"
previous_commit_hash=0000000

previous="$tmp/previous"
mkdir -p "$previous/DEBIAN" "$previous/usr/lib/$package/resources/app/static/$previous_commit_hash/packages"
echo 'previous worker' >"$previous/usr/lib/$package/resources/app/static/$previous_commit_hash/packages/worker.js"
printf 'Package: %s\nVersion: 0.0.0\nArchitecture: all\nMaintainer: test <test@example.com>\nDescription: previous version\n' "$package" >"$previous/DEBIAN/control"
fakeroot dpkg-deb --build "$previous" "$tmp/previous.deb" >/dev/null

dpkg_root() {
  fakeroot dpkg --root="$root" --force-script-chrootless --force-not-root --force-depends --log=/dev/null "$@"
}

dpkg_root --install "$tmp/previous.deb"
dpkg_root --install "$deb_path"

test "$(cat "$static_dir/$previous_commit_hash/packages/worker.js")" = 'previous worker'
test ! -e "$root/usr/lib/$package/resources/app/.previous-static"
commit_hashes=$(find "$static_dir" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex '.*/[0-9a-f]{7}' -printf '%f\n' | sort)
test "$(echo "$commit_hashes" | wc -l)" -eq 2

dpkg_root --remove "$package"
test ! -e "$static_dir"
echo 'The previous static files remained available after upgrading.'
