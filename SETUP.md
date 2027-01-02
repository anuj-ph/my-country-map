# Setup

## Release

1. Branch, and add to `CHANGELOG.md` under **Next release**.
2. Open a pull request. It runs the tests and posts a test app under **Releases**.
3. Try the test app. It installs beside the others as **Country Map … test**, with its own data. Then merge. That posts the release and removes the pull request's test apps. Rename **Next release** in `CHANGELOG.md` to the version it got.

The version follows the build number, so every build has its own: build 239 is 2.39 and build 1005 is 10.05. Google Play only checks the build number, which always goes up.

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

The next build on `main` also makes `google-play-aab`. To get one without merging, run **Actions > Build Android app > Run workflow** on `main`.

Every other build signs with a throwaway key, only to check that signing works.

## Trip maps

Trips work from files in `app/src/main/assets/globe`, made once by the scripts in `tools`:

- `globe.py`: the packed satellite map, from NASA Blue Marble and Natural Earth relief
- `network.py`: roads and railways to find routes on, from Natural Earth
- `places.py`: the 700,000 places in the search. `gazetteer.py` and `places.awk` get its sources ready, and `famous.tsv` is a list picked by hand of well-known places the sources miss. Add a line there when someone reports one. `known.txt` lists names people search for, so the right one comes first

Each script says where its data comes from. If you make the files again, raise `globe-1` in `sw.js` so browsers fetch the new ones. Sharper tiles come from [NASA GIBS](https://www.earthdata.nasa.gov/gibs), on the same grid, and close-up ones from [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX.

## Website

GitHub Pages publishes from `main`, apart from what `_config.yml` leaves out:

- `/` is the home page: `index.html` and `site/`.
- `/map/` opens the app itself from `app/src/main/assets`. `web.js` holds what only the browser version needs, and `sw.js` keeps it working offline.
- `/docs/` is the page for testers.

Keep the Pages folder set to `/ (root)`, or these links stop working.

The address is `mycountrymap.com`, set by the `CNAME` file and the domain's DNS records at Porkbun. The old `anuj-ph.github.io/my-country-map/` links lead to it, but travels saved in the web app at the old address stay there. `mycountrymap.net` forwards there too.

After changing the website or the app's files, run `node tests/hash.mjs`. It updates the codes in the links, so nobody gets a mix of old and new files. It also remakes the globe on the home page and the guide, privacy and licences pages, so change `guide/README.md`, `PRIVACY.md` or `LICENSES.txt`, not those pages.

To try it on a computer: `python3 -m http.server` in the folder above the repo, then open `http://localhost:8000/my-country-map/`.

## Google Play

1. Create the app with the package name `anujph.countrymap` and accept the Play App Signing terms. Keep the signing key Google makes; `upload.jks` is only for uploads.
2. Download `google-play-aab` from the build on `main` and unzip it.
3. In **Test and release > Testing > Internal testing**, add an email list of up to 100 testers, create a release with the `.aab` and roll it out. Then send testers the link from the **Testers** tab.
4. Before closed testing or production, fill in the listing and forms from `play-store/listing.md`. Internal testing can start without them.
5. Personal accounts created after 13 November 2023 need a **closed** test with 12 testers opted in for 14 days in a row before production. Internal testers don't count.

Each upload needs a new build. Running an old build again keeps its version code, which Google Play refuses.

The app ID `anujph.countrymap` is permanent after the first upload.

The test app has a separate ID. To move your data to the Play app, save a backup and restore it there.

## iPhone app

The iPhone app is in `ios`, written in Swift for iOS 17 and later. Every change to it is built and tested on one of GitHub's Macs, which also takes a picture of each screen.

- `ios/shared-data.mjs` copies the lists and badge rules from the Android app, so change them there, not in `ios`
- `ios/Tests/android-results.json` holds what the Android app shows for two sets of made-up trips. The tests fail if the iPhone app disagrees. After an intended change, write it again with `RECORD=1` and the app tests
- The newest pictures from a pull request are on the `iphone-screens` branch

To open it on a Mac with Xcode and Node:

```
brew install xcodegen
node ios/shared-data.mjs
cd ios && xcodegen && open MyCountryMap.xcodeproj
```

Before it can go on the App Store, it needs an Apple Developer account, a signing certificate, a check on a real iPhone, and the photo search added to `PRIVACY.md`.
