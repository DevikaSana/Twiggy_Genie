"""Time-of-day and optional real weather suggestions (bonus feature)."""
from datetime import datetime, timedelta, timezone
from typing import Optional
import httpx
from app.core.config import settings
from app.services import catalog

IST = timezone(timedelta(hours=5, minutes=30))


def _meal_period(hour: int) -> dict:
    if 6 <= hour < 11:
        return {"period": "Breakfast", "query": "dosa", "max_eta": 35, "reason": "Morning breakfast pick"}
    if 11 <= hour < 16:
        return {"period": "Lunch", "query": "biryani", "max_eta": 40, "reason": "Midday lunch favourites"}
    if 16 <= hour < 19:
        return {"period": "Evening Snack", "query": "chaat", "max_eta": 30, "reason": "Quick evening bite"}
    if 19 <= hour < 23:
        return {"period": "Dinner", "query": "paneer", "max_eta": 45, "reason": "Evening dinner picks"}
    return {"period": "Late Night", "query": "", "max_eta": 40, "reason": "Open late-night kitchens"}


def _fetch_weather(lat: float, lng: float) -> Optional[dict]:
    if not settings.enable_bonus_weather:
        return None
    try:
        resp = httpx.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": round(lat, 3),
                "longitude": round(lng, 3),
                "current": "temperature_2m,precipitation,weather_code",
            },
            timeout=2.5,
        )
        if resp.status_code != 200:
            return None
        current = resp.json().get("current") or {}
        if "temperature_2m" not in current:
            return None
        return {
            "temperature_c": current.get("temperature_2m"),
            "precipitation_mm": current.get("precipitation", 0.0),
            "weather_code": current.get("weather_code"),
            "source": "open-meteo",
        }
    except Exception:
        return None


def get_suggestions(db, user: dict) -> dict:
    now_ist = datetime.now(IST)
    slot = _meal_period(now_ist.hour)
    weather = None
    try:
        lat, lng = catalog.location(db, user, None, None)
        weather = _fetch_weather(lat, lng)
    except Exception:
        weather = None

    query = slot["query"]
    min_spice: Optional[int] = None
    reason = slot["reason"]

    if weather:
        if (weather.get("precipitation_mm") or 0) > 0:
            min_spice = 3
            reason = f"Rainy ({weather['temperature_c']}°C) in {user['city']} — warm, spicy picks"
        elif (weather.get("temperature_c") or 25) >= 32:
            query = ""
            reason = f"Warm ({weather['temperature_c']}°C) in {user['city']} — lighter, quick picks"
        elif (weather.get("temperature_c") or 25) <= 18:
            min_spice = 3
            reason = f"Cool ({weather['temperature_c']}°C) in {user['city']} — comforting spicy picks"

    results = catalog.search_restaurants(
        db, user, query=query, min_spice=min_spice, max_eta=slot["max_eta"], limit=4
    )
    if not results:
        results = catalog.search_restaurants(db, user, query="", limit=4)

    return {
        "city": user["city"],
        "local_time_ist": now_ist.strftime("%Y-%m-%d %H:%M IST"),
        "meal_period": slot["period"],
        "weather_available": weather is not None,
        "weather": weather,
        "weather_note": (
            None
            if weather
            else "Live weather service unavailable; suggestions are based on local IST time only."
        ),
        "reason": reason,
        "suggestions": results,
    }
