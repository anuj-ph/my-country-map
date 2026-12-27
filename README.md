<p align="center"><img src="play-store/icon-512.png" width="112" alt="My Country Map icon"></p>

# My Country Map

An app for tracking where you've been, for Android and the web. No ads, no account, and your travels stay on your device. Works offline; only photos of places, the sharper trip map and the online place search use the internet. Photos and the search are up to you, and the sharper map can be turned off.

**[Open the web app](https://mycountrymap.com/map/)**: works on a computer, iPhone or Android, with nothing to install. The website is [mycountrymap.com](https://mycountrymap.com/).

**[Get the Android app](TESTERS.md)**: it's in testing on Google Play. Join in a few steps. The files under [Releases](https://github.com/anuj-ph/my-country-map/releases) are test copies, signed with a public test key.

**[How to use the app](guide/README.md)**: a step by step guide with pictures.

<p align="center">
  <img src="play-store/screenshot-1-map.png" width="24%" alt="Map">
  <img src="play-store/screenshot-2-country.png" width="24%" alt="Country page">
  <img src="play-store/screenshot-5-collections.png" width="24%" alt="Collections">
  <img src="play-store/screenshot-6-passport.png" width="24%" alt="Passport booklet">
</p>

## Features

- **Map:** globe or flat, 250 countries and territories
- **Cities:** 7,514 to pin
- **Collections:** all 1,273 UNESCO World Heritage sites, also sorted into wildlife, nature, architecture and the ancient world, plus 21 wonders and steps to both poles. Each list names its source
- **Trips:** add your stops from 700,000 places, how you got to each and your photos, then watch the trip on a satellite globe or save it as an MP4 video. A trip file keeps it all, photos included. Cars, buses, bikes and trains follow real roads and railways, and boats go around land
- **My totals:** goal, years and continents, inside Trips
- **Passport:** a booklet with a stamp for every country
- **Badges** from bronze to diamond, and astronaut for every country or every UNESCO site
- **A to Z:** a tab for visiting a country for each letter, with a picture to share
- **Share** your map as a picture

## Settings

- Count 195 countries (193 UN members, plus Vatican City and Palestine) or all 250 countries and territories
- Show the UK as one country or four
- Choose how disputed territories appear
- Save, restore or export your data

## Development

Plain HTML, CSS and JavaScript in a small Java app.

- [iPhone app](SETUP.md#iphone-app): native Swift, in `ios`. In development, not on the App Store yet
- [upload_instructions.md](upload_instructions.md): load your travels from a file
- [SETUP.md](SETUP.md): build, test and publish
- [CHANGELOG.md](CHANGELOG.md): releases
- [PRIVACY.md](PRIVACY.md): privacy policy

## Data

[Natural Earth](https://www.naturalearthdata.com), [NASA Blue Marble](https://www.earthdata.nasa.gov/gibs), [Sentinel-2 cloudless](https://s2maps.eu) by EOX, [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), [GeoNames](https://www.geonames.org), the SCAR gazetteer of Antarctica, [mledoze/countries](https://github.com/mledoze/countries) (ODbL) and [Wikidata](https://www.wikidata.org). [Licences](app/src/main/assets/LICENSES.txt). Not connected with UNESCO.
