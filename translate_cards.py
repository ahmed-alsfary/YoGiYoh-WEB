"""
Translate Yu-Gi-Oh card fields from cards.json into a new JSON file.

Backends:
  1) Official Google Cloud Translation API (v2) if GOOGLE_TRANSLATE_API_KEY is set
  2) Free deep-translator Google backend otherwise (rate-limited)

Glossary:
  yugioh_glossary_ar.json is applied BEFORE Google Translate:
  - Exact string matches skip the API entirely
  - Known terms inside longer texts are protected with placeholders, then restored

Usage:
  python translate_cards.py
  python translate_cards.py --limit 20
  python translate_cards.py --target ar --output cards_ar.json
  GOOGLE_TRANSLATE_API_KEY=... python translate_cards.py
"""

from __future__ import annotations

import argparse
import json
import os
import re
import time
from pathlib import Path
from typing import Any

import requests
from tqdm import tqdm

# Text fields on each card (values translated, keys stay English)
CARD_TEXT_FIELDS = (
    "name",
    "type",
    "humanReadableCardType",
    "frameType",
    "desc",
    "race",
    "archetype",
    "attribute",
    "pend_desc",
    "monster_desc",
)

CARD_LIST_FIELDS = (
    "typeline",
    "linkmarkers",
)

SET_TEXT_FIELDS = (
    "set_name",
    "set_rarity",
)

PLACEHOLDER_RE = re.compile(r"⟦G(\d+)⟧")


def load_json(path: Path) -> Any:
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def save_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def load_glossary(path: Path) -> dict[str, str]:
    raw = load_json(path)
    glossary: dict[str, str] = {}
    for key, value in raw.items():
        if key.startswith("_"):
            continue
        if isinstance(key, str) and isinstance(value, str) and key.strip():
            glossary[key] = value
    return glossary


def glossary_term_list(glossary: dict[str, str]) -> list[tuple[str, str]]:
    """Longest terms first so 'Spell Card' wins over 'Spell'."""
    return sorted(glossary.items(), key=lambda kv: len(kv[0]), reverse=True)


def protect_glossary_terms(text: str, terms: list[tuple[str, str]]) -> tuple[str, list[str]]:
    """
    Replace glossary English terms with placeholders before API translation.
    Returns (protected_text, arabic_values_by_index).
    """
    arabic_by_index: list[str] = []
    result = text

    for en, ar in terms:
        if not en or en not in result:
            continue

        pattern = re.compile(
            rf"(?<![A-Za-z0-9]){re.escape(en)}(?![A-Za-z0-9])"
        )
        if not pattern.search(result):
            continue

        idx = len(arabic_by_index)
        token = f"⟦G{idx}⟧"
        result, count = pattern.subn(token, result)
        if count:
            arabic_by_index.append(ar)

    return result, arabic_by_index


def restore_glossary_terms(text: str, arabic_by_index: list[str]) -> str:
    def repl(match: re.Match[str]) -> str:
        idx = int(match.group(1))
        if 0 <= idx < len(arabic_by_index):
            return arabic_by_index[idx]
        return match.group(0)

    return PLACEHOLDER_RE.sub(repl, text)


def seed_cache_with_glossary(cache: dict[str, str], glossary: dict[str, str]) -> int:
    """Force glossary entries into cache (overrides bad machine translations)."""
    overwritten = 0
    for en, ar in glossary.items():
        if cache.get(en) != ar:
            overwritten += 1
        cache[en] = ar
    return overwritten


def collect_unique_strings(cards: list[dict]) -> set[str]:
    unique: set[str] = set()

    for card in cards:
        for field in CARD_TEXT_FIELDS:
            value = card.get(field)
            if isinstance(value, str) and value.strip():
                unique.add(value)

        for field in CARD_LIST_FIELDS:
            for item in card.get(field) or []:
                if isinstance(item, str) and item.strip():
                    unique.add(item)

        for printing in card.get("card_sets") or []:
            for field in SET_TEXT_FIELDS:
                value = printing.get(field)
                if isinstance(value, str) and value.strip():
                    unique.add(value)

        ban = card.get("banlist_info") or {}
        for value in ban.values():
            if isinstance(value, str) and value.strip():
                unique.add(value)

    return unique


