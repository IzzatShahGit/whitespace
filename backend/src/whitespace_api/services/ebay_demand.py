"""eBay US demand, captured once a week through eBay's official Browse API.

Two things per run, about 1,400 calls (the free allowance is 5,000 a day):
- per category, the best-selling new fixed-price listings: eBay's best match for the
  category, each listing read for eBay's estimate of units sold, ranked by it;
- per Amazon best seller, how it does on eBay: a search on its plain name ("insulated
  steel tumbler") gives how many listings compete, their median price, and the units
  the best of the top few has sold.

eBay's sold figure counts from when a listing went up. Two captures a week apart turn
it into last week's sales, so the previous capture is kept.

`refresh` is a scheduled job (daily check, see jobs/__init__.py). It runs when the last
capture is a week old, or as soon as there's a newer Amazon list to match. Nothing is
saved from a run that fails: the next day's check tries again.
"""

from __future__ import annotations

import asyncio
import logging
import statistics
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode

import httpx
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from whitespace_api.core import tasks
from whitespace_api.core.config import Settings
from whitespace_api.integrations import ebay
from whitespace_api.models.ideas import EbayDemand
from whitespace_api.services import bestsellers
from whitespace_shared.amazon_categories import CATEGORIES, AmazonCategory, EbayCategory

log = logging.getLogger(__name__)

SOURCE = "eBay US, new fixed-price listings, through eBay's official Browse API, weekly"
REFRESH = timedelta(days=7)
KEEP = 2  # this week and last week, for last week's sales
TOP = 10  # listings kept per category
SCAN = 50  # listings read per category, of which the TOP best-selling are kept
MATCH_SCAN = 20  # listings a match's price and count are taken from
MATCH_CHECK = 3  # of those, read for units sold
AT_ONCE = 4  # listing reads in parallel
PRICE_RANGE = (3.0, 500.0)  # what a small seller would stock
MIN_WEEK_GAP = timedelta(days=3)  # captures closer than this don't make a "week"


def _price(summary: dict[str, Any]) -> float | None:
    price = summary.get("price")
    if not isinstance(price, dict) or price.get("currency") != "USD":
        return None
    try:
        value = float(price.get("value", ""))
    except (TypeError, ValueError):
        return None
    return round(value, 2) if 0 < value < 100_000 else None


def _listing_id(summary: dict[str, Any]) -> str | None:
    legacy = summary.get("legacyItemId")
    if isinstance(legacy, str) and legacy.isdigit():
        return legacy
    parts = str(summary.get("itemId", "")).split("|")  # "v1|123456789|0"
    return parts[1] if len(parts) == 3 and parts[1].isdigit() else None


def listing_url(listing_id: str) -> str:
    """eBay's canonical listing link, without tracking parameters."""
    return f"https://www.ebay.com/itm/{listing_id}"


def search_url(query: str) -> str:
    """eBay's own search for new, buy-it-now listings: what our match counted."""
    return "https://www.ebay.com/sch/i.html?" + urlencode(
        {"_nkw": query, "LH_BIN": "1", "LH_ItemCondition": "1000"}
    )


def in_category(path: Any, expected: str) -> bool:
    """Does eBay's category path for a listing sit under the category we asked for?
    Missing paths are given the benefit of the doubt."""
    if not isinstance(path, str) or not path:
        return True
    return f"{path}|".startswith(f"{expected}|")


def parse_listing(
    summary: dict[str, Any], details: dict[str, Any] | None, category: AmazonCategory
) -> dict[str, Any] | None:
    """One ranked-list entry, or None: gone, no sales figure, or from another category."""
    assert category.ebay is not None
    listing_id, title = _listing_id(summary), summary.get("title")
    if details is None or listing_id is None or not isinstance(title, str) or not title:
        return None
    sold = details.get("sold")
    if (
        not isinstance(sold, int)
        or sold <= 0
        or not in_category(details.get("path"), category.ebay.path)
    ):
        return None
    return {
        "category": category.key,
        "id": listing_id,
        "name": " ".join(title.split())[:200],
        "price": _price(summary),
        "sold": sold,
        "listed": details.get("created") or summary.get("itemCreationDate"),
        "url": listing_url(listing_id),
    }


