// Reads ad/form routing metadata only. Does not retrieve or send customer data.
require('@next/env').loadEnvConfig(process.cwd());
const fs=require('node:fs');
const secrets=Object.entries(process.env).filter(([k,v])=>/TOKEN|SECRET|KEY|PASSWORD/.test(k)&&v&&v.length>10).map(([,v])=>v);
const clean=value=>secrets.reduce((s,v)=>s.split(v).join('[redacted]'),String(value||'')).slice(0,300);
async function get(path,token){
 const r=await fetch(`https://graph.facebook.com/${process.env.META_GRAPH_VERSION}/${path}`,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(20000)});
 const b=await r.json();if(!r.ok)throw Error(`Meta ${b.error?.code}: ${clean(b.error?.message)}`);return b;
}
(async()=>{
 const pageId=process.env.META_LEAD_PAGE_ID;
 let after='',page;
 for(let i=0;i<10;i++){
  const b=await get('me/accounts?fields=id,name,access_token&limit=100'+(after?'&after='+encodeURIComponent(after):''),process.env.META_LEADS_ACCESS_TOKEN);
  page=b.data.find(p=>p.id===pageId);if(page)break;
  if(!b.paging?.next)break;after=b.paging.cursors?.after;
 }
 if(!page)throw Error('Configured lead Page was not returned');
 const forms=[];after='';
 for(let i=0;i<10;i++){
  const b=await get(`${pageId}/leadgen_forms?fields=id,name,status,created_time,follow_up_action_url,thank_you_page,leads_count&limit=100`+(after?'&after='+encodeURIComponent(after):''),page.access_token);
  forms.push(...b.data);if(!b.paging?.next)break;after=b.paging.cursors?.after;
 }
 const subscriptions=await get(`${pageId}/subscribed_apps?fields=id,name,subscribed_fields&limit=100`,page.access_token);
 const ads=[];after='';
 const filter=encodeURIComponent(JSON.stringify([{field:'effective_status',operator:'IN',value:['ACTIVE']}]));
 for(let i=0;i<5;i++){
  const b=await get(`act_${process.env.META_AD_ACCOUNT_ID}/ads?fields=id,name,effective_status,creative{id,object_story_spec},adset{id,name,destination_type,promoted_object}&filtering=${filter}&limit=100`+(after?'&after='+encodeURIComponent(after):''),process.env.META_ADS_ACCESS_TOKEN);
  for(const ad of b.data||[]){
   const spec=ad.creative?.object_story_spec||{};
   const data=spec.link_data||spec.video_data||{};
   ads.push({id:ad.id,name:ad.name,status:ad.effective_status,creativeId:ad.creative?.id,formId:data.call_to_action?.value?.lead_gen_form_id,
    adset:ad.adset,callToAction:data.call_to_action});
  }
  if(!b.paging?.next)break;after=b.paging.cursors?.after;
 }
 const report={checked:new Date().toISOString(),page:{id:pageId,name:page.name},forms,activeAds:ads,subscriptions:subscriptions.data};
 fs.mkdirSync('reports',{recursive:true});
 fs.writeFileSync('reports/meta-whatsapp-routing-audit.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(clean(e.message));process.exitCode=1;});
