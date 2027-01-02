# Fact check progress

Independent check of every fact the app shows, on branch `fact-check-2` (started 2 January 2027 from `audit-2-48`). Later runs: read this first, then do the shares not marked done.

## Shares

| Share | What | Done | Fixes |
|---|---|---|---|
| base | UNESCO list and GeoNames compared by script | yes | 557 official names, 3 criteria, 12 site positions, 56 city positions, 106 city names |
| ct1 to ct8 | Countries: facts, sights, animals, food, and more animals and dishes | yes | 82 fixes, 3,702 new animals and dishes, Nauru renamed Naoero |
| un1 to un4 | UNESCO shown names and summaries | yes | 274, nearly all summaries |
| rv1 to rv3 | Second read of the new animals and dishes: rv1 Asia and Oceania, rv2 Europe and the Americas, rv3 Africa | no | |
| ph1 to ph3 | Phrases | no | |
| ci1 to ci8 | Cities: known for, getting there, names | no | |

## Rules from Anuj (every run must follow these)

- UNESCO sites and wonders are shown by their famous, well-known name (field 2 in `places.json`, e.g. "Taj Mahal", "Great Wall of China"), never by UNESCO's long official name, which can read oddly. The official name belongs only in the last field. Don't change a shown name unless it is wrong or misspelt; when you fix one, use the name most travellers know.
- The first run ran out of usage on 2 January at 3pm Manila time. Its table above may be out of date: check the branch's commits before redoing a share.

## How the work is split

Countries: ct1 Middle East and Central Asia, ct2 South and East Asia, ct3 Oceania, Antarctica and the small Caribbean islands, ct4 Europe A to L, ct5 Europe M to Z, ct6 North and East Africa, ct7 West and Southern Africa, ct8 the Americas.
Places (`places.json`) in four equal parts, phrases (`phrases.txt`) in three equal parts, in file order.
Cities: ci1 United States, ci2 Canada, Mexico, Central America and the Caribbean, ci3 South America, ci4 Europe, ci5 Russia, the Middle East and Central Asia, ci6 East Asia, Oceania and Antarctica, ci7 South and South-East Asia, ci8 Africa.

## For Anuj to decide
