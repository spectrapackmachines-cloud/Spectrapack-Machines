// Read-only provider/configuration audit. Never prints tokens or customer records.
require('@next/env').loadEnvConfig(process.cwd());
const { createClient } = require('@supabase/supabase-js');

const secrets=Object.entries(process.env).filter(([k,v])=>/TOKEN|SECRET|KEY|PASSWORD/.test(k)&&v&&v.length>10).map(([,v])=>v);
const clean=value=>secrets.reduce((s,v)=>s.split(v).join('[redacted]'),String(value||'')).slice(0,300);
const graph=async(path,token)=>{
  const r=await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION}/${path}`,{
    headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(15000),redirect:'error'
  });
  const b=await r.json();
  return r.ok?{ok:true,data:b}:{ok:false,http:r.status,error:{code:b.error?.code,subcode:b.error?.error_subcode,message:clean(b.error?.message)}};
};

(async()=>{
 const token=process.env.WHATSAPP_ACCESS_TOKEN;
 const id=process.env.WHATSAPP_PHONE_NUMBER_ID;
 const sender=await graph(`${encodeURIComponent(id) }?fields=display_phone_number,verified_name,quality_rating,code_verification_status`,token);
 if(sender.ok) console.log(JSON.stringify({sender:{...sender.data,display_phone_number:String(sender.data.display_phone_number||'').replace(/\d(?=\D*(?:\d\D*){4})/g,'*')}}));
 else console.log(JSON.stringify({sender}));
 const debug=await graph(`debug_token?input_token=${encodeURIComponent(token)}`,token);
 if(debug.ok){
   const info=debug.data.data||{};
   console.log(JSON.stringify({token:{valid:info.is_valid,scopes:info.scopes,expires_at:info.expires_at}}));
   const targets=[...new Set((info.granular_scopes||[]).filter(s=>s.scope==='whatsapp_business_management').flatMap(s=>s.target_ids||[]))];
   for(const target of targets){
     const templates=await graph(`${target}/message_templates?fields=name,status,language,category,components&limit=100`,token);
     console.log(JSON.stringify(templates.ok?{templateAccount:target,templates:templates.data.data}:{templates}));
   }
 }else console.log(JSON.stringify({tokenDebug:debug}));
 const state=await graph(`${encodeURIComponent(id)}?fields=status,platform_type`,token);
 console.log(JSON.stringify({phoneRegistration:state}));
 const business=process.env.META_BUSINESS_ID;
 // Existing WABA IDs observed in the business's Messaging accounts UI.
 for(const accountId of ['4340183162968051','3909676025919608']){
   const account=await graph(`${accountId}?fields=id,name,account_review_status`,token);
   const phones=await graph(`${accountId}/phone_numbers?fields=id,display_phone_number,verified_name,status,quality_rating,platform_type&limit=100`,token);
   const templates=await graph(`${accountId}/message_templates?fields=name,status,language,category,components&limit=100`,token);
   const subscriptions=await graph(`${accountId}/subscribed_apps`,token);
   console.log(JSON.stringify({accountId,account,phones,templates,subscriptions}));
 }
 if(business){
   const accounts=await graph(`${business}/owned_whatsapp_business_accounts?fields=id,name&limit=100`,token);
   if(accounts.ok){
     for(const account of accounts.data.data||[]){
       const templates=await graph(`${account.id}/message_templates?fields=name,status,language,category,components&limit=100`,token);
       if(templates.ok) console.log(JSON.stringify({account:account.name,templates:templates.data.data}));
       else console.log(JSON.stringify({templates}));
     }
   }else console.log(JSON.stringify({accounts}));
   const clientAccounts=await graph(`${business}/client_whatsapp_business_accounts?fields=id,name&limit=100`,token);
   console.log(JSON.stringify({clientAccounts}));
   for(const key of ['META_ADS_ACCESS_TOKEN','META_LEADS_ACCESS_TOKEN']){
     const candidate=process.env[key];
     if(!candidate||candidate===token)continue;
     const check=await graph(`debug_token?input_token=${encodeURIComponent(candidate)}`,candidate);
     if(!check.ok){console.log(JSON.stringify({credential:key,check}));continue;}
     const scopes=check.data.data?.scopes||[];
     console.log(JSON.stringify({credential:key,valid:check.data.data?.is_valid,scopes}));
     if(scopes.includes('business_management')){
       console.log(JSON.stringify({credential:key,ownedAccounts:await graph(`${business}/owned_whatsapp_business_accounts?fields=id,name&limit=100`,candidate)}));
     }
   }
 }
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL||process.env.SUPABASE_URL;
 const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SERVICE_KEY;
 if(url&&key){
   const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
   for(const [table,selection,filter] of [
     ['crm_whatsapp_outbound','status,created_at',null],
     ['crm_provider_events','kind,status,occurred_at',{provider:'whatsapp'}],
     ['crm_lead_email_notifications','status,created_at',null]
   ]){
     let query=db.from(table).select(selection).order(table==='crm_provider_events'?'occurred_at':'created_at',{ascending:false}).limit(100);
     if(filter)for(const[k,v]of Object.entries(filter))query=query.eq(k,v);
     const {data,error}=await query.abortSignal(AbortSignal.timeout(15000));
     console.log(JSON.stringify({table,error:error?{code:error.code,message:clean(error.message)}:null,
       recent_count:data?.length||0,statuses:(data||[]).reduce((out,r)=>(out[r.status]=(out[r.status]||0)+1,out),{}),
       latest:data?.[0]?.created_at||data?.[0]?.occurred_at||null}));
   }
 }
})().catch(error=>{console.error(clean(error.message));process.exitCode=1;});
