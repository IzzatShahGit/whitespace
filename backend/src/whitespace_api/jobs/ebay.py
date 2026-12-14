"""eBay demand: `python -m whitespace_api.jobs.ebay [--now | --check]`.

Runs daily in the app (it only calls eBay once a week, or when a newer Amazon list needs
matching). By hand: `--now` runs straight away (about 1,400 calls, a few minutes);
`--check` confirms each category's eBay id against eBay's live tree (about 30 calls).
"""

from __future__ import annotations

import asyncio
import logging
import sys

from whitespace_api.core.config import Settings, get_settings
from whitespace_api.services import ebay_demand


async def run(settings: Settings, *, force: bool = False) -> str:
    return await ebay_demand.run(settings, force=force)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    if "--check" in sys.argv:
        print("\n".join(asyncio.run(ebay_demand.check_categories(get_settings()))))
    else:
        print(asyncio.run(run(get_settings(), force="--now" in sys.argv)))
