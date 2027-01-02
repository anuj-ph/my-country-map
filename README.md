<p align="center"><img src="play-store/icon-512.png" width="112" alt="My Country Map icon"></p>

# My Country Map

Mark where you've been, earn a badge for each country, keep your trips and read up on where to go next. For Android and the web. No ads, no account, and your travels stay on your device. Works offline; only photos of places and the sharper map for trips and pins use the internet, and both can be turned off.

**[Open the web app](https://mycountrymap.com/map/)**: works on a computer, iPhone or Android, with nothing to install. The website is [mycountrymap.com](https://mycountrymap.com/).

**[Get the Android app](TESTERS.md)**: it's in testing on Google Play. Join in a few steps. The files under [Releases](https://github.com/anuj-ph/my-country-map/releases) are test copies, signed with a public test key.

**[How to use the app](https://mycountrymap.com/guide/)**: a step by step guide with pictures. It's in the app too, under **Settings > How to use the app**.

**[Trips and Renders](https://mycountrymap.com/guide/#trips)**: adding trips and making videos of them.

<p align="center">
  <img src="play-store/screenshot-1-map.png" width="24%" alt="Map">
  <img src="play-store/screenshot-2-badges.png" width="24%" alt="Badges">
  <img src="play-store/screenshot-3-stamps.png" width="24%" alt="Passport booklet">
  <img src="play-store/screenshot-4-trips.png" width="24%" alt="Trips">
</p>
<p align="center">
  <img src="play-store/screenshot-5-video.png" width="24%" alt="Trip video">
  <img src="play-store/screenshot-6-travel.png" width="24%" alt="Travel page">
  <img src="play-store/screenshot-7-cities.png" width="24%" alt="A city page with when to go">
  <img src="play-store/screenshot-8-unesco.png" width="24%" alt="UNESCO sites and wonders">
</p>

## Features

- **Map:** Equal Earth, Mercator or a globe, with 250 countries and territories. Switch with the buttons on the map or in Settings
- **Country badges:** one for every country, from Visitor on your first visit to Like a local at 15. Home gets its own in emerald, and places you want to go have a magenta rim
- **Travel pages:** for every country, without internet. Capital, currency, languages, sights, animals and food to tick off, plugs, tipping, emergency numbers and what to bring home
- **Phrases:** up to 40 in each of over 100 languages, with a button for each language where a country has several
- **Cities:** 7,514 to pin, each with its own page: when to go month by month (day and night temperatures, rain and daylight), how to get there and World Heritage sites nearby. About 6,500 say what they're known for, and about 330 well-known ones show crowds. °F, inches and miles for homes in the USA
- **Collections:** all 1,273 UNESCO World Heritage sites, also sorted into wildlife, nature, architecture and the ancient world, plus 21 wonders and steps to both poles. Each list names its source
- **Trips:** name, start and end date, stops from 700,000 places and how you got to each. Part of every backup
- **Renders:** Android and web, and only if you want it. Plays a trip on a satellite globe with your photos, lighting up each country as you land, and makes an MP4 video of it that stays in the app. Cars, buses, bikes and trains follow real roads and railways, and boats go around land
- **My totals:** goal, years and continents, on the Map screen
- **Passport:** a booklet with a stamp for every country, from its button on the map
- **Other badges** for continents, cities, wonders and more, from bronze to diamond, and astronaut for every country or every UNESCO site
- **Lines crossed and Journeys:** the Equator, the polar circles, the date line, your furthest north and south, your first trip, overland, by sea, around the world and more
- **A to Z:** a tab for visiting a country for each letter, with a picture to share. Go to every country of a letter and it becomes a diamond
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

[Natural Earth](https://www.naturalearthdata.com), [NASA Blue Marble](https://www.earthdata.nasa.gov/gibs), [Sentinel-2 cloudless](https://s2maps.eu) by EOX, [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), [GeoNames](https://www.geonames.org), the SCAR gazetteer of Antarctica, [mledoze/countries](https://github.com/mledoze/countries) (ODbL) [Wikidata](https://www.wikidata.org). The sources for the travel pages are listed in the app, under Settings. [Licences](app/src/main/assets/LICENSES.txt). Not connected with UNESCO.
