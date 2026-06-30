import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  try {
    const { email, source } = await req.json();
    if (!email) return NextResponse.json({ error: 'Email required' }, { status: 400 });

    const supabase = await createServerSupabase();

    await supabase.from('waitlist').upsert(
      { email, source: source || null },
      { onConflict: 'email' }
    );

    try {
      await fetch('https://api.postmarkapp.com/email', {
        method: 'POST',
        headers: {
          'X-Postmark-Server-Token': process.env.POSTMARK_API_KEY || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          From: 'research@quanticle.app',
          To: email,
          Subject: "You're on the Quanticle waitlist",
          TextBody: "Thanks for joining the Quanticle waitlist. We launch July 7, 2026. You'll get early access first.",
        }),
      });
    } catch (e) {
      console.error('Postmark email error:', e);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Waitlist error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
