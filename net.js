export async function request(url, body, timeout=4500){
  const response = await fetch(url, {
    cache:'no-store', signal:AbortSignal.timeout(timeout),
    ...(body === undefined ? {} : {
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
    })
  });
  const value = await response.json();
  if(!response.ok)throw Object.assign(new Error(value.error || '请求失败'),{status:response.status});
  return value;
}

export function watchState(url, onState, onDisconnect=()=>{}){
  const stream=new EventSource(url);
  let first=true;
  stream.onopen=()=>{first=true};
  stream.onmessage=event=>{
    onState(JSON.parse(event.data),first);
    first=false;
  };
  stream.onerror=onDisconnect;
  return ()=>stream.close();
}

export function inputSender(currentToken, readInput, seatLost){
  // Keep movement alive while a key is held. Changes can wake the sender immediately.
  const heartbeat=240, minimumGap=20;
  let timer, sending=false, pending=false, nextSend=0, retry=null;

  function schedule(delay){
    clearTimeout(timer);
    timer=setTimeout(send,delay);
  }

  async function send(){
    const token=currentToken();
    if(!token){retry=null;return}
    const retrying=retry?.body.token===token;
    const sample=retrying ? retry : {
      body:{...readInput(),token,ack:true}, created:performance.now(), retried:false
    };
    retry=null;
    sending=true;
    if(!retrying)pending=false;
    nextSend=performance.now()+minimumGap;
    const soon=()=>Math.max(0,nextSend-performance.now());
    try{
      await request('/api/input',sample.body,1200);
    }catch(error){
      if(currentToken()!==token)return;
      if(error.status===401)seatLost(error);
      else if(!error.status&&!sample.retried&&performance.now()-sample.created<300&&
              (sample.body.attack||sample.body.dash||sample.body.skill)){
        // Retrying with the same sequence cannot apply an action twice.
        retry={...sample,retried:true};
      }
    }finally{
      sending=false;
      if(currentToken())schedule(retry?80:pending?soon():heartbeat);
    }
  }

  return ()=>{
    pending=true;
    if(!sending)schedule(Math.max(0,nextSend-performance.now()));
  };
}

