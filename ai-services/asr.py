from faster_whisper import WhisperModel
import os

model_size = "base"
# Initialize model globally so it's loaded only once
model = WhisperModel(model_size, device="cpu", compute_type="int8")

def transcribe_audio(audio_path):
    if not os.path.exists(audio_path):
        raise FileNotFoundError("Audio file not found")
        
    # Removed vad_filter to prevent dropping quiet genuine responses
    segments, info = model.transcribe(audio_path, beam_size=5, condition_on_previous_text=False)
    
    transcript = ""
    timestamps = []
    
    filler_words = ['um', 'uh', 'like', 'you', 'know']
    filler_count = 0
    all_pauses = []
    total_words = 0
    stutter_count = 0
    repetition_count = 0
    
    prev_end = 0
    all_clean_words = []
    
    for i, segment in enumerate(segments):
        text_lower = segment.text.lower()
        words = text_lower.split()
        total_words += len(words)
        
        for w in words:
            clean_word = "".join(c for c in w if c.isalpha())
            if not clean_word: continue
            
            all_clean_words.append(clean_word)
            
            if clean_word in filler_words:
                filler_count += 1
                
            # Basic stutter check: hyphen in word like "w-word" or single letter isolated frequently
            if "-" in w and len(w) > 2:
                stutter_count += 1
                
        if i > 0:
            pause = segment.start - prev_end
            if pause > 0:
                all_pauses.append(pause)
            
        prev_end = segment.end
        
        transcript += segment.text + " "
        timestamps.append({
            "start": segment.start,
            "end": segment.end,
            "text": segment.text
        })
        
    # If the transcript is just static hallucinations like "...", wipe it
    if transcript.strip().replace(".", "").strip() == "":
        transcript = ""
        
    # Check for repetitions (e.g., "the the")
    for j in range(1, len(all_clean_words)):
        if all_clean_words[j] == all_clean_words[j-1]:
            repetition_count += 1
            
    duration = prev_end if prev_end > 0 else 1.0
    wpm = (total_words / duration) * 60 if duration > 0 else 0
    
    tw = max(total_words, 1)
    
    return {
        "transcript": transcript.strip(),
        "timestamps": timestamps,
        "analysis": {
            "wpm": round(wpm, 1),
            "filler_rate": filler_count / tw,
            "stutter_rate": stutter_count / tw,
            "repetition_rate": repetition_count / tw,
            "avg_pause": sum(all_pauses)/len(all_pauses) if len(all_pauses) > 0 else 0
        }
    }
