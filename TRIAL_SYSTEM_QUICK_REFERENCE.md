# 🚀 Trial System Quick Reference

Quick reference for developers working with the trial system.

---

## 📦 COMPONENTS

### `useTrialStatus()` Hook
```typescript
import { useTrialStatus } from '../hooks/useTrialStatus';

const {
  status,           // Current trial/subscription status
  loading,          // Loading state
  error,            // Error message
  refreshStatus,    // Manually refresh status
  checkCanAnalyze,  // Pre-flight check before analysis
  consumeAnalysis,  // Consume analysis after success
} = useTrialStatus();
```

### `<TrialCounter />` Component
```typescript
import { TrialCounter } from '../components/ui/TrialCounter';

<TrialCounter 
  status={trialStatus} 
  compact={false}  // true = small badge, false = full badge
/>
```

### `<TrialPaywall />` Component
```typescript
import { TrialPaywall } from '../components/ui/TrialPaywall';

<TrialPaywall
  status={trialStatus}
  onViewPlans={() => navigation.navigate('SubscriptionPlans')}
  onDismiss={() => setShowPaywall(false)}  // Optional
  variant="soft"  // "soft" = nudge, "hard" = full block
/>
```

---

## 🔧 COMMON PATTERNS

### Pattern 1: Check Before Analysis
```typescript
const handleAnalyze = async () => {
  // Pre-flight check
  const canAnalyze = await checkCanAnalyze();
  
  if (!canAnalyze.allowed) {
    if (canAnalyze.reason === 'trial_exhausted') {
      // Show paywall
      return;
    }
    Alert.alert('Cannot Analyze', canAnalyze.message);
    return;
  }
  
  // Proceed with analysis...
};
```

### Pattern 2: Consume After Success
```typescript
const handleAnalyze = async () => {
  // ... perform analysis ...
  
  if (analysisSuccess) {
    // Save to database
    const analysisId = await saveAnalysis(...);
    
    // Consume credit (server-side decrement)
    await consumeAnalysis(analysisId, true);
    
    // Refresh UI
    await refreshStatus();
  }
};
```

### Pattern 3: Show Soft Nudge
```typescript
const [showNudge, setShowNudge] = useState(false);

// Check if last analysis
if (trialStatus && !trialStatus.hasSubscription && trialStatus.analysesRemaining === 1) {
  setShowNudge(true);
}

// Render
{showNudge && (
  <TrialPaywall
    status={trialStatus}
    onViewPlans={() => navigation.navigate('SubscriptionPlans')}
    onDismiss={() => setShowNudge(false)}
    variant="soft"
  />
)}
```

### Pattern 4: Block with Hard Paywall
```typescript
// In render
if (trialStatus?.trialExhausted && !trialStatus?.hasSubscription) {
  return (
    <SafeAreaView style={styles.container}>
      <TrialPaywall
        status={trialStatus}
        onViewPlans={() => navigation.navigate('SubscriptionPlans')}
        variant="hard"
      />
    </SafeAreaView>
  );
}
```

---

## 🗄️ DATABASE QUERIES

### Get Trial Status
```sql
SELECT public.get_analysis_status();
```

### Check Can Analyze
```sql
SELECT public.can_perform_analysis('muscle_scan');
```

### Consume Analysis
```sql
SELECT public.consume_analysis(
  'muscle_scan',           -- analysis_type
  '<analysis_result_id>',  -- UUID or NULL
  true                     -- success (true/false)
);
```

### View User Trial
```sql
SELECT * FROM user_trials WHERE user_id = '<user_id>';
```

### Reset Trial (Testing Only)
```sql
UPDATE user_trials 
SET trial_analyses_used = 0, 
    trial_exhausted = false 
WHERE user_id = '<user_id>';
```

---

## 🎨 STYLING

### Colors Used
```typescript
COLORS.primary      // #007AFF - Main blue
COLORS.secondary    // #5856D6 - Purple
COLORS.success      // #34C759 - Green
COLORS.warning      // #FF9500 - Orange
COLORS.danger       // #FF3B30 - Red
```

### Component Styles
- **Badge**: 16px padding, 16px border radius, shadow elevation 6
- **Soft Nudge**: Bottom overlay, blur intensity 80
- **Hard Paywall**: Full screen, blur intensity 90, dark overlay

---

## 🔍 DEBUGGING

