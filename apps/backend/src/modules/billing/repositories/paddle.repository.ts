export interface PaddleSubscriptionRecord {
  eventId: string;
  eventType: string;
  subscriptionId: string;
  occurredAt: string;
  receivedAt: number;
  artisanId: string;
  paddleCustomerId: string | null;
  priceId: string;
  plan: "professional" | "premium";
  status: string;
  currencyCode: string;
  unitAmount: string;
  billingInterval: string;
  billingFrequency: number;
  currentPeriodStartsAt: string | null;
  currentPeriodEndsAt: string | null;
  scheduledChangeAction: string | null;
  scheduledChangeEffectiveAt: string | null;
}

export async function persistPaddleSubscription(
  db: D1Database,
  record: PaddleSubscriptionRecord,
): Promise<boolean> {
  const result = await db.batch([
    db.prepare(
      "INSERT OR IGNORE INTO paddle_webhook_events(event_id,event_type,paddle_subscription_id,occurred_at,received_at) VALUES(?,?,?,?,?)",
    ).bind(record.eventId, record.eventType, record.subscriptionId, record.occurredAt, record.receivedAt),
    db.prepare(
      `INSERT INTO artisan_subscriptions(
        paddle_subscription_id,artisan_id,paddle_customer_id,paddle_price_id,plan,status,currency_code,unit_amount,
        billing_interval,billing_frequency,current_period_starts_at,current_period_ends_at,scheduled_change_action,
        scheduled_change_effective_at,last_event_occurred_at,created_at,updated_at
      )
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
      WHERE changes() = 1
      ON CONFLICT(paddle_subscription_id) DO UPDATE SET
        artisan_id=excluded.artisan_id,
        paddle_customer_id=excluded.paddle_customer_id,
        paddle_price_id=excluded.paddle_price_id,
        plan=excluded.plan,
        status=excluded.status,
        currency_code=excluded.currency_code,
        unit_amount=excluded.unit_amount,
        billing_interval=excluded.billing_interval,
        billing_frequency=excluded.billing_frequency,
        current_period_starts_at=excluded.current_period_starts_at,
        current_period_ends_at=excluded.current_period_ends_at,
        scheduled_change_action=excluded.scheduled_change_action,
        scheduled_change_effective_at=excluded.scheduled_change_effective_at,
        last_event_occurred_at=excluded.last_event_occurred_at,
        updated_at=excluded.updated_at
      WHERE excluded.last_event_occurred_at >= artisan_subscriptions.last_event_occurred_at`,
    ).bind(
      record.subscriptionId,
      record.artisanId,
      record.paddleCustomerId,
      record.priceId,
      record.plan,
      record.status,
      record.currencyCode,
      record.unitAmount,
      record.billingInterval,
      record.billingFrequency,
      record.currentPeriodStartsAt,
      record.currentPeriodEndsAt,
      record.scheduledChangeAction,
      record.scheduledChangeEffectiveAt,
      record.occurredAt,
      record.receivedAt,
      record.receivedAt,
    ),
    db.prepare(
      "UPDATE paddle_webhook_events SET processed_at = ? WHERE event_id = ? AND processed_at IS NULL",
    ).bind(record.receivedAt, record.eventId),
  ]);

  return Number(result[0]?.meta?.changes ?? 0) === 1;
}
