let current,ringTimer;const seen=new Set(),sound=document.getElementById('sound');
window.crmAlarm.subscribe(state=>{
 const items=Array.isArray(state.items)?state.items:[];current=items[0];if(!current)return;
 document.getElementById('date').textContent='Scheduled: '+new Date(current.followUp).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST';
 document.getElementById('count').textContent=items.length>1?`${items.length} follow-ups need attention.`:'';
 if(items.some(item=>!seen.has(item.id))){for(const item of items)seen.add(item.id);sound.currentTime=0;void sound.play().catch(()=>{});clearTimeout(ringTimer);ringTimer=setTimeout(()=>sound.pause(),60000);}
});
for(const action of ['open','snooze','dismiss'])document.getElementById(action).addEventListener('click',()=>{if(!current)return;sound.pause();clearTimeout(ringTimer);void window.crmAlarm.act(action,current.id);});
