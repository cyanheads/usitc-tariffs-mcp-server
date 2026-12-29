/**
 * @fileoverview Bound short heading references at numeric labels and range endpoints.
 * @module tests/services/chapter99/containing-headings
 */
import { expect, it } from 'vitest';
import { containingHeadings } from '@/services/chapter99/containing-headings.js';

it('keeps separate tariff lists beside a quota calendar', () => {
  const text = '2007\t2008\t2009\n2011\t2012\t2013. Products: 7207 7208 7209. 12 kg each.';
  expect([...containingHeadings(text, 'note')]).toEqual(['7207', '7208', '7209']);
});

it('keeps a complete heading before a separate quantity', () => {
  expect([...containingHeadings('Heading 7207. 12 kg each.', 'description')]).toEqual(['7207']);
});

it.each([
  'Heading 7207 through heading 7209',
  'Headings 7207 to subheading 7209.11',
  'Heading 8507-60',
  'Heading 8507.60-00',
  'Heading 8507/60',
])('rejects both endpoints and incomplete tokens in %s', (text) => {
  expect([...containingHeadings(text, 'description')]).toEqual([]);
});

it('distinguishes a quantity label from an explicitly named tariff list', () => {
  const text = 'Quotas (kg): 7207 7208 7209. Headings 2007\t2008\t2009.';
  expect([...containingHeadings(text, 'note')]).toEqual(['2007', '2008', '2009']);
});
