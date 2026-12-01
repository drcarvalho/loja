#!/usr/bin/env python3
"""Sincroniza novos álbuns do Yupoo no arquivo products.json sem duplicatas."""
import html as html_lib
import json
import os
import re
import sys
import urllib.request

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRODUCTS_PATH = os.path.join(ROOT_DIR, "products.json")
YUPOO_BASE_URL = "https://wanfing.x.yupoo.com"
YUPOO_CATEGORY_URL = f"{YUPOO_BASE_URL}/categories/3852491"
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)

PRODUCT_TYPE_PRICES = {
    "fan": 8.00,
    "player": 10.00,
    "fan_long_sleeve": 11.00,
    "long_sleeve": 13.00,
    "retro_long_sleeve": 17.00,
    "retro": 12.00,
    "shorts": 8.00,
    "training_kit": 22.00,
    "tracksuit_full_zip": 40.00,
    "tracksuit_zip": 39.00,
    "kids": 10.00,
    "kids_retro": 14.00,
    "nba": 18.00,
}


def infer_item_type(title: str) -> str:
    lower = title.lower()
    is_retro = "retro" in lower
    is_long = "long sleeve" in lower or "manga longa" in lower
    is_kids = "kids" in lower or "kid" in lower or "children" in lower

    if "nba" in lower:
        return "nba"
    if "full zip" in lower and ("tracksuit" in lower or "suit" in lower):
        return "tracksuit_full_zip"
    if "tracksuit" in lower or ("zip" in lower and "jacket" in lower):
        return "tracksuit_zip"
    if "training" in lower:
        return "training_kit"
    if "shorts" in lower and "kit" not in lower:
        return "shorts"
    if is_kids and is_retro:
        return "kids_retro"
    if is_kids:
        return "kids"
    if is_retro and is_long:
        return "retro_long_sleeve"
    if "fan" in lower and is_long:
        return "fan_long_sleeve"
    if is_long:
        return "long_sleeve"
    if is_retro:
        return "retro"
    if "player" in lower:
        return "player"
    return "fan"


def dedup_key(item: dict) -> str:
    url = str(item.get("yupoo_url") or "")
    m = re.search(r"/albums/(\d+)", url)
    if m:
        return f"album:{m.group(1)}"
    if url:
        return f"url:{url.split('?')[0].lower()}"
    return f"model:{str(item.get('model') or item.get('title') or '').strip().lower()}"


def fetch_page(page: int) -> list:
    url = f"{YUPOO_CATEGORY_URL}?page={page}" if page > 1 else YUPOO_CATEGORY_URL
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        raw_html = resp.read().decode("utf-8", errors="replace")

    items = []
    block_pattern = re.compile(
        r'<a[^>]*class="album__main"[^>]*>.*?</a>\s*<div[^>]*class="[^"]*album__title[^"]*"[^>]*>(.*?)</div>',
        re.DOTALL | re.IGNORECASE,
    )
    for match in block_pattern.finditer(raw_html):
        chunk = match.group(0)
        raw_title = html_lib.unescape(re.sub(r"<[^>]+>", "", match.group(1))).strip()
        if not raw_title or raw_title in (".", ".."):
            continue
        href_m = re.search(r'href="([^"]+)"', chunk)
        img_m = re.search(r'<img[^>]+(?:data-origin-src|data-src|src)="([^"]+)"', chunk, re.IGNORECASE)
        if not href_m or not img_m:
            continue

        href = html_lib.unescape(href_m.group(1))
        yupoo_url = href if href.startswith("http") else f"{YUPOO_BASE_URL}{href}"
        image_url = html_lib.unescape(img_m.group(1))
        if image_url.startswith("//"):
            image_url = f"https:{image_url}"

        album_m = re.search(r"/albums/(\d+)", href)
        album_id = album_m.group(1) if album_m else re.sub(r"[^a-zA-Z0-9_-]", "_", raw_title)[:40]
        item_type = infer_item_type(raw_title)
        price_usd = PRODUCT_TYPE_PRICES.get(item_type, 8.00)
        size_m = re.search(
            r"\b((?:Kids?\s*)?(?:S|XS|M|L|XL|XXL|XXXL|XXXXL|\d{2})[-–](?:S|M|L|XL|XXL|XXXL|XXXXL|X{2,5}L|\d{2}))\b",
            raw_title,
            re.IGNORECASE,
        )
        size_range = size_m.group(1) if size_m else "S-XXL"
        model = raw_title.replace(size_m.group(0), "").strip() if size_m else raw_title
        model = re.sub(r"\s{2,}", " ", model) or raw_title

        items.append(
            {
                "id": f"yp_{album_id}",
                "title": raw_title,
                "model": model,
                "size_range": size_range,
                "sizes": ["P (S)", "M (M)", "G (L)", "GG (XL)", "2XL (XG)", "3XL", "4XL"],
                "price": price_usd,
                "price_usd": price_usd,
                "image": image_url,
                "yupoo_url": yupoo_url,
                "category": "Futebol & Esportes",
                "item_type": item_type,
            }
        )
    return items


def main() -> int:
    with open(PRODUCTS_PATH, "r", encoding="utf-8") as f:
        existing = json.load(f)

    seen = {dedup_key(p) for p in existing}
    new_items = []

    for page in range(1, 6):
        try:
            fetched = fetch_page(page)
            print(f"[sync] page {page}: {len(fetched)} albums parsed")
            for item in fetched:
                k = dedup_key(item)
                if k and k not in seen:
                    seen.add(k)
                    new_items.append(item)
        except Exception as err:
            print(f"[sync] page {page} failed: {err}", file=sys.stderr)

    if not new_items:
        print("[sync] Nenhum álbum novo encontrado.")
        return 0

    merged = new_items + existing
    with open(PRODUCTS_PATH, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, separators=(",", ":"))

    featured_path = os.path.join(ROOT_DIR, "featured-catalog.json")
    with open(featured_path, "w", encoding="utf-8") as f:
        json.dump(merged[:48], f, ensure_ascii=False, separators=(",", ":"))

    print(f"[sync] {len(new_items)} novos itens adicionados. Total: {len(merged)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
