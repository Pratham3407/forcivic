# Canonical 13 categories matching /shared/constants.js
# Do not redefine or diverge from the shared taxonomy.

TAXONOMY = [
    {
        "id": "roads_infra",
        "name": "Roads & Infrastructure",
        "keywords": ["pothole", "road", "footpath", "asphalt", "crater", "tarmac", "pavement", "sidewalk", "street"],
    },
    {
        "id": "sanitation_waste",
        "name": "Sanitation & Waste",
        "keywords": ["garbage", "trash", "waste", "dump", "bin", "litter", "rubbish", "refuse", "debris"],
    },
    {
        "id": "water_supply",
        "name": "Water Supply",
        "keywords": ["water", "pipe", "leak", "contamination", "pipeline", "tap", "drinking water", "burst pipe"],
    },
    {
        "id": "drainage_sewage",
        "name": "Drainage & Sewage",
        "keywords": ["drain", "sewage", "sewer", "waterlogging", "gutter", "clogged drain", "overflow"],
    },
    {
        "id": "electricity_lights",
        "name": "Electricity & Streetlights",
        "keywords": ["streetlight", "wire", "cable", "electricity", "transformer", "pole", "blackout", "sparking"],
    },
    {
        "id": "safety_hazards",
        "name": "Public Safety Hazards",
        "keywords": ["manhole", "open manhole", "fallen tree", "collapse", "hazard", "danger", "structural damage"],
    },
    {
        "id": "traffic_parking",
        "name": "Traffic & Parking",
        "keywords": ["traffic", "signal", "traffic light", "parking", "signboard", "congestion", "intersection"],
    },
    {
        "id": "public_health",
        "name": "Public Health & Pests",
        "keywords": ["mosquito", "stagnant water", "stray", "carcass", "dead animal", "pest", "dog menace", "flies"],
    },
    {
        "id": "parks_green",
        "name": "Parks & Green Cover",
        "keywords": ["park", "tree", "garden", "bench", "felling", "lawn", "playground equipment", "plants"],
    },
    {
        "id": "pollution",
        "name": "Pollution",
        "keywords": ["smoke", "air pollution", "burning", "noise", "chemical", "dust", "effluent", "smog"],
    },
    {
        "id": "encroachment",
        "name": "Encroachment / Illegal Construction",
        "keywords": ["encroachment", "illegal construction", "hawker", "blocked footpath", "squatting", "unauthorized"],
    },
    {
        "id": "public_amenities",
        "name": "Public Amenities",
        "keywords": ["toilet", "public toilet", "handpump", "urinal", "public bench", "restroom", "community hall"],
    },
    {
        "id": "vandalism",
        "name": "Vandalism",
        "keywords": ["graffiti", "vandalism", "defacement", "broken monument", "damaged statue", "destroyed sign"],
    },
]

VALID_CATEGORY_IDS = [cat["id"] for cat in TAXONOMY]
CONFIDENCE_THRESHOLD = 0.60
