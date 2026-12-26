import json
import sys
from pathlib import Path

from pymongo import ReplaceOne
from pymongo.errors import PyMongoError

# Allow `python backend/app/db/seed.py` when launched from the project root.
BACKEND_ROOT = Path(__file__).resolve().parents[2]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import ROOT
from app.db.mongodb import ensure_indexes, get_db
from app.schemas.api import Dish, Restaurant


def load(name, model):
    rows = json.loads((ROOT / "data" / f"{name}.json").read_text(encoding="utf-8"))
    for row in rows:
        model.model_validate(row)  # validate only; stored data stays unchanged
    return rows


def main():
    db = get_db()
    restaurants, dishes = load("restaurants", Restaurant), load("dishes", Dish)
    ids = {r["id"] for r in restaurants}
    orphans = [d["id"] for d in dishes if d["restaurant_id"] not in ids]
    if orphans:
        raise SystemExit(f"Dishes with unknown restaurant: {orphans[:5]}")
    for name, rows in (("restaurants", restaurants), ("dishes", dishes)):
        db[name].bulk_write([ReplaceOne({"_id": r["id"]}, {**r, "_id": r["id"]}, upsert=True) for r in rows])
        count = db[name].count_documents({})
        print(f"{name}: {count} in database, {len(rows)} in file, match={count == len(rows)}")
    ensure_indexes(db)


if __name__ == "__main__":
    try:
        main()
    except PyMongoError as exc:
        raise SystemExit(
            "MongoDB is unavailable. Start MongoDB at MONGODB_URI "
            f"(currently configured URI cannot be reached: {exc})"
        ) from exc
