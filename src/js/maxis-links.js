// Local preview only. A mic gesture authorizes the current group of mutual
// links. Stop capture if membership changes, even during the permission prompt.
(() => {
  "use strict";
  const create=(dialog,send)=>{
    const q=s=>dialog.querySelector(s),list=q("[data-people]"),mic=q("[data-mic]"),note=q("output");
    const peers=new Map();
    let ctx=null,stream=null,source=null,capture=null,worklet=null,epoch=0,pending=false,disposed=false;
    const listen=()=>{
      if(!window.AudioContext)return;
      if(!ctx)ctx=new AudioContext();
      ctx.resume().catch(()=>{if(!disposed)note.textContent="Tap Private voice to resume audio.";});
    };
    const stop=()=>{
      epoch++;pending=false;
      if(capture){capture.port.onmessage=null;capture.disconnect();source.disconnect();capture=source=null;}
      if(stream)for(const t of stream.getTracks())t.stop();
      stream=null;mic.textContent="Turn on mic";mic.setAttribute("aria-pressed","false");
      mic.disabled=!peers.size;
      note.textContent=peers.size?"Mic off. You can still listen.":"Mic off. Link with a guest first.";
    };
    const drop=id=>{
      const p=peers.get(id);if(!p)return;
      p.gain.disconnect();peers.delete(id);stop();
    };
    const hear=({peer,audio,rate})=>{
      const p=peers.get(peer);
      if(!p||ctx.state!=="running")return;
      // Give each speaker a short playout buffer. Drop stale bursts after a stall.
      const now=ctx.currentTime;
      if(p.at>now+.24)return;
      const raw=atob(audio),buffer=ctx.createBuffer(1,2048,rate),samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++){
        const n=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);
        samples[i]=(n>32767?n-65536:n)/32768;
      }
      const voice=ctx.createBufferSource();voice.buffer=buffer;voice.connect(p.gain);
      if(p.at<now)p.at=now+.065;
      voice.start(p.at);p.at+=buffer.duration;
    };
    mic.onclick=async()=>{
      if(stream||pending){stop();return;}
      if(!peers.size)return;
      listen();
      const token=++epoch,peer=[...peers.keys()];
      pending=true;mic.textContent="Cancel";note.textContent="Waiting for microphone permission…";
      try{
        if(!worklet)worklet=ctx.audioWorklet.addModule("/__maxis/capture.js");
        await worklet;
        if(token!==epoch)return;
        const next=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
        if(token!==epoch){next.getTracks().forEach(t=>t.stop());return;}
        stream=next;pending=false;
        stream.getAudioTracks()[0].onended=()=>{if(stream===next)stop();};
        source=ctx.createMediaStreamSource(stream);
        capture=new AudioWorkletNode(ctx,"maxis-capture",{numberOfOutputs:0});
        source.connect(capture);
        let sending=false;
        capture.port.onmessage=async({data})=>{
          if(sending||token!==epoch)return;
          sending=true;
          const audio=btoa(String.fromCharCode(...new Uint8Array(data.buffer)));
          await send("voice",{peer,audio,rate:ctx.sampleRate});
          sending=false;
        };
        mic.textContent="Mute mic";mic.setAttribute("aria-pressed","true");
        note.textContent="Only linked guests can hear you.";
      }catch{
        if(token!==epoch)return;
        stop();worklet=null;note.textContent="Mic unavailable. Check browser permission or keep listening.";
      }
    };
    const update=(id,{mutual,incoming,sent,occupied})=>{
      for(const i of peers.keys())if(!mutual.includes(i))drop(i);
      const focus=document.activeElement?.dataset.guest;
      list.replaceChildren();
      for(const v of occupied){
        if(!v.id||v.id===id)continue;
        const linked=mutual.includes(v.id),asking=incoming.includes(v.id),asked=sent.includes(v.id);
        const row=document.createElement("div"),button=document.createElement("button"),label=document.createElement("span");
        label.textContent=window.BL.maxisStage.label(v.seat)+" · Guest "+v.id;
        button.textContent=linked?"Unlink":asking?"Accept link":asked?"Cancel request":"Request link";
        button.setAttribute("aria-label",button.textContent+" · "+label.textContent);
        button.dataset.guest=v.id;
        button.onclick=()=>{
          if(linked)drop(v.id);
          else if(!asked)listen();
          send(linked||asked?"unlink":"link",{peer:v.id});
        };
        row.append(label,button);
        if(asking){
          const decline=document.createElement("button");decline.textContent="Decline";
          decline.onclick=()=>send("unlink",{peer:v.id});row.append(decline);
        }
        if(linked&&!peers.has(v.id)){
          if(ctx){
            const gain=ctx.createGain();gain.connect(ctx.destination);
            peers.set(v.id,{gain,at:0});stop();
            note.textContent="Linked. You can listen or turn on your mic.";
          }else note.textContent="Voice is unavailable in this browser.";
        }
        list.append(row);
        if(focus===button.dataset.guest)button.focus({preventScroll:true});
      }
      if(!list.childElementCount)list.textContent="No other guests yet. Open the same screening in a second tab to try linking.";
      return incoming.length;
    };
    return {update,hear,mute:stop,resume:()=>{if(ctx)listen();},get active(){return !!stream;},
      dispose:()=>{disposed=true;stop();for(const i of peers.keys())drop(i);ctx?.close();}};
  };
  window.BL.maxisLinks={create};
})();
