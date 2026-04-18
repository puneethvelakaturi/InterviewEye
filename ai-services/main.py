import sys
import json
import traceback
import os
from asr import transcribe_audio
from rag import process_resume_and_jd, get_context
from evaluator import generate_interview_question, evaluate_answer, generate_final_report
from tts import generate_speech
from video_analyzer import analyze_video
from emotion import analyze_voice_emotion

def main():
    while True:
        line = sys.stdin.readline()
        if not line:
            break
        
        try:
            req = json.loads(line)
            req_id = req.get('reqId')
            action = req.get('action')
            payload = req.get('payload', {})
            
            data = None
            if action == 'process_documents':
                data = process_resume_and_jd(payload.get('resumePath'), payload.get('jobDescription'), payload.get('role'), payload.get('sessionId'))
            elif action == 'generate_question':
                context = get_context(payload.get('sessionId'), f"Candidate skills, experience and {payload.get('roundType')} abilities")
                data = generate_interview_question(payload.get('sessionId'), payload.get('roundType'), payload.get('previousQuestions', []), context)
            elif action == 'transcribe':
                media_path = payload.get('audioPath') or payload.get('mediaPath')
                data = transcribe_audio(media_path)
                data['video_metrics'] = analyze_video(media_path)
                data['voice_emotion'] = analyze_voice_emotion(media_path)
            elif action == 'evaluate':
                context = get_context(payload.get('sessionId'), payload.get('question'))
                data = evaluate_answer(payload.get('question'), payload.get('answer'), context, payload.get('asrAnalysis'), payload.get('multimodal', {}))
            elif action == 'generate_report':
                data = generate_final_report(payload.get('history'))
            elif action == 'tts':
                data = generate_speech(payload.get('text'))
                
            sys.stdout.write(json.dumps({"reqId": req_id, "data": data}) + '\n')
            sys.stdout.flush()
        except Exception as e:
            sys.stdout.write(json.dumps({"reqId": req.get('reqId'), "error": str(e), "traceback": traceback.format_exc()}) + '\n')
            sys.stdout.flush()

if __name__ == "__main__":
    main()
