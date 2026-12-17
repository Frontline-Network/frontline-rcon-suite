"""Outer Warfare objectives and nearest original HQ slot per defending team.

Derived from capture-points.mjs and hqSlots (HLL 27246443, HLLV 27332835).
A moved protection box retains its original slot. Khe Sanh has one unique
objective per end, shared by both lanes.
"""

OUTER_OBJECTIVES = {
    "carentan": {
        "allies": {"Blactot": 1, "502nd Start": 2, "Farm Ruins": 3},
        "axis": {"Canal Locks": 1, "Rail Causeway": 2, "La Maison Des Ormes": 3},
    },
    "driel": {
        "allies": {"Orchards": 1, "Schaduwwolken Farm": 2, "Fields": 3},
        "axis": {"Oosterbeek Approach": 1, "Rosander Polder": 2, "Kasteel Rosande": 3},
    },
    "elalamein": {
        "allies": {"Cliffside Village": 1, "Ambushed Convoy": 2, "Quarry": 3},
        "axis": {"Vehicle Depot": 1, "Artillery Guns": 2, "Miteiriya Ridge": 3},
    },
    "elsenbornridge": {
        "allies": {"99th Command Centre": 1, "Gun Battery": 2, "U.S. Camp": 3},
        "axis": {"Supply Cache": 1, "Foxholes": 2, "Fuel Depot": 3},
    },
    "foy": {
        "allies": {"Road To Bastogne": 3, "Bois Jacques": 2, "Forest Outskirts": 1},
        "axis": {"Road To Recogne": 1, "Cobru Approach": 2, "Road To Noville": 3},
    },
    "hill400": {
        "allies": {"Convoy Ambush": 3, "Federchecke Junction": 2, "Stuckchen Farm": 1},
        "axis": {"Roer River Crossing": 1, "Zerkall": 2, "Paper Mill": 3},
    },
    "hurtgenforest": {
        "allies": {"The Masbauch Approach": 3, "Reserve Station": 2, "Lumber Yard": 1},
        "axis": {"Grosshau Approach": 1, "Hürtgen Approach": 2, "Logging Camp": 3},
    },
    "junobeach": {
        "allies": {"Regina Landing": 1, "Bunker R612": 2, "WN29": 3},
        "axis": {
            "Graye-sur-Mer Outskirts": 1,
            "Radar Station": 2,
            "Chem de la Lampe": 3,
        },
    },
    "kharkov": {
        "allies": {"Marsh Town": 1, "Soviet Vantage Point": 2, "German Fuel Dump": 3},
        "axis": {"Wehrmacht Overlook": 3, "Hay Storage": 2, "Overpass": 1},
    },
    "kursk": {
        "allies": {"Artillery Position": 1, "Grushki": 2, "Grushki Flank": 3},
        "axis": {"Road To Kursk": 3, "Ammo Dump": 2, "Eastern Position": 1},
    },
    "lakebalaton": {
        "allies": {
            "Balaton Docks": 1,
            "Balatonaliga": 2,
            "3rd Ukrainian Front Headquarters": 3,
        },
        "axis": {"Command Post": 3, "Balatonakarattya": 2, "Staging Ground": 1},
    },
    "mortain": {
        "allies": {
            "Hotel De La Poste": 1,
            "Forward Battery": 2,
            "Southern Approach": 3,
        },
        "axis": {
            "Abandoned German Checkpoint": 1,
            "German Defensive Camp": 2,
            "Le Ferme Du Deschamps": 3,
        },
    },
    "omahabeach": {
        "allies": {"Dog Green": 1, "The Draw": 2, "Dog White": 3},
        "axis": {"Beaumont Road": 1, "Crossroads": 2, "Les Isles": 3},
    },
    "purpleheartlane": {
        "allies": {"Bloody Bend": 3, "Dead Man's Corner": 2, "Forward Battery": 1},
        "axis": {"Ingouf Crossroads": 3, "Road To Carentan": 2, "Cabbage Patch": 1},
    },
    "remagen": {
        "allies": {"Waldburg": 1, "Mühlenweg": 2, "Hagelkreuz": 3},
        "axis": {"Alte Liebe Barsch": 1, "Bewaldet Kreuzung": 2, "Dan Radart 512": 3},
    },
    "smolensk": {
        "allies": {
            "Railyard Storage": 1,
            "Apartment Block": 2,
            "Bombarded Riverfront": 3,
        },
        "axis": {"Panzer Loading Station": 1, "Tram Depot": 2, "Smolensk Outskirts": 3},
    },
    "stmariedumont": {
        "allies": {"Winters Landing": 1, "Le Grand Chemin": 2, "The Barn": 3},
        "axis": {"The Corner": 1, "Hill 6": 2, "The Fields": 3},
    },
    "stmereeglise": {
        "allies": {"Les Vieux Vergers": 1, "Cross Roads": 2, "Russeau De Ferme": 3},
        "axis": {"Flak Position": 1, "Vaulaville": 2, "La Prairie": 3},
    },
    "stalingrad": {
        "allies": {"L-Shaped House": 1, "Grudinin's Mill": 2, "Volga Banks": 3},
        "axis": {"Mamayev Approach": 1, "Nail Factory": 2, "City Overlook": 3},
    },
    "tobruk": {
        "allies": {
            "Road To Senussi Mine": 1,
            "Makeshift Aid Station": 2,
            "Cargo Warehouses": 3,
        },
        "axis": {"Guard Room": 1, "Tank Graveyard": 2, "Division Headquarters": 3},
    },
    "utahbeach": {
        "allies": {"Tare Green": 1, "Red Roof House": 2, "Uncle Red": 3},
        "axis": {"Mammut Radar": 1, "Flooded House": 2, "Sainte Marie Approach": 3},
    },
    "wdev_g": {"allies": {"Drop Zone": 2}, "axis": {"NVA Mortar Line": 1}},
    "wdev_e": {
        "allies": {"Pol Storage": 1, "Signal Site": 2, "Pol Jetty": 3},
        "axis": {"Jungle Hill": 1, "Maintenance Market": 2, "Communications Centre": 3},
    },
    "wdev_c": {
        "allies": {"Southern Hamlet": 1, "Ransacked Farm": 2, "US FOB": 3},
        "axis": {"Market Town": 1, "Riverside Plantation": 2, "Hidden Encampment": 3},
    },
    "wdev_b": {
        "allies": {"LZ Oak": 1, "U.S Recon Camp": 2, "Riverside Farm": 3},
        "axis": {"NVA Supply Cache": 1, "Eastern Bank": 2, "Twin Islands": 3},
    },
    "wdev_f": {
        "allies": {"US Encampment": 1, "US PBR Camp": 2, "Hoàng Long LZ": 3},
        "axis": {"Boatyard": 1, "Railway Checkpoint": 2, "An Chương Farm": 3},
    },
    "wdev_a": {
        "allies": {"Phase Line Apple": 1, "An Cường (1)": 2, "River's End": 3},
        "axis": {"An Cuờng (2)": 1, "LZ Blue Perimeter": 2, "Route To Nam Yên": 3},
    },
    "wdev_d": {
        "allies": {"Route To ARVN Base": 1, "US Radio Relay": 2, "Fortified Bridge": 3},
        "axis": {"Terminal": 1, "Abandoned Dwelling": 2, "NVA Boat Landing": 3},
    },
}
