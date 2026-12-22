/* Sample data: a made-up hotel booking assistant, 30 days.
   Seeded random numbers, so the sample always gives the same report. */
import type { RawRow } from './parse';

export function makeSampleData(): RawRow[] {
  let seed = 42;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
  const between = (a: number, b: number) => Math.round(a + rand() * (b - a));

  const faqs = [
    'What time is check-in?', 'Is breakfast included?', 'Do you have parking?', 'Is there free wifi?',
    'Can I bring my pet?', 'What is the cancellation policy?', 'How far is the airport?', 'Do you have a pool?',
    'What time is check-out?', 'Is there an airport shuttle?', 'Do you have family rooms?', 'Is the gym open 24 hours?'
  ];
  const features = [
    { name: 'faq', weight: 0.42, model: () => (rand() < 0.7 ? 'claude-opus' : 'claude-haiku'), inTok: [300, 900], outTok: [60, 220], err: 0.01 },
    { name: 'room_availability', weight: 0.28, model: () => 'claude-sonnet', inTok: [3500, 6500], outTok: [150, 400], err: 0.035 },
    { name: 'booking', weight: 0.18, model: () => 'claude-sonnet', inTok: [2500, 4500], outTok: [200, 500], err: 0.07 },
    { name: 'price_quote', weight: 0.12, model: () => 'claude-opus', inTok: [800, 1400], outTok: [100, 350], err: 0.02 }
  ];
  const baseLatency: Record<string, number> = { 'claude-opus': 5200, 'claude-sonnet': 2600, 'claude-haiku': 900 };

  const rows: RawRow[] = [];
  const start = Date.UTC(2026, 10, 1);
  for (let day = 0; day < 30; day++) {
    const perDay = between(1000, 1300);
    for (let i = 0; i < perDay; i++) {
      const r = rand();
      let acc = 0;
      const f = features.find((x) => (acc += x.weight) >= r) || features[0];
      const model = f.model();
      // busier and slower in the evening (18:00 to 22:00)
      const hour = rand() < 0.35 ? between(18, 22) : between(7, 23);
      const ts = new Date(start + day * 864e5 + hour * 36e5 + between(0, 3599) * 1000);
      let out = between(f.outTok[0], f.outTok[1]);
      if (rand() < 0.04) out = between(1500, 3200); // a few very long answers
      const evening = hour >= 18 && hour <= 22 ? 1.7 : 1;
      const failed = rand() < f.err;
      const session = `s${day}-${i}`;
      const bookingArea = f.name !== 'faq';
      const row = (at: Date): RawRow => ({
        timestamp: at.toISOString(),
        model,
        feature: f.name,
        input_tokens: between(f.inTok[0], f.inTok[1]),
        output_tokens: failed ? 0 : out,
        latency_ms: Math.round(baseLatency[model] * evening * (0.7 + rand() * 0.8) + out * 4),
        status: failed ? 'error' : 'success',
        prompt: f.name === 'faq' ? pick(faqs) : f.name + '-' + Math.floor(rand() * 1e9),
        session_id: session,
        // about 1 in 4 answers gets rated; booking answers get more thumbs down (planted problem)
        feedback: rand() < 0.25 ? (rand() < (bookingArea ? 0.3 : 0.06) ? 'down' : 'up') : '',
        booked: f.name === 'booking' ? (rand() < 0.22 ? 'yes' : 'no') : ''
      });
      rows.push(row(ts));
      // 30% of booking-area answers are followed by the guest asking again within a minute (planted problem)
      if (bookingArea && rand() < 0.3) rows.push(row(new Date(ts.getTime() + between(25, 80) * 1000)));
    }
  }
  return rows;
}
