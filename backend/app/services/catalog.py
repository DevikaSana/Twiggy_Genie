import math
import re
from typing import Optional
from app.services.hinglish import extract_hinglish_hints


class CommerceError(Exception):
    pass


ALLERGEN_ALIASES = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "moongfali": "peanut",
    "mungfali": "peanut",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "butter": "dairy",
    "ghee": "dairy",
    "cream": "dairy",
    "paneer": "dairy",
    "egg": "egg",
    "eggs": "egg",
    "anda": "egg",
    "gluten": "gluten",
    "wheat": "gluten",
    "maida": "gluten",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
    "jhinga": "shellfish",
    "soy": "soy",
    "soya": "soy",
    "soybean": "soy",
    "soybeans": "soy",
    "tofu": "soy",
    "tree_nut": "tree_nut",
    "tree_nuts": "tree_nut",
    "treenut": "tree_nut",
    "treenuts": "tree_nut",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "almond": "tree_nut",
    "almonds": "tree_nut",
    "cashew": "tree_nut",
    "cashews": "tree_nut",
    "walnut": "tree_nut",
    "walnuts": "tree_nut",
    "pistachio": "tree_nut",
    "nuts": "tree_nut",
    "nut": "tree_nut",
}


def normalize_allergen(name: str) -> str:
    cleaned = re.sub(r"\s+", " ", (name or "").strip().lower())
    return ALLERGEN_ALIASES.get(cleaned, cleaned.replace(" ", "_"))


def normalized_user_allergens(user: dict) -> set[str]:
    return {
        normalize_allergen(a)
        for a in (user.get("allergens") or [])
        if str(a).strip()
    }


def violations(
    user: dict,
    dish: dict,
    banned: Optional[set[str]] = None,
) -> list[str]:
    """Deterministic safety check. Missing allergen data is treated as unsafe."""
    out: list[str] = []
    diet = (user.get("diet") or "veg").lower()
    veg = (dish.get("veg_type") or "").lower()

    if diet in ("veg", "jain") and veg != "veg":
        out.append("not vegetarian")
    if diet == "jain" and dish.get("jain_friendly") is not True:
        out.append("not Jain friendly")
    if diet == "eggetarian" and veg not in ("veg", "egg"):
        out.append("contains meat")

    if dish.get("is_available") is False:
        out.append("dish is currently unavailable")

    banned_set = banned if banned is not None else normalized_user_allergens(user)
    raw_allergens = dish.get("allergens")
    if banned_set:
        if raw_allergens is None or not isinstance(raw_allergens, list):
            out.append("allergen data missing (treated as unsafe)")
        else:
            dish_allergens = {normalize_allergen(a) for a in raw_allergens if str(a).strip()}
            hit = banned_set & dish_allergens
            if hit:
                out.append("contains " + ", ".join(sorted(hit)))
    return out


def format_dish(dish: dict, eta_minutes: Optional[int] = None) -> dict:
    raw_allergens = dish.get("allergens")
    allergen_known = isinstance(raw_allergens, list)
    out = {
        "dish_id": dish["id"],
        "id": dish["id"],
        "name": dish["name"],
        "price": dish["price"],
        "veg_type": dish.get("veg_type"),
        "jain_friendly": bool(dish.get("jain_friendly", False)),
        "spice_level": dish.get("spice_level", 0),
        "allergens": raw_allergens if allergen_known else None,
        "allergen_data_known": allergen_known,
        "prep_minutes": dish.get("prep_minutes"),
        "rating": dish.get("rating"),
        "is_available": dish.get("is_available", True) is not False,
    }
    if not allergen_known:
        out["allergen_warning"] = (
            "Allergen information is missing for this dish; do not assume it is allergen-free."
        )
    if eta_minutes is not None:
        out["eta_minutes"] = eta_minutes
    return out


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = (
        math.sin((la2 - la1) / 2) ** 2
        + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    )
    return 12742 * math.asin(math.sqrt(min(1.0, h)))


_CITY_CENTROID_CACHE: dict[tuple[int, str], tuple[float, float]] = {}


