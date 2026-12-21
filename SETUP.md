# Setup and publishing

How to build My Country Map, sign it and put it on Google Play. For what the app does, see the [README](README.md).

## How releases work

Every release is one pull request, so the closed pull requests are the release history.

1. Make the change on a new branch and raise `versionName` in `app/build.gradle`. Add the release to `CHANGELOG.md`.
2. Open a pull request to `main`. It builds a test app and posts it under **Releases** as `test-` and a number.
3. Install the test app and try it.
4. Merge the pull request. That builds the release and posts it under its version, such as `v1.6`.

A merge that keeps the same version, such as a change to these documents, makes no release.

## Tests

The tests open the app's screens in Chrome and check saving, restoring, undo, totals, layout and the bundled lists. They run on every pull request, and a failure stops the release. To run them yourself you need Node and Chrome:

    cd tests
    npm install
    npm test

They use a stand-in for the Android side, so try saving, restoring and sharing on a phone before a release.

## 1. Build a test app

1. Create an empty GitHub repository and push this folder to its `main` branch.
2. Open the repository's **Actions** tab and wait for **Build Android app** to finish.
3. Open **Releases** on your phone, tap `my-country-map-test.apk` in the newest test build, and open it.

Or open this folder in Android Studio and press Run.

The test app has its own ID, so it can sit beside the Play version. It is signed with the shared test key in `app/debug.keystore`, which is not secret, so each new test build installs over the last one.

## 2. Make your signing key (once)

Run this on your own computer, which needs Java installed:

    keytool -genkeypair -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000

Keep `upload.jks` and its password somewhere safe, and never commit them.

In the repository, go to **Settings > Secrets and variables > Actions** and add:

- `KEYSTORE_BASE64`: the output of `base64 -w0 upload.jks` (on a Mac, `base64 -i upload.jks`)
- `KEYSTORE_PASSWORD`: the password you chose

Run the workflow again. It now also produces `google-play-aab`, the file Google Play takes.

## 3. Publish

1. In Play Console, create the app and accept Play App Signing.
2. Upload the `.aab` to **Internal testing** first and install it from there.
3. Fill in the store listing and forms from `play-store/listing.md`.
4. Personal developer accounts created after 13 November 2023 need a closed test with at least 12 testers opted in for 14 days in a row before you can apply for production.

## Before the first upload

Google Play never lets you change the app ID, `io.github.aph1985.countrymap`, after the first upload. To use another, change `namespace` and `applicationId` in `app/build.gradle`, the `package` line in both Java files, and their folder. The app name is in `res/values/values.xml` and in the heading in `index.html`.
