-- =====================================================
-- FREE TRIAL SYSTEM - 3 Free Analyses
-- Production-ready, crack-proof trial implementation
-- =====================================================

-- Create user_trials table
CREATE TABLE IF NOT EXISTS public.user_trials (
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  trial_analyses_used INTEGER DEFAULT 0 CHECK (trial_analyses_used >= 0 AND trial_analyses_used <= 3),
  trial_start_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  trial_exhausted BOOLEAN DEFAULT false,
  last_analysis_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS on user_trials
ALTER TABLE public.user_trials ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own trial" ON public.user_trials;
DROP POLICY IF EXISTS "Service role can manage all trials" ON public.user_trials;

-- Policies for user_trials
CREATE POLICY "Users can view their own trial" ON public.user_trials
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage all trials" ON public.user_trials
  FOR ALL USING (auth.jwt()->>'role' = 'service_role');

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_trials_user_id ON public.user_trials(user_id);
CREATE INDEX IF NOT EXISTS idx_user_trials_exhausted ON public.user_trials(trial_exhausted);

-- Create trigger for user_trials updated_at
CREATE TRIGGER on_user_trials_updated
  BEFORE UPDATE ON public.user_trials
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- =====================================================
-- TRIAL RPC FUNCTIONS
-- =====================================================

-- Function: Initialize trial for new user
CREATE OR REPLACE FUNCTION public.start_free_trial()
RETURNS JSONB AS $$
DECLARE
  v_user_id UUID;
  v_trial RECORD;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'User not authenticated'
    );
  END IF;
  
  -- Check if trial already exists
  SELECT * INTO v_trial
  FROM public.user_trials
  WHERE user_id = v_user_id;
  
  -- If trial exists, return current status
  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'trial_active', NOT v_trial.trial_exhausted,
      'analyses_used', v_trial.trial_analyses_used,
      'analyses_remaining', GREATEST(0, 3 - v_trial.trial_analyses_used),
      'trial_exhausted', v_trial.trial_exhausted,
      'trial_start_date', v_trial.trial_start_date
    );
  END IF;
  
  -- Create new trial
  INSERT INTO public.user_trials (user_id, trial_analyses_used, trial_exhausted)
  VALUES (v_user_id, 0, false);
  
  RETURN jsonb_build_object(
    'success', true,
    'trial_active', true,
    'analyses_used', 0,
    'analyses_remaining', 3,
    'trial_exhausted', false,
    'trial_start_date', NOW()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get trial status
CREATE OR REPLACE FUNCTION public.get_trial_status()
RETURNS JSONB AS $$
DECLARE
  v_user_id UUID;
  v_trial RECORD;
  v_subscription RECORD;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'User not authenticated'
    );
  END IF;
  
  -- Check for active subscription (paid users bypass trial)
  SELECT * INTO v_subscription
  FROM public.user_subscriptions
  WHERE user_id = v_user_id 
    AND subscription_status = 'active'
    AND current_billing_cycle_end > NOW()
  LIMIT 1;
  
  -- If user has active subscription, trial is irrelevant
  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'has_subscription', true,
      'trial_active', false,
      'analyses_remaining', 999,
      'bypass_trial', true
    );
  END IF;
  
  -- Get trial status
  SELECT * INTO v_trial
  FROM public.user_trials
  WHERE user_id = v_user_id;
  
  -- If no trial exists, create one
  IF NOT FOUND THEN
    INSERT INTO public.user_trials (user_id, trial_analyses_used, trial_exhausted)
    VALUES (v_user_id, 0, false)
    RETURNING * INTO v_trial;
  END IF;
  
  RETURN jsonb_build_object(
    'success', true,
    'has_subscription', false,
    'trial_active', NOT v_trial.trial_exhausted,
    'analyses_used', v_trial.trial_analyses_used,
    'analyses_remaining', GREATEST(0, 3 - v_trial.trial_analyses_used),
    'trial_exhausted', v_trial.trial_exhausted,
    'trial_start_date', v_trial.trial_start_date,
    'last_analysis_date', v_trial.last_analysis_date
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Check if user can perform analysis (with trial support)
CREATE OR REPLACE FUNCTION public.can_perform_analysis(
  p_analysis_type TEXT DEFAULT 'muscle_scan'
)
RETURNS JSONB AS $$
DECLARE
  v_user_id UUID;
  v_subscription RECORD;
  v_trial RECORD;
  v_plan RECORD;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'not_authenticated',
      'message', 'User not authenticated'
    );
  END IF;
  
  -- Check for active subscription first
  SELECT * INTO v_subscription
  FROM public.user_subscriptions
  WHERE user_id = v_user_id 
    AND subscription_status = 'active'
    AND current_billing_cycle_end > NOW()
  ORDER BY created_at DESC
  LIMIT 1;
  
  -- If user has active subscription, check their limits
  IF FOUND THEN
    SELECT * INTO v_plan
    FROM public.subscription_plans
    WHERE id = v_subscription.plan_id;
    
    IF v_subscription.analyses_used_this_month < v_plan.monthly_analyses_limit THEN
      RETURN jsonb_build_object(
        'allowed', true,
        'reason', 'subscription',
        'analyses_remaining', v_plan.monthly_analyses_limit - v_subscription.analyses_used_this_month,
        'plan_name', v_plan.plan_name
      );
    ELSE
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'subscription_limit_reached',
        'message', 'Monthly analysis limit reached',
        'plan_name', v_plan.plan_name
      );
    END IF;
  END IF;
  
  -- No subscription, check trial
  SELECT * INTO v_trial
  FROM public.user_trials
  WHERE user_id = v_user_id;
  
  -- If no trial exists, create one
  IF NOT FOUND THEN
    INSERT INTO public.user_trials (user_id, trial_analyses_used, trial_exhausted)
    VALUES (v_user_id, 0, false)
    RETURNING * INTO v_trial;
  END IF;
  
  -- Check trial status
  IF v_trial.trial_exhausted OR v_trial.trial_analyses_used >= 3 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'trial_exhausted',
      'message', 'Free trial exhausted. Please subscribe to continue.',
      'analyses_used', v_trial.trial_analyses_used,
      'trial_exhausted', true
    );
  END IF;
  
  -- Trial is active and has remaining analyses
  RETURN jsonb_build_object(
    'allowed', true,
    'reason', 'trial',
    'analyses_remaining', 3 - v_trial.trial_analyses_used,
    'analyses_used', v_trial.trial_analyses_used,
    'trial_active', true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Consume analysis (trial or subscription)
CREATE OR REPLACE FUNCTION public.consume_analysis(
  p_analysis_type TEXT DEFAULT 'muscle_scan',
  p_analysis_result_id UUID DEFAULT NULL,
  p_success BOOLEAN DEFAULT true
)
RETURNS JSONB AS $$
DECLARE
  v_user_id UUID;
  v_subscription RECORD;
  v_trial RECORD;
  v_new_count INTEGER;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'User not authenticated'
    );
  END IF;
  
  -- Only consume if analysis was successful
  IF NOT p_success THEN
    RETURN jsonb_build_object(
      'success', true,
      'consumed', false,
      'reason', 'analysis_failed'
    );
  END IF;
  
  -- Check for active subscription first
  SELECT * INTO v_subscription
  FROM public.user_subscriptions
  WHERE user_id = v_user_id 
    AND subscription_status = 'active'
    AND current_billing_cycle_end > NOW()
  ORDER BY created_at DESC
  LIMIT 1;
  
  -- If user has subscription, increment subscription counter
  IF FOUND THEN
    UPDATE public.user_subscriptions
    SET analyses_used_this_month = analyses_used_this_month + 1,
        updated_at = NOW()
    WHERE id = v_subscription.id
    RETURNING analyses_used_this_month INTO v_new_count;
    
    -- Track usage
    INSERT INTO public.usage_tracking (
      user_id,
      subscription_id,
      analysis_type,
      analysis_result_id
    ) VALUES (
      v_user_id,
      v_subscription.id,
      p_analysis_type,
      p_analysis_result_id
    );
    
    RETURN jsonb_build_object(
      'success', true,
      'consumed', true,
      'source', 'subscription',
      'analyses_used', v_new_count
    );
  END IF;
  
  -- No subscription, consume from trial
  SELECT * INTO v_trial
  FROM public.user_trials
  WHERE user_id = v_user_id
  FOR UPDATE; -- Lock row for atomic update
  
  -- If no trial, something went wrong
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'No trial or subscription found'
    );
  END IF;
  
  -- Check if trial is already exhausted
  IF v_trial.trial_exhausted OR v_trial.trial_analyses_used >= 3 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Trial already exhausted'
    );
  END IF;
  
  -- Increment trial counter atomically
  UPDATE public.user_trials
  SET trial_analyses_used = trial_analyses_used + 1,
      trial_exhausted = (trial_analyses_used + 1 >= 3),
      last_analysis_date = NOW(),
      updated_at = NOW()
  WHERE user_id = v_user_id
  RETURNING trial_analyses_used, trial_exhausted INTO v_new_count, v_trial.trial_exhausted;
  
  RETURN jsonb_build_object(
    'success', true,
    'consumed', true,
    'source', 'trial',
    'analyses_used', v_new_count,
    'analyses_remaining', GREATEST(0, 3 - v_new_count),
    'trial_exhausted', v_trial.trial_exhausted
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get comprehensive analysis status (trial + subscription)
CREATE OR REPLACE FUNCTION public.get_analysis_status()
RETURNS JSONB AS $$
DECLARE
  v_user_id UUID;
  v_subscription RECORD;
  v_trial RECORD;
  v_plan RECORD;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'User not authenticated'
    );
  END IF;
  
  -- Check for active subscription
  SELECT * INTO v_subscription
  FROM public.user_subscriptions
  WHERE user_id = v_user_id 
    AND subscription_status = 'active'
    AND current_billing_cycle_end > NOW()
  ORDER BY created_at DESC
  LIMIT 1;
  
  -- If user has subscription
  IF FOUND THEN
    SELECT * INTO v_plan
    FROM public.subscription_plans
    WHERE id = v_subscription.plan_id;
    
    RETURN jsonb_build_object(
      'success', true,
      'has_subscription', true,
      'plan_name', v_plan.plan_name,
      'analyses_used', v_subscription.analyses_used_this_month,
      'analyses_limit', v_plan.monthly_analyses_limit,
      'analyses_remaining', v_plan.monthly_analyses_limit - v_subscription.analyses_used_this_month,
      'can_analyze', v_subscription.analyses_used_this_month < v_plan.monthly_analyses_limit,
      'cycle_end', v_subscription.current_billing_cycle_end
    );
  END IF;
  
  -- No subscription, check trial
  SELECT * INTO v_trial
  FROM public.user_trials
  WHERE user_id = v_user_id;
  
  -- If no trial, create one
  IF NOT FOUND THEN
    INSERT INTO public.user_trials (user_id, trial_analyses_used, trial_exhausted)
    VALUES (v_user_id, 0, false)
    RETURNING * INTO v_trial;
  END IF;
  
  RETURN jsonb_build_object(
    'success', true,
    'has_subscription', false,
    'trial_active', NOT v_trial.trial_exhausted,
    'analyses_used', v_trial.trial_analyses_used,
    'analyses_limit', 3,
    'analyses_remaining', GREATEST(0, 3 - v_trial.trial_analyses_used),
    'can_analyze', NOT v_trial.trial_exhausted AND v_trial.trial_analyses_used < 3,
    'trial_exhausted', v_trial.trial_exhausted,
    'trial_start_date', v_trial.trial_start_date
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.start_free_trial() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_trial_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_perform_analysis(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.consume_analysis(TEXT, UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_analysis_status() TO authenticated;