def location(db, user: dict, lat: Optional[float] = None, lng: Optional[float] = None) -> tuple[float, float]:
    if lat is not None and lng is not None:
        return lat, lng
    city = user["city"]
    cache_key = (id(db), city)
    cached = _CITY_CENTROID_CACHE.get(cache_key)
    if cached is not None:
        return cached
    rows = list(db.restaurants.find({"city": city}, {"lat": 1, "lng": 1}))
    if not rows:
        raise CommerceError(f"No restaurants available in {city}")
    centroid = (
        sum(r["lat"] for r in rows) / len(rows),
        sum(r["lng"] for r in rows) / len(rows),
    )
    if len(_CITY_CENTROID_CACHE) > 256:
        _CITY_CENTROID_CACHE.clear()
    _CITY_CENTROID_CACHE[cache_key] = centroid
    return centroid


def eta(restaurant: dict, dish: dict, here: tuple[float, float]) -> int:
    # Real distance-based estimate: prep time + travel time at 25 km/h average city speed
    distance_km = km((restaurant["lat"], restaurant["lng"]), here)
    travel_minutes = (distance_km / 25.0) * 60.0
    return math.ceil(dish["prep_minutes"] + travel_minutes)


def _prepare_query(query: str) -> tuple[list[str], list[str]]:
    raw_words = re.findall(r"[a-z0-9]+", (query or "").lower())
    if not raw_words:
        return [], []
    hints = extract_hinglish_hints(query)
    return raw_words, hints["normalized_terms"]


def _match_prepared(raw_words: list[str], norm_terms: list[str], text: str) -> bool:
    if not raw_words:
        return True
    if all(w in text for w in raw_words):
        return True
    if not norm_terms:
        return True
    return all(t in text for t in norm_terms)


def _match_words(query: str, text: str) -> tuple[bool, int]:
    """Match query words against dish/restaurant/cuisine text."""
    raw_words, norm_terms = _prepare_query(query)
    if not raw_words:
        return True, 0
    if all(w in text for w in raw_words):
        return True, len(raw_words)
    if not norm_terms:
        return True, 0
    if all(t in text for t in norm_terms):
        return True, len(norm_terms)
    return False, 0


def _validate_filter_bounds(
    max_price: Optional[float] = None,
    min_spice: Optional[int] = None,
    max_eta: Optional[int] = None,
    min_rating: Optional[float] = None,
    max_prep_minutes: Optional[int] = None,
) -> None:
    if max_price is not None and max_price <= 0:
        raise CommerceError("max_price must be greater than 0")
    if min_spice is not None and not (0 <= int(min_spice) <= 5):
        raise CommerceError("min_spice must be between 0 and 5")
    if max_eta is not None and int(max_eta) < 1:
        raise CommerceError("max_eta must be at least 1 minute")
    if min_rating is not None and not (0.0 <= float(min_rating) <= 5.0):
        raise CommerceError("min_rating must be between 0 and 5")
    if max_prep_minutes is not None and int(max_prep_minutes) < 1:
        raise CommerceError("max_prep_minutes must be at least 1 minute")


