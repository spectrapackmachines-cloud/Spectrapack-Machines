import { NextResponse } from 'next/server';
import { getPostgresPool, usesPostgres } from '@/lib/postgres';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (usesPostgres()) {
    try {
      await getPostgresPool().query('select 1');
    } catch {
      return NextResponse.json({ status: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  }
  return NextResponse.json(
    { status: 'ok', ...(process.env.APP_RELEASE_SHA ? { release: process.env.APP_RELEASE_SHA } : {}) },
    { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } },
  );
}
