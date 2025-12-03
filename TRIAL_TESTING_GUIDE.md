# 🧪 Trial System Testing Guide

Complete testing instructions for the 3 Free Analyses Trial system.

---

## 🎯 TEST ENVIRONMENT SETUP

### Prerequisites
1. Supabase project with trial migration deployed
2. Test user accounts (fresh, no prior analyses)
3. React Native debugger enabled
4. Supabase logs accessible

### Test Accounts Needed
- **New User**: Never used the app
- **Trial User (1 used)**: Has 2 analyses remaining
- **Trial User (2 used)**: Has 1 analysis remaining
- **Trial Exhausted User**: Used all 3 free analyses
- **Paid User**: Active subscription (any plan)

---

## 📋 TEST CASES

### Test 1: New User Trial Initialization
**Objective**: Verify trial auto-creates on first app open

**Steps**:
1. Create new user account
2. Log in to app
3. Navigate to Analyze screen
4. Observe trial counter

**Expected Results**:
- ✅ Trial counter shows "3/3 FREE"
- ✅ "0 used" text visible
- ✅ No pulsing animation
- ✅ Database has trial row with `trial_analyses_used = 0`

**SQL Verification**:
```sql
SELECT * FROM user_trials WHERE user_id = '<user_id>';
-- Should return: trial_analyses_used = 0, trial_exhausted = false
```

---

### Test 2: First Analysis (3 → 2 Remaining)
**Objective**: Verify analysis consumption and counter update

**Steps**:
1. Log in as new user (3/3 remaining)
2. Upload muscle photo
3. Tap "Analyze Muscles"
4. Wait for analysis to complete
5. Observe counter after returning to Analyze screen

**Expected Results**:
- ✅ Analysis completes successfully
- ✅ Counter updates to "2/3 FREE"
- ✅ "1 used" text visible
- ✅ No paywall shown
- ✅ Database: `trial_analyses_used = 1`

**Console Logs to Check**:
```
✅ Analysis credit consumed successfully
📉 Consuming analysis credit...
✅ Trial status updated: { analysesRemaining: 2, ... }
```

---

### Test 3: Second Analysis (2 → 1 Remaining)
**Objective**: Verify counter continues to decrement

**Steps**:
1. Continue from Test 2 (2/3 remaining)
2. Upload another photo
3. Complete analysis
4. Check counter

**Expected Results**:
- ✅ Counter shows "1/3 FREE"
- ✅ "2 used" text visible
- ✅ **Pulsing animation starts** (critical!)
- ✅ No paywall yet
- ✅ Database: `trial_analyses_used = 2`

---

### Test 4: Soft Nudge Paywall (Last Analysis)
**Objective**: Verify soft nudge appears before last analysis

**Steps**:
1. Continue from Test 3 (1/3 remaining)
2. Upload photo
3. Tap "Analyze Muscles"
4. **Observe soft nudge overlay**

**Expected Results**:
- ✅ Soft nudge appears at bottom of screen
- ✅ Message: "Last Free Scan! Unlock unlimited scans for just $4/month"
- ✅ Two buttons visible:
  - "View Plans 🚀" (primary, blue)
  - "Use Last Scan" (secondary, transparent)
- ✅ Blur effect behind overlay
- ✅ Can dismiss and proceed with analysis

**User Actions to Test**:
- Tap "View Plans" → Should navigate to SubscriptionPlans screen
- Tap "Use Last Scan" → Should dismiss and continue analysis

---

### Test 5: Third Analysis (1 → 0 Remaining)
**Objective**: Verify last free analysis completes

**Steps**:
1. From Test 4, dismiss soft nudge
2. Let analysis complete
3. Check counter after returning

**Expected Results**:
- ✅ Analysis completes successfully
- ✅ Counter shows "0/3 FREE"
- ✅ "3 used" or "Trial Complete" text
- ✅ Database: `trial_analyses_used = 3, trial_exhausted = true`

---

### Test 6: Hard Paywall (Trial Exhausted)
**Objective**: Verify hard paywall blocks further analyses

**Steps**:
1. Continue from Test 5 (0/3 remaining)
2. Navigate to Analyze screen
3. Observe full-screen paywall

