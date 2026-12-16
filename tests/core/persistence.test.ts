import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { createEmptyProject, serializeProject, parseProjectJson } from '../../src/core/persistence';
import { createSampleProject } from '../../src/core/sampleProject';

describe('persistence & sampleProject', () => {
  it('round-trips a sample project through JSON serialization', () => {
    const sample = createSampleProject();
    expect(sample.schemaVersion).toBe(1);
    expect(sample.dictionary.length).toBeGreaterThan(5);
    expect(sample.mcd.entities.length).toBeGreaterThanOrEqual(4);
    expect(sample.mcd.inheritances.length).toBeGreaterThanOrEqual(1);
    expect(sample.mcc.actors.length).toBeGreaterThanOrEqual(2);
    expect(sample.mct.operations.length).toBeGreaterThanOrEqual(1);
    expect(sample.mot.tasks.length).toBeGreaterThanOrEqual(1);

    const parsed = parseProjectJson(serializeProject(sample));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.metadata.name).toBe(sample.metadata.name);
      expect(parsed.project.mcd.entities.length).toBe(sample.mcd.entities.length);
    }
  });

  it('rejects malformed JSON and unsupported schemaVersion cleanly in French', () => {
    const badJson = parseProjectJson('{not-json');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.error).toMatch(/JSON/i);

    const badVersion = parseProjectJson(
      JSON.stringify({ ...createEmptyProject(), schemaVersion: 99 })
    );
    expect(badVersion.ok).toBe(false);
    if (!badVersion.ok) expect(badVersion.error).toMatch(/version/i);
  });

  it('rejects missing required sections in project JSON', () => {
    const missing = parseProjectJson(JSON.stringify({ schemaVersion: 1, metadata: {} }));
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toMatch(/incomplet|manquant/i);
  });

  it('rejects partially corrupted nested structures when top-level keys exist', () => {
    const hollow = parseProjectJson(
      JSON.stringify({
        schemaVersion: 1,
        metadata: {},
        dictionary: [],
        mcd: {},
        mld: {},
        mpd: {},
        mcc: {},
        mct: {},
        mot: {},
      })
    );
    expect(hollow.ok).toBe(false);
    if (!hollow.ok) expect(hollow.error).toMatch(/invalide|incomplet|corrompu/i);
  });

  it('round-trips pinned flags in .merise.json and loads legacy files without pinned cleanly', () => {
    const sample = createSampleProject();
    sample.mcd.entities[0].pinned = true;
    sample.mld.tables[0].pinned = true;

    const parsed = parseProjectJson(serializeProject(sample));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.project.mcd.entities[0].pinned).toBe(true);
      expect(parsed.project.mld.tables[0].pinned).toBe(true);
      expect(parsed.project.mcd.entities[1].pinned).toBeUndefined();
    }

    // Legacy .merise.json file created before the pinned field existed
    const legacyRaw = fs.readFileSync(path.resolve(__dirname, '../../dalsav-td.merise.json'), 'utf8');
    const legacyParsed = parseProjectJson(legacyRaw);
    expect(legacyParsed.ok).toBe(true);
    if (legacyParsed.ok) {
      expect(legacyParsed.project.mcd.entities.every((e) => !e.pinned)).toBe(true);
    }
  });
});
