# ✅ Trial System Deployment Checklist

**Use this checklist to deploy the 3 Free Analyses Trial System to production.**

---

## 📋 PRE-DEPLOYMENT (5 minutes)

### ✅ Verify Files Exist
- [ ] `supabase/migrations/create_trial_system.sql` exists
- [ ] `src/hooks/useTrialStatus.ts` exists
- [ ] `src/components/ui/TrialCounter.tsx` exists
- [ ] `src/components/ui/TrialPaywall.tsx` exists
- [ ] `src/screens/AnalyzeScreen.tsx` updated
- [ ] `src/types/subscription.ts` updated

### ✅ Review Documentation
- [ ] Read `TRIAL_SYSTEM_COMPLETE.md` (overview)
- [ ] Skim `TRIAL_SYSTEM_IMPLEMENTATION.md` (details)
- [ ] Bookmark `TRIAL_SYSTEM_QUICK_REFERENCE.md` (for later)

### ✅ Backup Current State
```bash
# Backup current database (optional but recommended)
# In Supabase Dashboard → Database → Backups → Create Backup
```
- [ ] Database backup created (optional)
- [ ] Git commit current state: `git commit -am "Pre-trial system backup"`

---

## 🗄️ DATABASE DEPLOYMENT (5 minutes)

### Step 1: Open Supabase Dashboard
- [ ] Navigate to your Supabase project
- [ ] Go to **SQL Editor** tab

### Step 2: Copy Migration SQL
- [ ] Open `supabase/migrations/create_trial_system.sql`
- [ ] Copy entire contents (Ctrl+A, Ctrl+C)

### Step 3: Run Migration
- [ ] Paste SQL into Supabase SQL Editor
- [ ] Click **"Run"** button
- [ ] Wait for success message: ✅ "Success. No rows returned"

### Step 4: Verify Tables Created
```sql
-- Run this query to verify
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name = 'user_trials';
```
- [ ] Query returns `user_trials` table

### Step 5: Verify RPC Functions
```sql
-- Test each function
SELECT public.get_analysis_status();
SELECT public.can_perform_analysis('muscle_scan');
```
- [ ] `get_analysis_status()` returns JSON
- [ ] `can_perform_analysis()` returns JSON
- [ ] No errors in Supabase logs

---

## 📱 APP DEPLOYMENT (30 minutes)

### Step 1: Install Dependencies (if needed)
```bash
npm install
```
- [ ] No dependency errors
- [ ] All packages installed

### Step 2: Test Locally
```bash
npm start
```
- [ ] App starts without errors
- [ ] No TypeScript errors
- [ ] No console errors

### Step 3: Test Trial Flow Locally
- [ ] Create new test user account
- [ ] Navigate to Analyze screen
- [ ] Verify trial counter shows "3/3 FREE"
- [ ] Upload and analyze image
- [ ] Verify counter updates to "2/3 FREE"
- [ ] Complete 2 more analyses
- [ ] Verify soft nudge appears at last analysis
- [ ] Verify hard paywall appears after exhaustion

### Step 4: Build Production APK
```bash
# For Android
eas build --platform android --profile production

# Wait for build to complete (~10-20 minutes)
```
- [ ] Build completes successfully
- [ ] Download APK from EAS

### Step 5: Test Production Build
- [ ] Install APK on test device
- [ ] Create new user account
- [ ] Complete full trial flow (0 → 3 analyses)
- [ ] Verify paywalls work
- [ ] Test subscription purchase
- [ ] Verify trial bypassed after subscription

---

## 🧪 POST-DEPLOYMENT TESTING (15 minutes)

### Test Case 1: New User
- [ ] Sign up new user
- [ ] Trial auto-created (3/3)
- [ ] Counter displays correctly
- [ ] Can perform 3 analyses
- [ ] Paywall blocks 4th attempt

### Test Case 2: Existing User
- [ ] Log in as existing user
- [ ] Trial status loads correctly
- [ ] Counter shows correct remaining
- [ ] Can analyze if remaining > 0
- [ ] Paywall shows if exhausted