**Expected Results**:
- ✅ **Full-screen paywall covers entire screen**
- ✅ Cannot access upload/analyze buttons
- ✅ Paywall shows:
  - 🎉 emoji and "Amazing Progress!" title
  - "✅ 3 Analyses Complete" badge
  - Benefits list (4 items)
  - Plan comparison cards (Basic/Pro/VIP)
  - "🚀 View All Plans" button
  - "Restore purchases" link
- ✅ Cannot dismiss paywall
- ✅ Must subscribe or exit screen

**User Actions to Test**:
- Tap "View All Plans" → Navigate to SubscriptionPlans
- Tap "Restore purchases" → Trigger restore flow
- Try to access analyze button → Should be blocked

---

### Test 7: Pre-Flight Validation
**Objective**: Verify server-side check before analysis

**Steps**:
1. Log in as trial exhausted user
2. Manually call `checkCanAnalyze()` (via debugger or test button)

**Expected Results**:
- ✅ Returns `{ allowed: false, reason: 'trial_exhausted' }`
- ✅ Analysis does not start
- ✅ No API call made to Fireworks

**SQL Test**:
```sql
SELECT public.can_perform_analysis('muscle_scan');
-- Should return: { allowed: false, reason: 'trial_exhausted', ... }
```

---

### Test 8: Paid User Bypass
**Objective**: Verify paid users don't see trial UI

**Steps**:
1. Create user with active subscription
2. Log in and navigate to Analyze screen
3. Observe counter

**Expected Results**:
- ✅ Counter shows "✨ Pro" (or plan name)
- ✅ Shows subscription counter: "18/20" (example)
- ✅ No trial UI visible
- ✅ No "FREE" text
- ✅ Can analyze without trial restrictions

**SQL Verification**:
```sql
SELECT public.get_analysis_status();
-- Should return: { has_subscription: true, bypass_trial: true, ... }
```

---

### Test 9: Subscription Override Mid-Trial
**Objective**: Verify trial bypassed when user subscribes

**Steps**:
1. Log in as trial user (1/3 used)
2. Subscribe to any plan
3. Return to Analyze screen
4. Observe counter change

**Expected Results**:
- ✅ Counter switches from "2/3 FREE" to "✨ Pro: 20/20"
- ✅ Trial counter disappears
- ✅ Can analyze unlimited (within subscription limit)
- ✅ Trial row still exists in DB but ignored

---

### Test 10: Real-Time Updates
**Objective**: Verify counter updates without app restart

**Steps**:
1. Log in on Device A (2/3 remaining)
2. Complete analysis on Device A
3. Observe counter on Device A

**Expected Results**:
- ✅ Counter updates immediately after analysis
- ✅ No need to refresh or restart app
- ✅ Real-time subscription working

---

### Test 11: App Resume Refresh
**Objective**: Verify status refreshes on app resume

**Steps**:
1. Log in and note trial status
2. Background the app (home button)
3. Wait 5 seconds
4. Resume app
5. Check console logs

**Expected Results**:
- ✅ Console shows: "✅ Trial status updated: ..."
- ✅ Counter reflects latest server state
- ✅ No stale data displayed

---

### Test 12: Network Failure Handling
**Objective**: Verify graceful degradation on network errors

**Steps**:
1. Enable airplane mode
2. Try to analyze image
3. Observe error handling

**Expected Results**:
- ✅ Shows network error message
- ✅ Does NOT consume trial credit
- ✅ Counter remains unchanged
- ✅ User can retry when online

---

### Test 13: Concurrent Analysis Prevention
**Objective**: Verify atomic operations prevent double-counting

**Steps**:
1. Log in as trial user (2/3 remaining)
2. Start analysis
3. Immediately start another analysis (rapid tap)
4. Check final counter

**Expected Results**:
- ✅ Only one analysis proceeds
- ✅ Counter decrements by 1 only
- ✅ No race condition
- ✅ Database: `trial_analyses_used` increments atomically

**SQL Test**:
```sql
-- Simulate concurrent calls
BEGIN;
SELECT public.consume_analysis('muscle_scan', NULL, true);
SELECT public.consume_analysis('muscle_scan', NULL, true);
COMMIT;
-- Should only increment once due to row lock
```

---

### Test 14: Failed Analysis (No Consumption)
**Objective**: Verify failed analyses don't consume credits

**Steps**:
1. Log in as trial user (2/3 remaining)
2. Upload invalid image (e.g., blank white image)
3. Let analysis fail
4. Check counter

