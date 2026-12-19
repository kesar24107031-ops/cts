import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
const p = new PrismaClient();
async function main() {
  const statuses = [['New','#64748b'],['Contacted','#0ea5e9'],['Interested','#8b5cf6'],['Proposal Sent','#f59e0b'],['Negotiation','#ea580c'],['Converted','#16a34a',true],['Lost','#dc2626',true]] as const;
  for (const [i, s] of statuses.entries())
    await p.leadStatus.upsert({ where: { name: s[0] }, update: {}, create: { name: s[0], color: s[1], sortOrder: i, isFinal: !!s[2] } });
  for (const n of ['Website','Google Search','IndiaMART','TradeIndia','Justdial','Reference','Cold Calling','Email Campaign','WhatsApp','Exhibition / Trade Fair','Existing Customer','Other'])
    await p.leadSource.upsert({ where: { name: n }, update: {}, create: { name: n } });
  const email = process.env.ADMIN_EMAIL ?? 'admin@example.com';
  const pw = process.env.ADMIN_PASSWORD ?? 'ChangeMe@123';
  await p.user.upsert({ where: { email }, update: {}, create: { name: 'Admin', email, role: 'ADMIN', passwordHash: await bcrypt.hash(pw, 12), permissions: [] } });
  console.log(`Seeded. Admin: ${email} / ${pw}`);
}
main().finally(() => p.$disconnect());
