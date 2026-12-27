import {NextRequest,NextResponse} from 'next/server';
import {getAdminRequestContext} from '@/lib/admin-auth';
import {CRM_PRIVATE_HEADERS,crmUnauthorizedResponse} from '@/lib/crm-http';
import {currentCrmRelease} from '@/lib/crm-release';
import {appReleaseAnnouncement} from '@/lib/crm-app-releases';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
  const viewer=await getAdminRequestContext(req);if(!viewer)return crmUnauthorizedResponse();
  return NextResponse.json({...currentCrmRelease(),releases:appReleaseAnnouncement().releases},{headers:CRM_PRIVATE_HEADERS});
}
