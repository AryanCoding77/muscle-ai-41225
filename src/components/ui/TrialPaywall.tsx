/**
 * TrialPaywall Component
 * Progressive paywall screens for trial exhaustion
 * Matches app theme with beautiful conversion-optimized design
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Dimensions,
  Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { COLORS } from '../../config/constants';
import { TrialStatus } from '../../hooks/useTrialStatus';

const { width } = Dimensions.get('window');

interface TrialPaywallProps {
  status: TrialStatus;
  onViewPlans: () => void;
  onDismiss?: () => void;
  variant?: 'soft' | 'hard'; // soft = 1 left, hard = exhausted
}

export const TrialPaywall: React.FC<TrialPaywallProps> = ({
  status,
  onViewPlans,
  onDismiss,
  variant = 'hard',
}) => {
  const isSoftNudge = variant === 'soft' && status.analysesRemaining === 1;
  const isHardPaywall = variant === 'hard' && status.trialExhausted;

  if (isSoftNudge) {
    return (
      <View style={styles.softNudgeContainer}>
        <BlurView intensity={80} style={styles.softNudgeBlur}>
          <LinearGradient
            colors={['rgba(0, 122, 255, 0.15)', 'rgba(88, 86, 214, 0.15)']}
            style={styles.softNudgeCard}
          >
            <Text style={styles.softNudgeEmoji}>⚡</Text>
            <Text style={styles.softNudgeTitle}>Last Free Scan!</Text>
            <Text style={styles.softNudgeMessage}>
              You're crushing it! Unlock unlimited scans for just $4/month
            </Text>
            <View style={styles.softNudgeButtons}>
              <TouchableOpacity
                style={styles.softNudgePrimary}
                onPress={onViewPlans}
                activeOpacity={0.8}
              >
                <Text style={styles.softNudgePrimaryText}>View Plans 🚀</Text>
              </TouchableOpacity>
              {onDismiss && (
                <TouchableOpacity
                  style={styles.softNudgeSecondary}
                  onPress={onDismiss}
                  activeOpacity={0.8}
                >
                  <Text style={styles.softNudgeSecondaryText}>Use Last Scan</Text>
                </TouchableOpacity>
              )}
            </View>
          </LinearGradient>
        </BlurView>
      </View>
    );
  }

  if (isHardPaywall) {
    return (
      <View style={styles.hardPaywallContainer}>
        <BlurView intensity={90} style={styles.hardPaywallBlur}>
          <ScrollView
            contentContainerStyle={styles.hardPaywallScroll}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.hardPaywallCard}>
              {/* Header */}
              <View style={styles.hardPaywallHeader}>
                <Text style={styles.hardPaywallEmoji}>🎉</Text>
                <Text style={styles.hardPaywallTitle}>Amazing Progress!</Text>
                <Text style={styles.hardPaywallSubtitle}>
                  You've completed your 3 free AI muscle scans
                </Text>
              </View>

              {/* Stats Badge */}
              <View style={styles.statsBadge}>
                <Text style={styles.statsText}>
                  ✅ {status.analysesUsed} Analyses Complete
                </Text>
                <Text style={styles.statsSubtext}>
                  80-85% accurate pro-level insights
                </Text>
              </View>

              {/* Benefits */}
              <View style={styles.benefitsSection}>
                <Text style={styles.benefitsTitle}>Continue Your Journey</Text>
                <View style={styles.benefitsList}>
                  <BenefitItem icon="💪" text="AI-powered muscle analysis" />
                  <BenefitItem icon="📊" text="Detailed progress tracking" />
                  <BenefitItem icon="🎯" text="Personalized workout plans" />
                  <BenefitItem icon="📈" text="Compare your progress over time" />
                </View>
              </View>

              {/* Plans Preview */}
              <View style={styles.plansPreview}>
                <PlanCard
                  name="Basic"
                  price="$4"
                  analyses="5"
                  popular={false}
                />
                <PlanCard
                  name="Pro"
                  price="$7"
                  analyses="20"
                  popular={true}
                />
                <PlanCard
                  name="VIP"
                  price="$14"
                  analyses="50"
                  popular={false}
                />
              </View>

              {/* CTA Button */}
              <TouchableOpacity
                style={styles.hardPaywallButton}
                onPress={onViewPlans}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={[COLORS.primary, COLORS.secondary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.hardPaywallButtonGradient}
                >
                  <Text style={styles.hardPaywallButtonText}>
                    🚀 View All Plans
                  </Text>
                </LinearGradient>
              </TouchableOpacity>

              {/* Restore Purchases */}
              <TouchableOpacity
                style={styles.restoreButton}
                onPress={() => {
                  // TODO: Implement restore purchases
                  console.log('Restore purchases');
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.restoreButtonText}>
                  Already subscribed? Restore purchases
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </BlurView>
      </View>
    );
  }

  return null;
};

