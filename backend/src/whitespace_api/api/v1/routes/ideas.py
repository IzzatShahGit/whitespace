"""Product ideas for Amazon sellers: public (it's also the landing page's best hook)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request, Response, status

from whitespace_api.api.deps import AppSettings, DbSession, HttpClient
from whitespace_api.core.ratelimit import RateLimiter, limit
from whitespace_api.schemas.ideas import IdeaProfitsOut, IdeasOut
from whitespace_api.services import ideas as service
from whitespace_shared.amazon_categories import BY_KEY

router = APIRouter(tags=["ideas"])

# Lists change weekly and import data monthly; a short cache keeps the page instant.
CACHE_SECONDS = 900
# Profits are cached on the server per list and category; this only stops hammering.
_profits_limit = RateLimiter(per_minute=30)


@router.get("/public/ideas", response_model=IdeasOut)
async def ideas(response: Response, db: DbSession) -> IdeasOut:
    """Amazon's best sellers this week and the fastest-growing US imports, with sources."""
    response.headers["Cache-Control"] = f"public, max-age={CACHE_SECONDS}"
    return await service.ideas(db)


@router.get("/public/ideas/profits", response_model=IdeaProfitsOut)
async def idea_profits(
    request: Request,
    response: Response,
    db: DbSession,
    client: HttpClient,
    settings: AppSettings,
    category: str = Query(description="Amazon category key, e.g. home"),
) -> IdeaProfitsOut:
    """The FBA calculator's answer for each best seller in a category: profit per unit,
    margin, cash for a first order, or why a product can't be priced."""
    limit(_profits_limit, request)
    if category not in BY_KEY:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown category")
    out = await service.idea_profits(db, client, category, settings=settings)
    if out is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No best-seller lists yet")
    response.headers["Cache-Control"] = f"public, max-age={CACHE_SECONDS}"
    return out
