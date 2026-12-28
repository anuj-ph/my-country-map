# Upload your travels

Load countries, cities and places into the app from one JSON file.

## Upload

1. Save the `.json` file on your phone.
2. Open **Settings > Restore backup** and pick the file.
3. Check the totals, then tap **Replace**.

The file replaces everything in the app. To reverse it, tap **Go back to before the restore** in Settings.

## File format

```json
{
  "app": "country-map",
  "v": 6,
  "places": {
    "IN": { "s": "been", "y": [2023, 2025], "n": "Optional note" },
    "PH": { "s": "want", "y": [2026] }
  },
  "towns": [1159151563],
  "seen": ["u252", "u1133", "wcolosseum"],
  "wish": ["wgiza"],
  "log": { "u252": { "y": [2019] }, "u1133": { "y": [2018], "c": "SK" } },
  "goal": { "n": 50, "y": 2030, "c": "un" },
  "trips": [{ "id": "japan2023", "name": "Japan", "from": "2023-10-05", "to": "2023-10-18", "stops": [
    { "n": "Tokyo", "at": [139.69, 35.69], "c": "JP" },
    { "n": "Kyoto", "at": [135.77, 35.01], "c": "JP", "by": "train" }
  ] }]
}
```

- `app`, `v`, `places`: required
- `places`: two-letter country codes. `s` is `been` or `want`. `y` is a list of years.
- `towns`: city ids from `app/src/main/assets/data/cities.json`
- `seen`: places you have been to, `wish`: places you want to go. Ids are in `app/src/main/assets/data/places.json`
- `log`: years for a place, and `c`, the country you saw it in for sites in several countries
- `goal`: `c` is `un` or `all`
- `trips`: `at` is longitude, then latitude. `by` is `plane`, `train`, `car`, `bus`, `boat`, `bike` or `walk`. Leave `trips` out if you have none, but then the file removes trips already in the app
- `prefs` holds display settings. Leave it out and yours stay as they are

Ids from before 4.3 still work: a place inside a UNESCO site moves to that site, and other old places are kept in the file without being shown. Unknown ids are skipped, and the restore question says how many. Mark a city's country as `been` too, as the file doesn't do it for you.

## Making the file from photos and flights

- Use photo GPS to find the country, city and year.
- Drop photos at latitude 0, longitude 0. Their location is blank.
- Drop airport stops. Count a flight only if you stayed at least 24 hours.
- Add booked trips as `want`.

Don't commit your own travel file. It is personal data.
