"""Team identity without logos: short code, flagcdn.com code for nations, and a badge colour.

Franchise teams get no flag; the app draws a colour monogram badge from code and colour.
"""

import hashlib

from app.models import Team

# name: (code, flagcdn code or None, colour)
_KNOWN: dict[str, tuple[str, str | None, str]] = {
    "India": ("IND", "in", "#1F6FEB"),
    "Australia": ("AUS", "au", "#F2B705"),
    "England": ("ENG", "gb-eng", "#1D3F8F"),
    "Pakistan": ("PAK", "pk", "#0B7A3E"),
    "South Africa": ("SA", "za", "#0E7A4F"),
    "New Zealand": ("NZ", "nz", "#3A3F47"),
    "Sri Lanka": ("SL", "lk", "#1B4F9C"),
    "Bangladesh": ("BAN", "bd", "#0A7D4F"),
    "West Indies": ("WI", None, "#7A1F3D"),
    "Afghanistan": ("AFG", "af", "#1E5AA8"),
    "Ireland": ("IRE", "ie", "#169B62"),
    "Scotland": ("SCO", "gb-sct", "#1F4FA0"),
    "Netherlands": ("NED", "nl", "#F36C21"),
    "Zimbabwe": ("ZIM", "zw", "#C8102E"),
    "Nepal": ("NEP", "np", "#C8102E"),
    "Oman": ("OMA", "om", "#C8102E"),
    "United Arab Emirates": ("UAE", "ae", "#00843D"),
    "United States of America": ("USA", "us", "#1F3A93"),
    "Namibia": ("NAM", "na", "#1F4FA0"),
    "Canada": ("CAN", "ca", "#D52B1E"),
    "Hong Kong": ("HK", "hk", "#DE2910"),
    "Papua New Guinea": ("PNG", "pg", "#B5121B"),
    "Kenya": ("KEN", "ke", "#006600"),
    "Uganda": ("UGA", "ug", "#D4A017"),
    "Japan": ("JPN", "jp", "#BC002D"),
    "Philippines": ("PHI", "ph", "#0038A8"),
    "Indonesia": ("INA", "id", "#CE1126"),
    "South Korea": ("KOR", "kr", "#003478"),
    "Germany": ("GER", "de", "#2B2B2B"),
    "Italy": ("ITA", "it", "#008C45"),
    "Jersey": ("JER", "je", "#C8102E"),
    "Guernsey": ("GUE", "gg", "#C8102E"),
    "Gibraltar": ("GIB", "gi", "#DA000C"),
    "Hungary": ("HUN", "hu", "#477050"),
    "Malaysia": ("MAS", "my", "#010066"),
    "Singapore": ("SIN", "sg", "#EF3340"),
    "Qatar": ("QAT", "qa", "#8A1538"),
    "Kuwait": ("KUW", "kw", "#007A3D"),
    "Bahrain": ("BHR", "bh", "#CE1126"),
    "Saudi Arabia": ("KSA", "sa", "#006C35"),
    "Thailand": ("THA", "th", "#2D2A4A"),
    "Bhutan": ("BHU", "bt", "#FF4E12"),
    "Maldives": ("MDV", "mv", "#007E3A"),
    "Cambodia": ("CAM", "kh", "#032EA1"),
    "Myanmar": ("MYA", "mm", "#34B233"),
    "China": ("CHN", "cn", "#DE2910"),
    "Denmark": ("DEN", "dk", "#C8102E"),
    "Austria": ("AUT", "at", "#ED2939"),
    "Spain": ("ESP", "es", "#AA151B"),
    "France": ("FRA", "fr", "#002395"),
    "Belgium": ("BEL", "be", "#2D2926"),
    "Romania": ("ROU", "ro", "#002B7F"),
    "Portugal": ("POR", "pt", "#006600"),
    "Nigeria": ("NGR", "ng", "#008751"),
    "Rwanda": ("RWA", "rw", "#00A1DE"),
    "Tanzania": ("TAN", "tz", "#1EB53A"),
    "Botswana": ("BOT", "bw", "#6DA9D2"),
    "Mexico": ("MEX", "mx", "#006847"),
    "Argentina": ("ARG", "ar", "#74ACDF"),
    "Brazil": ("BRA", "br", "#009C3B"),
    "Chennai Super Kings": ("CSK", None, "#F9CD05"),
    "Mumbai Indians": ("MI", None, "#004BA0"),
    "Royal Challengers Bangalore": ("RCB", None, "#C8102E"),
    "Royal Challengers Bengaluru": ("RCB", None, "#C8102E"),
    "Kolkata Knight Riders": ("KKR", None, "#3A225D"),
    "Delhi Capitals": ("DC", None, "#17449B"),
    "Delhi Daredevils": ("DD", None, "#17449B"),
    "Punjab Kings": ("PBKS", None, "#D71920"),
    "Kings XI Punjab": ("KXIP", None, "#D71920"),
    "Rajasthan Royals": ("RR", None, "#EA1A85"),
    "Sunrisers Hyderabad": ("SRH", None, "#F26522"),
    "Gujarat Titans": ("GT", None, "#1B2133"),
    "Lucknow Super Giants": ("LSG", None, "#0057E2"),
    "Deccan Chargers": ("DCH", None, "#2C3E73"),
    "Gujarat Lions": ("GL", None, "#E04F16"),
    "Rising Pune Supergiant": ("RPS", None, "#6A2C91"),
    "Rising Pune Supergiants": ("RPS", None, "#6A2C91"),
    "Pune Warriors": ("PWI", None, "#2F9BD6"),
    "Kochi Tuskers Kerala": ("KTK", None, "#E8731B"),
}

_FALLBACK_COLOURS = ("#2F80ED", "#9B51E0", "#EB5757", "#27AE60", "#F2994A", "#56CCF2", "#BB6BD9")


def _derived_code(name: str) -> str:
    words = [w for w in name.replace("-", " ").split() if w[0].isalpha()]
    if len(words) >= 2:
        return "".join(w[0] for w in words[:4]).upper()
    return name[:3].upper()


_BY_LOWER = {name.lower(): entry for name, entry in _KNOWN.items()}
# "Uganda Women", "Nepal A", "India U19": the nation's flag and colour, with the side kept in the name
_SIDE_SUFFIXES = (" women", " a", " u19", " under-19s", " under 19s", " emerging", " xi")


def _lookup(name: str) -> tuple[str, str | None, str] | None:
    key = " ".join(name.lower().split())
    if key in _BY_LOWER:
        return _BY_LOWER[key]
    for suffix in _SIDE_SUFFIXES:
        if key.endswith(suffix) and key.removesuffix(suffix) in _BY_LOWER:
            code, flag, colour = _BY_LOWER[key.removesuffix(suffix)]
            return (code + ("-W" if suffix == " women" else ""), flag, colour) if flag else None
    return None


def team_for(name: str) -> Team:
    known = _lookup(name)
    if known is not None:
        code, flag, colour = known
        return Team(code=code, name=name, flag=flag, color=colour)
    digest = int(hashlib.sha1(name.lower().encode()).hexdigest(), 16)
    return Team(
        code=_derived_code(name),
        name=name,
        flag=None,
        color=_FALLBACK_COLOURS[digest % len(_FALLBACK_COLOURS)],
    )
