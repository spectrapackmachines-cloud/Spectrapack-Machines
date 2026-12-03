import { NextRequest,NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { firebaseClientConfig,pushConfigured,registerPushDevice,revokePushDevice } from '@/lib/crm-push';
import { CRM_PRIVATE_HEADERS,crmUnauthorizedResponse,crmOriginResponse,isTrustedCrmMutation,readCrmInput } from '@/lib/crm-http';
import { enforceMappedRateLimit } from '@/lib/rate-limit';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest) {
  if(!await getAdminRequestContext(req))return crmUnauthorizedResponse();
  return NextResponse.json({configured:pushConfigured(),config:pushConfigured()?firebaseClientConfig():null},{headers:CRM_PRIVATE_HEADERS});
}
export async function POST(req:NextRequest) {
  const viewer=await getAdminRequestContext(req);if(!viewer)return crmUnauthorizedResponse();
  if(!isTrustedCrmMutation(req))return crmOriginResponse();
  const limit=await enforceMappedRateLimit(req,'adminWrites');if(limit.limitedResponse)return limit.limitedResponse;
  try {
    const input=await readCrmInput(req,6000);
    if(input.action==='disable'){await revokePushDevice(viewer,input.deviceId);return NextResponse.json({disabled:true},{headers:CRM_PRIVATE_HEADERS});}
    return NextResponse.json(await registerPushDevice(viewer,input),{headers:CRM_PRIVATE_HEADERS});
  } catch {return NextResponse.json({error:'Phone alerts could not be registered. Check Firebase configuration and the mobile push migration.'},{status:503,headers:CRM_PRIVATE_HEADERS});}
}