async def _details(
    session: ebay.Session, summaries: list[dict[str, Any]]
) -> list[dict[str, Any] | None]:
    gate = asyncio.Semaphore(AT_ONCE)

    async def one(summary: dict[str, Any]) -> dict[str, Any] | None:
        async with gate:
            return await ebay.sold_details(session, summary)

    return list(await asyncio.gather(*(one(s) for s in summaries)))


def _summaries(data: dict[str, Any]) -> list[dict[str, Any]]:
    found = data.get("itemSummaries")
    return [s for s in found if isinstance(s, dict)] if isinstance(found, list) else []


async def category_list(session: ebay.Session, category: AmazonCategory) -> list[dict[str, Any]]:
    """The category's best-selling listings this week, ranked by units sold."""
    assert category.ebay is not None
    summaries = _summaries(
        await ebay.search(
            session, category_id=category.ebay.id, limit=SCAN, price_range=PRICE_RANGE
        )
    )
    details = await _details(session, summaries)
    paths = [d.get("path") for d in details if d]
    if paths and not any(in_category(p, category.ebay.path) for p in paths):
        log.warning(
            "eBay category %s (%s) returned listings from %r: check its id",
            category.key, category.ebay.id, paths[0],
        )  # fmt: skip
    found = [parse_listing(s, d, category) for s, d in zip(summaries, details, strict=True)]
    unique = {i["id"]: i for i in reversed([i for i in found if i])}  # best match wins
    ranked = sorted(unique.values(), key=lambda i: i["sold"], reverse=True)[:TOP]
    return [{**item, "rank": rank} for rank, item in enumerate(ranked, start=1)]


async def match(session: ebay.Session, query: str) -> dict[str, Any]:
    """How one product does on eBay: competing listings, median price, best seller."""
    data = await ebay.search(session, query=query, limit=MATCH_SCAN, price_range=PRICE_RANGE)
    summaries = _summaries(data)
    prices = [p for s in summaries if (p := _price(s)) is not None]
    checked = summaries[:MATCH_CHECK]
    best: tuple[int, str] | None = None
    for summary, details in zip(checked, await _details(session, checked), strict=True):
        sold, listing_id = (details or {}).get("sold"), _listing_id(summary)
        if isinstance(sold, int) and sold > 0 and listing_id and (best is None or sold > best[0]):
            best = (sold, listing_id)
    total = data.get("total")
    return {
        "query": query,
        "listings": total if isinstance(total, int) and total >= 0 else len(summaries),
        "median_price": round(statistics.median(prices), 2) if prices else None,
        "best_sold": best[0] if best else None,
        "best_url": listing_url(best[1]) if best else None,
    }


def due(ebay_at: datetime | None, amazon_at: datetime | None, now: datetime) -> bool:
    """Weekly, and as soon as a newer Amazon list needs matching."""
    if ebay_at is None:
        return True
    return now - ebay_at >= REFRESH or (amazon_at is not None and amazon_at > ebay_at)


