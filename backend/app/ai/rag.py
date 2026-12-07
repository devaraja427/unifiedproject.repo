"""Retrieval-augmented generation over approved banking documents.

ChromaDB is used when installed; otherwise a deterministic NumPy cosine index
over hashing-vector embeddings keeps the same API. Both backends use the same
local embeddings, so no model download is required.
"""
from __future__ import annotations

import hashlib
import logging
import os
import re
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

from app.core.config import get_settings

logger = logging.getLogger(__name__)

@dataclass
class Document:
    doc_id: str
    title: str
    source: str
    text: str


def _split_document(path: Path) -> list[Document]:
    raw = path.read_text(encoding="utf-8")
    doc_title = path.stem.replace("_", " ").title()
    sections: list[tuple[str, list[str]]] = []
    current_heading = ""
    current: list[str] = []
    for line in raw.splitlines():
        if line.startswith("# ") and not line.startswith("## "):
            doc_title = line[2:].strip() or doc_title
            continue
        if line.startswith("## "):
            if current:
                sections.append((current_heading, current))
            current_heading = line[3:].strip()
            current = [line]
            continue
        current.append(line)
    if current:
        sections.append((current_heading, current))

    docs: list[Document] = []
    for index, (heading, lines) in enumerate(sections):
        text = "\n".join(lines).strip()
        if len(text) < 40:
            continue
        title = f"{doc_title} — {heading}" if heading else doc_title
        docs.append(
            Document(
                doc_id=f"{path.stem}-{index}",
                title=title,
                source=path.name,
                text=text,
            )
        )
    return docs


class KnowledgeBase:
    def __init__(self) -> None:
        settings = get_settings()
        self.docs_dir = Path(settings.knowledge_dir)
        self.persist_dir = Path(settings.chroma_dir)
        self.vectorizer = TfidfVectorizer(
            ngram_range=(1, 2), sublinear_tf=True, stop_words="english", min_df=1
        )
        self._collection_name = "bankguard_docs"
        self._corpus_hash = "default"
        self._documents: list[Document] = []
        self._matrix: np.ndarray | None = None
        self._collection = None
        self.backend = "numpy"
        self.loaded = False

    def _embed(self, texts: list[str], fit: bool = False) -> np.ndarray:
        matrix = (
            self.vectorizer.fit_transform(texts) if fit else self.vectorizer.transform(texts)
        )
        return normalize(matrix).toarray().astype(np.float32)

    def load(self, force: bool = False) -> None:
        if self.loaded and not force:
            return
        docs: list[Document] = []
        if self.docs_dir.exists():
            for path in sorted(self.docs_dir.glob("*.md")):
                docs.extend(_split_document(path))
        self._documents = docs
        if not docs:
            self.loaded = True
            return
        texts = [f"{d.title}\n{d.text}" for d in docs]
        matrix = self._embed(texts, fit=True)
        self._matrix = matrix
        self._corpus_hash = hashlib.sha1("\n".join(texts).encode()).hexdigest()[:8]
        self._collection_name = f"bankguard_docs_{self._corpus_hash}"
        try:
            import chromadb

            chroma_host = os.getenv("CHROMA_HOST")
            if chroma_host:
                client = chromadb.HttpClient(
                    host=chroma_host, port=int(os.getenv("CHROMA_PORT", "8000"))
                )
            else:
                client = chromadb.PersistentClient(path=str(self.persist_dir))
            collection = client.get_or_create_collection(
                name=self._collection_name, metadata={"hnsw:space": "cosine"}
            )
            collection.upsert(
                ids=[d.doc_id for d in docs],
                documents=[d.text for d in docs],
                embeddings=matrix.tolist(),
                metadatas=[{"title": d.title, "source": d.source} for d in docs],
            )
            self._collection = collection
            self.backend = "chromadb"
        except Exception as exc:  # noqa: BLE001 - fallback is a supported mode
            logger.warning("ChromaDB unavailable, using NumPy vector index: %s", exc)
            self._collection = None
            self.backend = "numpy"
        self.loaded = True

    def search(self, query: str, k: int = 3) -> list[dict]:
        self.load()
        if not self._documents or self._matrix is None:
            return []
        query_vec = self._embed([query])
        if self._collection is not None:
            try:
                result = self._collection.query(
                    query_embeddings=query_vec.tolist(),
                    n_results=min(k, len(self._documents)),
                    include=["documents", "metadatas", "distances"],
                )
                hits = []
                for text, meta, dist in zip(
                    result["documents"][0], result["metadatas"][0], result["distances"][0]
                ):
                    hits.append(
                        {
                            "title": meta.get("title", "Document"),
                            "source": meta.get("source", ""),
                            "text": text,
                            "score": round(1 - float(dist), 4),
                        }
                    )
                return hits
            except Exception as exc:  # noqa: BLE001
                logger.warning("Chroma query failed, falling back to NumPy: %s", exc)
        scores = (self._matrix @ query_vec.T).ravel()
        order = np.argsort(scores)[::-1][:k]
        return [
            {
                "title": self._documents[i].title,
                "source": self._documents[i].source,
                "text": self._documents[i].text,
                "score": round(float(scores[i]), 4),
            }
            for i in order
        ]

    def stats(self) -> dict:
        self.load()
        return {"backend": self.backend, "documents": len(self._documents)}


_kb: KnowledgeBase | None = None


def get_knowledge_base() -> KnowledgeBase:
    global _kb
    if _kb is None:
        _kb = KnowledgeBase()
    return _kb


def keyword_overlap(query: str, text: str) -> float:
    words = {w for w in re.findall(r"[a-zA-Z]{4,}", query.lower())}
    if not words:
        return 0.0
    found = sum(1 for w in words if w in text.lower())
    return found / len(words)
