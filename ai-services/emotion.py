import librosa
import numpy as np
import warnings

warnings.filterwarnings('ignore')

def analyze_voice_emotion(media_path):
    try:
        # Avoid loading extremely long segments; just pick first 30s to profile emotion
        y, sr = librosa.load(media_path, sr=16000, duration=30)
    except Exception as e:
        return {"emotion": "unknown", "pitch_variance": 0, "error": str(e)}
        
    if len(y) == 0:
        return {"emotion": "neutral", "pitch_variance": 0}
        
    # Pitch extraction (Fundamental Frequency)
    pitches, magnitudes = librosa.piptrack(y=y, sr=sr)
    
    f0 = []
    for t in range(pitches.shape[1]):
        index = magnitudes[:, t].argmax()
        pitch = pitches[index, t]
        if pitch > 0:
            f0.append(pitch)
            
    if not f0:
        return {"emotion": "neutral", "pitch_variance": 0}
        
    f0 = np.array(f0)
    mean_pitch = np.mean(f0)
    pitch_variance = np.var(f0)
    
    # Energy / Amplitude contour
    rms = librosa.feature.rms(y=y)[0]
    mean_energy = np.mean(rms)
    energy_variance = np.var(rms)
    
    # Spectral Centroid (brightness of sound)
    cent = librosa.feature.spectral_centroid(y=y, sr=sr)[0]
    mean_cent = np.mean(cent)
    
    emotion = "neutral"
    
    # Heuristics based on Acoustic parameters typical in speech analysis:
    if pitch_variance > 10000 and mean_cent > 2000:
        emotion = "tensed/nervous"
    elif pitch_variance <= 5000 and mean_energy >= 0.02:
        emotion = "confident"
    elif mean_energy < 0.01 and pitch_variance < 3000:
        emotion = "hesitant"
    elif pitch_variance > 8000 and mean_energy > 0.05:
        emotion = "enthusiastic"
        
    return {
        "emotion": emotion,
        "pitch_variance": float(round(pitch_variance, 2)),
        "mean_energy": float(round(mean_energy, 4))
    }
