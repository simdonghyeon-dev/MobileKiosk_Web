import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPhoneDisplay, isMobilePhoneNumber } from '../src/services/phone.ts';

test('전화번호 입력을 기존 형식으로 표시한다', () => {
  for (const [input, expected] of [
    ['', ''],
    ['010', '010'],
    ['0101', '010-1'],
    ['0101234', '010-1234'],
    ['01012345', '010-1234-5'],
    ['010-1234-5678', '010-1234-5678'],
    ['010 1234 567890', '010-1234-5678'],
  ]) {
    assert.equal(formatPhoneDisplay(input), expected);
  }
});

test('기존 휴대폰번호 검증 규칙을 유지한다', () => {
  for (const number of ['01012345678', '0111234567', '01612345678', '01912345678']) {
    assert.equal(isMobilePhoneNumber(number), true);
  }
  for (const number of ['', '010123456', '010123456789', '01212345678', '010-1234-5678']) {
    assert.equal(isMobilePhoneNumber(number), false);
  }
});