def apply_translations(cards: list[dict], cache: dict[str, str]) -> list[dict]:
    out: list[dict] = []

    for card in cards:
        translated = dict(card)

        for field in CARD_TEXT_FIELDS:
            value = card.get(field)
            if isinstance(value, str) and value in cache:
                translated[field] = cache[value]

        for field in CARD_LIST_FIELDS:
            items = card.get(field)
            if isinstance(items, list):
                translated[field] = [
                    cache.get(item, item) if isinstance(item, str) else item
                    for item in items
                ]

        if card.get("card_sets"):
            new_sets = []
            for printing in card["card_sets"]:
                new_printing = dict(printing)
                for field in SET_TEXT_FIELDS:
                    value = printing.get(field)
                    if isinstance(value, str) and value in cache:
                        new_printing[field] = cache[value]
                new_sets.append(new_printing)
            translated["card_sets"] = new_sets

        if card.get("banlist_info"):
            translated["banlist_info"] = {
                key: cache.get(value, value) if isinstance(value, str) else value
                for key, value in card["banlist_info"].items()
            }

        out.append(translated)

    return out


class GoogleCloudTranslator:
    """Official Translation API v2 (requires GOOGLE_TRANSLATE_API_KEY)."""

    URL = "https://translation.googleapis.com/language/translate/v2"

    def __init__(self, api_key: str, target: str, source: str = "en") -> None:
        self.api_key = api_key
        self.target = target
        self.source = source
        self.session = requests.Session()

    def translate_batch(self, texts: list[str]) -> list[str]:
        if not texts:
            return []

        response = self.session.post(
            self.URL,
            params={"key": self.api_key},
            json={
                "q": texts,
                "source": self.source,
                "target": self.target,
                "format": "text",
            },
            timeout=60,
        )
        response.raise_for_status()
        data = response.json()["data"]["translations"]
        return [item["translatedText"] for item in data]


class DeepGoogleTranslator:
    """Free unofficial Google Translate via deep-translator."""

    def __init__(self, target: str, source: str = "en") -> None:
        from deep_translator import GoogleTranslator

        self._cls = GoogleTranslator
        self.target = target
        self.source = source

    def translate_batch(self, texts: list[str]) -> list[str]:
        translator = self._cls(source=self.source, target=self.target)
        results: list[str] = []
        for text in texts:
            if len(text) <= 4500:
                results.append(translator.translate(text) or text)
            else:
                chunks = [text[i : i + 4000] for i in range(0, len(text), 4000)]
                parts = [translator.translate(chunk) or chunk for chunk in chunks]
                results.append("".join(parts))
            time.sleep(0.05)
        return results


class GlossaryAwareTranslator:
    """Wraps a backend translator with glossary exact-match + term protection."""

    def __init__(self, backend: Any, glossary: dict[str, str]) -> None:
        self.backend = backend
        self.glossary = glossary
        self.terms = glossary_term_list(glossary)

    def translate_batch(self, texts: list[str]) -> list[str]:
        results: list[str | None] = [None] * len(texts)
        to_api: list[str] = []
        api_index: list[int] = []
        protections: list[list[str]] = []

        for i, text in enumerate(texts):
            if text in self.glossary:
                results[i] = self.glossary[text]
                continue

            protected, arabic_vals = protect_glossary_terms(text, self.terms)
            to_api.append(protected)
            api_index.append(i)
            protections.append(arabic_vals)

        if to_api:
            translated = self.backend.translate_batch(to_api)
            if len(translated) != len(to_api):
                raise RuntimeError(
                    f"Batch size mismatch: sent {len(to_api)}, got {len(translated)}"
                )
            for local_i, out_text in enumerate(translated):
                original_i = api_index[local_i]
                results[original_i] = restore_glossary_terms(
                    out_text, protections[local_i]
                )

        return [r if r is not None else texts[i] for i, r in enumerate(results)]


