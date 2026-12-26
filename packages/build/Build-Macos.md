# Macos

## Build

```sh
node bin/build.js --target=electron-builder-mac
```

## Code signing and notarization

Developer ID signing and notarization are paused due to Apple service issues. While paused, releases publish unsigned regular and memory-optimized DMGs after verifying the packaged app. Main CI builds an unsigned DMG, and the signing smoke job is skipped.

When Apple's service recovers, set the GitHub Actions repository variable `MACOS_SIGNING_ENABLED` to `true`. Releases then require the signing secrets and verify signatures and notarization before upload. Main CI signs when all credentials are available. Pull-request builds remain unsigned.

### Apple setup

1. Enroll in the Apple Developer Program.
2. As the Account Holder, create a `Developer ID Application` certificate for direct distribution. A `Developer ID Installer` certificate is not needed for the DMG target.
3. Export the certificate and its private key as a password-protected `.p12`.
4. In App Store Connect, create a team API key with the `Developer` role and download the `.p8` file. Individual API keys cannot access Apple's notarization service.
5. Record the key ID, issuer ID, and Apple Developer team ID. The `.p8` file can only be downloaded once, so retain a secure backup.

### GitHub secrets

Encode the certificate and API key before adding them to the repository secrets:

```sh
base64 -i certificate.p12 -o certificate.p12.base64
base64 -i AuthKey_KEYID.p8 -o AuthKey_KEYID.p8.base64
```

Required secrets:

- `CSC_LINK`: base64-encoded `.p12`
- `CSC_KEY_PASSWORD`: `.p12` export password
- `APPLE_API_KEY_BASE64`: base64-encoded `.p8`
- `APPLE_API_KEY_ID`: App Store Connect key ID
- `APPLE_API_ISSUER`: App Store Connect issuer ID
- `APPLE_TEAM_ID`: Apple developer team ID

The workflows decode `APPLE_API_KEY_BASE64` into a temporary `.p8` file and import `CSC_LINK` into a temporary keychain. The build signs the prepackaged app before electron-builder creates and signs the DMG; the workflow then notarizes and staples the finished DMG. Keep these as repository secrets, never repository variables.

Only Mach-O files and nested app/framework bundles are signed. Signing binary-looking resource files creates detached `com.apple.cs.*` extended attributes that Finder cannot reliably copy from a DMG. The verification step rejects installers containing those attributes before upload.

The GitHub Actions shell logic is shared by the scripts in `scripts/github-actions`:

- `prepare-macos-signing.sh` validates the secrets and creates the temporary signing keychain.
- `notarize-macos-dmg.sh` submits the DMG to Apple and staples the accepted ticket. If Apple does not accept the DMG, it prints the notary log and fails.
- `verify-macos-dmg.sh` mounts the DMG and verifies its app signature, Gatekeeper assessment, and stapled ticket.

### Rejected notarization

The notary log contains the reason for a rejection. Status code `7000` (`Team is not yet configured for notarization`) concerns the Apple Developer account, not the DMG, and cannot be fixed by a code change. The Account Holder needs to check the membership and pending agreements at <https://developer.apple.com/account>, and contact Apple Developer Support if nothing is pending.

### Bundle identifiers

- `lvce`: `com.lvceeditor.lvce`
- `lvce-oss`: `com.lvceeditor.lvce-oss`

### Smoke test

With `MACOS_SIGNING_ENABLED` set to `true`, run the `macos-signing-smoke` workflow manually from GitHub Actions after adding or rotating secrets. It builds the signed DMG and verifies the app and DMG with:

```sh
codesign --verify --deep --strict --verbose=2 path/to/Lvce.app
spctl --assess --type execute --verbose path/to/Lvce.app
xcrun stapler validate path/to/lvce-arm64.dmg
```
