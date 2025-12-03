/**
 * useTrialStatus Hook
 * Manages free trial state with server-side validation
 * Provides real-time trial status and analysis permissions
 */

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export interface TrialStatus {
  hasSubscription: boolean;
  trialActive: boolean;
  analysesUsed: number;
  analysesLimit: number;
  analysesRemaining: number;
  canAnalyze: boolean;
  trialExhausted: boolean;
  planName?: string;
  cycleEnd?: string;
  trialStartDate?: string;
}

export interface UseTrialStatusReturn {
  status: TrialStatus | null;
  loading: boolean;
  error: string | null;
  refreshStatus: () => Promise<void>;
  checkCanAnalyze: () => Promise<{ allowed: boolean; reason?: string; message?: string }>;
  consumeAnalysis: (analysisResultId?: string, success?: boolean) => Promise<{ success: boolean; error?: string }>;
}

const DEFAULT_STATUS: TrialStatus = {
  hasSubscription: false,
  trialActive: true,
  analysesUsed: 0,
  analysesLimit: 3,
  analysesRemaining: 3,
  canAnalyze: true,
  trialExhausted: false,
};

export function useTrialStatus(): UseTrialStatusReturn {
  const [status, setStatus] = useState<TrialStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();

  // Fetch trial/subscription status from server
  const refreshStatus = useCallback(async () => {
    if (!user) {
      setStatus(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const { data, error: rpcError } = await supabase.rpc('get_analysis_status');

      if (rpcError) {
        console.error('❌ Error fetching analysis status:', rpcError);
        throw rpcError;
      }

      if (!data || !data.success) {
        throw new Error(data?.error || 'Failed to fetch analysis status');
      }

      const newStatus: TrialStatus = {
        hasSubscription: data.has_subscription || false,
        trialActive: data.trial_active || false,
        analysesUsed: data.analyses_used || 0,
        analysesLimit: data.analyses_limit || 3,
        analysesRemaining: data.analyses_remaining || 0,
        canAnalyze: data.can_analyze || false,
        trialExhausted: data.trial_exhausted || false,
        planName: data.plan_name,
        cycleEnd: data.cycle_end,
        trialStartDate: data.trial_start_date,
      };

      setStatus(newStatus);
      console.log('✅ Trial status updated:', newStatus);
    } catch (err: any) {
      console.error('❌ Exception in refreshStatus:', err);
      setError(err.message || 'Failed to fetch trial status');
      // Set default status on error to prevent blocking
      setStatus(DEFAULT_STATUS);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Check if user can perform analysis (pre-flight check)
  const checkCanAnalyze = useCallback(async (): Promise<{ allowed: boolean; reason?: string; message?: string }> => {
    if (!user) {
      return {
        allowed: false,
        reason: 'not_authenticated',
        message: 'Please log in to analyze images',
      };
    }

    try {
      const { data, error: rpcError } = await supabase.rpc('can_perform_analysis', {
        p_analysis_type: 'muscle_scan',
      });

      if (rpcError) {
        console.error('❌ Error checking can analyze:', rpcError);
        return {
          allowed: false,
          reason: 'error',
          message: 'Failed to check analysis permission',
        };
      }

      console.log('🔍 Can analyze check:', data);
      return {
        allowed: data.allowed || false,
        reason: data.reason,
        message: data.message,
      };
    } catch (err: any) {
      console.error('❌ Exception in checkCanAnalyze:', err);
      return {
        allowed: false,
        reason: 'error',
        message: err.message || 'Failed to check analysis permission',
      };
    }
  }, [user]);

  // Consume analysis (post-analysis, server-side decrement)
  const consumeAnalysis = useCallback(
    async (analysisResultId?: string, success: boolean = true): Promise<{ success: boolean; error?: string }> => {
      if (!user) {
        return {
          success: false,
          error: 'User not authenticated',
        };
      }

      try {
        const { data, error: rpcError } = await supabase.rpc('consume_analysis', {
          p_analysis_type: 'muscle_scan',
          p_analysis_result_id: analysisResultId || null,
          p_success: success,
        });

        if (rpcError) {
          console.error('❌ Error consuming analysis:', rpcError);
          return {
            success: false,
            error: rpcError.message || 'Failed to consume analysis',
          };
        }

        if (!data || !data.success) {
          return {
            success: false,
            error: data?.error || 'Failed to consume analysis',
          };
        }

        console.log('✅ Analysis consumed:', data);

        // Refresh status after consuming
        await refreshStatus();

        return {
          success: true,
        };
      } catch (err: any) {
        console.error('❌ Exception in consumeAnalysis:', err);
        return {
          success: false,
          error: err.message || 'Failed to consume analysis',
        };
      }
    },
    [user, refreshStatus]
  );

  // Initialize on mount and when user changes
  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  // Set up real-time subscription for trial updates
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('trial_updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_trials',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          console.log('🔄 Trial updated via realtime:', payload);
          refreshStatus();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_subscriptions',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          console.log('🔄 Subscription updated via realtime:', payload);
          refreshStatus();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, refreshStatus]);

  return {
    status,
    loading,
    error,
    refreshStatus,
    checkCanAnalyze,
    consumeAnalysis,
  };
}
