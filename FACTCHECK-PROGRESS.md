# Fact check progress

Independent check of every fact the app shows, on branch `fact-check-2` (started 2 January 2027 from `audit-2-48`). Later runs: read this first, then do the shares not marked done.

## Shares

| Share | What | Done | Fixes |
|---|---|---|---|
| base | UNESCO list and GeoNames compared by script | yes | 3 criteria, 12 site positions, 56 city positions, 106 city names |
| ct1 to ct8 | Countries: facts, sights, animals, food, and more animals and dishes | yes | 82 fixes, 3,702 new animals and dishes, Nauru renamed Naoero |
| un1 to un4 | UNESCO shown names and summaries | yes | 274, nearly all summaries |
| rv1 to rv3 | Second read of the new animals and dishes: rv1 Asia and Oceania, rv2 Europe and the Americas, rv3 Africa | yes | 5 |
| ph1 to ph3 | Phrases | yes | 49, 40 of them Punjabi moved to the Pakistani script |
| ci1 to ci8 | Cities: known for, getting there, names | yes | 654 |

## Rules from Anuj (every run must follow these)

- No dots for tiny countries on the map or in shared pictures, for been, want to go or neither. An audit once took this for a bug and brought them back. Don't.
- The fix is pull request #179 (branch `no-dots`). Before new work, merge main into this branch, and `no-dots` too if #179 is still open.
- UNESCO sites and wonders are shown by their famous, well-known name (field 2 in `places.json`, e.g. "Taj Mahal", "Great Wall of China"), never by UNESCO's long official name, which can read oddly. The small line under the name (last field) was set to UNESCO's exact wording for 557 sites and put back the same day, because Anuj asked for that. Don't redo it unless he says so. Don't change a shown name unless it is wrong or misspelt; when you fix one, use the name most travellers know.
- The fact check itself (every share above) was finished on 2 January 2027 and merged into main in pull request #178 (version 2.55). Don't redo it. This branch was brought level with main after the merge: new work goes in a new pull request from it. Later runs: only the lists below, and whatever new work the run asks for.

## How the work is split

Countries: ct1 Middle East and Central Asia, ct2 South and East Asia, ct3 Oceania, Antarctica and the small Caribbean islands, ct4 Europe A to L, ct5 Europe M to Z, ct6 North and East Africa, ct7 West and Southern Africa, ct8 the Americas.
Places (`places.json`) in four equal parts, phrases (`phrases.txt`) in three equal parts, in file order.
Cities: ci1 United States, ci2 Canada, Mexico, Central America and the Caribbean, ci3 South America, ci4 Europe, ci5 Russia, the Middle East and Central Asia, ci6 East Asia, Oceania and Antarctica, ci7 South and South-East Asia, ci8 Africa.

## Decided by Anuj on 2 January 2027

- City names after official renaming stay as they now are: Manas, Konaev, Chhatrapati Sambhajinagar, Komani, Nxuba, Maletswai and Winnie Mandela. Gaya, Rajahmundry and Graaff-Reinet keep their famous names.
- Leave as they are, and don't ask again: tap water in the Gulf and elsewhere, no Kurdish phrases for Türkiye and Syria, and Colombo as Sri Lanka's only capital shown.

## For Anuj to decide

- "Banaue and Batad Rice Terraces": UNESCO lists Batad and Bangaan, not the terraces at Banaue town.
- Peć in Kosovo is written Pec, without its accent. Peja is the Albanian name.
- Port Burwell and Ennadai in Canada have no people now.

## How sure this is

The UNESCO list, city positions, calling codes, currencies, emergency numbers and plugs were compared with outside data. Most other fixes, and nearly all the new animals and dishes, rest on the checkers' own knowledge, with about 90 look-ups on doubtful or changing facts. Each new animal and dish was read by a second checker.

## Look at again

- Xiamen: the new Xiang'an airport opens on 21 January 2027 and replaces XMN at Gaoqi. Zhangzhou uses it too.
- Peru: 911 was being tested in 2026. Vietnam: 113 is becoming the single emergency number.
- No emergency number for Micronesia or Equatorial Guinea.
- Airports that may have lost or gained flights: Mobile BFM, Kenora, Ogden, Goma, Voronezh, Vlorë, Huaraz, Shimla.