### Test Case 3: Paid User
- [ ] Log in as subscribed user
- [ ] Trial UI hidden
- [ ] Shows subscription counter
- [ ] Can analyze unlimited (within plan)
- [ ] No trial restrictions

### Test Case 4: Real-time Updates
- [ ] Complete analysis
- [ ] Counter updates immediately
- [ ] No app restart needed
- [ ] Background refresh works

### Test Case 5: Error Handling
- [ ] Enable airplane mode
- [ ] Try to analyze
- [ ] Shows network error
- [ ] Counter unchanged
- [ ] Can retry when online

---

## 📊 MONITORING SETUP (10 minutes)

### Step 1: Set Up Supabase Logs
- [ ] Open Supabase Dashboard → Logs
- [ ] Enable function logs
- [ ] Set up log retention (7+ days)

### Step 2: Create Monitoring Queries
```sql
-- Save these queries in Supabase SQL Editor

-- Query 1: Trial Stats
SELECT 
  COUNT(*) as total_trials,
  AVG(trial_analyses_used) as avg_used,
  COUNT(*) FILTER (WHERE trial_exhausted = true) as exhausted
FROM user_trials;

-- Query 2: Conversion Rate
SELECT 
  COUNT(DISTINCT ut.user_id) as trial_users,
  COUNT(DISTINCT us.user_id) as converted,
  ROUND(COUNT(DISTINCT us.user_id)::numeric / COUNT(DISTINCT ut.user_id) * 100, 2) as conversion_rate
FROM user_trials ut
LEFT JOIN user_subscriptions us ON ut.user_id = us.user_id AND us.subscription_status = 'active';

-- Query 3: Daily New Trials
SELECT 
  DATE(created_at) as date,
  COUNT(*) as new_trials
FROM user_trials
GROUP BY DATE(created_at)
ORDER BY date DESC
LIMIT 7;
```
- [ ] Queries saved in Supabase
- [ ] Queries run successfully
- [ ] Bookmark for daily checks

### Step 3: Set Up Alerts (Optional)
- [ ] Configure Supabase alerts for errors
- [ ] Set up email notifications
- [ ] Monitor conversion rate daily

---

## 📈 ANALYTICS INTEGRATION (Optional, 15 minutes)

### Step 1: Add Analytics Events
```typescript
// In src/hooks/useTrialStatus.ts or AnalyzeScreen.tsx

// Trial started
analytics.track('trial_started', { user_id, timestamp });

// Analysis used
analytics.track('trial_analysis_used', { 
  user_id, 
  analyses_remaining,
  analyses_used 
});

// Soft nudge shown
analytics.track('trial_soft_nudge_shown', { user_id });

// Trial exhausted
analytics.track('trial_exhausted', { user_id, timestamp });

// Paywall shown
analytics.track('trial_paywall_shown', { user_id, variant: 'hard' });

// Conversion
analytics.track('trial_to_paid_conversion', { 
  user_id, 
  plan_id,
  days_to_convert 
});
```
- [ ] Analytics events added
- [ ] Events firing correctly
- [ ] Dashboard configured

---

## 🎯 FINAL VERIFICATION (5 minutes)

### Database
- [ ] `user_trials` table exists
- [ ] RPC functions work
- [ ] RLS policies active
- [ ] Indexes created

### Frontend
- [ ] Trial counter displays
- [ ] Soft nudge works
- [ ] Hard paywall blocks
- [ ] Real-time updates work
- [ ] No console errors

### User Experience
- [ ] New users get 3 free analyses
- [ ] Counter updates correctly
- [ ] Paywalls appear at right time
- [ ] Subscription bypasses trial
- [ ] UI matches app theme

### Performance
- [ ] Trial status loads <2s
- [ ] No lag when analyzing
- [ ] Real-time updates instant
- [ ] No memory leaks

---

## 🚀 GO LIVE CHECKLIST

### Pre-Launch
- [ ] All tests passed
- [ ] Documentation reviewed
- [ ] Team briefed on new feature
- [ ] Support team trained
- [ ] Rollback plan ready