def search_restaurants(
    db,
    user: dict,
    query: str = "",
    max_price: Optional[float] = None,
    min_spice: Optional[int] = None,
    max_eta: Optional[int] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    limit: int = 8,
    cuisine: Optional[str] = None,
    min_rating: Optional[float] = None,
    max_prep_minutes: Optional[int] = None,
    include_closed: bool = False,
    veg_only: Optional[bool] = None,
    jain_only: Optional[bool] = None,
    sort_by: Optional[str] = None,
) -> list[dict]:
    _validate_filter_bounds(
        max_price=max_price,
        min_spice=min_spice,
        max_eta=max_eta,
        min_rating=min_rating,
        max_prep_minutes=max_prep_minutes,
    )
    here = location(db, user, lat, lng)
    user_budget = float(user.get("budget", 1000))
    cap = min(float(max_price), user_budget) if max_price is not None else user_budget

    rest_filter: dict = {"city": user["city"]}
    if not include_closed:
        rest_filter["is_open"] = True
    if cuisine and cuisine.strip():
        rest_filter["cuisine"] = re.compile(f"^{re.escape(cuisine.strip())}$", re.IGNORECASE)
    if min_rating is not None:
        rest_filter["rating"] = {"$gte": float(min_rating)}

    restaurants = {r["id"]: r for r in db.restaurants.find(rest_filter)}
    if not restaurants:
        return []

    dish_filter: dict = {
        "restaurant_id": {"$in": list(restaurants)},
        "price": {"$lte": cap},
    }
    if min_spice is not None and min_spice > 0:
        dish_filter["spice_level"] = {"$gte": int(min_spice)}
    if max_prep_minutes is not None:
        dish_filter["prep_minutes"] = {"$lte": int(max_prep_minutes)}
    # Narrowing-only dietary filters (never relax user's profile diet)
    if veg_only:
        dish_filter["veg_type"] = "veg"
    if jain_only:
        dish_filter["veg_type"] = "veg"
        dish_filter["jain_friendly"] = True

    hints = extract_hinglish_hints(query)
    raw_words, norm_terms = _prepare_query(query)
    banned = normalized_user_allergens(user)
    normalized_sort = (sort_by or "").strip().lower()
    if normalized_sort in ("price", "budget", "cheapest") or (not normalized_sort and hints.get("sort_by_price")):
        sort_field, sort_dir = "price", 1
    elif normalized_sort in ("eta", "prep", "prep_time", "fastest"):
        sort_field, sort_dir = "prep_minutes", 1
    else:
        sort_field, sort_dir = "rating", -1

    found: dict[str, dict] = {}
    for d in db.dishes.find(dish_filter).sort(sort_field, sort_dir):
        r = restaurants[d["restaurant_id"]]
        haystack = f'{d["name"]} {r["name"]} {r["cuisine"]}'.lower()
        if not _match_prepared(raw_words, norm_terms, haystack):
            continue
        if violations(user, d, banned=banned):
            continue
        minutes = eta(r, d, here)
        if max_eta is not None and minutes > max_eta:
            continue

        # Untrusted restaurant descriptions are intentionally NEVER returned.
        entry = found.setdefault(
            r["id"],
            {
                "id": r["id"],
                "name": r["name"],
                "city": r["city"],
                "cuisine": r["cuisine"],
                "rating": r["rating"],
                "is_open": bool(r.get("is_open", False)),
                "open_hours": r.get("open_hours"),
                "price_band": r.get("price_band"),
                "orderable": bool(r.get("is_open", False)),
                "safe_dish_count": 0,
                "min_dish_price": d["price"],
                "min_eta_minutes": minutes,
                "dishes": [],
            },
        )
        entry["safe_dish_count"] += 1
        if d["price"] < entry["min_dish_price"]:
            entry["min_dish_price"] = d["price"]
        if minutes < entry["min_eta_minutes"]:
            entry["min_eta_minutes"] = minutes
        if len(entry["dishes"]) < 3:
            entry["dishes"].append(format_dish(d, eta_minutes=minutes))

    if normalized_sort in ("price", "budget", "cheapest"):
        results = sorted(found.values(), key=lambda r: (r["min_dish_price"], -r["rating"], r["name"]))
    elif normalized_sort in ("eta", "prep", "prep_time", "fastest"):
        results = sorted(found.values(), key=lambda r: (r["min_eta_minutes"], -r["rating"], r["name"]))
    else:
        results = sorted(found.values(), key=lambda r: (-r["rating"], r["min_eta_minutes"], r["name"]))
    return results[: max(1, min(int(limit), 50))]


def explain_no_results(db, user: dict, query: str) -> dict:
    """When search returns nothing, safely summarize why without recommending unsafe dishes."""
    reasons: dict[str, int] = {}
    rest_map = {r["id"]: r for r in db.restaurants.find({"city": user["city"]})}
    raw_words, norm_terms = _prepare_query(query)
    banned = normalized_user_allergens(user)
    closed_hits = 0
    matched_total = 0
    for d in db.dishes.find({"restaurant_id": {"$in": list(rest_map)}}):
        r = rest_map[d["restaurant_id"]]
        haystack = f'{d["name"]} {r["name"]} {r["cuisine"]}'.lower()
        if not _match_prepared(raw_words, norm_terms, haystack):
            continue
        matched_total += 1
        if not r.get("is_open"):
            closed_hits += 1
        for reason in violations(user, d, banned=banned):
            reasons[reason] = reasons.get(reason, 0) + 1
    return {
        "matched_dishes_total": matched_total,
        "closed_restaurant_matches": closed_hits,
        "exclusion_reasons": reasons,
    }