// Helper Components
const BenefitItem: React.FC<{ icon: string; text: string }> = ({ icon, text }) => (
  <View style={styles.benefitItem}>
    <Text style={styles.benefitIcon}>{icon}</Text>
    <Text style={styles.benefitText}>{text}</Text>
  </View>
);

const PlanCard: React.FC<{ name: string; price: string; analyses: string; popular: boolean }> = ({
  name,
  price,
  analyses,
  popular,
}) => (
  <View style={[styles.planCard, popular && styles.planCardPopular]}>
    {popular && <View style={styles.popularBadge}>
      <Text style={styles.popularBadgeText}>POPULAR</Text>
    </View>}
    <Text style={styles.planName}>{name}</Text>
    <Text style={styles.planPrice}>{price}</Text>
    <Text style={styles.planAnalyses}>{analyses} scans/mo</Text>
  </View>
);

const styles = StyleSheet.create({
  // Soft Nudge Styles
  softNudgeContainer: {
    position: 'absolute',
    bottom: 100,
    left: 20,
    right: 20,
    zIndex: 1000,
  },
  softNudgeBlur: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  softNudgeCard: {
    padding: 20,
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  softNudgeEmoji: {
    fontSize: 40,
    marginBottom: 8,
  },
  softNudgeTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  softNudgeMessage: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 20,
  },
  softNudgeButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  softNudgePrimary: {
    flex: 1,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  softNudgePrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  softNudgeSecondary: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  softNudgeSecondaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },

  // Hard Paywall Styles
  hardPaywallContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2000,
  },
  hardPaywallBlur: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
  },
  hardPaywallScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  hardPaywallCard: {
    backgroundColor: 'rgba(28, 28, 30, 0.98)',
    borderRadius: 24,
    padding: 24,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  hardPaywallHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  hardPaywallEmoji: {
    fontSize: 60,
    marginBottom: 12,
  },
  hardPaywallTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  hardPaywallSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
    lineHeight: 22,
  },
  statsBadge: {
    backgroundColor: 'rgba(52, 199, 89, 0.15)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(52, 199, 89, 0.3)',
  },
  statsText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.success,
    textAlign: 'center',
    marginBottom: 4,
  },
  statsSubtext: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
  },
  benefitsSection: {
    marginBottom: 24,
  },
  benefitsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  benefitsList: {
    gap: 12,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitIcon: {
    fontSize: 20,
  },
  benefitText: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.9)',
    flex: 1,
  },
  plansPreview: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  planCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  planCardPopular: {
    backgroundColor: 'rgba(0, 122, 255, 0.15)',
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  popularBadge: {
    position: 'absolute',
    top: -8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  popularBadgeText: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  planName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  planPrice: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 2,
  },
  planAnalyses: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  hardPaywallButton: {
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 16,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
  },
  hardPaywallButtonGradient: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  hardPaywallButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  restoreButton: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  restoreButtonText: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
    textDecorationLine: 'underline',
  },
});
