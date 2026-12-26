import mongomock

from app.core.security import authenticate, create_user
from app.schemas.api import Profile
from app.services import catalog, ordering


def test_profile_allergen_default_is_independent():
    first = Profile(diet="veg", city="Bengaluru", budget=100)
    second = Profile(diet="veg", city="Bengaluru", budget=100)
    first.allergens.append("peanut")

    assert second.allergens == []


def test_create_and_authenticate_user():
    db = mongomock.MongoClient().twiggy
    token = create_user(
        db,
        {"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000},
    )

    assert authenticate(db, f"Bearer {token}") is not None
    assert authenticate(db, "not-a-bearer-token") is None


def test_cart_rejects_quantity_above_limit():
    db = mongomock.MongoClient().twiggy
    user = {"_id": "user", "diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000}

    try:
        ordering.add_to_cart(db, user, "missing", 11)
    except catalog.CommerceError as exc:
        assert str(exc) == "Quantity must be between 0 and 10"
    else:
        raise AssertionError("Quantity above 10 should be rejected")