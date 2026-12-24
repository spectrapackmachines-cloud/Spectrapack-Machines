import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { isCrmOwnerRole } from '@/lib/crm-types';
import { isCrmUuid } from '@/lib/crm-policy';
import { currentAppRelease } from '@/lib/crm-app-releases';
import { dispatchAppReleasePush } from '@/lib/crm-push';
import { enforceMappedRateLimit } from '@/lib/rate-limit';
import { CRM_PRIVATE_HEADERS, crmUnauthorizedResponse, crmOriginResponse, isTrustedCrmMutation, readCrmInput } from '@/lib/crm-http';

export const dynamic='force-dynamic';
export const maxDuration=60;
export async function POST(req:NextRequest) {
  const viewer=await getAdminRequestContext(req);
  if(!viewer)return crmUnauthorizedResponse();
  if(!isCrmOwnerRole(viewer.role))return NextResponse.json({error:'Administrator access required.'},{status:403,headers:CRM_PRIVATE_HEADERS});
  if(!isTrustedCrmMutation(req))return crmOriginResponse();
  const limit=await enforceMappedRateLimit(req,'adminWrites');if(limit.limitedResponse)return limit.limitedResponse;
  try {
    const input=await readCrmInput(req,1000);
    const release=currentAppRelease('android');
    if(input.releaseId!==release.id || input.cursor!==undefined && !isCrmUuid(input.cursor))return NextResponse.json({error:'Choose the current Android release and a valid continuation.'},{status:400,headers:CRM_PRIVATE_HEADERS});
    const delivery=await dispatchAppReleasePush(input.cursor as string|undefined);
    return NextResponse.json({releaseId:release.id,...delivery,...(!delivery.configured||delivery.failed?{error:'Phone push delivery is unavailable. Check Firebase service credentials and retry failed devices.'}:{})},{status:!delivery.configured||delivery.failed?503:200,headers:CRM_PRIVATE_HEADERS});
  } catch {return NextResponse.json({error:'Update announcement unavailable. Existing lead notifications are unchanged.'},{status:503,headers:CRM_PRIVATE_HEADERS});}
}
