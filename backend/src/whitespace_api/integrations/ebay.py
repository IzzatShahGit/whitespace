"""eBay Browse API (official, free: 5,000 calls a day per app), US marketplace.

Only public listing data, with an application token (no eBay user signs in): search
listings, then read a listing for eBay's estimate of how many have sold. Every call
counts against a per-run budget, so one run can't use up the day's allowance.
"""

from __future__ import annotations

import base64
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

import httpx

API_URL = "https://api.ebay.com/buy/browse/v1"
TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token"  # noqa: S105 (a URL)
SCOPE = "https://api.ebay.com/oauth/api_scope"
MARKETPLACE = "EBAY_US"
TIMEOUT = httpx.Timeout(20.0, connect=8.0)
# New, fixed-price listings: what a small seller would compete with.
NEW_FIXED_PRICE = "conditionIds:{1000},buyingOptions:{FIXED_PRICE}"


class EbayError(RuntimeError):
    """eBay didn't answer usefully. Details are for logs."""


class BudgetSpentError(EbayError):
    """This run has made all the calls it may."""


@dataclass
class Session:
    """One run's token and call count."""

    client: httpx.AsyncClient
    token: str
    budget: int
    calls: int = 0
    not_found: int = 0

    async def get(self, url: str, params: dict[str, str] | None = None) -> dict[str, Any] | None:
        """GET a Browse API url; None when eBay has no such listing (ended, removed)."""
        if self.calls >= self.budget:
            raise BudgetSpentError(f"{self.calls} calls made")
        self.calls += 1
        try:
            response = await self.client.get(
                url,
                params=params,
                headers={
                    "Authorization": f"Bearer {self.token}",
                    "X-EBAY-C-MARKETPLACE-ID": MARKETPLACE,
                },
                timeout=TIMEOUT,
            )
        except httpx.HTTPError as exc:
            raise EbayError(f"{type(exc).__name__}: {exc}") from exc
        if response.status_code == 404:
            self.not_found += 1
            return None
        if response.is_error:
            raise EbayError(f"HTTP {response.status_code}: {response.text[:200]}")
        data = response.json()
        if not isinstance(data, dict):
            raise EbayError("answer isn't an object")
        return data


async def token(client: httpx.AsyncClient, client_id: str, client_secret: str) -> str:
    """An application token (lasts two hours: one per run is enough)."""
    basic = base64.b64encode(f"{client_id}:{client_secret}".encode()).decode()
    try:
        response = await client.post(
            TOKEN_URL,
            headers={"Authorization": f"Basic {basic}"},
            data={"grant_type": "client_credentials", "scope": SCOPE},
            timeout=TIMEOUT,
        )
    except httpx.HTTPError as exc:
        raise EbayError(f"token: {type(exc).__name__}: {exc}") from exc
    if response.is_error:
        raise EbayError(f"token: HTTP {response.status_code}: {response.text[:200]}")
    access = response.json().get("access_token")
    if not isinstance(access, str):
        raise EbayError("token: no access_token")
    return access


async def open_session(
    client: httpx.AsyncClient, client_id: str, client_secret: str, *, budget: int
) -> Session:
    return Session(client, await token(client, client_id, client_secret), budget)


async def search(
    session: Session,
    *,
    query: str | None = None,
    category_id: str | None = None,
    limit: int = 50,
    price_range: tuple[float, float] | None = None,
) -> dict[str, Any]:
    """New fixed-price listings, eBay's best match first: {"total": n, "itemSummaries": [...]}."""
    filters = NEW_FIXED_PRICE
    if price_range:
        filters += f",price:[{price_range[0]:g}..{price_range[1]:g}],priceCurrency:USD"
    params = {"limit": str(limit), "filter": filters}
    if query:
        params["q"] = query
    if category_id:
        params["category_ids"] = category_id
    return await session.get(f"{API_URL}/item_summary/search", params) or {}


async def sold_details(session: Session, summary: dict[str, Any]) -> dict[str, Any] | None:
    """{"sold": n, "path": "Home & Garden|...", "created": iso} for a listing, or None
    when it's gone. A listing with variations (sizes, colours) is read as a group and
    counts its best-selling variation: never more than the listing has sold."""
    href = summary.get("itemGroupHref")
    if isinstance(href, str) and href.startswith(f"{API_URL}/item/"):
        group = await session.get(href)
        items = (group or {}).get("items")
        if not isinstance(items, list) or not items:
            return None
        first = items[0] if isinstance(items[0], dict) else {}
        counts = [n for i in items if isinstance(i, dict) and (n := _sold(i)) is not None]
        sold = max(counts, default=None)
        return {"sold": sold, "path": first.get("categoryPath"), "created": _created(first)}
    item_id = summary.get("itemId")
    if not isinstance(item_id, str):
        return None
    item = await session.get(f"{API_URL}/item/{quote(item_id, safe='')}")
    if item is None:
        return None
    return {"sold": _sold(item), "path": item.get("categoryPath"), "created": _created(item)}


def _sold(item: dict[str, Any]) -> int | None:
    found = [
        a.get("estimatedSoldQuantity")
        for a in item.get("estimatedAvailabilities") or []
        if isinstance(a, dict)
    ]
    counts = [n for n in found if isinstance(n, int) and not isinstance(n, bool) and n >= 0]
    return max(counts) if counts else None


def _created(item: dict[str, Any]) -> str | None:
    value = item.get("itemCreationDate")
    return value if isinstance(value, str) else None
