import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY || '');
}

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function POST(req: NextRequest) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
  }

  const stripe = getStripe();
  const body = await req.text();
  const sig = req.headers.get('stripe-signature');

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig || '', process.env.STRIPE_WEBHOOK_SECRET || '');
  } catch (err) {
    return NextResponse.json({ error: 'Webhook signature verification failed' }, { status: 400 });
  }

  try {
    if (event.type === 'customer.subscription.created' || event.type === 'customer.subscription.updated') {
      const subscription = event.data.object as Stripe.Subscription;
      const customer = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer?.id;
      let email = '';
      if (customer) {
        try {
          const cust = await stripe.customers.retrieve(customer);
          if ('email' in cust && cust.email) email = cust.email;
        } catch {}
      }
      const priceId = subscription.items.data[0]?.price?.id;

      const tierMap: Record<string, string> = {
        [process.env.NEXT_PUBLIC_STRIPE_PERSONAL_MONTHLY_PRICE_ID || '']: 'personal',
        [process.env.NEXT_PUBLIC_STRIPE_PERSONAL_ANNUAL_PRICE_ID || '']: 'personal',
      };

      const tier = tierMap[priceId || ''] || 'personal';

      if (email) {
        const supabaseAdmin = getSupabaseAdmin();
        await supabaseAdmin
          .from('profiles')
          .update({ tier })
          .eq('email', email);
      }
    }

    if (event.type === 'payment_intent.succeeded') {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      const email = paymentIntent.receipt_email || '';
      if (email) {
        const supabaseAdmin = getSupabaseAdmin();
        await supabaseAdmin
          .from('profiles')
          .update({ tier: 'personal' })
          .eq('email', email);
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Webhook handler error:', error);
    return NextResponse.json({ error: 'Handler failed' }, { status: 500 });
  }
}
