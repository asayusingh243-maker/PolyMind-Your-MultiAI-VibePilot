(() => {
  'use strict';
  const bridge = () => window.PolyMindVoiceBridge;
  const $ = (id) => document.getElementById(id);
  const state = { mode: 'idle', muted: false, recognition: null, lastSpeech: '', history: [], language: 'en-IN' };
  const supportedRecognition = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const speak = (text) => {
    if (!text || state.muted || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = state.language;
    utterance.rate = 1;
    utterance.onstart = () => setMode('speaking');
    utterance.onend = () => setMode('idle');
    utterance.onerror = () => setMode('idle');
    window.speechSynthesis.speak(utterance);
  };
  const setMode = (mode) => {
    state.mode = mode;
    const status = $('vp-status');
    if (status) {
      status.dataset.state = mode;
      status.textContent = ({ idle:'Ready', listening:'Listening', thinking:'Thinking', speaking:'Speaking' })[mode] || 'Ready';
    }
    const mic = $('vp-mic');
    if (mic) mic.setAttribute('aria-pressed', String(mode === 'listening'));
  };
  const addMessage = (role, text) => {
    const list = $('vp-messages');
    if (!list) return;
    const empty = list.querySelector('.vp-empty'); if (empty) empty.remove();
    const item = document.createElement('div');
    item.className = `vp-message ${role}`;
    const label = document.createElement('small'); label.textContent = role === 'user' ? 'YOU' : 'POLYMIND';
    const body = document.createElement('div'); body.textContent = String(text || '');
    item.append(label, body); list.appendChild(item); list.scrollTop = list.scrollHeight;
  };
  const classify = (text) => {
    const t = text.toLowerCase();
    if (/(generate|build|create|recommend|make).*(stack|tool|pipeline)|stack for|ai stack/.test(t)) return 'stack';
    if (/(review|audit|critique|analy[sz]e).*(workflow|process)|workflow/.test(t)) return 'workflow';
    if (/(improve|rewrite|rescue|optimi[sz]e).*(prompt)|prompt.*(improve|weak|better)/.test(t)) return 'prompt';
    if (/(help|what can you do|commands)/.test(t)) return 'help';
    return 'chat';
  };
  const run = async (text) => {
    const clean = text.trim(); if (!clean) return;
    addMessage('user', clean); state.history.push({ role:'user', parts:[{text:clean}] });
    setMode('thinking');
    try {
      const intent = classify(clean);
      let result;
      if (intent === 'stack') result = await bridge()?.runStack(clean);
      else if (intent === 'workflow') result = bridge()?.runWorkflowAudit(clean);
      else if (intent === 'prompt') result = bridge()?.runPromptRescue(clean);
      else if (intent === 'help') result = { title:'VoicePilot help', text:'Try: “Generate an AI stack for my SaaS”, “Audit this workflow: research in ChatGPT, then copy code into VS Code”, or “Improve this prompt: build me a dashboard”. You can also ask a general question; Gemini conversation requires your API key in PolyMind settings.' };
      else result = await bridge()?.chat(clean, state.history.slice(0,-1));
      const answer = result?.text || 'I could not complete that request. Please try a more specific instruction.';
      addMessage('assistant', answer);
      state.history.push({ role:'model', parts:[{text:answer}] });
      state.lastSpeech = answer;
      speak(answer);
      if (state.mode !== 'speaking') setMode('idle');
    } catch (error) {
      const message = error?.message || 'Something went wrong while processing that request.';
      addMessage('assistant', message); setMode('idle');
    }
  };
  const startListening = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { addMessage('assistant','Speech recognition is not available in this browser. Please use the text box below.'); return; }
    if (state.recognition) { try { state.recognition.stop(); } catch (_) {} }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    const rec = new Recognition(); state.recognition = rec;
    rec.lang = state.language; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let finalText = '';
    rec.onstart = () => setMode('listening');
    rec.onresult = (event) => {
      let interim = '';
      for (let i=event.resultIndex;i<event.results.length;i++) {
        const part = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) finalText += part; else interim += part;
      }
      const live = $('vp-live'); if (live) live.textContent = interim ? `Hearing: ${interim}` : '';
    };
    rec.onerror = (event) => { setMode('idle'); if (event.error !== 'no-speech' && event.error !== 'aborted') addMessage('assistant',`Microphone issue: ${event.error}. You can type instead.`); };
    rec.onend = () => { const live=$('vp-live'); if(live) live.textContent=''; if(finalText.trim()) run(finalText); else setMode('idle'); };
    try { rec.start(); } catch (_) { setMode('idle'); addMessage('assistant','Could not start the microphone. Check browser microphone permission.'); }
  };
  const stopListening = () => { try { state.recognition?.stop(); } catch (_) {} setMode('idle'); };
  const openPanel = () => { $('polymind-voicepilot')?.classList.add('vp-open'); $('vp-launcher')?.setAttribute('aria-expanded','true'); };
  const closePanel = () => { stopListening(); window.speechSynthesis?.cancel(); $('polymind-voicepilot')?.classList.remove('vp-open'); $('vp-launcher')?.setAttribute('aria-expanded','false'); };
  const buildUI = () => {
    const launcher = document.createElement('button');
    launcher.id='polymind-voicepilot-launcher'; launcher.type='button'; launcher.innerHTML='<span class="vp-dot"></span><span>VoicePilot</span>'; launcher.setAttribute('aria-expanded','false');
    launcher.addEventListener('click',()=>{openPanel();});
    const panel=document.createElement('section'); panel.id='polymind-voicepilot'; panel.setAttribute('aria-label','PolyMind VoicePilot assistant');
    panel.innerHTML=`
      <header class="vp-head"><div class="vp-brand"><div class="vp-orb" aria-hidden="true"></div><div><strong>PolyMind VoicePilot</strong><div class="vp-sub">Your voice-powered development companion</div></div></div><button class="vp-iconbtn" id="vp-close" aria-label="Close VoicePilot">✕</button></header>
      <div class="vp-toolbar"><select id="vp-language" aria-label="Speech language"><option value="en-IN">English (India)</option><option value="hi-IN">हिन्दी</option><option value="en-US">English (US)</option></select><button class="vp-iconbtn" id="vp-clear">Clear chat</button></div>
      <div class="vp-status" id="vp-status" data-state="idle">Ready</div><div class="vp-sub" id="vp-live" style="padding:0 16px;min-height:14px"></div>
      <div class="vp-messages" id="vp-messages"><div class="vp-empty"><strong>Let's build something intelligent.</strong>Ask PolyMind to create an AI stack, critique a workflow, or improve a prompt.</div></div>
      <div class="vp-controls"><div class="vp-inputrow"><input id="vp-input" type="text" placeholder="Speak or type your development task…" autocomplete="off"><button class="vp-send" id="vp-send">Send</button><button class="vp-mic" id="vp-mic" aria-label="Start voice input" title="Start voice input">🎙</button></div>
      <div class="vp-actions"><button class="vp-iconbtn" id="vp-pause">Pause</button><button class="vp-iconbtn" id="vp-replay">Replay</button><button class="vp-iconbtn" id="vp-mute">Mute speech</button></div>
      <div class="vp-note">${supportedRecognition ? 'Voice input uses your browser speech-recognition service; availability and language accuracy vary by browser.' : 'Voice input is not supported in this browser. Typed commands remain available.'} Conversation is kept in this page session only and is not saved by VoicePilot.</div></div>`;
    document.body.append(launcher,panel);
    $('vp-close').addEventListener('click',closePanel);
    $('vp-send').addEventListener('click',()=>{const input=$('vp-input');const value=input.value;input.value='';run(value);});
    $('vp-input').addEventListener('keydown',e=>{if(e.key==='Enter')$('vp-send').click();});
    $('vp-mic').addEventListener('click',()=>state.mode==='listening'?stopListening():startListening());
    $('vp-language').addEventListener('change',e=>{state.language=e.target.value;});
    $('vp-pause').addEventListener('click',e=>{
      if (!window.speechSynthesis) return;
      if (window.speechSynthesis.paused) { window.speechSynthesis.resume(); e.currentTarget.textContent='Pause'; }
      else if (window.speechSynthesis.speaking) { window.speechSynthesis.pause(); e.currentTarget.textContent='Resume'; }
    });
    $('vp-replay').addEventListener('click',()=>speak(state.lastSpeech));
    $('vp-mute').addEventListener('click',e=>{state.muted=!state.muted;if(state.muted)window.speechSynthesis?.cancel();e.currentTarget.textContent=state.muted?'Unmute speech':'Mute speech';});
    $('vp-clear').addEventListener('click',()=>{stopListening();window.speechSynthesis?.cancel();state.history=[];$('vp-messages').replaceChildren();const empty=document.createElement('div');empty.className='vp-empty';empty.innerHTML='<strong>Conversation cleared.</strong>Your next request starts a fresh session.';$('vp-messages').append(empty);});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel.classList.contains('vp-open'))closePanel();});
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildUI,{once:true});else buildUI();
})();
