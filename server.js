const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors({ origin: "*", methods: ["GET", "POST", "OPTIONS", "DELETE"], allowedHeaders: ["Content-Type"] }));
app.options("*", cors());
app.use(express.json());

// Memoria
let memory = { name:"", job:"", interests:"", sessions:0, facts:[], chatHistory:[] };

// ===== CHAT =====
app.post("/chat", async (req, res) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "API key no configurada" });
  try {
    const body = {
      model: req.body.model || "openrouter/auto",
      messages: [
        { role: "system", content: req.body.system || "" },
        ...req.body.messages
      ],
      max_tokens: req.body.max_tokens || 1000
    };
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "HTTP-Referer": "https://xdavidx-black.github.io/jarvis-app/",
        "X-Title": "JARVIS Personal AI"
      },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) return res.status(500).json({ error: "Sin respuesta: " + JSON.stringify(data) });
    res.json({ content: [{ type: "text", text }] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ===== GENERAR IMAGEN (HF + Pollinations fallback) =====
app.post("/generate-image", async (req, res) => {
  const prompt = req.body.prompt;
  if (!prompt) return res.status(400).json({ error: "Se requiere un prompt" });

  // Try Hugging Face first
  const hfToken = process.env.HF_TOKEN || req.body.token;
  if (hfToken) {
    try {
      const model = req.body.model || "runwayml/stable-diffusion-v1-5";
      let hfRes = await fetch("https://api-inference.huggingface.co/models/" + model, {
        method: "POST",
        headers: { "Authorization": "Bearer " + hfToken, "Content-Type": "application/json" },
        body: JSON.stringify({ inputs: prompt + ", high quality, detailed" })
      });
      if (hfRes.status === 503) {
        await new Promise(r => setTimeout(r, 6000));
        hfRes = await fetch("https://api-inference.huggingface.co/models/" + model, {
          method: "POST",
          headers: { "Authorization": "Bearer " + hfToken, "Content-Type": "application/json" },
          body: JSON.stringify({ inputs: prompt + ", high quality, detailed" })
        });
      }
      if (hfRes.ok) {
        const buffer = await hfRes.arrayBuffer();
        res.set("Content-Type", "image/jpeg");
        res.set("Access-Control-Allow-Origin", "*");
        return res.send(Buffer.from(buffer));
      }
    } catch(e) {
      // HF failed, fall through to Pollinations
    }
  }

  // Fallback: Pollinations (from server IP - no rate limit for new IPs)
  try {
    const encoded = encodeURIComponent(prompt + ", high quality, detailed");
    const pollRes = await fetch("https://image.pollinations.ai/prompt/" + encoded + "?width=768&height=512&nologo=true");
    if (!pollRes.ok) {
      const err = await pollRes.text().catch(()=>"");
      return res.status(502).json({ error: "Pollinations: " + (err.substring(0,100) || pollRes.status) });
    }
    const buffer = await pollRes.arrayBuffer();
    res.set("Content-Type", "image/jpeg");
    res.set("Access-Control-Allow-Origin", "*");
    res.send(Buffer.from(buffer));
  } catch(e) {
    res.status(500).json({ error: "Fallback error: " + e.message });
  }
});

// ===== MEMORIA =====
app.get("/memory", (req, res) => res.json(memory));
app.post("/memory", (req, res) => { memory = { ...memory, ...req.body }; res.json({ ok: true }); });
app.post("/memory/fact", (req, res) => {
  if (req.body.fact) memory.facts = [...memory.facts, req.body.fact].slice(-20);
  if (req.body.history) memory.chatHistory = [...memory.chatHistory, req.body.history].slice(-20);
  res.json({ ok: true });
});
app.delete("/memory", (req, res) => { memory = { name:"", job:"", interests:"", sessions:0, facts:[], chatHistory:[] }; res.json({ ok: true }); });

// ===== PÁGINA WEB COMPLETA (para APK) =====
app.get("/app", (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>J.A.R.V.I.S</title>
<style>
* { margin:0; padding:0; box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
:root { --primary:#00d4ff; --accent:#ff6b35; --bg:#020b12; --panel:rgba(0,20,40,0.97); --border:rgba(0,212,255,0.2); --text:#cce8f4; --text-dim:rgba(204,232,244,0.5); --success:#00ff9d; }
html,body { width:100%; height:100%; background:var(--bg); color:var(--text); font-family:system-ui,sans-serif; overflow:hidden; }
#app { width:100%; height:100%; display:flex; flex-direction:column; }
header { flex-shrink:0; display:flex; align-items:center; justify-content:space-between; padding:12px 16px; border-bottom:1px solid var(--border); background:var(--panel); }
.logo { font-size:18px; font-weight:700; letter-spacing:4px; color:var(--primary); }
.hdot { width:6px; height:6px; border-radius:50%; background:var(--success); box-shadow:0 0 8px var(--success); }
.chat { flex:1; min-height:0; overflow-y:auto; -webkit-overflow-scrolling:touch; padding:14px; display:flex; flex-direction:column; gap:10px; }
.welcome { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; text-align:center; padding:20px; }
.welcome h2 { font-size:22px; font-weight:700; letter-spacing:5px; color:var(--primary); }
.welcome p { color:var(--text-dim); font-size:13px; line-height:1.6; }
.sugs { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-top:8px; }
.sug { padding:8px 14px; border:1px solid var(--border); background:rgba(0,212,255,0.1); color:var(--primary); border-radius:6px; font-size:13px; cursor:pointer; }
.msg { display:flex; gap:8px; align-items:flex-start; }
.msg.user { flex-direction:row-reverse; align-self:flex-end; }
.av { width:28px; height:28px; border-radius:4px; display:flex; align-items:center; justify-content:center; font-size:9px; font-weight:700; flex-shrink:0; }
.av.ai { background:rgba(0,212,255,0.15); border:1px solid rgba(0,212,255,0.3); color:var(--primary); }
.av.user { background:rgba(255,107,53,0.15); border:1px solid rgba(255,107,53,0.3); color:var(--accent); }
.mi { display:flex; flex-direction:column; max-width:78vw; }
.msg.user .mi { align-items:flex-end; }
.ml { font-size:8px; letter-spacing:2px; color:var(--text-dim); margin-bottom:3px; }
.bub { padding:10px 13px; border-radius:6px; font-size:14px; line-height:1.6; word-break:break-word; }
.bub.ai { background:rgba(0,20,40,0.9); border:1px solid var(--border); }
.bub.user { background:rgba(255,107,53,0.08); border:1px solid rgba(255,107,53,0.2); }
.typing { display:flex; gap:5px; padding:4px 0; align-items:center; }
.typing span { width:6px; height:6px; border-radius:50%; background:var(--primary); animation:blink 1.2s infinite; }
.typing span:nth-child(2){animation-delay:.2s} .typing span:nth-child(3){animation-delay:.4s}
@keyframes blink { 0%,80%,100%{opacity:.2;transform:scale(.8)} 40%{opacity:1;transform:scale(1)} }
.input-area { flex-shrink:0; padding:10px 12px 16px; border-top:1px solid var(--border); background:var(--panel); }
.input-row { display:flex; gap:8px; align-items:flex-end; }
.ibtn { width:46px; height:46px; border-radius:8px; display:flex; align-items:center; justify-content:center; cursor:pointer; border:none; flex-shrink:0; }
.mbtn { background:rgba(255,107,53,0.1); border:1px solid rgba(255,107,53,0.3) !important; color:var(--accent); }
.sbtn { background:rgba(0,212,255,0.12); border:1px solid rgba(0,212,255,0.3) !important; color:var(--primary); }
textarea { flex:1; background:rgba(0,20,40,0.9); border:1px solid var(--border); border-radius:8px; color:var(--text); font-size:16px; padding:12px 14px; resize:none; outline:none; min-height:46px; max-height:120px; font-family:system-ui,sans-serif; -webkit-appearance:none; }
.hint { font-size:10px; color:var(--text-dim); margin-top:6px; text-align:center; }
.modal-bg { position:fixed; inset:0; background:rgba(0,0,0,0.85); z-index:100; display:flex; align-items:center; justify-content:center; padding:20px; }
.modal { background:#030e1a; border:1px solid var(--border); border-radius:12px; padding:24px; width:100%; max-width:340px; }
.modal h3 { font-size:18px; font-weight:700; color:var(--primary); margin-bottom:8px; letter-spacing:3px; }
.modal p { font-size:12px; color:var(--text-dim); margin-bottom:20px; line-height:1.6; }
.modal label { font-size:10px; color:var(--text-dim); display:block; margin-bottom:5px; letter-spacing:2px; }
.modal input { width:100%; background:rgba(0,20,40,0.9); border:1px solid var(--border); border-radius:6px; color:var(--text); font-size:15px; padding:10px 12px; outline:none; margin-bottom:12px; display:block; -webkit-appearance:none; font-family:system-ui,sans-serif; }
.modal button { width:100%; padding:13px; background:rgba(0,212,255,0.12); border:1px solid rgba(0,212,255,0.3); border-radius:8px; color:var(--primary); font-size:15px; font-weight:600; letter-spacing:2px; cursor:pointer; font-family:system-ui,sans-serif; }
</style>
</head>
<body>
<div id="app">
  <header>
    <div class="logo">J.A.R.V.I.S</div>
    <div style="display:flex;align-items:center;gap:8px;">
      <span id="status-txt" style="font-size:10px;color:var(--text-dim)">EN LÍNEA</span>
      <div class="hdot"></div>
    </div>
  </header>

  <div class="chat" id="chat">
    <div class="welcome" id="welcome">
      <h2 id="wtitle">J.A.R.V.I.S</h2>
      <p id="wmsg">Sistemas en línea. ¿En qué puedo asistirte?</p>
      <div class="sugs">
        <div class="sug" id="s1">Organizar mi día</div>
        <div class="sug" id="s2">Ideas con IA</div>
        <div class="sug" id="s3">Machine Learning</div>
        <div class="sug" id="s4">Escribe un poema</div>
      </div>
    </div>
  </div>

  <div class="input-area">
    <div class="input-row">
      <button class="ibtn mbtn" id="micbtn" type="button">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
          <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
          <line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>
        </svg>
      </button>
      <textarea id="inp" placeholder="Escribe aquí..." rows="1"></textarea>
      <button class="ibtn sbtn" id="sendbtn" type="button">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
        </svg>
      </button>
    </div>
    <div class="hint" id="hint">🎤 Toca el micrófono para hablar</div>
  </div>
</div>

<div class="modal-bg" id="modal" style="display:none">
  <div class="modal">
    <h3>INICIO</h3>
    <p>Primera vez. Cuéntame sobre ti para personalizar tu experiencia.</p>
    <label>¿CÓMO TE LLAMAS?</label>
    <input id="sname" type="text" placeholder="Tu nombre..."/>
    <label>¿EN QUÉ TRABAJAS?</label>
    <input id="sjob" type="text" placeholder="Ej: Empresario, Estudiante..."/>
    <label>¿QUÉ TE INTERESA?</label>
    <input id="sints" type="text" placeholder="Ej: IA, negocios, ciencia..."/>
    <button id="savebtn">INICIALIZAR J.A.R.V.I.S</button>
  </div>
</div>

<script>
const BASE = window.location.origin;
let mem = { name:"", job:"", interests:"", sessions:0, facts:[], chatHistory:[] };
let hist = [];
let busy = false;
let tts = window.speechSynthesis;
let voice = null;
let rec = null;
let listening = false;

// Voices
function loadVoice() { const v=tts.getVoices(); voice=v.find(x=>x.lang==='es-MX')||v.find(x=>x.lang.startsWith('es'))||v[0]; }
loadVoice();
if(tts.onvoiceschanged!==undefined) tts.onvoiceschanged=loadVoice;

function speak(t) {
  if(!t) return; tts.cancel();
  const clean=t.replace(/\\*\\*(.*?)\\*\\*/g,'$1').replace(/\\*(.*?)\\*/g,'$1').replace(/\`(.*?)\`/g,'$1').replace(/\\n/g,' ').substring(0,400);
  const u=new SpeechSynthesisUtterance(clean);
  u.voice=voice; u.rate=0.9; u.pitch=0.85; u.lang='es-MX';
  tts.speak(u);
}

function sysPrompt() {
  let s='Eres J.A.R.V.I.S., asistente de IA sofisticado. Inteligente, eficiente y levemente sarcástico. Hablas en español. No eres Claude. Respuestas concisas.';
  if(mem.name) s+=\` El usuario se llama \${mem.name}.\`;
  if(mem.job) s+=\` Trabaja como: \${mem.job}.\`;
  if(mem.interests) s+=\` Intereses: \${mem.interests}.\`;
  if(mem.facts.length) s+=\`\\nAprendido:\\n\${mem.facts.slice(-8).join('\\n')}\`;
  return s;
}

// Tap helper
function tap(el, fn) {
  if(!el) return;
  el.addEventListener('touchend', e=>{ e.preventDefault(); fn(); }, {passive:false});
  el.addEventListener('click', fn);
}

// Sugerencias
tap(document.getElementById('s1'), ()=>send('Organiza mi día de trabajo'));
tap(document.getElementById('s2'), ()=>send('Dame 5 ideas de negocios con IA'));
tap(document.getElementById('s3'), ()=>send('Explícame machine learning'));
tap(document.getElementById('s4'), ()=>send('Escribe un poema del cosmos'));
tap(document.getElementById('sendbtn'), ()=>{ const t=document.getElementById('inp').value.trim(); if(t) send(t); });
tap(document.getElementById('savebtn'), saveSetup);
tap(document.getElementById('micbtn'), startMic);

document.getElementById('inp').addEventListener('input', function(){ this.style.height='auto'; this.style.height=Math.min(this.scrollHeight,120)+'px'; });
document.getElementById('inp').addEventListener('keydown', function(e){ if(e.key==='Enter'&&!e.shiftKey){e.preventDefault(); const t=this.value.trim(); if(t) send(t);} });

function addMsg(role, text) {
  const w=document.getElementById('welcome');
  if(w) w.remove();
  const chat=document.getElementById('chat');
  const d=document.createElement('div');
  d.className='msg '+role;
  const clean=text.replace(/\\*\\*(.*?)\\*\\*/g,'<strong>$1</strong>').replace(/\\*(.*?)\\*/g,'<em>$1</em>').replace(/\\n/g,'<br>');
  d.innerHTML=\`<div class="av \${role}">\${role==='ai'?'AI':'USR'}</div><div class="mi"><div class="ml">\${role==='ai'?'J.A.R.V.I.S':'TÚ'}</div><div class="bub \${role}">\${clean}</div></div>\`;
  chat.appendChild(d);
  chat.scrollTop=chat.scrollHeight;
}

function showTyping() {
  const w=document.getElementById('welcome'); if(w) w.remove();
  const chat=document.getElementById('chat');
  const d=document.createElement('div'); d.className='msg ai'; d.id='typing';
  d.innerHTML='<div class="av ai">AI</div><div class="mi"><div class="ml">J.A.R.V.I.S</div><div class="bub ai"><div class="typing"><span></span><span></span><span></span></div></div></div>';
  chat.appendChild(d); chat.scrollTop=chat.scrollHeight;
}

function removeTyping() { const e=document.getElementById('typing'); if(e) e.remove(); }

async function send(text) {
  if(busy) return;
  busy=true;
  document.getElementById('inp').value='';
  document.getElementById('inp').style.height='auto';
  tts.cancel();
  addMsg('user', text);
  hist.push({role:'user',content:text});
  showTyping();
  document.getElementById('status-txt').textContent='PROCESANDO...';

  try {
    const r=await fetch(BASE+'/chat',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({system:sysPrompt(),messages:hist,max_tokens:1000})
    });
    const data=await r.json();
    removeTyping();
    const reply=data.content?.[0]?.text;
    if(!reply) throw new Error('Sin respuesta');
    hist.push({role:'assistant',content:reply});
    addMsg('ai',reply);
    speak(reply);
    // Save history
    fetch(BASE+'/memory/fact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({history:'Usuario: "'+text.substring(0,50)+'"'})});
  } catch(e) {
    removeTyping();
    addMsg('ai','Error: '+e.message);
  }
  busy=false;
  document.getElementById('status-txt').textContent='EN LÍNEA';
}

function startMic() {
  if(listening){ rec.stop(); return; }
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ document.getElementById('hint').textContent='❌ Micrófono no soportado'; return; }
  rec=new SR(); rec.lang='es-MX'; rec.continuous=false; rec.interimResults=false;
  rec.onstart=()=>{ listening=true; document.getElementById('micbtn').style.background='rgba(255,107,53,0.3)'; document.getElementById('hint').textContent='🔴 Escuchando...'; };
  rec.onresult=(e)=>{ document.getElementById('inp').value=e.results[0][0].transcript; send(e.results[0][0].transcript); };
  rec.onend=()=>{ listening=false; document.getElementById('micbtn').style.background='rgba(255,107,53,0.1)'; document.getElementById('hint').textContent='🎤 Toca el micrófono para hablar'; };
  rec.onerror=(e)=>{ listening=false; document.getElementById('hint').textContent='❌ '+e.error; };
  tts.cancel();
  rec.start();
}

async function saveSetup() {
  const name=document.getElementById('sname').value.trim();
  if(!name){ alert('Ingresa tu nombre'); return; }
  mem.name=name; mem.job=document.getElementById('sjob').value.trim(); mem.interests=document.getElementById('sints').value.trim();
  await fetch(BASE+'/memory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:mem.name,job:mem.job,interests:mem.interests})});
  document.getElementById('modal').style.display='none';
  document.getElementById('wtitle').textContent='HOLA, '+mem.name.toUpperCase();
  document.getElementById('wmsg').textContent='¿En qué puedo asistirte hoy?';
  setTimeout(()=>speak('Perfecto '+mem.name+'. Soy J.A.R.V.I.S., tu asistente personal. Listo para servirte.'),300);
}

async function init() {
  try {
    const r=await fetch(BASE+'/memory');
    const data=await r.json();
    mem={...mem,...data};
    mem.sessions++;
    await fetch(BASE+'/memory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessions:mem.sessions})});
    if(!mem.name){ document.getElementById('modal').style.display='flex'; }
    else {
      document.getElementById('wtitle').textContent='HOLA, '+mem.name.toUpperCase();
      document.getElementById('wmsg').textContent='Sesión #'+mem.sessions+'. ¿En qué puedo asistirte?';
      setTimeout(()=>speak('Bienvenido de nuevo '+mem.name+'. Sesión '+mem.sessions+' iniciada.'),500);
    }
  } catch(e) {
    document.getElementById('modal').style.display='flex';
  }
}

init();
</script>
</body>
</html>`);
});

app.get("/", (req, res) => res.send("✅ Servidor JARVIS activo — <a href='/app'>Abrir App</a>"));
app.get("/test", (req, res) => { const k=process.env.OPENROUTER_API_KEY; res.json({apiKeyExists:!!k}); });

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor en puerto ${PORT}`));
