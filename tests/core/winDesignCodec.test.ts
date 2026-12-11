import { describe, it, expect } from 'vitest';
import fs from 'fs';
import {
  parseWinDesignWorkspace,
  exportWinDesignWorkspace,
  importWinDesignMcd,
  importWinDesignMlr,
  exportWinDesignMcd,
  exportWinDesignMlr,
} from '../../src/core/winDesignCodec';
import { createSampleProject } from '../../src/core/sampleProject';

const IUT_MCD_SAMPLE =
  'C:\\Users\\cleme\\.gemini\\antigravity\\brain\\92969f2c-a503-4fe6-bf9b-040e476ebcce\\scratch\\ws_samples\\ws\\MCD1.MCD.bak';
const IUT_MLR_SAMPLE =
  'C:\\Users\\cleme\\.gemini\\antigravity\\brain\\92969f2c-a503-4fe6-bf9b-040e476ebcce\\scratch\\ws_samples\\ws\\MLR1.mlr';

describe('winDesignCodec (.WS, .MCD, .MLR)', () => {
  it('exports and parses WinDesign .WS workspace text format', () => {
    const ws = exportWinDesignWorkspace('TD1', [
      { filename: 'MCD1.mcd', label: 'MCD1' },
      { filename: 'MLR1.mlr', label: 'MLR1' },
    ]);
    expect(ws).toContain('@vernum 3');
    expect(ws).toContain('@code WD_WORKSPACE');
    expect(ws).toContain('@nom "TD1"');
    expect(ws).toContain('@f "MCD1.mcd" @n "MCD1" @o');

    const parsed = parseWinDesignWorkspace(ws);
    expect(parsed.name).toBe('TD1');
    expect(parsed.files).toHaveLength(2);
    expect(parsed.files[0].filename).toBe('MCD1.mcd');
  });

  it('round-trips a MeriseProject through binary .MCD ZIP/MFC export and import', () => {
    const sample = createSampleProject();
    const bytes = exportWinDesignMcd(sample);
    // PKZip magic
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const imported = importWinDesignMcd(bytes, 'sample.mcd');
    expect(imported.mcd.entities.length).toBe(sample.mcd.entities.length);
    expect(imported.mcd.associations.length).toBe(sample.mcd.associations.length);
    expect(imported.mcd.links.length).toBe(sample.mcd.links.length);
    expect(imported.mcd.entities.some((e) => e.name === 'Client')).toBe(true);
    expect(imported.mcd.associations.some((a) => a.name === 'Contenir')).toBe(true);
  });

  it('round-trips a MeriseProject through binary .MLR ZIP/MFC export and import', () => {
    const sample = createSampleProject();
    const bytes = exportWinDesignMlr(sample);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const imported = importWinDesignMlr(bytes, 'sample.mlr');
    expect(imported.mld.tables.length).toBe(sample.mld.tables.length);
    expect(imported.mld.tables.some((t) => t.name === 'client')).toBe(true);
    expect(imported.mld.tables.some((t) => t.name === 'contenir')).toBe(true);
  });

  it('imports real IUT WinDesign MCD1.MCD.bak and MLR1.mlr samples accurately', () => {
    if (fs.existsSync(IUT_MCD_SAMPLE)) {
      const mcdBytes = new Uint8Array(fs.readFileSync(IUT_MCD_SAMPLE));
      const proj = importWinDesignMcd(mcdBytes, 'MCD1.mcd');
      expect(proj.mcd.entities.length).toBeGreaterThanOrEqual(8);
      expect(proj.mcd.entities.some((e) => e.name === 'TDR_CENTRE')).toBe(true);
      expect(proj.mcd.entities.some((e) => e.name === 'TDR_EPREUVE')).toBe(true);
      expect(proj.mcd.associations.some((a) => a.name === 'TDR_PARTICIPER')).toBe(true);
      // Verify relative identifier on FK_TDR_EPREUVE_DISCIPLINE was recovered!
      expect(proj.mcd.links.some((l) => l.isRelativeIdentifier)).toBe(true);
    }

    if (fs.existsSync(IUT_MLR_SAMPLE)) {
      const mlrBytes = new Uint8Array(fs.readFileSync(IUT_MLR_SAMPLE));
      const proj = importWinDesignMlr(mlrBytes, 'MLR1.mlr');
      expect(proj.mld.tables.length).toBeGreaterThanOrEqual(8);
      expect(proj.mld.tables.some((t) => t.name.toLowerCase() === 'tdr_epreuve')).toBe(true);
    }
  });
});
