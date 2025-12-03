/**
 * TrialCounter Component
 * Displays remaining free analyses with pulsing animation
 * Matches app theme perfectly
 */

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { COLORS } from '../../config/constants';
import { TrialStatus } from '../../hooks/useTrialStatus';

interface TrialCounterProps {
  status: TrialStatus;
  compact?: boolean;
}

export const TrialCounter: React.FC<TrialCounterProps> = ({ status, compact = false }) => {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Pulse animation when 1 or 0 analyses remaining
  useEffect(() => {
    if (status.analysesRemaining <= 1 && !status.hasSubscription) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [status.analysesRemaining, status.hasSubscription, pulseAnim]);

  // Don't show for paid users
  if (status.hasSubscription) {
    return (
      <View style={[styles.badge, styles.premiumBadge]}>
        <Text style={styles.premiumText}>✨ {status.planName}</Text>
        <Text style={styles.countText}>
          {status.analysesRemaining}/{status.analysesLimit}
        </Text>
      </View>
    );
  }

  // Trial user
  const isLowCount = status.analysesRemaining <= 1;
  const badgeColor = isLowCount ? COLORS.warning : COLORS.primary;

  if (compact) {
    return (
      <Animated.View
        style={[
          styles.compactBadge,
          { backgroundColor: badgeColor, transform: [{ scale: pulseAnim }] },
        ]}
      >
        <Text style={styles.compactText}>{status.analysesRemaining} FREE</Text>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[
        styles.badge,
        { backgroundColor: badgeColor, transform: [{ scale: pulseAnim }] },
      ]}
    >
      <Text style={styles.badgeTitle}>FREE TRIAL</Text>
      <Text style={styles.countText}>
        {status.analysesRemaining}/{status.analysesLimit}
      </Text>
      <Text style={styles.progressText}>
        {status.trialExhausted
          ? 'Trial Complete'
          : `${status.analysesUsed} used`}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  premiumBadge: {
    backgroundColor: COLORS.secondary,
  },
  badgeTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#FFFFFF',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  countText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  progressText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.85)',
    fontWeight: '600',
  },
  premiumText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  compactBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  compactText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
});
