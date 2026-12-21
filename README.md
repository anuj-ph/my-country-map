<p align="center"><img src="play-store/icon-512.png" width="112" alt="My Country Map icon"></p>

# My Country Map

An Android app for keeping track of where you have been. Mark the countries, cities and famous places you have visited, watch your map fill in, and see how close you are to your travel goal.

It works offline. There are no ads and no account, and your travel history stays on your phone.

<p align="center">
  <img src="play-store/screenshot-1-map.png" width="24%" alt="World map with visited countries in coral and progress cards below">
  <img src="play-store/screenshot-2-country.png" width="24%" alt="Globe view with the page for India open">
  <img src="play-store/screenshot-5-collections.png" width="24%" alt="Collections tab with World Heritage progress">
  <img src="play-store/screenshot-4-badges.png" width="24%" alt="Badges for countries and continents">
</p>

<p align="center"><sub>Screenshots use sample data.</sub></p>

## Features

### Map

- Switch between a globe you can spin and a flat world map, in a card or full screen.
- Tap a country to mark it **Been** or **Want to go**, then add years and a note.
- Choose from 250 countries and territories, grouped by continent.

### Cities

- Search 7,341 cities and pin the ones you have visited.
- Adding a city also marks its country as visited.

### Collections

| Collection | Places |
| --- | --- |
| UNESCO World Heritage sites (cultural, natural and mixed) | 1,273 |
| Modern wonders | 7 |
| Natural wonders | 7 |
| Ancient wonders | 7 |
| Nature: waterfalls, peaks, parks and coasts | 52 |
| Landmark buildings: towers, temples, palaces and bridges | 57 |

- Filter World Heritage sites by type, by country, or by what you missed in countries you have been to.
- **So close** suggests famous places in countries you have already visited.
- **For your next trips** suggests places in the countries you plan to visit next.

### Passport

- Your total, your share of the world and your progress on each continent.
- A goal, such as 50 countries by 2030, and how far your planned trips take you.
- Your year in travel, and a timeline of new countries by year.
- Passport stamps: an original design for every country, with your years on it. Search for a country to add its stamp.

### Badges

Earn badges for country milestones, continents, cities, World Heritage sites and more. An alphabet grid shows which letters you still need.

### Share my map

Make a picture of your map in light, dark or coral. Choose whether to show your cities and the places you want to go, then save it or share it.

## Countries and borders

You decide what counts and how it looks, in **Settings**:

- **Country count:** 195 UN countries (members and observer states) or all 250 countries and territories.
- **Countries on two continents:** choose where Türkiye, Russia, Egypt and others count.
- **United Kingdom:** one country, or England, Scotland, Wales and Northern Ireland.
- **Disputed territories:** choose how areas such as Kashmir, Crimea, Taiwan and Kosovo appear. The app does not take sides.

A place outside your total can still be marked.

## Privacy and backup

- The app has no permission to use the internet, so it cannot send your data anywhere.
- **Settings > Save backup** writes everything to a file you can restore on another phone. A restore asks first and can be reversed. **Save as a text file** makes a copy you can read.
- If Android's own backup is on, your phone may include the app's data in it.

The full policy is in [PRIVACY.md](PRIVACY.md).

## Requirements

Android 9 or later.

## How it is built

The screens are plain HTML, CSS and JavaScript bundled inside a small Java app. Maps are drawn with [D3](https://d3js.org) from data stored in the app.

| Folder | Contents |
| --- | --- |
| `app/src/main/assets/` | Screens, map shapes, countries, cities and collections |
| `app/src/main/java/` | Android side: saving, sharing, backup files and the back button |
| `tests/` | Automated tests |
| `play-store/` | Store listing, icon and screenshots |

To build it, install a test version or publish it, see [SETUP.md](SETUP.md). The release history is in [CHANGELOG.md](CHANGELOG.md).

## Data sources

- **Map shapes and cities:** [Natural Earth](https://www.naturalearthdata.com), public domain. Disputed areas follow your choice in Settings.
- **Countries:** [mledoze/countries](https://github.com/mledoze/countries), Open Database License.
- **Collections:** [Wikidata](https://www.wikidata.org), CC0. World Heritage sites match UNESCO's totals from July 2026. Pins for sites spread over several places are approximate.

Licence texts are in [LICENSES.txt](app/src/main/assets/LICENSES.txt).

This app is not connected with UNESCO.
