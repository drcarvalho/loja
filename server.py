#!/usr/bin/env python3
from collections import OrderedDict
import html as html_lib
import http.server
import base64
import hashlib
import hmac
import json
import os
import re
import socketserver
import sys
import threading
import time
import urllib.parse
import urllib.request

PORT = 8080
YUPOO_BASE_URL = "https://wanfing.x.yupoo.com"
YUPOO_CATEGORY_URL = f"{YUPOO_BASE_URL}/categories/3852491"
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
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

# Cache + controle de concorrência local para evitar rajadas de DNS/TLS no dev server
IMAGE_CACHE_MAX = 96
MAX_IMAGE_BYTES = 10 * 1024 * 1024
_image_cache: "OrderedDict[str, tuple[str, bytes]]" = OrderedDict()
_image_cache_lock = threading.Lock()
_url_locks: "dict[str, threading.Lock]" = {}
_url_locks_guard = threading.Lock()
_upstream_semaphore = threading.BoundedSemaphore(6)

_yupoo_cache: "dict[int, tuple[float, list]]" = {}
_yupoo_cache_lock = threading.Lock()
YUPOO_CACHE_TTL_SECONDS = 60.0

_rate_cache: "dict[str, object]" = {"ts": 0.0, "payload": None}
_rate_cache_lock = threading.Lock()
RATE_CACHE_TTL_SECONDS = 21600.0
RATE_DEFAULT_SPREAD = 0.25
RATE_FALLBACK = 5.80

DEV_ADMIN_USER = os.environ.get("ADMIN_USER", "admin").strip()
DEV_ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "tete2026").strip()
DEV_ADMIN_SECRET = os.environ.get("ADMIN_SESSION_SECRET", DEV_ADMIN_PASSWORD).strip()


def _sign_session_token(username: str) -> str:
    payload = {
        "sub": username,
        "iat": int(time.time() * 1000),
        "exp": int((time.time() + 12 * 3600) * 1000),
    }
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(DEV_ADMIN_SECRET.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{b64}.{sig_b64}"


def _verify_session_token(token: str):
    if not token:
        return None
    if hmac.compare_digest(token, DEV_ADMIN_PASSWORD):
        return {"sub": DEV_ADMIN_USER}
    parts = token.split(".")
    if len(parts) != 2:
        return None
    b64, sig_b64 = parts
    expected = hmac.new(DEV_ADMIN_SECRET.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).digest()
    expected_b64 = base64.urlsafe_b64encode(expected).decode("ascii").rstrip("=")
    if not hmac.compare_digest(sig_b64, expected_b64):
        return None
    try:
        padded = b64 + "=" * (-len(b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time() * 1000):
            return None
        return payload
    except Exception:
        return None



def _get_url_lock(url: str) -> threading.Lock:
    with _url_locks_guard:
        lock = _url_locks.get(url)
        if lock is None:
            lock = threading.Lock()
            _url_locks[url] = lock
        return lock


def _fetch_upstream_bytes(url: str, headers: dict, retries: int = 2) -> tuple[str, bytes]:
    last_err = None
    for attempt in range(retries):
        try:
            with _upstream_semaphore:
                req = urllib.request.Request(url, headers=headers)
                with urllib.request.urlopen(req, timeout=10) as response:
                    content_type = response.headers.get("Content-Type", "application/octet-stream")
                    content = response.read(MAX_IMAGE_BYTES + 1)
                    if len(content) > MAX_IMAGE_BYTES:
                        raise ValueError("Payload too large")
                    return content_type, content
        except Exception as err:
            last_err = err
            if attempt + 1 < retries:
                time.sleep(0.2 * (attempt + 1))
    raise last_err  # type: ignore[misc]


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


_local_orders: "list[dict]" = []
_local_orders_lock = threading.Lock()
_album_cache: "dict[str, tuple[float, list]]" = {}
_album_cache_lock = threading.Lock()
ALBUM_CACHE_TTL_SECONDS = 3600.0


def parse_yupoo_album_images(raw_html: str) -> list:
    images = []
    seen = set()
    pattern = re.compile(
        r'(?:data-origin-src|data-src|src)="((?:https?:)?//photo\.yupoo\.com/[^"]+)"',
        re.IGNORECASE,
    )
    for m in pattern.finditer(raw_html):
        url = html_lib.unescape(m.group(1))
        if url.startswith("//"):
            url = f"https:{url}"
        if re.search(r"avatar|logo|icon|placeholder", url, re.IGNORECASE):
            continue
        norm = re.sub(r"/(?:square|small)\.(jpg|jpeg|png|webp)$", r"/medium.\1", url, flags=re.IGNORECASE)
        key = norm.split("?")[0].lower()
        if key in seen:
            continue
        seen.add(key)
        images.append(norm)
        if len(images) >= 20:
            break
    return images


def parse_yupoo_html(raw_html: str) -> list:
    items = []
    seen_ids = set()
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
        safe_fallback = re.sub(r"[^a-zA-Z0-9_-]", "_", raw_title)[:40] or "item"
        album_id = album_m.group(1) if album_m else safe_fallback
        item_id = f"yp_{album_id}"
        if item_id in seen_ids:
            continue
        seen_ids.add(item_id)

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
                "id": item_id,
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
                "source": "yupoo-live",
            }
        )
    return items


class ThreadingHTTPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


class StoreRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        super().end_headers()

    def _safe_write(self, data: bytes):
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def send_json(self, status_code: int, payload, send_body: bool = True):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        try:
            self.send_response(status_code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            if send_body:
                self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def send_image_response(self, content_type: str, content: bytes, send_body: bool = True):
        try:
            self.send_response(200)
            self.send_header("Content-Type", content_type or "image/jpeg")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            if send_body:
                self.wfile.write(content)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_OPTIONS(self):
        try:
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, HEAD, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.end_headers()
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _handle_request(self, is_head: bool = False):
        parsed = urllib.parse.urlparse(self.path)

        if parsed.path == "/_vercel/insights/script.js":
            body = b"/* Vercel Analytics local stub */"
            try:
                self.send_response(200)
                self.send_header("Content-Type", "application/javascript; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if not is_head:
                    self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass
            return

        if parsed.path == "/api/yupoo-album":
            params = urllib.parse.parse_qs(parsed.query)
            album_url = params.get("url", [None])[0]
            if not album_url:
                self.send_json(400, {"error": "Missing 'url' query parameter"}, send_body=not is_head)
                return
            try:
                target = urllib.parse.urlparse(album_url)
            except Exception:
                self.send_json(400, {"error": "URL inválida"}, send_body=not is_head)
                return
            host = (target.hostname or "").lower()
            if target.scheme not in ("http", "https") or not (host == "yupoo.com" or host.endswith(".yupoo.com")):
                self.send_json(400, {"error": "Domínio não permitido"}, send_body=not is_head)
                return

            now = time.monotonic()
            with _album_cache_lock:
                cached = _album_cache.get(album_url)
                if cached and (now - cached[0]) < ALBUM_CACHE_TTL_SECONDS:
                    self.send_json(200, {"images": cached[1]}, send_body=not is_head)
                    return

            try:
                _, raw_bytes = _fetch_upstream_bytes(
                    album_url,
                    headers={"User-Agent": USER_AGENT, "Referer": f"{YUPOO_BASE_URL}/"},
                    retries=2,
                )
                imgs = parse_yupoo_album_images(raw_bytes.decode("utf-8", errors="replace"))
                with _album_cache_lock:
                    _album_cache[album_url] = (time.monotonic(), imgs)
                self.send_json(200, {"images": imgs}, send_body=not is_head)
            except Exception:
                self.send_json(502, {"error": "Failed to fetch album gallery"}, send_body=not is_head)
            return

        if parsed.path.startswith("/p/"):
            prod_id = parsed.path[3:].strip("/")
            target = f"/?produto={urllib.parse.quote(prod_id)}" if prod_id else "/"
            try:
                self.send_response(302)
                self.send_header("Location", target)
                self.end_headers()
            except (BrokenPipeError, ConnectionResetError):
                pass
            return

        if parsed.path in ("/admin", "/admin/"):
            self.path = "/admin.html"
            if is_head:
                super().do_HEAD()
            else:
                super().do_GET()
            return

        if parsed.path == "/api/auth":
            auth_hdr = self.headers.get("Authorization", "")
            token = auth_hdr[7:].strip() if auth_hdr.startswith("Bearer ") else ""
            session = _verify_session_token(token)
            if not session:
                self.send_json(200, {"authenticated": False, "configured": True}, send_body=not is_head)
            else:
                self.send_json(
                    200,
                    {"authenticated": True, "configured": True, "user": session.get("sub"), "exp": session.get("exp")},
                    send_body=not is_head,
                )
            return

        if parsed.path == "/api/config":
            cfg_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "store-config.json")
            cfg = None
            if os.path.exists(cfg_path):
                with open(cfg_path, "r", encoding="utf-8") as cf:
                    cfg = json.load(cf)
            self.send_json(
                200,
                {
                    "cloudEnabled": True,
                    "passwordProtected": True,
                    "source": "local-dev",
                    "config": cfg,
                },
                send_body=not is_head,
            )
            return

        if parsed.path == "/api/orders":
            auth_hdr = self.headers.get("Authorization", "")
            token = auth_hdr[7:].strip() if auth_hdr.startswith("Bearer ") else ""
            if not _verify_session_token(token):
                self.send_json(401, {"error": "Sessão expirada ou inválida."}, send_body=not is_head)
                return
            with _local_orders_lock:
                orders_copy = list(_local_orders)
            self.send_json(200, {"cloudEnabled": True, "orders": orders_copy}, send_body=not is_head)
            return

        if parsed.path == "/api/rate":
            fixed_env = os.environ.get("FIXED_RATE", "").strip()
            if fixed_env:
                try:
                    fixed_val = float(fixed_env)
                    if fixed_val > 1:
                        self.send_json(
                            200,
                            {
                                "rate": round(fixed_val, 2),
                                "baseRate": round(fixed_val, 4),
                                "spread": 0.0,
                                "source": "fixed-env",
                                "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                            },
                            send_body=not is_head,
                        )
                        return
                except ValueError:
                    pass

            params = urllib.parse.parse_qs(parsed.query)
            spread_param = params.get("spread", [None])[0]
            try:
                if spread_param is not None and spread_param != "":
                    spread = float(spread_param)
                else:
                    spread = float(os.environ.get("RATE_SPREAD", str(RATE_DEFAULT_SPREAD)))
                if spread < 0 or spread > 5:
                    spread = RATE_DEFAULT_SPREAD
            except ValueError:
                spread = RATE_DEFAULT_SPREAD

            now = time.monotonic()
            with _rate_cache_lock:
                cached_payload = _rate_cache["payload"]
                if (
                    cached_payload is not None
                    and (now - float(_rate_cache["ts"])) < RATE_CACHE_TTL_SECONDS
                    and isinstance(cached_payload, dict)
                    and cached_payload.get("spread") == round(spread, 2)
                ):
                    self.send_json(200, cached_payload, send_body=not is_head)
                    return

            base_rate = None
            source = "fallback"
            try:
                _, raw = _fetch_upstream_bytes(
                    "https://economia.awesomeapi.com.br/json/last/USD-BRL",
                    headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
                    retries=1,
                )
                data = json.loads(raw.decode("utf-8", errors="replace"))
                bid = float(data["USDBRL"]["bid"])
                if bid > 0:
                    base_rate = bid
                    source = "awesomeapi"
            except Exception:
                try:
                    _, raw = _fetch_upstream_bytes(
                        "https://api.frankfurter.app/latest?from=USD&to=BRL",
                        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
                        retries=1,
                    )
                    data = json.loads(raw.decode("utf-8", errors="replace"))
                    brl = float(data["rates"]["BRL"])
                    if brl > 0:
                        base_rate = brl
                        source = "frankfurter"
                except Exception:
                    base_rate = None

            final_rate = round(base_rate + spread, 2) if base_rate else RATE_FALLBACK
            payload = {
                "rate": final_rate,
                "baseRate": round(base_rate or RATE_FALLBACK, 4),
                "spread": round(spread, 2),
                "source": source,
                "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
            with _rate_cache_lock:
                _rate_cache["ts"] = time.monotonic()
                _rate_cache["payload"] = payload
            self.send_json(200, payload, send_body=not is_head)
            return

        if parsed.path == "/favicon.ico":
            try:
                self.send_response(204)
                self.end_headers()
            except (BrokenPipeError, ConnectionResetError):
                pass
            return

        # Proxy de imagens Yupoo (equivalente a /api/proxy-img.js na Vercel)
        if parsed.path in ("/proxy-img", "/api/proxy-img"):
            params = urllib.parse.parse_qs(parsed.query)
            img_url = params.get("url", [None])[0]

            if not img_url:
                self.send_json(400, {"error": "Missing 'url' query parameter"}, send_body=not is_head)
                return

            try:
                target = urllib.parse.urlparse(img_url)
            except Exception:
                self.send_json(400, {"error": "URL inválida"}, send_body=not is_head)
                return

            hostname = (target.hostname or "").lower()
            if target.scheme not in ("http", "https") or not (
                hostname == "yupoo.com" or hostname.endswith(".yupoo.com")
            ):
                self.send_json(400, {"error": "Domínio não permitido"}, send_body=not is_head)
                return

            with _image_cache_lock:
                cached = _image_cache.get(img_url)
                if cached is not None:
                    _image_cache.move_to_end(img_url)
            if cached is not None:
                self.send_image_response(cached[0], cached[1], send_body=not is_head)
                return

            url_lock = _get_url_lock(img_url)
            with url_lock:
                with _image_cache_lock:
                    cached = _image_cache.get(img_url)
                    if cached is not None:
                        _image_cache.move_to_end(img_url)
                if cached is not None:
                    self.send_image_response(cached[0], cached[1], send_body=not is_head)
                    return

                try:
                    content_type, content = _fetch_upstream_bytes(
                        img_url,
                        headers={
                            "User-Agent": USER_AGENT,
                            "Referer": f"{YUPOO_BASE_URL}/",
                        },
                        retries=2,
                    )
                    raw_type = (content_type or "image/jpeg").split(";")[0].strip().lower()
                    if raw_type == "application/octet-stream":
                        raw_type = "image/jpeg"
                    if not raw_type.startswith("image/") or raw_type == "image/svg+xml":
                        self.send_json(415, {"error": "Unsupported media type"}, send_body=not is_head)
                        return
                    content_type = raw_type
                except ValueError:
                    self.send_json(413, {"error": "Image too large"}, send_body=not is_head)
                    return
                except Exception:
                    self.send_json(502, {"error": "Failed to fetch image"}, send_body=not is_head)
                    return

                with _image_cache_lock:
                    _image_cache[img_url] = (content_type, content)
                    _image_cache.move_to_end(img_url)
                    while len(_image_cache) > IMAGE_CACHE_MAX:
                        _image_cache.popitem(last=False)

            self.send_image_response(content_type, content, send_body=not is_head)
            return

        # Sync automático do Yupoo (equivalente a /api/yupoo.js na Vercel)
        if parsed.path in ("/api/yupoo", "/yupoo-products"):
            params = urllib.parse.parse_qs(parsed.query)
            try:
                page_num = max(1, min(5, int(params.get("page", ["1"])[0])))
            except ValueError:
                page_num = 1

            now = time.monotonic()
            with _yupoo_cache_lock:
                entry = _yupoo_cache.get(page_num)
                if entry and (now - entry[0]) < YUPOO_CACHE_TTL_SECONDS:
                    self.send_json(200, entry[1], send_body=not is_head)
                    return

            target_url = f"{YUPOO_CATEGORY_URL}?page={page_num}" if page_num > 1 else YUPOO_CATEGORY_URL
            try:
                _, raw_bytes = _fetch_upstream_bytes(
                    target_url,
                    headers={
                        "User-Agent": USER_AGENT,
                        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                    },
                    retries=2,
                )
                raw_html = raw_bytes.decode("utf-8", errors="replace")
                items = parse_yupoo_html(raw_html)
                with _yupoo_cache_lock:
                    _yupoo_cache[page_num] = (time.monotonic(), items)
                self.send_json(200, items, send_body=not is_head)
                return
            except Exception as err:
                self.send_json(502, {"error": "Failed to fetch Yupoo catalog"}, send_body=not is_head)
                return

        if is_head:
            super().do_HEAD()
        else:
            super().do_GET()

    def do_GET(self):
        self._handle_request(is_head=False)

    def do_HEAD(self):
        self._handle_request(is_head=True)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/auth":
            self.send_json(200, {"ok": True})
            return
        self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        content_len = int(self.headers.get("Content-Length", "0") or "0")
        raw_body = self.rfile.read(min(content_len, 1024 * 1024)) if content_len > 0 else b"{}"
        try:
            body = json.loads(raw_body.decode("utf-8", errors="replace"))
        except Exception:
            self.send_json(400, {"error": "JSON inválido"})
            return

        if parsed.path == "/api/auth":
            username = str(body.get("username") or "").strip() if isinstance(body, dict) else ""
            password = str(body.get("password") or "").strip() if isinstance(body, dict) else ""
            if not username or not password:
                self.send_json(400, {"error": "Informe usuário e senha."})
                return
            user_ok = hmac.compare_digest(username.lower(), DEV_ADMIN_USER.lower())
            pass_ok = hmac.compare_digest(password, DEV_ADMIN_PASSWORD)
            if not (user_ok and pass_ok):
                self.send_json(401, {"error": "Usuário ou senha incorretos."})
                return
            token = _sign_session_token(DEV_ADMIN_USER)
            self.send_json(200, {"ok": True, "token": token, "user": DEV_ADMIN_USER, "expiresInHours": 12})
            return

        if parsed.path == "/api/config":
            auth_hdr = self.headers.get("Authorization", "")
            token = auth_hdr[7:].strip() if auth_hdr.startswith("Bearer ") else ""
            if not _verify_session_token(token):
                self.send_json(401, {"error": "Sessão expirada ou credenciais inválidas."})
                return
            payload = body.get("config", body) if isinstance(body, dict) else None
            if not isinstance(payload, dict):
                self.send_json(400, {"error": "Configuração ausente."})
                return
            cfg_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "store-config.json")
            with open(cfg_path, "w", encoding="utf-8") as cf:
                json.dump(payload, cf, indent=2, ensure_ascii=False)
                cf.write("\n")
            self.send_json(200, {"ok": True, "source": "local-dev", "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
            return

        if parsed.path == "/api/orders":
            if not isinstance(body, dict) or not body.get("orderCode"):
                self.send_json(400, {"error": "Dados do pedido incompletos"})
                return
            body.setdefault("createdAt", time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))
            with _local_orders_lock:
                _local_orders.insert(0, body)
                del _local_orders[200:]
            self.send_json(200, {"ok": True, "savedCloud": True, "orderCode": body.get("orderCode")})
            return

        self.send_json(404, {"error": "Not found"})

    def log_message(self, format, *args):
        sys.stderr.write(f"[server] {self.address_string()} - {format % args}\n")


def run():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    with ThreadingHTTPServer(("", PORT), StoreRequestHandler) as httpd:
        print(f"Server started at http://localhost:{PORT}")
        sys.stdout.flush()
        httpd.serve_forever()


if __name__ == "__main__":
    run()
