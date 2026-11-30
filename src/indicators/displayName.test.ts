import { describe, expect, it } from 'vitest';
import { nameWithShortText } from './displayName';

describe('nameWithShortText', () => {
  it('名稱裡已經有簡稱就不重複', () => {
    expect(nameWithShortText({ name: '趨向指標（DMI／ADX）', shortName: 'DMI' })).toBe('趨向指標（DMI／ADX）');
  });
  it('名稱以括號結尾時併進同一個括號', () => {
    expect(nameWithShortText({ name: '變動率指標（含動量 MTM）', shortName: 'ROC' })).toBe('變動率指標（含動量 MTM、ROC）');
  });
  it('一般情況加括號', () => {
    expect(nameWithShortText({ name: '心理線', shortName: 'PSY' })).toBe('心理線（PSY）');
  });
});