async def collect(
    session: ebay.Session, amazon_items: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """(category lists, matches by ASIN). Stops early, keeping what it has, if the
    call budget runs out."""
    lists: list[dict[str, Any]] = []
    matches: dict[str, Any] = {}
    try:
        for category in CATEGORIES:
            if category.ebay is not None:
                lists += await category_list(session, category)
        by_query: dict[str, dict[str, Any]] = {}  # one search per plain name
        for item in amazon_items:
            query, asin = item.get("plain"), item.get("asin")
            if not query or not asin:
                continue
            if query not in by_query:
                by_query[query] = await match(session, query)
            matches[asin] = by_query[query]
    except ebay.BudgetSpentError:
        log.warning("eBay run stopped at its call budget (%d calls)", session.calls)
    return lists, matches


async def refresh(
    db: AsyncSession,
    client: httpx.AsyncClient,
    settings: Settings,
    *,
    now: datetime | None = None,
    force: bool = False,
) -> str:
    if settings.ebay_client_id is None or settings.ebay_client_secret is None:
        return "skipped: EBAY_CLIENT_ID / EBAY_CLIENT_SECRET not set"
    now = now or datetime.now(UTC)
    current, _ = await latest(db)
    amazon, _ = await bestsellers.latest(db)
    if not force and not due(
        current.captured_at if current else None, amazon.captured_at if amazon else None, now
    ):
        return "not due"
    session = await ebay.open_session(
        client,
        settings.ebay_client_id.get_secret_value(),
        settings.ebay_client_secret.get_secret_value(),
        budget=settings.ebay_max_calls,
    )
    lists, matches = await collect(session, amazon.items if amazon else [])
    if not lists and not matches:
        return f"nothing usable after {session.calls} calls; last week's data kept"
    db.add(EbayDemand(captured_at=now, items=lists, matches=matches))
    await db.flush()
    keep = select(EbayDemand.id).order_by(EbayDemand.captured_at.desc()).limit(KEEP)
    await db.execute(delete(EbayDemand).where(EbayDemand.id.not_in(keep)))
    await db.commit()
    return f"saved {len(lists)} listings and {len(matches)} Amazon matches in {session.calls} calls"


async def run(settings: Settings, *, force: bool = False) -> str:
    """The scheduled job: its own session and client (no request around it)."""
    async with httpx.AsyncClient() as client, tasks.session_factory() as db:
        return await refresh(db, client, settings, force=force)


async def check_categories(settings: Settings) -> list[str]:
    """For each category: the id we use and the path eBay reports for its top listing.
    About 30 calls; for confirming the ids against eBay's live tree."""
    if settings.ebay_client_id is None or settings.ebay_client_secret is None:
        return ["EBAY_CLIENT_ID / EBAY_CLIENT_SECRET not set"]
    out: list[str] = []
    async with httpx.AsyncClient() as client:
        session = await ebay.open_session(
            client,
            settings.ebay_client_id.get_secret_value(),
            settings.ebay_client_secret.get_secret_value(),
            budget=60,
        )
        for category in CATEGORIES:
            found: EbayCategory | None = category.ebay
            if found is None:
                continue
            data = await ebay.search(session, category_id=found.id, limit=1)
            summaries = _summaries(data)
            details = await ebay.sold_details(session, summaries[0]) if summaries else None
            path = (details or {}).get("path")
            mark = "ok " if path and in_category(path, found.path) else "?? "
            out.append(
                f"{mark}{category.key:12} {found.id:>7}  expected {found.path!r}, got {path!r}"
                f" (total {data.get('total')}, sold {(details or {}).get('sold')})"
            )
    return out


# --- reading -------------------------------------------------------------------------


async def latest(db: AsyncSession) -> tuple[EbayDemand | None, EbayDemand | None]:
    """(this week, the week before), newest first; either may be missing."""
    rows = list(
        await db.scalars(select(EbayDemand).order_by(EbayDemand.captured_at.desc()).limit(KEEP))
    )
    return (rows[0] if rows else None, rows[1] if len(rows) > 1 else None)


def sold_last_week(
    items: list[dict[str, Any]], current_at: datetime, before: EbayDemand | None
) -> dict[str, int]:
    """Units sold between the two captures per listing id, for listings in both."""
    if before is None or current_at - before.captured_at < MIN_WEEK_GAP:
        return {}
    was = {i["id"]: i["sold"] for i in before.items}
    return {
        i["id"]: i["sold"] - was[i["id"]]
        for i in items
        if i["id"] in was and i["sold"] >= was[i["id"]]
    }


def per_month(sold: int, listed: str | None, at: datetime) -> float | None:
    """Average units a month since the listing went up (at least a month counted)."""
    if not listed:
        return None
    try:
        since = datetime.fromisoformat(listed.replace("Z", "+00:00"))
    except ValueError:
        return None
    months = max((at - since).days / 30.44, 1.0)
    return round(sold / months, 1)
