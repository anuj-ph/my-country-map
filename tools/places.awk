# Cuts OSMNames' planet file down to named places, for places.py
BEGIN { FS = OFS = "\t" }
NR > 1 && ($5 == "place" || $5 == "natural" || $5 == "boundary" || ($5 == "multiple" && $6 ~ /^(region|locality|islet)/ && ($16 != "" || $22 != ""))) { print $1, $2, $5 "=" $6, $7, $8, $10, $14, $16, $23, $22, $18, $19, $20, $21 }
