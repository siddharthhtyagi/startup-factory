import { appFeatures, checkPledgeGate } from './free-tier.ts';

// Release gate for CI: exits non-zero when a pledged free feature is gated behind payment.
try {
  checkPledgeGate(appFeatures);
  console.log('pledge gate passed: every pledged free feature is still free');
} catch (err) {
  console.error(String(err));
  process.exitCode = 1;
}
