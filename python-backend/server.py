import os
import sys
import json
import tempfile
import traceback
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import Response, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import numpy as np
import soundfile as sf

app = FastAPI(title="JARVIS Local AI Backend")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

stt_model = None
tts_model = None
tts_processor = None

def load_stt():
    global stt_model
    if stt_model is None:
        from faster_whisper import WhisperModel
        model_size = os.environ.get("WHISPER_MODEL", "base")
        device = os.environ.get("WHISPER_DEVICE", "auto")
        compute_type = os.environ.get("WHISPER_COMPUTE", "int8")
        print(f"[WHISPER] Loading {model_size} (device={device}, compute={compute_type})...")
        stt_model = WhisperModel(model_size, device=device, compute_type=compute_type)
        print("[WHISPER] Ready")
    return stt_model

def load_tts():
    global tts_model, tts_processor
    if tts_model is None:
        from transformers import AutoTokenizer, AutoModel
        model_name = os.environ.get("TTS_MODEL", "Qwen/Qwen3-TTS-12Hz-0.6B-Base")
        print(f"[TTS] Loading {model_name}...")
        tts_processor = AutoTokenizer.from_pretrained(model_name, trust_remote_code=True)
        tts_model = AutoModel.from_pretrained(model_name, trust_remote_code=True)
        print("[TTS] Ready")
    return tts_model, tts_processor

@app.get("/health")
def health():
    return {"status": "ok", "whisper_loaded": stt_model is not None, "tts_loaded": tts_model is not None}

@app.post("/stt")
async def speech_to_text(file: UploadFile = File(...), language: str = Form("es")):
    try:
        model = load_stt()
        ext = file.filename.split(".")[-1] if "." in file.filename else "wav"
        with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name
        segments, info = model.transcribe(tmp_path, language=language, beam_size=3)
        text = " ".join(seg.text for seg in segments)
        os.unlink(tmp_path)
        return JSONResponse({"text": text, "language": info.language, "duration": info.duration})
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(500, detail=str(e))

@app.post("/stt/raw")
async def stt_raw(data: dict):
    try:
        model = load_stt()
        audio_array = np.array(data["audio"], dtype=np.float32)
        sr = data.get("sample_rate", 16000)
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            sf.write(tmp.name, audio_array, sr)
            tmp_path = tmp.name
        segments, info = model.transcribe(tmp_path, language=data.get("language", "es"), beam_size=3)
        text = " ".join(seg.text for seg in segments)
        os.unlink(tmp_path)
        return JSONResponse({"text": text, "language": info.language})
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(500, detail=str(e))

@app.post("/tts")
async def text_to_speech(data: dict):
    try:
        text = data.get("text", "")
        if not text:
            raise HTTPException(400, "text required")
        model, processor = load_tts()
        inputs = processor(text=text, return_tensors="pt")
        with torch.no_grad():
            wav = model.generate(**inputs)
        wav_np = wav.cpu().numpy().flatten()
        return Response(
            content=wav_np.tobytes(),
            media_type="audio/wav",
            headers={"Content-Type": "audio/wav", "X-Sample-Rate": "24000"}
        )
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(500, detail=str(e))

@app.get("/models/status")
def model_status():
    return {
        "whisper": stt_model is not None,
        "tts": tts_model is not None,
        "whisper_model": os.environ.get("WHISPER_MODEL", "base"),
        "tts_model": os.environ.get("TTS_MODEL", "Qwen/Qwen3-TTS-12Hz-0.6B-Base")
    }

if __name__ == "__main__":
    port = int(os.environ.get("PYTHON_PORT", 8765))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="info")