### Launch
- [ ] Deploy to production
- [ ] Monitor Supabase logs (first hour)
- [ ] Check for errors
- [ ] Verify user trials creating
- [ ] Monitor conversion rate

### Post-Launch (First 24 Hours)
- [ ] Check trial creation rate
- [ ] Monitor error logs
- [ ] Review user feedback
- [ ] Check conversion rate
- [ ] Optimize if needed

### Post-Launch (First Week)
- [ ] Daily conversion rate check
- [ ] Weekly analytics review
- [ ] A/B test soft nudge messaging
- [ ] Gather user feedback
- [ ] Document learnings

---

## 🐛 ROLLBACK PLAN (If Needed)

### If Critical Issues Found
```sql
-- Option 1: Disable trial system temporarily
-- (Keep table, just bypass checks)
CREATE OR REPLACE FUNCTION public.can_perform_analysis(p_analysis_type TEXT)
RETURNS JSONB AS $$
BEGIN
  RETURN jsonb_build_object('allowed', true, 'reason', 'bypass');
END;
$$ LANGUAGE plpgsql;

-- Option 2: Drop trial system completely
DROP TABLE IF EXISTS user_trials CASCADE;
DROP FUNCTION IF EXISTS start_free_trial();
DROP FUNCTION IF EXISTS get_trial_status();
DROP FUNCTION IF EXISTS can_perform_analysis(TEXT);
DROP FUNCTION IF EXISTS consume_analysis(TEXT, UUID, BOOLEAN);
DROP FUNCTION IF EXISTS get_analysis_status();
```

### Revert Frontend
```bash
# Revert to previous commit
git revert HEAD
git push origin main

# Rebuild and deploy
eas build --platform android --profile production
```

---

## 📞 SUPPORT CONTACTS

### Technical Issues
- **Supabase Logs**: Dashboard → Logs → Functions
- **React Native Debugger**: Check console for errors
- **Documentation**: See `TRIAL_SYSTEM_QUICK_REFERENCE.md`

### Common Issues
- **Counter not updating**: Check `consumeAnalysis()` call
- **Paywall not showing**: Verify `trialExhausted` state
- **RPC errors**: Check Supabase function logs
- **Real-time not working**: Verify WebSocket connection

---

## ✅ DEPLOYMENT COMPLETE!

### Congratulations! 🎉

You've successfully deployed the **3 Free Analyses Trial System**.

### Next Steps
1. 📊 Monitor conversion rates daily
2. 🧪 A/B test messaging
3. 📈 Optimize based on data
4. 🎨 Iterate on design
5. 📝 Document learnings

### Success Metrics to Track
- Trial creation rate
- Analysis usage rate (1st, 2nd, 3rd)
- Soft nudge conversion
- Hard paywall conversion
- Overall trial-to-paid conversion

### Target KPIs
- **Trial Abuse**: 0% ✅
- **Conversion Rate**: 40%+ 🎯
- **Status Check**: <2s ✅
- **Theme Match**: 100% ✅
- **Crash Rate**: 0% ✅

---

## 📊 DEPLOYMENT SUMMARY

| Phase | Time | Status |
|-------|------|--------|
| Pre-deployment | 5 min | ⬜ |
| Database deployment | 5 min | ⬜ |
| App deployment | 30 min | ⬜ |
| Post-deployment testing | 15 min | ⬜ |
| Monitoring setup | 10 min | ⬜ |
| Analytics integration | 15 min | ⬜ |
| Final verification | 5 min | ⬜ |
| **Total** | **~85 min** | ⬜ |

---

## 🎯 FINAL CHECKLIST

- [ ] Database migration deployed
- [ ] RPC functions verified
- [ ] App built and tested
- [ ] Trial flow works end-to-end
- [ ] Monitoring set up
- [ ] Analytics integrated (optional)
- [ ] Team briefed
- [ ] Documentation bookmarked
- [ ] Rollback plan ready
- [ ] **READY TO GO LIVE! 🚀**

---

**Deployment Date**: _______________
**Deployed By**: _______________
**Production URL**: _______________
**Status**: ⬜ Pending | ⬜ In Progress | ⬜ Complete

---

**Good luck! You've got this! 💪**