**Expected Results**:
- ✅ Analysis fails with error message
- ✅ Counter remains "2/3 FREE"
- ✅ Database: `trial_analyses_used` unchanged
- ✅ User can retry without penalty

---

### Test 15: Restore Purchases Flow
**Objective**: Verify restore purchases works for trial exhausted users

**Steps**:
1. Log in as trial exhausted user
2. Hard paywall visible
3. Tap "Restore purchases"
4. Complete restore flow

**Expected Results**:
- ✅ If subscription found: Paywall dismisses, counter shows subscription
- ✅ If no subscription: Shows "No purchases found" message
- ✅ Trial status refreshes after restore

---

## 🔍 DEBUGGING TIPS

### Check Trial Status in Database
```sql
-- View trial for specific user
SELECT * FROM user_trials WHERE user_id = '<user_id>';

-- View all trials
SELECT 
  ut.*,
  p.email,
  us.subscription_status
FROM user_trials ut
JOIN profiles p ON ut.user_id = p.id
LEFT JOIN user_subscriptions us ON ut.user_id = us.user_id;
```

### Check RPC Function Output
```sql
-- Test as specific user (replace with actual user_id)
SET request.jwt.claims.sub = '<user_id>';

SELECT public.get_analysis_status();
SELECT public.can_perform_analysis('muscle_scan');
```

### Console Logs to Monitor
```javascript
// In React Native debugger, filter for:
"Trial status updated"
"Can analyze check"
"Consuming analysis credit"
"Analysis credit consumed"
"Trial exhausted"
```

### Common Issues

**Issue**: Counter shows wrong number
- **Fix**: Check if `consume_analysis()` was called after analysis
- **Verify**: `SELECT * FROM user_trials WHERE user_id = '<user_id>'`

**Issue**: Paywall not showing
- **Fix**: Check `trialStatus.trialExhausted` in component state
- **Verify**: `console.log(trialStatus)` in AnalyzeScreen

**Issue**: Paid user sees trial UI
- **Fix**: Verify subscription status in `get_analysis_status()`
- **Verify**: `SELECT * FROM user_subscriptions WHERE user_id = '<user_id>'`

---

## 📊 TEST RESULTS TEMPLATE

Use this template to document test results:

```
Test Date: ___________
Tester: ___________
Environment: Production / Staging / Local

| Test # | Test Name | Status | Notes |
|--------|-----------|--------|-------|
| 1 | New User Trial Init | ✅ / ❌ | |
| 2 | First Analysis | ✅ / ❌ | |
| 3 | Second Analysis | ✅ / ❌ | |
| 4 | Soft Nudge Paywall | ✅ / ❌ | |
| 5 | Third Analysis | ✅ / ❌ | |
| 6 | Hard Paywall | ✅ / ❌ | |
| 7 | Pre-Flight Validation | ✅ / ❌ | |
| 8 | Paid User Bypass | ✅ / ❌ | |
| 9 | Subscription Override | ✅ / ❌ | |
| 10 | Real-Time Updates | ✅ / ❌ | |
| 11 | App Resume Refresh | ✅ / ❌ | |
| 12 | Network Failure | ✅ / ❌ | |
| 13 | Concurrent Prevention | ✅ / ❌ | |
| 14 | Failed Analysis | ✅ / ❌ | |
| 15 | Restore Purchases | ✅ / ❌ | |

Overall Status: ✅ PASS / ❌ FAIL
```

---

## 🚀 PRODUCTION READINESS CHECKLIST

Before deploying to production:

- [ ] All 15 test cases pass
- [ ] SQL migration deployed to production Supabase
- [ ] RPC functions verified in production
- [ ] RLS policies tested with real user accounts
- [ ] Analytics events integrated (optional)
- [ ] Error logging configured
- [ ] Backup plan for rollback
- [ ] Documentation reviewed by team
- [ ] Soft launch to 10% of users (optional)

---

## 📞 SUPPORT

If tests fail:
1. Check Supabase logs for RPC errors
2. Verify migration was applied correctly
3. Test RPC functions directly in SQL editor
4. Check React Native debugger for frontend errors
5. Review `TRIAL_SYSTEM_IMPLEMENTATION.md` for architecture details

---

**Testing Status**: Ready for QA ✅
