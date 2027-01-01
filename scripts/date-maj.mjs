#!/usr/bin/env node
/**
 * date-maj.mjs — écrit src/data/date-maj.json = date du dernier vrai changement du contenu (MASTERFACTORY IV.8.2).
 *
 * Pourquoi (2026-12-10) : 354 sites sur 379 affichaient une date « mis à jour le » posée à la main dans
 * site-config (LAST_UPDATED) et jamais rebougée, alors que leur contenu changeait. Google (consignes du 2026-12-10)
 * classe une date qui ne suit pas le contenu parmi les « fausses dates ». La date vient désormais de git.
 *
 * Lancé avant chaque build (« prebuild »). Dépôt complet : date du dernier commit qui touche src/, data/ ou
 * public/data/, ce fichier et src/styles exclus (un commit de style n'est pas une relecture). Clone superficiel (CI, fetch-depth 1) ou pas de git : on garde la date déjà
 * enregistrée, faute de mieux ; elle a été écrite au dernier build local.
 * Usage : node scripts/date-maj.mjs [--test]
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const FICHIER = 'src/data/date-maj.json';
const sh = (c) => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };

// etaprice : update-data commite chaque jour ouvré data/ (date de relecture, cours BCE) sans changer un montant.
// Ces relectures ne sont pas un changement de page : on ignore data/fx.json et, dans les autres fichiers de data/,
// les commits dont chaque ligne modifiée ne porte qu'une date ou une adresse (generated, readOn, pageUpdated…).
const META = /^[+-]\s*"[^"]+":\s*"(\d{4}-\d\d-\d\d|https?:[^"]*)",?$/;
export const ligneDeFond = (l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l) && !META.test(l.trim());

export function dateGit() {
  if (sh('git rev-parse --is-shallow-repository') !== 'false') return '';
  const dates = [];
  if (existsSync('src')) dates.push(sh(`git log -1 --format=%cs -- src ':!${FICHIER}' ':!src/styles'`));
  if (existsSync('data')) {
    for (const l of sh(`git log --format='%H %cs' -- data ':!data/fx.json'`).split('\n').filter(Boolean)) {
      const [h, d] = l.split(' ');
      if (sh(`git show ${h} -U0 --format= -- data ':!data/fx.json'`).split('\n').some(ligneDeFond)) { dates.push(d); break; }
    }
  }
  return dates.filter(Boolean).sort().pop() ?? '';
}

if (process.argv.includes('--test')) {
  console.assert(!ligneDeFond('+  "generated": "2026-12-10",') && !ligneDeFond('-    "readFrom": "https://x.y/",'), 'date seule comptée comme changement');
  console.assert(ligneDeFond('+      "amount": 23,') && !ligneDeFond('+++ b/data/x.json'), 'montant ignoré');
  const d = dateGit();
  console.assert(d === '' || /^\d{4}-\d\d-\d\d$/.test(d), `date mal formée : ${d}`);
  console.log(`date-maj : ${d || '(pas de git complet ici)'}`);
} else {
  const ancienne = existsSync(FICHIER) ? JSON.parse(readFileSync(FICHIER, 'utf8')).date : '';
  const date = dateGit() || ancienne;
  if (!date) { console.error('date-maj : ni historique git ni date enregistrée'); process.exit(1); }
  mkdirSync('src/data', { recursive: true });
  if (date !== ancienne) writeFileSync(FICHIER, JSON.stringify({ date }) + '\n');
  console.log(`date-maj : ${date}${date === ancienne ? ' (inchangée)' : ''}`);
}