def translate_missing(
    unique: set[str],
    cache: dict[str, str],
    translator: Any,
    batch_size: int,
    cache_path: Path,
    sleep_s: float,
) -> dict[str, str]:
    pending = sorted(s for s in unique if s not in cache)
    if not pending:
        print("All strings already cached.")
        return cache

    print(f"Translating {len(pending):,} unique strings ({len(cache):,} already cached)...")

    for i in tqdm(range(0, len(pending), batch_size), desc="Batches"):
        batch = pending[i : i + batch_size]
        try:
            translated = translator.translate_batch(batch)
            if len(translated) != len(batch):
                raise RuntimeError(
                    f"Batch size mismatch: sent {len(batch)}, got {len(translated)}"
                )
            for src, dst in zip(batch, translated):
                cache[src] = dst
        except Exception as exc:
            print(f"\nBatch failed ({exc}); retrying items individually...")
            for src in batch:
                if src in cache:
                    continue
                try:
                    cache[src] = translator.translate_batch([src])[0]
                except Exception as item_exc:
                    print(f"  skip: {src[:60]!r} -> {item_exc}")
                    cache[src] = src
                time.sleep(sleep_s)

        save_json(cache_path, cache)
        if sleep_s:
            time.sleep(sleep_s)

    return cache


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Translate cards.json text fields")
    parser.add_argument("--input", default="cards.json", help="Source cards JSON")
    parser.add_argument("--output", default="cards_ar.json", help="Translated output JSON")
    parser.add_argument(
        "--cache",
        default="translation_cache.json",
        help="Persistent translation cache (resume-safe)",
    )
    parser.add_argument(
        "--glossary",
        default="yugioh_glossary_ar.json",
        help="EN→AR Yu-Gi-Oh glossary applied before translation",
    )
    parser.add_argument("--target", default="ar", help="Target language code (default: ar)")
    parser.add_argument("--source", default="en", help="Source language code (default: en)")
    parser.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Only process first N cards (0 = all). Useful for testing.",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=50,
        help="Strings per API request (official API). deep-translator uses 1 internally.",
    )
    parser.add_argument(
        "--sleep",
        type=float,
        default=0.2,
        help="Seconds to sleep between batches (raise if rate-limited)",
    )
    parser.add_argument(
        "--no-glossary",
        action="store_true",
        help="Disable glossary (pure machine translation)",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    root = Path(__file__).resolve().parent
    input_path = root / args.input
    output_path = root / args.output
    cache_path = root / args.cache
    glossary_path = root / args.glossary

    if not input_path.exists():
        raise SystemExit(f"Missing input file: {input_path}")

    print(f"Loading {input_path}...")
    cards: list[dict] = load_json(input_path)
    if args.limit and args.limit > 0:
        cards = cards[: args.limit]
        print(f"Limited to first {len(cards)} cards")

    unique = collect_unique_strings(cards)
    print(f"Unique strings to cover: {len(unique):,}")

    cache: dict[str, str] = {}
    if cache_path.exists():
        cache = load_json(cache_path)
        print(f"Loaded cache: {len(cache):,} entries from {cache_path.name}")

    glossary: dict[str, str] = {}
    if not args.no_glossary:
        if not glossary_path.exists():
            raise SystemExit(f"Missing glossary file: {glossary_path}")
        if args.target != "ar":
            print(
                f"Warning: glossary is Arabic-oriented but --target={args.target}. "
                "Still applying exact glossary matches."
            )
        glossary = load_glossary(glossary_path)
        forced = seed_cache_with_glossary(cache, glossary)
        save_json(cache_path, cache)
        print(f"Glossary: {len(glossary):,} terms from {glossary_path.name} "
              f"({forced:,} cache entries set/overwritten)")

        covered = sum(1 for s in unique if s in glossary)
        print(f"Exact glossary hits in this run: {covered:,} / {len(unique):,}")

    api_key = os.environ.get("GOOGLE_TRANSLATE_API_KEY", "").strip()
    if api_key:
        print("Backend: Google Cloud Translation API (official)")
        backend: Any = GoogleCloudTranslator(api_key, args.target, args.source)
        batch_size = max(1, args.batch_size)
    else:
        print(
            "Backend: deep-translator (free Google). "
            "Set GOOGLE_TRANSLATE_API_KEY for the official API."
        )
        backend = DeepGoogleTranslator(args.target, args.source)
        batch_size = 1

    translator: Any = (
        GlossaryAwareTranslator(backend, glossary) if glossary else backend
    )

    cache = translate_missing(
        unique=unique,
        cache=cache,
        translator=translator,
        batch_size=batch_size,
        cache_path=cache_path,
        sleep_s=args.sleep,
    )

    # Re-apply glossary last so cache never drifts away from official terms
    if glossary:
        seed_cache_with_glossary(cache, glossary)
        save_json(cache_path, cache)

    print("Building translated cards...")
    translated_cards = apply_translations(cards, cache)
    save_json(output_path, translated_cards)
    print(f"Saved {len(translated_cards):,} cards -> {output_path}")


if __name__ == "__main__":
    main()
