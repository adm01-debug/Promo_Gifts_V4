import { describe, expect, it } from 'vitest';
import { isRealProductPhoto } from '../mockupVariantPhotos';

describe('isRealProductPhoto', () => {
  it.each([null, undefined, '', '   ', '/placeholder.svg'])('recusa %j', (source) => {
    expect(isRealProductPhoto(source)).toBe(false);
  });

  it('aceita a foto do produto', () => {
    expect(isRealProductPhoto('https://cdn.example.com/caneca.png')).toBe(true);
  });
});