### Enable Verbose Logging
```typescript
// In useTrialStatus.ts, add:
console.log('🔍 Trial Status:', status);
console.log('🔍 Can Analyze:', canAnalyze);
console.log('🔍 Consume Result:', consumeResult);
```

### Check Supabase Logs
1. Open Supabase Dashboard
2. Go to Logs → Functions
3. Filter by function name: `get_analysis_status`, `consume_analysis`

### Test RPC Functions
```sql
-- Set user context
SET request.jwt.claims.sub = '<user_id>';

-- Test functions
SELECT public.get_analysis_status();
SELECT public.can_perform_analysis('muscle_scan');
```

---

## ⚠️ COMMON MISTAKES

### ❌ DON'T: Trust client-side counter
```typescript
// BAD - client can modify this
const [analysesUsed, setAnalysesUsed] = useState(0);
setAnalysesUsed(prev => prev + 1);
```

### ✅ DO: Use server-side counter
```typescript
// GOOD - server validates and decrements
await consumeAnalysis(analysisId, true);
await refreshStatus(); // Get updated count from server
```

### ❌ DON'T: Consume before analysis
```typescript
// BAD - consumes even if analysis fails
await consumeAnalysis();
const result = await analyzeImage();
```

### ✅ DO: Consume after success
```typescript
// GOOD - only consumes on success
const result = await analyzeImage();
if (result) {
  await consumeAnalysis(analysisId, true);
}
```

### ❌ DON'T: Skip pre-flight check
```typescript
// BAD - no validation before analysis
const result = await analyzeImage();
```

### ✅ DO: Always validate first
```typescript
// GOOD - triple validation
const canAnalyze = await checkCanAnalyze();
if (!canAnalyze.allowed) return;

const result = await analyzeImage();
if (result) {
  await consumeAnalysis(analysisId, true);
}
```

---

## 📊 STATUS OBJECT STRUCTURE

```typescript
interface TrialStatus {
  hasSubscription: boolean;      // true if paid user
  trialActive: boolean;           // true if trial not exhausted
  analysesUsed: number;           // 0-3 for trial, 0-N for subscription
  analysesLimit: number;          // 3 for trial, plan limit for subscription
  analysesRemaining: number;      // limit - used
  canAnalyze: boolean;            // true if allowed to analyze
  trialExhausted: boolean;        // true if used all 3 free analyses
  planName?: string;              // "Basic" | "Pro" | "VIP" (if subscribed)
  cycleEnd?: string;              // Subscription cycle end date
  trialStartDate?: string;        // When trial started
}
```

---

## 🧪 TESTING SHORTCUTS

### Create Test User with Trial
```sql
INSERT INTO user_trials (user_id, trial_analyses_used, trial_exhausted)
VALUES ('<user_id>', 0, false);
```

### Set Trial to Last Analysis
```sql
UPDATE user_trials 
SET trial_analyses_used = 2, trial_exhausted = false
WHERE user_id = '<user_id>';
```

### Exhaust Trial
```sql
UPDATE user_trials 
SET trial_analyses_used = 3, trial_exhausted = true
WHERE user_id = '<user_id>';
```

### Give User Subscription
```sql
INSERT INTO user_subscriptions (
  user_id, 
  plan_id, 
  subscription_status,
  current_billing_cycle_end,
  analyses_used_this_month
)
SELECT 
  '<user_id>',
  id,
  'active',
  NOW() + INTERVAL '30 days',
  0
FROM subscription_plans 
WHERE plan_name = 'Pro'
LIMIT 1;
```

---

## 🚀 DEPLOYMENT CHECKLIST

- [ ] Run SQL migration in Supabase
- [ ] Verify RPC functions exist
- [ ] Test with new user account
- [ ] Test trial exhaustion flow
- [ ] Test paid user bypass
- [ ] Check real-time updates
- [ ] Verify paywall designs
- [ ] Test on Android device
- [ ] Monitor Supabase logs
- [ ] Set up analytics (optional)

---

## 📞 SUPPORT

**Documentation**:
- Full guide: `TRIAL_SYSTEM_IMPLEMENTATION.md`
- Testing: `TRIAL_TESTING_GUIDE.md`
- This file: `TRIAL_SYSTEM_QUICK_REFERENCE.md`

**Common Issues**:
- Counter not updating → Check `consumeAnalysis()` call
- Paywall not showing → Verify `trialExhausted` state
- Paid user sees trial → Check subscription status query

---

**Last Updated**: December 2024
