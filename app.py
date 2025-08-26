#!/usr/bin/env python3
import os
import re
import json
import time
import random
import requests
from flask import Flask, render_template, request, jsonify, Response

# ===================== FLASK APP INITIALIZATION =====================
app = Flask(__name__, static_folder='static')

# Nomi API configuration
NOMI_API_URL = "https://api.nomi.ai/v1"

# --- Script Library and Context Detection ---
SCRIPT_LIBRARY = {}
try:
    library_path = os.path.join(os.path.dirname(__file__), "static", "renamed_script_library.json")
    with open(library_path, "r", encoding="utf-8") as f:
        SCRIPT_LIBRARY = json.load(f)
except Exception as e:
    print(f"FATAL: Could not load script library: {e}")

# Keywords to detect the current position from chat history
POSITION_KEYWORDS = {
    "oral": ["oral", "mouth", "throat", "suck", "lick", "head"],
    "doggy": ["doggy", "from behind", "behind", "rear", "on all fours"],
    "cowgirl": ["cowgirl", "on top", "ride", "riding", "reverse"],
    "missionary": ["missionary", "on your back", "on my back", "face to face"],
    "standing": ["standing", "stand", "against the wall", "upright"],
    "spooning": ["spooning", "on our sides", "cuddling", "from the side"],
}

def _detect_position(history: list, default_pos="oral") -> str:
    """Analyzes the last 4 messages to find position keywords."""
    text_to_scan = " ".join(
        [msg.get("content", "") for msg in history[-4:] if isinstance(msg.get("content"), str)]
    ).lower()

    for position, keywords in POSITION_KEYWORDS.items():
        if any(keyword in text_to_scan for keyword in keywords):
            return position
    return default_pos


# ---- User preferences file storage ----
APP_DIR = os.path.dirname(os.path.abspath(__file__))
USER_PREFS_FILE = os.path.join(APP_DIR, "user_prefs.json")

def _read_user_prefs():
    try:
        if not os.path.exists(USER_PREFS_FILE): return {}
        with open(USER_PREFS_FILE, "r", encoding="utf-8") as f: obj = json.load(f)
        return {
            "handy_key": str(obj.get("handy_key", "") or ""),
            "nomi_api_key": str(obj.get("nomi_api_key", "") or ""),
            "nomi_uuid": str(obj.get("nomi_uuid", "") or ""),
            "stroke_min": int(obj.get("stroke_min", 0)),
            "stroke_max": int(obj.get("stroke_max", 100))
        }
    except Exception: return {}

def _write_user_prefs(obj):
    data = {
        "handy_key": str(obj.get("handy_key", "") or ""),
        "nomi_api_key": str(obj.get("nomi_api_key", "") or ""),
        "nomi_uuid": str(obj.get("nomi_uuid", "") or ""),
        "stroke_min": int(obj.get("stroke_min", 0)),
        "stroke_max": int(obj.get("stroke_max", 100))
    }
    with open(USER_PREFS_FILE, "w", encoding="utf-8") as f: json.dump(data, f, indent=2)
    return data

@app.route('/api/user_prefs', methods=['GET','POST'])
def user_prefs():
    if request.method == 'GET':
        return jsonify({"ok": True, "prefs": _read_user_prefs()})
    try:
        payload = request.get_json(force=True, silent=True) or {}
        _write_user_prefs(payload)
        return jsonify({"ok": True, "prefs": _read_user_prefs()})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 400

# Helper function to find a script name in a text reply
def _find_script_in_reply(text: str, available_scripts: list) -> str | None:
    text_lower = text.lower()
    for script_name in available_scripts:
        # Search for the lowercase version of the script name in the lowercased text
        if re.search(r'\b' + re.escape(script_name.lower()) + r'\b', text_lower):
            # Return the original, correctly-cased script name
            return script_name
    return None

# ===================== APP ROUTES =====================

@app.route('/')
def index():
    return render_template('chat.html')

@app.route('/api/get_nomi_avatar')
def get_nomi_avatar():
    prefs = _read_user_prefs()
    nomi_api_key, nomi_uuid = prefs.get("nomi_api_key"), prefs.get("nomi_uuid")
    if not nomi_api_key or not nomi_uuid: return "Nomi credentials not set", 400
    try:
        resp = requests.get(f"{NOMI_API_URL}/nomis/{nomi_uuid}/avatar", headers={"Authorization": nomi_api_key}, stream=True, timeout=10)
        resp.raise_for_status()
        return Response(resp.content, content_type=resp.headers['Content-Type'])
    except requests.exceptions.RequestException as e:
        print(f"Error fetching Nomi avatar: {e}")
        return "Failed to fetch avatar", 502

@app.route('/api/chat', methods=['POST'])
def api_chat():
    data = request.get_json(silent=True) or {}
    history = data.get("history", [])
    user_message = history[-1].get("content", "") if history else ""
    last_script_key = data.get("last_script_key")
    
    prefs = _read_user_prefs()
    nomi_api_key, nomi_uuid = prefs.get("nomi_api_key"), prefs.get("nomi_uuid")
    if not nomi_api_key or not nomi_uuid:
        return jsonify({"reply": "Configuration Error: Please set your Nomi API Key and Nomi UUID.", "script_name": None}), 400

    # --- DYNAMIC MENU LOGIC ---
    current_position = _detect_position(history)
    print(f"Detected position: {current_position}") # For debugging
    
    # Filter scripts to create the context-aware menu
    relevant_scripts = []
    for name, script_data in SCRIPT_LIBRARY.items():
        script_pos = script_data.get("tags", {}).get("position")
        if script_pos == current_position or script_pos == "generic":
            relevant_scripts.append(name)
    
    if not relevant_scripts: # Fallback in case of no matches
        relevant_scripts = list(SCRIPT_LIBRARY.keys())[:10]

    # Add instruction for variety if a previous script was played
    variety_instruction = ""
    if last_script_key and last_script_key in relevant_scripts:
        variety_instruction = f"The last action was '{last_script_key}'. To create variety, please choose a DIFFERENT action from the list this time. "

    # This is the "DJ" instruction for the Nomi
    available_actions_str = ", ".join(f'"{name}"' for name in sorted(relevant_scripts))
    prompt_injection = (
        f"[SYSTEM NOTE: Your role is to be an erotic partner. {variety_instruction}"
        f"In your reply, you MUST choose exactly ONE action from the following list and include its exact name in your narrative response. "
        f"Do not write the list out. Just pick one and use it naturally in a sentence. Available actions: {available_actions_str}]\n\n"
        f"USER: {user_message}"
    )

    headers = {"Authorization": nomi_api_key, "Content-Type": "application/json"}
    payload = {"messageText": prompt_injection}
    
    try:
        resp = requests.post(f"{NOMI_API_URL}/nomis/{nomi_uuid}/chat", headers=headers, json=payload, timeout=60)
        if resp.ok:
            response_data = resp.json()
            nomi_reply_text = response_data.get("replyMessage", {}).get("text", "I'm not sure what to say.")
            found_script_name = _find_script_in_reply(nomi_reply_text, relevant_scripts)
        else:
            error_details = resp.json().get("error", {})
            nomi_reply_text = f"API Error: {error_details.get('type', 'UnknownError')}. Please check your credentials."
            found_script_name = None
    except requests.exceptions.RequestException as e:
        print(f"Error calling Nomi API: {e}")
        nomi_reply_text = "I couldn't connect to the Nomi API. Please check the connection."
        found_script_name = None

    return jsonify({"reply": nomi_reply_text, "script_name": found_script_name})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)