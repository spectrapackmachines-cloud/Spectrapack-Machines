import { NextRequest,NextResponse } from 'next/server';
import { resolvePushEvent,refreshPushToken } from '@/lib/crm-push';
import { readCrmInput } from '@/lib/crm-http';
import { CRM_PRIVATE_HEADERS } from '@/lib/crm-http';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest) {
  const key=req.headers.get('authorization')?.replace(/^Bearer /,'') || '';
  try {
    const event=await resolvePushEvent(key,req.nextUrl.searchParams.get('event')||'');
    return event?NextResponse.json(event,{headers:CRM_PRIVATE_HEADERS}):new NextResponse(null,{status:204,headers:CRM_PRIVATE_HEADERS});
  } catch {return new NextResponse(null,{status:503,headers:CRM_PRIVATE_HEADERS});}
}
export async function PUT(req:NextRequest) {
  try {
    const input=await readCrmInput(req,5000),key=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';
    const refreshed=await refreshPushToken(key,input.token);
    return new NextResponse(null,{status:refreshed?204:401,headers:CRM_PRIVATE_HEADERS});
  }catch{return new NextResponse(null,{status:400,headers:CRM_PRIVATE_HEADERS});}
}
