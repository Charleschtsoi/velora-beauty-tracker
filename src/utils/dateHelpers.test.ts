import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ExpirationStatus } from '../types/product.types';
import { formatDate, getDaysUntilExpiration, getExpirationStatus } from './dateHelpers';

function daysFromToday(offsetDays: number): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date;
}

describe('getExpirationStatus', () => {
  it('marks past dates as EXPIRED', () => {
    assert.equal(getExpirationStatus(daysFromToday(-1)), ExpirationStatus.EXPIRED);
    assert.equal(getExpirationStatus(daysFromToday(-45)), ExpirationStatus.EXPIRED);
  });

  it('marks 0 to 30 days ahead as EXPIRING_SOON', () => {
    assert.equal(getExpirationStatus(daysFromToday(0)), ExpirationStatus.EXPIRING_SOON);
    assert.equal(getExpirationStatus(daysFromToday(15)), ExpirationStatus.EXPIRING_SOON);
    assert.equal(getExpirationStatus(daysFromToday(30)), ExpirationStatus.EXPIRING_SOON);
  });

  it('marks 31 to 60 days ahead as WARNING', () => {
    assert.equal(getExpirationStatus(daysFromToday(31)), ExpirationStatus.WARNING);
    assert.equal(getExpirationStatus(daysFromToday(60)), ExpirationStatus.WARNING);
  });

  it('marks more than 60 days ahead as SAFE', () => {
    assert.equal(getExpirationStatus(daysFromToday(61)), ExpirationStatus.SAFE);
    assert.equal(getExpirationStatus(daysFromToday(365)), ExpirationStatus.SAFE);
  });
});

describe('getDaysUntilExpiration', () => {
  it('returns signed integer day deltas relative to today', () => {
    assert.equal(getDaysUntilExpiration(daysFromToday(-3)), -3);
    assert.equal(getDaysUntilExpiration(daysFromToday(0)), 0);
    assert.equal(getDaysUntilExpiration(daysFromToday(14)), 14);
  });
});

describe('formatDate', () => {
  it('formats dates into human-readable US short month format', () => {
    const formatted = formatDate(new Date(2027, 8, 15)); // Sep 15, 2027
    assert.equal(formatted, 'Sep 15, 2027');
  });
});
