"""Lightweight Hinglish intent hints for Indian food ordering queries."""
import re

_HINGLISH_STOPWORDS = {
    "mujhe", "mujhko", "chahiye", "chaahiye", "khana", "khaana", "khilao",
    "dikhao", "batao", "karo", "kardo", "kar", "do", "de", "dena", "bhai",
    "yaar", "please", "plz", "kuch", "koi", "ek", "aur", "bhi", "se", "ka",
    "ki", "ke", "mein", "me", "par", "pe", "ke", "liye", "wala", "wali",
    "wale", "bina", "nahi", "mat", "ho", "hai", "hona", "under", "below",
    "within", "less", "than", "without", "with", "for", "two", "one",
    "something", "want", "order", "get", "find", "show", "give", "food",
    "dish", "meal", "lunch", "dinner", "breakfast", "snack", "light",
    "nice", "good", "best", "tasty", "spicy", "hot", "veg", "vegetarian",
    "nonveg", "jain", "minutes", "minute", "mins", "min", "rs", "inr",
    "rupees", "rupee", "am", "is", "are", "the", "a", "an", "my", "to",
    "in", "of", "from", "at", "that", "arrives", "arriving", "fast",
    "quick", "cheap", "budget", "affordable", "free", "allergic",
    "make", "it", "this", "these", "those", "some", "more", "again",
}

_SPICE_WORDS = {"teekha", "tikha", "mirchi", "masaledar", "chatpata", "spicy", "hot", "jhakkas", "teekhi"}
_SWEET_WORDS = {"meetha", "mitha", "mithai", "sweet", "dessert", "desserts"}
_QUICK_WORDS = {"jaldi", "fatafat", "turant", "quick", "fast"}
_BUDGET_WORDS = {"sasta", "sasti", "kam", "cheap", "affordable", "budget"}

_DISH_SYNONYMS = {
    "murgh": "chicken",
    "gobi": "gobhi",
    "bhaji": "pav bhaji",
    "dudh": "milk",
    "dahi": "curd",
    "anda": "egg",
    "ande": "egg",
    "jhinga": "prawn",
    "moongfali": "peanut",
    "mungfali": "peanut",
}


def extract_hinglish_hints(text: str) -> dict:
    """Extract deterministic filter hints from English or Hinglish text."""
    lower = (text or "").lower()
    tokens = re.findall(r"[a-z0-9_]+", lower)
    token_set = set(tokens)
    hints: dict = {"normalized_terms": [], "detected_hinglish": False}

    hinglish_markers = {
        "mujhe", "chahiye", "khana", "dikhao", "batao", "teekha", "tikha",
        "meetha", "mitha", "jaldi", "fatafat", "sasta", "bina", "nahi",
        "kardo", "bhi", "kuch", "anda", "ande", "jhinga", "moongfali",
        "mungfali", "murgh", "dudh", "dahi",
    }
    if token_set & hinglish_markers:
        hints["detected_hinglish"] = True

    if token_set & _SPICE_WORDS:
        hints["min_spice"] = 3
    if token_set & _SWEET_WORDS:
        hints["cuisine"] = "Desserts"
    if token_set & _QUICK_WORDS:
        hints["max_eta_hint"] = 30
    if token_set & _BUDGET_WORDS:
        hints["sort_by_price"] = True

    # Extract explicit price ceiling like "under 300", "300 ke andar", "₹300"
    m_price = re.search(r"(?:under|below|max|upto|up to|₹|rs\.?)\s*(\d{2,5})", lower)
    if not m_price:
        m_price = re.search(r"(\d{2,5})\s*(?:ke andar|tak|mein|under|rs|rupees)", lower)
    if m_price:
        hints["max_price"] = float(m_price.group(1))

    # Extract explicit ETA ceiling like "in 30 minutes", "30 min mein"
    m_eta = re.search(r"(?:in|within|under)\s*(\d{1,3})\s*(?:min|mins|minutes)", lower)
    if not m_eta:
        m_eta = re.search(r"(\d{1,3})\s*(?:min|mins|minutes)\s*(?:mein|tak|me)", lower)
    if m_eta:
        hints["max_eta"] = int(m_eta.group(1))

    for t in tokens:
        if t in _HINGLISH_STOPWORDS or t.isdigit():
            continue
        hints["normalized_terms"].append(_DISH_SYNONYMS.get(t, t))

    return hints
