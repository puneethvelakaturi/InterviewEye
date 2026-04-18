import asyncio
import edge_tts
import os
import uuid

def generate_speech(text):
    if not os.path.exists("../uploads"):
        os.makedirs("../uploads")
        
    filename = f"../uploads/tts_{uuid.uuid4().hex}.mp3"
    
    async def _generate():
        # Using a default nice English voice
        communicate = edge_tts.Communicate(text, "en-US-AriaNeural")
        await communicate.save(filename)
        
    asyncio.run(_generate())
    
    return {"audioPath": filename}