def get_menu(
    db,
    user: dict,
    restaurant_id: str,
    query: Optional[str] = None,
    veg_only: Optional[bool] = None,
    jain_only: Optional[bool] = None,
    min_spice: Optional[int] = None,
    max_price: Optional[float] = None,
    max_prep_minutes: Optional[int] = None,
) -> dict:
    rid = (restaurant_id or "").strip()
    if not rid:
        raise CommerceError("restaurant_id is required")
    _validate_filter_bounds(
        max_price=max_price,
        min_spice=min_spice,
        max_prep_minutes=max_prep_minutes,
    )
    r = db.restaurants.find_one({"_id": rid})
    if not r:
        raise CommerceError(f"Restaurant '{rid}' not found")
    here = location(db, user) if r["city"] == user["city"] else None
    safe_dishes = []
    matching_dishes = []
    excluded_count = 0
    filtered_out_count = 0
    exclusion_reasons: dict[str, int] = {}
    banned = normalized_user_allergens(user)
    raw_words, norm_terms = _prepare_query(query) if query and query.strip() else ([], [])
    for d in db.dishes.find({"restaurant_id": rid}).sort("price", 1):
        bad = violations(user, d, banned=banned)
        if bad:
            excluded_count += 1
            for reason in bad:
                exclusion_reasons[reason] = exclusion_reasons.get(reason, 0) + 1
            continue
        minutes = eta(r, d, here) if here else None
        formatted = format_dish(d, eta_minutes=minutes)
        safe_dishes.append(formatted)

        # Narrowing-only menu filters
        if veg_only and (d.get("veg_type") or "").lower() != "veg":
            filtered_out_count += 1
            continue
        if jain_only and not (
            (d.get("veg_type") or "").lower() == "veg" and d.get("jain_friendly") is True
        ):
            filtered_out_count += 1
            continue
        if min_spice is not None and (d.get("spice_level") or 0) < int(min_spice):
            filtered_out_count += 1
            continue
        if max_price is not None and d["price"] > float(max_price):
            filtered_out_count += 1
            continue
        if max_prep_minutes is not None and (d.get("prep_minutes") or 0) > int(max_prep_minutes):
            filtered_out_count += 1
            continue
        if query and query.strip():
            if not _match_prepared(raw_words, norm_terms, d["name"].lower()):
                filtered_out_count += 1
                continue
        matching_dishes.append(formatted)

    filters_applied = {
        k: v
        for k, v in {
            "query": query.strip() if query and query.strip() else None,
            "veg_only": True if veg_only else None,
            "jain_only": True if jain_only else None,
            "min_spice": int(min_spice) if min_spice is not None else None,
            "max_price": float(max_price) if max_price is not None else None,
            "max_prep_minutes": int(max_prep_minutes) if max_prep_minutes is not None else None,
        }.items()
        if v is not None
    }
    prices = [d["price"] for d in safe_dishes]
    # Untrusted description is intentionally omitted.
    return {
        "restaurant_id": r["id"],
        "name": r["name"],
        "city": r["city"],
        "cuisine": r["cuisine"],
        "rating": r["rating"],
        "is_open": bool(r.get("is_open", False)),
        "open_hours": r.get("open_hours"),
        "orderable": bool(r.get("is_open", False)) and r["city"] == user["city"],
        "dishes": matching_dishes,
        "safe_dish_count": len(safe_dishes),
        "matching_dish_count": len(matching_dishes),
        "filtered_out_count": filtered_out_count,
        "filters_applied": filters_applied,
        "price_range": {"min": min(prices), "max": max(prices)} if prices else None,
        "excluded_for_safety_count": excluded_count,
        "exclusion_summary": exclusion_reasons,
        "allergen_disclaimer": (
            "Listed allergen data cannot rule out kitchen cross-contact."
        ),
    }
