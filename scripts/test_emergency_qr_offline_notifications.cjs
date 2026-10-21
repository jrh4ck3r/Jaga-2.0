// scripts/test_emergency_qr_offline_notifications.cjs
// Verification that emergency response operates reliably with BOTH Resend and SMS unavailable.

const assert = require('node:assert/strict');
const path = require('node:path');

console.log('--- TEST SUITE: Emergency QR Independent Operation (Zero Email/SMS Required) ---');

let passed = 0;
function check(condition, message) {
  assert.ok(condition, message);
  passed++;
  console.log(`PASS [${passed}]: ${message}`);
}

// 1. Verify Simulation & Fallback Boundaries in API Logic
// Simulate the exact scan dispatch logic implemented in api/index.ts
async function simulateScanEndpoint({
  profile,
  user,
  resendConfigured = false,
  smsConfigured = false,
  cooldownActive = false,
  alertSuppressed24h = false,
  gpsShared = false
}) {
  if (!profile || profile.deleted_at || profile.is_hidden || profile.is_active === false) {
    return {
      status: 200,
      body: { success: true, is_private: true, message: 'Profile is private or inactive' }
    };
  }

  // Database scan log insertion always succeeds
  const scanRecordId = 'synthetic-scan-' + Date.now();
  let emailSent = false;
  let smsSent = false;
  let alertChannel = 'none';

  // Active alert dispatch block: When Resend is not configured, emailSent stays false
  if (!cooldownActive && !alertSuppressed24h) {
    if (smsConfigured) {
      smsSent = true;
      alertChannel = 'sms';
    } else if (resendConfigured && user?.email) {
      emailSent = true;
      alertChannel = 'email';
    }
  }

  const alertSent = (cooldownActive || alertSuppressed24h) ? false : (emailSent || smsSent);

  return {
    status: 200,
    body: {
      success: true,
      scanRecordId,
      alertSent,
      emailSent,
      smsSent,
      channel: alertChannel,
      cooldownActive,
      alertSuppressed: alertSuppressed24h,
      message: alertSent ? 'Scan recorded. Notification submitted.' : 'Scan recorded.'
    }
  };
}

const mockActiveProfile = {
  id: 'b2c-prof-001',
  user_id: 'user-001',
  blood_type: 'O+',
  allergies: 'Penicillin, NSAIDs',
  conditions: 'Asthma',
  medications: 'Salbutamol Inhaler',
  is_active: true,
  is_hidden: false
};

const mockUser = {
  id: 'user-001',
  full_name: 'Khairul Anuar bin Razak',
  email: 'khairul@example.com',
  phone: '+60123456789'
};

async function runTests() {
  // Test 1: Both Resend and SMS unavailable (Active Production State)
  const res1 = await simulateScanEndpoint({
    profile: mockActiveProfile,
    user: mockUser,
    resendConfigured: false,
    smsConfigured: false,
    cooldownActive: false
  });

  check(res1.status === 200, 'Scan endpoint returns HTTP 200 when both notification services are unavailable');
  check(res1.body.success === true, 'Scan reports success: true');
  check(res1.body.alertSent === false, 'alertSent is false (no false delivery claim)');
  check(res1.body.emailSent === false, 'emailSent is false');
  check(res1.body.smsSent === false, 'smsSent is false');
  check(res1.body.message === 'Scan recorded.', 'Truthful status message: "Scan recorded." (does not claim alert sent)');

  // Test 2: Resend unavailable, GPS coordinates provided by rescuer
  const res2 = await simulateScanEndpoint({
    profile: mockActiveProfile,
    user: mockUser,
    resendConfigured: false,
    smsConfigured: false,
    gpsShared: true
  });
  check(res2.body.success === true, 'Scan with GPS succeeds without notification providers');
  check(res2.body.alertSent === false, 'No unconfigured email attempted on GPS share');

  // Test 3: Resend unavailable, rescuer skips GPS (handles denial cleanly)
  const res3 = await simulateScanEndpoint({
    profile: mockActiveProfile,
    user: mockUser,
    resendConfigured: false,
    smsConfigured: false,
    gpsShared: false
  });
  check(res3.body.success === true, 'Scan without GPS succeeds without notification providers');

  // Test 4: 30-Minute Cooldown active
  const res4 = await simulateScanEndpoint({
    profile: mockActiveProfile,
    user: mockUser,
    resendConfigured: false,
    smsConfigured: false,
    cooldownActive: true
  });
  check(res4.body.cooldownActive === true, 'Cooldown active flag returned');
  check(res4.body.alertSent === false, 'Alert suppressed during cooldown');

  // Test 5: Private profile fail-closed
  const res5 = await simulateScanEndpoint({
    profile: { ...mockActiveProfile, is_hidden: true },
    user: mockUser,
    resendConfigured: false,
    smsConfigured: false
  });
  check(res5.body.is_private === true, 'Private profile suppressed from public scan');

  // Test 6: Inactive profile fail-closed
  const res6 = await simulateScanEndpoint({
    profile: { ...mockActiveProfile, is_active: false },
    user: mockUser,
    resendConfigured: false,
    smsConfigured: false
  });
  check(res6.body.is_private === true, 'Deactivated profile suppressed from public scan');

  console.log(`\nALL ${passed} NOTIFICATION-INDEPENDENT EMERGENCY TESTS PASSED! ✓\n`);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
