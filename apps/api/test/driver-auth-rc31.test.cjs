const test=require('node:test');const assert=require('node:assert/strict');const {passwordOf,purposeOf,otpDigest,testAllowed}=require('../dist/modules/auth/driver-auth');
test('password confirmation',()=>assert.throws(()=>passwordOf({password:'Abcd123!',confirm_password:'wrong'})));
test('password policy',()=>assert.equal(passwordOf({password:'Abcd123!',confirm_password:'Abcd123!'}),'Abcd123!'));
test('purpose allowlist',()=>assert.throws(()=>purposeOf('staff_reset')));
test('OTP bound to purpose',()=>assert.notEqual(otpDigest('s','i','p','register','123456'),otpDigest('s','i','p','reset','123456')));
test('test OTP unavailable remotely',()=>assert.equal(testAllowed('+959000000001','192.0.2.1'),false));
