import { generateSqlDdl } from './mldToSql';
import type { MeriseProject } from './types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportProjectMarkdown(project: MeriseProject): string {
  const dictMap = new Map(project.dictionary.map((d) => [d.id, d]));
  const lines: string[] = [];

  lines.push(`# ${project.metadata.name}`);
  if (project.metadata.description) lines.push('', project.metadata.description);
  lines.push('', `> Généré par **Merise Studio** — ${new Date().toLocaleDateString('fr-FR')}`, '');

  // 1. Dictionary
  lines.push('## 1. Dictionnaire des données', '');
  if (project.dictionary.length === 0) {
    lines.push('_Aucune entrée dans le dictionnaire._', '');
  } else {
    lines.push('| Code | Libellé | Type | Taille | Nullable | Domaine |');
    lines.push('|---|---|---|---|---|---|');
    for (const d of project.dictionary) {
      const size = d.length ? (d.precision != null ? `${d.length},${d.precision}` : `${d.length}`) : '—';
      lines.push(`| \`${d.code}\` | ${d.label} | ${d.logicalType} | ${size} | ${d.nullable ? 'Oui' : 'Non'} | ${d.domain ?? '—'} |`);
    }
    lines.push('');
  }

  // 2. MCD
  lines.push('## 2. Modèle Conceptuel de Données (MCD)', '');
  lines.push(`- **Entités (${project.mcd.entities.length})** :`);
  for (const e of project.mcd.entities) {
    const attrs = e.attributes
      .map((a) => {
        const entry = dictMap.get(a.dictionaryId);
        const code = entry?.code ?? a.dictionaryId;
        return a.isIdentifier ? `<u>**${code}**</u>` : code;
      })
      .join(', ');
    lines.push(`  - **${e.name}** (\`${e.code}\`) : ${attrs || '_aucun attribut_'}`);
  }
  lines.push(`- **Associations (${project.mcd.associations.length})** :`);
  for (const a of project.mcd.associations) {
    const links = project.mcd.links
      .filter((l) => l.associationId === a.id)
      .map((l) => {
        const ent = project.mcd.entities.find((e) => e.id === l.entityId);
        const card = l.isRelativeIdentifier
          ? `(${l.cardinalityMin},${l.cardinalityMax}) [rel]`
          : `${l.cardinalityMin},${l.cardinalityMax}`;
        return `${ent?.name ?? l.entityId} (${card})`;
      })
      .join(' — ');
    lines.push(`  - **${a.name}** : ${links || '_aucun lien_'}`);
  }
  if (project.mcd.inheritances.length > 0) {
    lines.push(`- **Héritages Merise 2 (${project.mcd.inheritances.length})** :`);
    for (const inh of project.mcd.inheritances) {
      const parent = project.mcd.entities.find((e) => e.id === inh.parentEntityId)?.name ?? inh.parentEntityId;
      const children = inh.childEntityIds
        .map((id) => project.mcd.entities.find((e) => e.id === id)?.name ?? id)
        .join(', ');
      lines.push(`  - **${parent}** → [${children}] (contrainte : \`${inh.constraint}\`, stratégie : \`${inh.mappingStrategy}\`)`);
    }
  }
  lines.push('');

  // 3. MLD
  lines.push('## 3. Modèle Logique de Données (MLD)', '');
  for (const t of project.mld.tables) {
    const cols = t.columns
      .map((c) => {
        const badges = [c.isPrimaryKey ? 'PK' : '', c.isForeignKey ? 'FK' : '', c.isUnique ? 'UQ' : '']
          .filter(Boolean)
          .join(',');
        return `${c.name}${badges ? ` [${badges}]` : ''}`;
      })
      .join(', ');
    lines.push(`- **${t.name}** (${cols})`);
  }
  lines.push('');

  // 4. MPD / SQL
  lines.push(`## 4. Script SQL (MPD — ${project.mpd.dialect.toUpperCase()})`, '');
  lines.push('```sql', generateSqlDdl(project.mld, project.mpd, project.mcd.constraints).trim(), '```', '');

  // 5. MCC
  lines.push('## 5. Modèle Conceptuel de Communication (MCC)', '');
  for (const f of project.mcc.flows) {
    const src = project.mcc.actors.find((a) => a.id === f.sourceActorId)?.name ?? f.sourceActorId;
    const dst = project.mcc.actors.find((a) => a.id === f.targetActorId)?.name ?? f.targetActorId;
    lines.push(`- **${f.number}** : ${src} → ${dst} — *${f.label}*`);
  }
  lines.push('');

  // 6. MCT
  lines.push('## 6. Modèle Conceptuel des Traitements (MCT)', '');
  for (const op of project.mct.operations) {
    lines.push(`- **${op.name}** : ${op.actions.join(' ; ') || '_aucune action_'}`);
  }
  lines.push('');

  // 7. MOT
  lines.push('## 7. Modèle Organisationnel des Traitements (MOT)', '');
  for (const task of project.mot.tasks) {
    const ws = project.mot.workstations.find((w) => w.id === task.workstationId)?.name ?? '—';
    const ph = project.mot.phases.find((p) => p.id === task.phaseId)?.periodLabel ?? '—';
    lines.push(`- **[${ph}] ${task.name}** — Poste : *${ws}*, Mode : \`${task.mode}\``);
  }
  lines.push('');

  return lines.join('\n');
}

export function exportProjectHtml(project: MeriseProject): string {
  const md = exportProjectMarkdown(project);
  const sql = generateSqlDdl(project.mld, project.mpd, project.mcd.constraints);
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(project.metadata.name)} — Dossier Merise</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 960px; margin: 2rem auto; padding: 0 1.5rem; color: #0f172a; line-height: 1.6; }
    h1, h2 { color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.3rem; }
    pre { background: #0f172a; color: #e2e8f0; padding: 1rem; border-radius: 8px; overflow-x: auto; font-size: 0.85rem; }
    table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
    th, td { border: 1px solid #cbd5e1; padding: 0.45rem 0.7rem; text-align: left; font-size: 0.9rem; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <h1>${escapeHtml(project.metadata.name)}</h1>
  <p>${escapeHtml(project.metadata.description || 'Dossier de modélisation Merise complet.')}</p>
  <h2>Dictionnaire des données (${project.dictionary.length})</h2>
  <table>
    <thead><tr><th>Code</th><th>Libellé</th><th>Type</th><th>Nullable</th><th>Domaine</th></tr></thead>
    <tbody>
      ${project.dictionary
        .map(
          (d) =>
            `<tr><td><code>${escapeHtml(d.code)}</code></td><td>${escapeHtml(d.label)}</td><td>${escapeHtml(d.logicalType)}${d.length ? `(${d.length})` : ''}</td><td>${d.nullable ? 'Oui' : 'Non'}</td><td>${escapeHtml(d.domain ?? '—')}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>
  <h2>Script SQL (${escapeHtml(project.mpd.dialect.toUpperCase())})</h2>
  <pre>${escapeHtml(sql)}</pre>
  <h2>Synthèse Markdown complète</h2>
  <pre>${escapeHtml(md)}</pre>
</body>
</html>`;
}
