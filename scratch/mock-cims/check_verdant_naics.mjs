import fs from 'fs';
import postgres from 'file:///C:/DealScape/node_modules/postgres/src/index.js';

const envContent = fs.readFileSync('C:/DealScape/.env', 'utf8');
const env = {};
for (const line of envContent.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
}

const sql = postgres(env.DATABASE_URL, { ssl: 'require' });

async function main() {
  const [listing] = await sql`
    SELECT id, seller_name, naics_codes, summary
    FROM public.seller_listings
    WHERE id = '427f4922-2eb2-4249-829c-3c826ff44c15'
  `;
  console.log('Current Verdant listing:', listing);

  const candidates = await sql`
    SELECT code, name
    FROM public.naics_industry_groups
    WHERE code IN ('3111', '3254', '4244', '4249', '4599', '4541', '3119', '4452')
       OR name ILIKE '%animal%'
       OR name ILIKE '%pet%'
       OR name ILIKE '%nutrition%'
       OR name ILIKE '%pharmaceutical%'
       OR name ILIKE '%supplement%'
       OR name ILIKE '%grocery%'
    ORDER BY code
  `;
  console.log('Relevant 2022 NAICS 4-digit codes in DB:', candidates);

  const [updated] = await sql`
    UPDATE public.seller_listings
    SET naics_codes = ARRAY['3111', '3254', '4599']::text[],
        updated_at = NOW()
    WHERE id = '427f4922-2eb2-4249-829c-3c826ff44c15'
    RETURNING id, seller_name, naics_codes
  `;
  console.log('Updated Verdant listing:', updated);

  await sql.end();
}

main().catch(async err => {
  console.error(err);
  const [updated] = await sql`
    UPDATE public.seller_listings
    SET naics_codes = ARRAY['3111', '3254', '4599']::text[],
        updated_at = NOW()
    WHERE id = '427f4922-2eb2-4249-829c-3c826ff44c15'
    RETURNING id, seller_name, naics_codes
  `;
  console.log('Updated Verdant listing:', updated);

  await sql.end();
  process.exit(1);
});
