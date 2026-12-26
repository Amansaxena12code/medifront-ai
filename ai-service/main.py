"""Internal retrieval service. Train a small multinomial NB intent model on startup."""
import math
import re
from collections import Counter

from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="MediFront directory search")
EXAMPLES = {
    "opd": ["book appointment doctor", "opd booking kaise kare", "doctor appointment cancel", "opd booking appointments schedule"],
    "arrival": ["check in today", "opd checkin", "booking ho gayi", "already booked arrival"],
    "walkin": ["walk in token", "counter kaha hai", "line queue number", "bina booking token"],
    "pharmacy": ["medicine pharmacy", "dawai kahan milegi", "chemist medicines", "dava ki dukaan"],
    "lab": ["lab blood test", "sample collection", "laboratory kidhar hai", "pathology lab"],
    "help": ["urgent help", "emergency staff", "madad chahiye", "help desk reception"],
}


def words(value):
    return re.findall(r"[a-z0-9]+", value.lower())


counts = {key: Counter(words(" ".join(rows))) for key, rows in EXAMPLES.items()}
vocabulary = set().union(*counts.values())


class Search(BaseModel):
    question: str = Field(min_length=1, max_length=240)


@app.get("/health")
def health():
    return {"service": "medifront-search", "intents": len(counts)}


@app.post("/search")
def search(body: Search):
    tokens = [t for t in words(body.question) if t in vocabulary]
    scores = {}
    for key, freq in counts.items():
        if any(freq[t] for t in tokens):
            total = sum(freq.values()) + len(vocabulary)
            scores[key] = sum(math.log((freq[t]+1)/total) for t in tokens)
    return {"ids": sorted(scores, key=scores.get, reverse=True)[:2]}
