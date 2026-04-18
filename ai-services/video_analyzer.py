import av
import cv2
import numpy as np

def analyze_video(media_path):
    try:
        container = av.open(media_path)
    except Exception as e:
        return {"eye_contact_percentage": 0, "hand_movement_level": "unknown", "error": str(e)}
        
    video_stream = next((s for s in container.streams if s.type == 'video'), None)
    if not video_stream:
        return {"eye_contact_percentage": 0, "hand_movement_level": "none", "error": "No video stream found"}

    face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
    
    total_frames = 0
    face_detected_frames = 0
    total_motion = 0
    prev_gray = None
    
    frame_skip = 5
    frame_index = 0
    
    for frame in container.decode(video_stream):
        frame_index += 1
        if frame_index % frame_skip != 0:
            continue
            
        img = frame.to_ndarray(format='bgr24')
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        total_frames += 1
        
        faces = face_cascade.detectMultiScale(gray, 1.1, 4)
        if len(faces) > 0:
            face_detected_frames += 1
            
        if prev_gray is not None:
            diff = cv2.absdiff(gray, prev_gray)
            _, thresh = cv2.threshold(diff, 25, 255, cv2.THRESH_BINARY)
            total_motion += np.sum(thresh > 0)
            
        prev_gray = gray
        
    eye_pct = (face_detected_frames / total_frames) * 100 if total_frames > 0 else 0
    normalized_motion = total_motion / total_frames if total_frames > 0 else 0
    
    hand_level = "calm"
    if normalized_motion > 5000: hand_level = "expressive"
    if normalized_motion > 20000: hand_level = "erratic"
    
    return {
        "eye_contact_percentage": round(eye_pct, 1),
        "hand_movement_level": hand_level,
        "posture_score": round(normalized_motion, 1)
    }
