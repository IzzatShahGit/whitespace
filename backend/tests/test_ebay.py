"""eBay demand: the weekly job against a fake eBay, and what the ideas page shows."""

from __future__ import annotations

import base64
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import unquote

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from whitespace_api.core.config import Settings
from whitespace_api.integrations import ebay
from whitespace_api.models import AmazonBestsellers, EbayDemand
from whitespace_api.services import ebay_demand
from whitespace_shared.amazon_categories import BY_KEY, CATEGORIES

NOW = datetime(2026, 12, 10, 12, tzinfo=UTC)
SETTINGS = Settings(_env_file=None, ebay_client_id="id", ebay_client_secret="secret")  # type: ignore[call-arg]


def summary(n: int, *, price: str = "19.99", group: bool = False) -> dict[str, Any]:
    out: dict[str, Any] = {
        "itemId": f"v1|{n}|0",
        "legacyItemId": str(n),
        "title": f"Listing  {n}",
        "price": {"value": price, "currency": "USD"},
        "itemWebUrl": f"https://www.ebay.com/itm/{n}?hash=abc",
    }
    if group:
        out["itemGroupHref"] = f"{ebay.API_URL}/item/get_items_by_item_group?item_group_id={n}"
        out["itemGroupType"] = "SELLER_DEFINED_VARIATIONS"
    return out


