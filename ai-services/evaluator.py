import google.generativeai as genai
import os
import json

def init_gemini():
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY environment variable not set")
    genai.configure(api_key=api_key)

def generate_interview_question(session_id, round_type, previous_questions, context=""):
    init_gemini()
    model = genai.GenerativeModel('gemini-flash-latest')
    
    prompt = f"""
    You are an expert technical interviewer.
    Round Type: {round_type}
    Previous Questions asked: {previous_questions}
    
    Using the candidate's Resume and Job Description context below, formulate a highly targeted and relevant interview question for this specific candidate.
    
    Context: {context}
    
    Generate the next interview question. Do not repeat previous questions.
    Reply strictly in JSON format:
    {{
        "question": "The question text",
        "type": "{round_type}",
        "difficulty": "medium",
        "expected_keywords": ["keyword1", "keyword2"]
    }}
    """
    
    response = model.generate_content(prompt)
    text = response.text.replace("```json", "").replace("```", "").strip()
    return json.loads(text)

def evaluate_answer(question, answer, context, asr_analysis=None, multimodal=None):
    init_gemini()
    model = genai.GenerativeModel('gemini-flash-latest')
    
    video = multimodal.get('video', {}) if multimodal else {}
    emotion = multimodal.get('emotion', {}) if multimodal else {}
    
    prompt = f"""
    Evaluate the candidate's answer to the interview question.
    
    Question: {question}
    Candidate's Answer (from Speech-to-Text): {answer}
    Context / Resume Info: {context}
    
    ====================
    BEHAVIORAL PIPELINE OBSERVATIONS:
    - Detected Voice Emotion: {emotion.get('emotion', 'neutral')}
    - Eye Contact Focus: {video.get('eye_contact_percentage', 0.0)}%
    - Posture & Gestures: {video.get('hand_movement_level', 'calm')}
    ====================
    
    Analyze the answer and behavioral observations, and reply strictly in JSON format (ensure valid JSON):
    {{
        "content_score": <content accuracy score 0-10>,
        "strengths": ["strength1", "strength2"],
        "weaknesses": ["weakness1"],
        "improved_answer": "How they should have answered",
        "missing_keywords": ["keyword1"]
    }}
    """
    
    response = model.generate_content(prompt)
    text = response.text.replace("```json", "").replace("```", "").strip()
    return json.loads(text)

def generate_final_report(transcript_history):
    init_gemini()
    model = genai.GenerativeModel('gemini-flash-latest')
    
    prompt = f"""
    You are an expert technical recruiter compiling a final behavioral and technical report after an interview.
    
    Below is the complete transcript and interaction history of the interview session, including their biometric physical/vocal trackers and AI graded scores:
    
    {json.dumps(transcript_history, indent=2)}
    
    Analyze the candidate's full performance across all tracks.
    Reply strictly in JSON format (ensure valid JSON) with a comprehensive SWOT analysis and an inclusive summary:
    {{
        "swot": {{
            "strengths": ["string"],
            "weaknesses": ["string"],
            "opportunities": ["string"],
            "threats": ["string"]
        }},
        "summary": "a brief 2-3 sentence overview of their hireability",
        "overall_confidence_rating": <0-100>
    }}
    """
    
    response = model.generate_content(prompt)
    text = response.text.replace("```json", "").replace("```", "").strip()
    return json.loads(text)
