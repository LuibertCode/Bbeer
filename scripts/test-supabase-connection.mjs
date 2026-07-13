import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createClient } from '@supabase/supabase-js';

function loadEnv(path) {
  const env = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return env;
}

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
const env = loadEnv(envPath);
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error('Puuttuu EXPO_PUBLIC_SUPABASE_URL tai EXPO_PUBLIC_SUPABASE_ANON_KEY .env-tiedostosta.');
  process.exit(1);
}

console.log(`Yhdistetään: ${url}`);

const supabase = createClient(url, anonKey);

// Kysellään taulua jota ei ole olemassa. Toimiva yhteys ja pätevä
// anon-key palauttavat jäsennellyn "relation does not exist" -virheen
// Postgrestilta - se todistaa että pyyntö tavoitti projektin.
// Verkko-/auth-virheet näyttävät erilaiselta.
const { error } = await supabase.from('__connection_test__').select('*').limit(1);

if (!error) {
  console.log('OK: yhteys toimii (kysely onnistui, taulua ei odotettu olevan olemassa).');
  process.exit(0);
}

if (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message)) {
  console.log('OK: yhteys Supabaseen toimii - URL ja anon key ovat kelvollisia.');
  process.exit(0);
}

console.error('EI TOIMI: yhteyttä ei saatu vahvistettua.');
console.error(`Virhe: ${error.message}${error.code ? ` (koodi: ${error.code})` : ''}`);
process.exit(1);
