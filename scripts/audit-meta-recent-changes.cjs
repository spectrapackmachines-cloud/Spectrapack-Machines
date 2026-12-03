// Read-only metadata audit: no customer lead records, no credentials in output.
require('@next/env').loadEnvConfig(process.cwd());
const fs = require('node:fs');
const secretValues = Object.entries(process.env).filter(([key,value]) => /TOKEN|SECRET|KEY|PASSWORD/.test(key) && value && value.length > 10).map(([,value])=>value);
const clean = value => secretValues.reduce((text,secret)=>text.split(secret).join('[redacted]'),String(value ?? ''));
async function get(path,token=process.env.META_ADS_ACCESS_TOKEN) {
 const response = await fetch(`https://graph.facebook.com/${process.env.META_GRAPH_VERSION}/${path}`,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(20000)});
 const body = await response.json();
 if(!response.ok) throw Error(`Meta ${body.error?.code}: ${clean(body.error?.message)}`);
 return body;
}
(async()=>{
 const since = Math.floor(Date.parse('2026-11-25T18:30:00Z')/1000);
 const changes=[];
 let after='';
 for(let page=0;page<8;page++){
  const result=await get(`act_${process.env.META_AD_ACCOUNT_ID}/activities?fields=event_time,event_type,extra_data,object_id,object_name,translated_event_type&business_id=${process.env.META_BUSINESS_ID}&since=${since}&limit=100${after?'&after='+encodeURIComponent(after):''}`);
  for(const event of result.data||[]){
   if(/creative|lead|whatsapp|notification|ad_run|ad_friendly|create_ad|update_ad|delete_ad/i.test(event.event_type+' '+event.object_name)) changes.push(event);
  }
  if(!result.paging?.next)break;
  after=result.paging.cursors?.after;
 }
 const ad=await get('120247867958900144?fields=id,name,created_time,updated_time,effective_status,creative{id,name,object_story_spec,degrees_of_freedom_spec}');
 const creativeIds=new Set([ad.creative.id]);
 for(const change of changes.filter(item=>item.event_type==='update_ad_creative')) {
  const data=JSON.parse(change.extra_data||'{}');
  for(const value of [...(data.old_value||[]),...(data.new_value||[])]) if(/^\d+$/.test(value))creativeIds.add(value);
 }
 const creatives=await Promise.all([...creativeIds].map(id=>get(`${id}?fields=id,name,object_story_spec,asset_feed_spec,destination_spec,interactive_components_spec,platform_customizations,wamo_whatsapp_identity_spec,page_welcome_message`).catch(error=>({id,error:error.message}))));
 const report={checked:new Date().toISOString(),since:'2026-11-26 00:00 IST',changes,ad,creatives};
 fs.mkdirSync('reports',{recursive:true});
 fs.writeFileSync('reports/meta-recent-changes.json',clean(JSON.stringify(report,null,2)));
 console.log(clean(JSON.stringify({checked:report.checked,creatives:creatives.map(({asset_feed_spec,object_story_spec,...creative})=>({...creative,form:object_story_spec?.link_data?.call_to_action?.value?.lead_gen_form_id}))},null,2)));
})().catch(error=>{console.error(clean(error.message));process.exitCode=1;});