class FakeEbay:
    """Category searches return listings 1..n; a listing's sold count is its number x 10,
    and its path is the category asked for (unless `wrong` names it)."""

    def __init__(self, per_category: int = 12, wrong: frozenset[str] = frozenset()) -> None:
        self.per_category = per_category
        self.wrong = wrong
        self.calls: list[str] = []
        self.path_of: dict[int, str] = {}

    def handler(self, request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        self.calls.append(url)
        if url == ebay.TOKEN_URL:
            assert (
                request.headers["Authorization"]
                == "Basic " + base64.b64encode(b"id:secret").decode()
            )
            assert b"grant_type=client_credentials" in request.content
            return httpx.Response(200, json={"access_token": "tok", "expires_in": 7200})
        assert request.headers["Authorization"] == "Bearer tok"
        assert request.headers["X-EBAY-C-MARKETPLACE-ID"] == "EBAY_US"
        params = request.url.params
        if request.url.path.endswith("/item_summary/search"):
            assert "conditionIds:{1000}" in params["filter"]
            if "category_ids" in params:
                category = next(
                    c for c in CATEGORIES if c.ebay and c.ebay.id == params["category_ids"]
                )
                assert category.ebay is not None
                base = CATEGORIES.index(category) * 1000
                path = "Collectibles|Stamps" if category.key in self.wrong else category.ebay.path
                items = [summary(base + n) for n in range(1, self.per_category + 1)]
                for s in items:
                    self.path_of[int(s["legacyItemId"])] = f"{path}|Sub"
                items.append(summary(base + 999, price="2.00"))  # no sales: dropped
                return httpx.Response(200, json={"total": 5000, "itemSummaries": items})
            # A product search: three listings at 10, 20, 30 dollars, one sold as a group.
            items = [
                summary(9001),
                summary(9002, price="10.00", group=True),
                summary(9003, price="30.00"),
            ]
            return httpx.Response(200, json={"total": 1234, "itemSummaries": items})
        if "get_items_by_item_group" in url:
            variations = [{"estimatedAvailabilities": [{"estimatedSoldQuantity": n}],
                           "categoryPath": "Home & Garden|X"} for n in (5, 700, 40)]  # fmt: skip
            return httpx.Response(200, json={"items": variations})
        listing = int(unquote(request.url.path.rsplit("/", 1)[1]).split("|")[1])
        sold = 0 if listing % 1000 == 999 else listing % 1000 * 10
        return httpx.Response(
            200,
            json={
                "estimatedAvailabilities": [{"estimatedSoldQuantity": sold}],
                "categoryPath": self.path_of.get(listing, "Home & Garden|X"),
                "itemCreationDate": "2026-06-10T00:00:00.000Z",
            },
        )


def amazon_items() -> list[dict[str, Any]]:
    return [
        {"category": "kitchen", "rank": 1, "asin": "A1", "plain": "steel tumbler",
         "name": "Brand tumbler", "url": "https://www.amazon.com/dp/A1"},
        {"category": "kitchen", "rank": 2, "asin": "A2", "plain": "steel tumbler",
         "name": "Other tumbler", "url": "https://www.amazon.com/dp/A2"},
        {"category": "kitchen", "rank": 3, "asin": "A3", "plain": None,
         "name": "Unnamed", "url": "https://www.amazon.com/dp/A3"},
    ]  # fmt: skip


def test_listings_outside_the_category_are_dropped() -> None:
    kitchen = BY_KEY["kitchen"]
    good = {"sold": 50, "path": "Home & Garden|Kitchen, Dining & Bar|Cups", "created": None}
    assert ebay_demand.parse_listing(summary(7), good, kitchen)["url"] == (
        "https://www.ebay.com/itm/7"  # canonical, no tracking
    )
    assert (
        ebay_demand.parse_listing(summary(7), {**good, "path": "Home & Garden|Bedding"}, kitchen)
        is None
    )
    assert ebay_demand.parse_listing(summary(7), {**good, "sold": 0}, kitchen) is None
    assert ebay_demand.parse_listing(summary(7), None, kitchen) is None  # listing gone
    # "Home & Garden" mustn't match "Home & Gardens" (prefix of a different name).
    assert not ebay_demand.in_category("Home & Gardens|X", "Home & Garden")


@pytest.mark.parametrize(
    ("ebay_at", "amazon_at", "expected"),
    [
        (None, None, True),
        (NOW - timedelta(days=8), None, True),
        (NOW - timedelta(days=2), None, False),
        (NOW - timedelta(days=2), NOW - timedelta(days=1), True),  # a new Amazon list
        (NOW - timedelta(days=2), NOW - timedelta(days=3), False),
    ],
)
def test_runs_weekly_or_after_a_new_amazon_list(
    ebay_at: datetime | None, amazon_at: datetime | None, expected: bool
) -> None:
    assert ebay_demand.due(ebay_at, amazon_at, NOW) is expected


async def test_job_does_nothing_without_keys(
    db_sessionmaker: async_sessionmaker[AsyncSession],
) -> None:
    async with db_sessionmaker() as db, httpx.AsyncClient() as client:
        out = await ebay_demand.refresh(db, client, Settings(_env_file=None))  # type: ignore[call-arg]
    assert out.startswith("skipped")


async def test_job_ranks_by_units_sold_and_matches_amazon(
    db_sessionmaker: async_sessionmaker[AsyncSession],
) -> None:
    fake = FakeEbay(wrong=frozenset({"pet"}))
    async with (
        db_sessionmaker() as db,
        httpx.AsyncClient(transport=httpx.MockTransport(fake.handler)) as client,
    ):
        db.add(
            AmazonBestsellers(
                run_id="r1", captured_at=NOW - timedelta(days=1), items=amazon_items()
            )
        )
        await db.commit()
        out = await ebay_demand.refresh(db, client, SETTINGS, now=NOW)
        assert out.startswith("saved 140 listings and 2 Amazon matches")  # pet's id is wrong
        assert await ebay_demand.refresh(db, client, SETTINGS, now=NOW) == "not due"
        [row] = list(await db.scalars(select(EbayDemand)))

    kitchen = [i for i in row.items if i["category"] == "kitchen"]
    assert [i["rank"] for i in kitchen] == list(range(1, 11))
    assert [i["sold"] for i in kitchen][:3] == [120, 110, 100]  # most sold first
    assert not any(i["category"] == "pet" for i in row.items)
    # One search per plain name; the group counts its best variation, not the sum.
    assert row.matches["A1"] == row.matches["A2"] == {
        "query": "steel tumbler", "listings": 1234, "median_price": 19.99,
        "best_sold": 700, "best_url": "https://www.ebay.com/itm/9002",
    }  # fmt: skip
    assert "A3" not in row.matches
    assert sum("q=steel" in c for c in fake.calls) == 1


async def test_a_run_stops_at_its_call_budget(
    db_sessionmaker: async_sessionmaker[AsyncSession],
) -> None:
    fake = FakeEbay()
    settings = SETTINGS.model_copy(update={"ebay_max_calls": 50})
    async with (
        db_sessionmaker() as db,
        httpx.AsyncClient(transport=httpx.MockTransport(fake.handler)) as client,
    ):
        out = await ebay_demand.refresh(db, client, settings, now=NOW)
    assert len(fake.calls) == 51  # the token, then 50 API calls
    # 14 calls a category (a search, 13 reads): three whole ones; the fourth is dropped.
    assert out.startswith("saved 30 listings")


async def test_ideas_page_shows_ebay_lists_weekly_sales_and_matches(
    client: AsyncClient, seeded: None, db_sessionmaker: async_sessionmaker[AsyncSession]
) -> None:
    def listing(n: int, sold: int) -> dict[str, Any]:
        return {"category": "kitchen", "rank": n, "id": str(n), "name": f"L{n}", "price": 9.5,
                "sold": sold, "listed": "2026-09-10T00:00:00Z",
                "url": f"https://www.ebay.com/itm/{n}"}  # fmt: skip

    match = {"query": "steel tumbler", "listings": 1234, "median_price": 19.99,
             "best_sold": 700, "best_url": "https://www.ebay.com/itm/9002"}  # fmt: skip
    async with db_sessionmaker() as db:
        db.add(AmazonBestsellers(run_id="r1", captured_at=NOW, items=amazon_items()))
        db.add(EbayDemand(captured_at=NOW - timedelta(days=7), items=[listing(1, 100)], matches={}))
        db.add(
            EbayDemand(
                captured_at=NOW, items=[listing(1, 130), listing(2, 90)], matches={"A1": match}
            )
        )
        await db.commit()

    data = (await client.get("/api/v1/public/ideas")).json()
    [lst] = data["ebay"]["lists"]
    assert lst["ebay_url"] == "https://www.ebay.com/b/20625"
    first, second = lst["items"]
    assert (first["sold_week"], second["sold_week"]) == (30, None)  # second is new this week
    assert first["per_month"] == 43.5  # 130 over 91 days
    assert data["ebay"]["previous_at"] is not None
    a1, a2, _ = data["amazon"]["lists"][0]["items"]
    assert a1["ebay"]["listings"] == 1234 and "_nkw=steel+tumbler" in a1["ebay"]["search_url"]
    assert a2["ebay"] is None
