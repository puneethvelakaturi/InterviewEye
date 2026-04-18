import sys
import os

try:
    from rag import process_resume_and_jd
    print("Loaded RAG")
    # Provide a dummy string and test PDF. Actually, do we have a test PDF?
    # I can just try initializing chromadb, which might be what's crashing.
    import chromadb
    chroma_client = chromadb.PersistentClient(path="../database/vectorstore")
    print("ChromaDB initialized")
    
    from sentence_transformers import SentenceTransformer
    embedder = SentenceTransformer('all-MiniLM-L6-v2')
    print("Embedder initialized")

    print('Vectorizing test...')
    embeddings = embedder.encode(["This is a test"]).tolist()
    print("Encoded")

    collection = chroma_client.get_or_create_collection(name="test_collection")
    collection.add(
        embeddings=embeddings,
        documents=["This is a test"],
        ids=["test_1"]
    )
    print("Added to collection successfully")

except Exception as e:
    print(f"Exception: {e}")
