import json
import requests

API = "https://db.ygoprodeck.com/api/v7/cardinfo.php"

print("Downloading cards...")

response = requests.get(API, timeout=120)
response.raise_for_status()

cards = response.json()["data"]

with open("cards.json", "w", encoding="utf-8") as f:
    json.dump(cards, f, ensure_ascii=False, indent=2)

print(f"Saved {len(cards)} cards to cards.json")