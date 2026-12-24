# Setup

## Release

1. Branch, raise `versionName` in `app/build.gradle`, add to `CHANGELOG.md`.
2. Open a pull request. It runs the tests and posts a test app under **Releases**.
3. Try the test app, then merge. That posts the release and removes the pull request's test apps.

Merging without a new version makes no release.

For a release candidate, end the version with `-rc1`, `-rc2` and so on. Only fixes go in after the first one.

## Tests

Needs Node and Chrome.

    cd tests
    npm install
    npm test

## Signing key (once)

    keytool -genkeypair -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000

Keep `upload.jks` and its password safe. Never commit them.

In GitHub, go to **Settings > Secrets and variables > Actions** and add:

- `KEYSTORE_BASE64`: output of `base64 -w0 upload.jks` (Mac: `base64 -i upload.jks`)
- `KEYSTORE_PASSWORD`

The next build on `main` also makes `google-play-aab`.

## Google Play

1. Create the app and accept Play App Signing.
2. Upload the `.aab` to **Internal testing**.
3. Fill in the listing from `play-store/listing.md`.
4. Personal accounts created after 13 November 2023 need 12 testers opted in for 14 days before production.

The app ID `io.github.aph1985.countrymap` is permanent after the first upload.

The test app has a separate ID. To move your data to the Play app, save a backup and restore it there.
