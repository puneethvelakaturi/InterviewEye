import pdfplumber
import chromadb
from sentence_transformers import SentenceTransformer
import os

# Initialize components
embedder = SentenceTransformer('all-MiniLM-L6-v2')
chroma_client = chromadb.PersistentClient(path="../database/vectorstore")

def extract_text_from_pdf(pdf_path):
    text = ""
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n"
    return text

def chunk_text(text, chunk_size=300):
    words = text.split()
    chunks = []
    for i in range(0, len(words), chunk_size):
        chunk = " ".join(words[i:i+chunk_size])
        chunks.append(chunk)
    return chunks

def process_resume_and_jd(resume_path, jd_text, role, session_id):
    resume_text = extract_text_from_pdf(resume_path)
    combined_text = f"JOB ROLE: {role}\n\nJOB DESCRIPTION:\n{jd_text}\n\nCANDIDATE RESUME:\n{resume_text}"
    
    chunks = chunk_text(combined_text)
    
    # Create a unique collection for the session
    collection = chroma_client.get_or_create_collection(name=f"session_{session_id}")
    
    embeddings = embedder.encode(chunks).tolist()
    
    ids = [f"chunk_{i}" for i in range(len(chunks))]
    
    collection.add(
        embeddings=embeddings,
        documents=chunks,
        ids=ids
    )
    
    return {"status": "success", "chunks_processed": len(chunks)}

def get_context(session_id, query, n_results=3):
    collection = chroma_client.get_collection(name=f"session_{session_id}")
    query_embedding = embedder.encode([query]).tolist()
    
    results = collection.query(
        query_embeddings=query_embedding,
        n_results=n_results
    )
    
    if results['documents'] and results['documents'][0]:
        return " ".join(results['documents'][0])
    return ""
