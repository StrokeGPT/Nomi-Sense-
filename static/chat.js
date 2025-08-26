// static/chat.js
console.log('chat.js loaded');

let messages = [], handy, isConnected = false, currentScript = null, loopTimer = null, currentScriptStartTs = 0;
let lastPlayedScriptKey = null; // Stores the key of the last played script
let currentSpeedModifier = 3.0; // Default speed: 3.0 (Level 1)
let userStrokeMin = 0; // User's preferred stroke zone min
let userStrokeMax = 100; // User's preferred stroke zone max

let SCRIPT_LIBRARY = {};

// ===== Session ID =====
function _makeSessionId(){
  if (crypto && crypto.getRandomValues) {
    const b = new Uint8Array(16); crypto.getRandomValues(b);
    return Array.from(b).map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  return 'sid_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}
let SESSION_ID = localStorage.getItem('session_id');
if (!SESSION_ID){ SESSION_ID = _makeSessionId(); localStorage.setItem('session_id', SESSION_ID); }


/* ===================== UI HELPERS ===================== */
function append(role, text, imageUrl = null) {
    const messagesEl = document.getElementById('messages');
    const msgDiv = document.createElement('div');
    msgDiv.className = 'msg ' + role;

    const avatar = document.createElement('img');
    avatar.src = '/api/get_nomi_avatar';
    avatar.onerror = function() { this.onerror=null; this.src='/static/linkle.jpg'; };
    avatar.className = 'avatar';

    if (role === 'user') {
        avatar.style.display = 'none';
    } else {
        msgDiv.classList.add('nomi');
    }
    msgDiv.appendChild(avatar);

    const bubble = document.createElement('div');
    bubble.className = 'bubble';

    const scrollToBottom = () => {
        setTimeout(() => {
            messagesEl.scrollTop = messagesEl.scrollHeight;
        }, 50);
    };

    if (text) {
        bubble.innerHTML += text.replace(/\n/g, '<br>');
    }

    msgDiv.appendChild(bubble);
    messagesEl.appendChild(msgDiv);
    scrollToBottom();
}

function showTyping(on) {
  document.getElementById('typing').style.display = on ? 'block' : 'none';
}

/* ===================== HANDY & SCRIPTING ===================== */

// Adapts a script's position values to fit within the user's custom stroke zone.
function adaptScriptToStrokeZone(script, min, max) {
  if (min === 0 && max === 100) return script;
  if (!script || !script.actions) return script;

  const newScript = JSON.parse(JSON.stringify(script));
  const range = max - min;

  newScript.actions.forEach(action => {
    // Maps the script's 0-100 pos to the user's min-max range
    action.pos = Math.round(min + (action.pos / 100) * range);
  });
  
  return newScript;
}

// Correctly modifies script timing to change playback speed.
function applySpeedModifier(script, modifier) {
  if (!script || !script.actions || modifier === 1.0) return script;
  const newScript = JSON.parse(JSON.stringify(script));
  newScript.actions.forEach(action => {
    action.at = Math.round(action.at * modifier);
  });
  if (newScript.duration_ms) {
      newScript.duration_ms = Math.round(newScript.duration_ms * modifier);
  }
  return newScript;
}

const CROSSFADE_MS = 1200;
const CROSSFADE_STEPS = 18;

// Converts script to the format Handy expects. Our scripts use 0=tip, 100=base.
function toHandyScript(script){
  if (!script || !script.actions) return script;
  const converted = script.actions.map(a => ({ 
      at: Math.max(0, Math.round(a.at)), 
      pos: Math.max(0, Math.min(100, a.pos)) 
  }));
  return { name: script.name || 'converted', actions: converted };
}

function _scriptDuration(s){ if(!s || !s.actions || s.actions.length===0) return 0; const last=s.actions[s.actions.length-1]; return typeof last.at==='number'? last.at : 0; }

function _interpolatePos(script, tMs){
  const dur=_scriptDuration(script); if(dur<=0) return (script && script.actions && script.actions[0])?script.actions[0].pos:50;
  let t=tMs % dur; if(t<0) t+=dur;
  const a=script.actions; let i=0; while(i<a.length-1 && a[i+1].at < t) i++;
  const p0=a[i], p1=a[Math.min(i+1,a.length-1)]; const span=Math.max(1,p1.at-p0.at); const alpha=Math.max(0,Math.min(1,(t-p0.at)/span));
  return Math.round(p0.pos + (p1.pos - p0.pos)*alpha);
}
function _easeInOutCubic(x){ return x<0.5? 4*x*x*x : 1-Math.pow(-2*x+2,3)/2; }
function _buildTransitionScript(fromPos,toPos,ms,steps){
  const n=Math.max(3,steps|0), d=Math.max(120,ms|0); const acts=[];
  for(let i=0;i<n;i++){ const t=Math.round((i/(n-1))*d); const e=_easeInOutCubic(i/(n-1)); const p=Math.round(fromPos + (toPos-fromPos)*e); acts.push({at:t,pos:Math.max(0,Math.min(100,p))}); }
  acts[n-1].at=d; acts[n-1].pos=Math.max(0,Math.min(100,toPos)); return {name:"_xfade",actions:acts};
}

async function playAndLoop(scriptObj) {
  if (!scriptObj || !scriptObj.actions || scriptObj.actions.length === 0) return;
  if (!handy || !isConnected) return;
  currentScript = scriptObj;
  if (loopTimer) clearTimeout(loopTimer);
  try {
    await handy.hsspStop();
    const ready = await handy.setScriptFromData(toHandyScript(scriptObj));
    if (!ready) { append('nomi', '⚠️ Handy rejected the script.'); return; }
    await handy.hsspPlay();
    currentScriptStartTs = performance.now();
    
    let duration = _scriptDuration(scriptObj);
    // If a script has 0 duration (e.g., a single action), set a default loop time to prevent it from stopping.
    if (duration <= 0) {
        duration = 5000; // Default 5 second loop for static positions
    }
    loopTimer = setTimeout(() => { if (currentScript === scriptObj) playAndLoop(scriptObj); }, duration);

  } catch (e) { console.error('Playback failed:', e); append('nomi','⚠️ Playback failed'); }
}

async function playWithCrossfade(nextScript){
  if (!nextScript) return;
  try{
    if(!handy || !isConnected || !currentScript || !currentScript.actions || currentScript.actions.length===0){
      return await playAndLoop(nextScript);
    }
    const now=performance.now(); const tNow=now - (currentScriptStartTs||0);
    const durA=_scriptDuration(currentScript); const remA=Math.max(0, durA - (tNow % Math.max(1,durA)));
    if(remA < 200) return await playAndLoop(nextScript);
    const posA=_interpolatePos(currentScript, tNow);
    const posB0=(nextScript.actions && nextScript.actions[0] && typeof nextScript.actions[0].pos==='number')? nextScript.actions[0].pos : 50;
    if (loopTimer) { clearTimeout(loopTimer); loopTimer = null; }
    await handy.hsspStop();
    const T=_buildTransitionScript(posA,posB0,CROSSFADE_MS,CROSSFADE_STEPS);
    const okT=await handy.setScriptFromData(toHandyScript(T));
    if(!(okT===1 || okT===true)) return await playAndLoop(nextScript);
    await handy.hsspPlay();
    currentScriptStartTs = performance.now();
    setTimeout(()=>{ playAndLoop(nextScript); }, CROSSFADE_MS);
  }catch(e){
    console.error('playWithCrossfade failed:', e);
    return await playAndLoop(nextScript);
  }
}

async function stopAllMotion() {
    if (handy && isConnected) {
        await handy.hsspStop();
    }
    if (loopTimer) clearTimeout(loopTimer);
    loopTimer = null;
    currentScript = null;
    lastPlayedScriptKey = null;
    append('nomi', "Okay, I've stopped.");
}

async function fetchUserPrefs(){
  try {
    const r = await fetch('/api/user_prefs');
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.prefs ? j.prefs : null;
  } catch(e){ return null; }
}
async function persistUserPrefs(p){
  try {
    await fetch('/api/user_prefs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
  } catch(e){ console.error("Could not save preferences:", e); }
}

function setupOnboarding() {
    const overlay = document.getElementById('onboarding-overlay');
    const saveBtn = document.getElementById('onboarding-save');
    
    const handyKeyInput = document.getElementById('onboarding-handyKey');
    const nomiApiKeyInput = document.getElementById('onboarding-nomiApiKey');
    const nomiUuidInput = document.getElementById('onboarding-nomiUuid');
    const strokeMinInput = document.getElementById('onboarding-strokeMin');
    const strokeMaxInput = document.getElementById('onboarding-strokeMax');

    saveBtn.addEventListener('click', async () => {
        const prefs = {
            handy_key: handyKeyInput.value.trim(),
            nomi_api_key: nomiApiKeyInput.value.trim(),
            nomi_uuid: nomiUuidInput.value.trim(),
            stroke_min: parseInt(strokeMinInput.value, 10) || 0,
            stroke_max: parseInt(strokeMaxInput.value, 10) || 100
        };

        if (!prefs.handy_key || !prefs.nomi_api_key || !prefs.nomi_uuid) {
            return alert('Please fill in all credential fields.');
        }

        await persistUserPrefs(prefs);
        document.getElementById('handyKey').value = prefs.handy_key;
        overlay.style.display = 'none';
        location.reload();
    });
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const response = await fetch('/static/renamed_script_library.json');
    SCRIPT_LIBRARY = await response.json();
    console.log(`Loaded ${Object.keys(SCRIPT_LIBRARY).length} scripts.`);
  } catch(e) { 
    console.error("Fatal: Could not load script library.", e); 
    append('nomi', "Error: could not load the script library. The application cannot function.");
    return;
  }

  const connectBtn = document.getElementById('connectBtn');
  const handyKeyInput = document.getElementById('handyKey');
  const sendBtn = document.getElementById('sendBtn');
  const input = document.getElementById('input');
  const stopBtn = document.getElementById('stopBtn');
  const onboardingOverlay = document.getElementById('onboarding-overlay');
  const speedButtons = document.querySelectorAll('.speed-btn');

  // Speed always defaults to level 1 (3.0 modifier) on startup
  currentSpeedModifier = 3.0;

  speedButtons.forEach(btn => {
    // Set active class based on the default
    if (parseFloat(btn.dataset.speed) === currentSpeedModifier) {
        btn.classList.add('active');
    } else {
        btn.classList.remove('active');
    }

    // Add click listeners
    btn.addEventListener('click', () => {
        speedButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentSpeedModifier = parseFloat(btn.dataset.speed);
        localStorage.setItem('speedModifier', currentSpeedModifier);
        const speedLevel = btn.textContent;
        append('nomi', `Okay, playback speed set to level ${speedLevel}.`);
    });
  });

  setupOnboarding();

  const prefs = await fetchUserPrefs();
  if (prefs && prefs.handy_key && prefs.nomi_api_key && prefs.nomi_uuid) {
      handyKeyInput.value = prefs.handy_key;
      userStrokeMin = prefs.stroke_min || 0;
      userStrokeMax = prefs.stroke_max || 100;
      append('nomi', `Welcome back! Scripts will be adapted to your saved stroke range (${userStrokeMin}% - ${userStrokeMax}%).`);
  } else {
      onboardingOverlay.style.display = 'flex';
  }

  connectBtn.addEventListener('click', async () => {
    const key = handyKeyInput.value.trim();
    if (!key) return alert('Enter your Handy key.');
    localStorage.setItem('handyKey', key);
    append('nomi', '🔌 Connecting to Handy…');
    handy = Handy.init({ API: 'https://www.handyfeeling.com/api/handy/v2' });
    try {
      const res = await handy.connect(key);
      isConnected = (res === 1);
      
      if (isConnected) {
        append('nomi', `✅ Handy connected!`);
        document.getElementById('status').textContent = 'Status: Handy Connected!';
        input.disabled = false;
        sendBtn.disabled = false;
      } else {
        document.getElementById('status').textContent = 'Status: Connection Failed.';
        append('nomi', '❌ Connection failed.');
        input.disabled = true;
        sendBtn.disabled = true;
      }
    } catch (e) { 
        console.error(e); 
        document.getElementById('status').textContent = 'Status: Connection Error.'; 
        append('nomi', '❌ Connection error.'); 
    }
  });

  stopBtn.addEventListener('click', stopAllMotion);

  const sendMessage = async () => {
    const text = input.value.trim();
    if (!text || !isConnected) return;
    append('user', text);
    messages.push({ role: 'user', content: text });
    input.value = '';
    showTyping(true);

    try {
      const resp = await fetch('/api/chat', { 
          method: 'POST', 
          headers: { 'Content-Type': 'application/json' }, 
          body: JSON.stringify({ 
              history: messages, 
              session_id: SESSION_ID,
              last_script_key: lastPlayedScriptKey
            }) 
      });
      
      showTyping(false);
      
      if (!resp.ok) {
          const errData = await resp.json();
          append('nomi', `⚠️ ${errData.reply || 'An unknown error occurred.'}`);
          return;
      }

      const data = await resp.json();
      append('nomi', data.reply);
      messages.push({ role: 'assistant', content: data.reply });

      if (isConnected && data.script_name) {
        const scriptToPlay = SCRIPT_LIBRARY[data.script_name];
        if (scriptToPlay) {
            // append('nomi', `<i>(Playing action: ${data.script_name})</i>`); // Removed per user request
            lastPlayedScriptKey = data.script_name; // Remember the key for the next prompt
            let modifiedScript = applySpeedModifier(scriptToPlay, currentSpeedModifier);
            modifiedScript = adaptScriptToStrokeZone(modifiedScript, userStrokeMin, userStrokeMax);
            await playWithCrossfade(modifiedScript);
        } else {
            console.warn(`Script named "${data.script_name}" not found in library.`);
            // append('nomi', `<i>(I wanted to perform an action, but I couldn't find the right one.)</i>`);
        }
      }
    } catch(e) { 
        console.error(e); 
        showTyping(false); 
        append('nomi', '⚠️ Could not send message to the server.'); 
    }
  };

  sendBtn.addEventListener('click', sendMessage);
  input.addEventListener('keydown', (e) => { 
      if (e.key === 'Enter' && !e.shiftKey) { 
          e.preventDefault(); 
          sendMessage(); 
      } 
  });

  input.disabled = !isConnected;
  sendBtn.disabled = !isConnected;
});