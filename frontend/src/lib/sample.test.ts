import { describe, expect, it } from 'vitest';
import { checkContent } from './privacyCheck';
import { createSample } from './sample';

describe('例の記事', () => {
  it('子どものお手本になるので、個人情報の指摘が 1 件もない', () => {
    expect(checkContent(createSample())).toEqual([]);
  });
});
