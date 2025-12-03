import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  Dimensions,
  SafeAreaView,
  ImageBackground,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';
import { useAPIAnalysis } from '../hooks/useAPIAnalysis';
import { COLORS } from '../config/constants';
import { APIErrorCode } from '../types/api.types';
import { saveAnalysisWithImageUpload, supabase } from '../services/supabase';
import { useAuth } from '../context/AuthContext';
import { getUserSubscriptionDetails } from '../services/subscriptionService';
import { useTrialStatus } from '../hooks/useTrialStatus';
import { TrialCounter } from '../components/ui/TrialCounter';
import { TrialPaywall } from '../components/ui/TrialPaywall';

const { width } = Dimensions.get('window');

export const AnalyzeScreen = ({ navigation }: any) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showProgress, setShowProgress] = useState(false);
  const [showSoftNudge, setShowSoftNudge] = useState(false);
  const { user } = useAuth();

  const {
    state,
    result,
    analyzeImage,
    cancel,
  } = useAPIAnalysis();

  // Use trial status hook
  const {
    status: trialStatus,
    loading: trialLoading,
    error: trialError,
    refreshStatus,
    checkCanAnalyze,
    consumeAnalysis,
  } = useTrialStatus();

  // Refresh trial status when screen is focused
  React.useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      refreshStatus();
    });
    return unsubscribe;
  }, [navigation, refreshStatus]);

  const pickImage = async (source: 'camera' | 'gallery') => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    let result;
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Camera permission is required to take photos');
        return;
      }
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.8,
      });
    } else {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.8,
      });
    }

    if (!result.canceled && result.assets[0]) {
      setSelectedImage(result.assets[0].uri);
    }
  };

  const handleAnalyze = async () => {
    if (!selectedImage) return;

    console.log('🎬 === USER INITIATED ANALYSIS ===');
    console.log('📸 Selected Image:', selectedImage);

    // TRIPLE VALIDATION: Pre-flight check (crack-proof)
    const canAnalyzeCheck = await checkCanAnalyze();
    
    if (!canAnalyzeCheck.allowed) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      
      if (canAnalyzeCheck.reason === 'trial_exhausted') {
        // Show hard paywall - trial exhausted
        console.log('🔒 Trial exhausted, showing paywall');
        return; // Paywall is already visible in render
      } else if (canAnalyzeCheck.reason === 'subscription_limit_reached') {
        Alert.alert(
          '📊 Monthly Limit Reached',
          'You\'ve used all your analyses this month. Upgrade to continue or wait for next billing cycle.',
          [
            {
              text: 'Upgrade Plan',
              onPress: () => navigation.navigate('SubscriptionPlans'),
            },
            {
              text: 'OK',
              style: 'cancel',
            },
          ]
        );
        return;
      } else {
        Alert.alert(
          '🔒 Cannot Analyze',
          canAnalyzeCheck.message || 'Unable to perform analysis at this time.',
          [{ text: 'OK' }]
        );
        return;
      }
    }

    // Show soft nudge if last free analysis
    if (trialStatus && !trialStatus.hasSubscription && trialStatus.analysesRemaining === 1) {
      setShowSoftNudge(true);
      // User can still proceed after seeing nudge
    }
    
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowProgress(true);
    
    try {
      console.log('🚀 Calling analyzeImage from hook...');
      const analysisResult = await analyzeImage(selectedImage);
      
      if (analysisResult) {
        console.log('✅ Analysis completed successfully, uploading image and saving to database...');
        
        let analysisId: string | null = null;
        
        try {
          if (!user?.id) {
            console.error('No authenticated user found');
            Alert.alert('Authentication Error', 'Please log in to save analysis results');
            return;
          }

          const overallScore = analysisResult.overall_assessment?.overall_physique_score ?? 0;
          
          // Use the new function that uploads image to cloud storage first
          analysisId = await saveAnalysisWithImageUpload(
            user.id,
            analysisResult,
            overallScore,
            selectedImage
          );

          if (analysisId) {
            console.log('✅ Analysis and image saved successfully with ID:', analysisId);
          } else {
            console.error('Failed to save analysis to database');
          }
        } catch (e) {
          console.error('Error saving analysis result to database:', e);
        }

        // CONSUME ANALYSIS (server-side decrement) - AFTER successful analysis
        console.log('📉 Consuming analysis credit...');
        const consumeResult = await consumeAnalysis(analysisId || undefined, true);
        
        if (!consumeResult.success) {
          console.error('❌ Failed to consume analysis:', consumeResult.error);
          // Don't block user, but log the error
        } else {
          console.log('✅ Analysis credit consumed successfully');
        }

        // Refresh status to update UI
        await refreshStatus();

        navigation.navigate('Results', { 
          analysis: analysisResult,
          imageUri: selectedImage
        });
      } else {
        console.error('❌ Analysis returned null result');

        // If there's no error in state, this is most likely a user cancellation.
        if (!state.error) {
          console.log('⏹️ Analysis ended with no result and no error (treating as user cancel).');
          return;
        }

        const actions: any[] = [
          { text: 'Retry', onPress: () => handleAnalyze() },
          { text: 'OK', style: 'cancel' },
        ];
        Alert.alert(
          'Analysis Failed', 
          state.error?.userMessage || 'Analysis returned no results. Please try again.',
          actions
        );
      }
    } catch (error) {
      console.error('💥 Analysis exception in AnalyzeScreen:', error);
      const errorMessage = (error as any)?.message || 'Unknown error occurred';
      
      // Don't consume analysis on error
      console.log('❌ Analysis failed, not consuming credit');
      
      const actions: any[] = [
        { text: 'Retry', onPress: () => handleAnalyze() },
        { text: 'Cancel', style: 'cancel' },
      ];
      Alert.alert(
        'Analysis Error', 
        `${errorMessage}\n\nTip: Check the terminal for detailed error logs.`,
        actions
      );
    } finally {
      setShowProgress(false);
      setShowSoftNudge(false);
      console.log('🏁 Analysis UI process completed');
    }
  };


  // Show loading state while checking trial status
  if (trialLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Show hard paywall if trial exhausted and no subscription
  const shouldShowHardPaywall = trialStatus && trialStatus.trialExhausted && !trialStatus.hasSubscription;

  if (shouldShowHardPaywall) {
    return (
      <SafeAreaView style={styles.container}>
        <TrialPaywall
          status={trialStatus!}
          onViewPlans={() => navigation.navigate('SubscriptionPlans')}
          variant="hard"
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header with Trial Counter */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerTextContainer}>
              <Text style={styles.title}>Muscle Analysis</Text>
              <Text style={styles.subtitle}>
                Upload a clear photo of your muscles to get AI-powered analysis
              </Text>
            </View>
            {trialStatus && (
              <TrialCounter status={trialStatus} compact={false} />
            )}
          </View>
        </View>


        {/* Selected Image Preview */}
        {selectedImage && (
          <View style={styles.imagePreview}>
            <Text style={styles.previewTitle}>Selected Image</Text>
            <Image source={{ uri: selectedImage }} style={styles.previewImage} />
            <TouchableOpacity
              style={styles.analyzeButton}
              onPress={handleAnalyze}
              disabled={state.isLoading}
            >
              <Text style={styles.analyzeButtonText}>
                {state.isLoading ? '🔄 Analyzing...' : '🔍 Analyze Muscles'}
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.reuploadButton}
              onPress={() => pickImage('gallery')}
              disabled={state.isLoading}
            >
              <Text style={styles.reuploadButtonText}>
                📷 Re-upload
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Upload Image Section - Only show when no image is selected */}
        {!selectedImage && (
          <View style={styles.uploadSection}>
            <TouchableOpacity 
              style={styles.uploadArea}
              onPress={() => pickImage('gallery')}
            >
              <View style={styles.cloudIcon}>
                <Text style={styles.cloudText}>☁️</Text>
                <Text style={styles.uploadArrow}>↑</Text>
              </View>
              <Text style={styles.uploadText}>Drag file here to upload</Text>
              <Text style={styles.uploadSubtext}>Max file size: 5mb</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Utility Buttons - none for now */}
      </ScrollView>

      {/* Soft Nudge Paywall (1 analysis left) */}
      {showSoftNudge && trialStatus && (
        <TrialPaywall
          status={trialStatus}
          onViewPlans={() => {
            setShowSoftNudge(false);
            navigation.navigate('SubscriptionPlans');
          }}
          onDismiss={() => setShowSoftNudge(false)}
          variant="soft"
        />
      )}

      {/* Progress Modal */}
      <Modal
        visible={showProgress}
        transparent
        animationType="fade"
      >
        <View style={styles.progressOverlay}>
          <View style={styles.progressModal}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.progressTitle}>Analyzing Image</Text>
            <Text style={styles.progressMessage}>
              {state.statusMessage || 'Processing your muscle photo...'}
            </Text>
            {state.progress > 0 && (
              <View style={styles.progressBarContainer}>
                <View style={[styles.progressBar, { width: `${state.progress}%` }]} />
              </View>
            )}
            {state.retryCount > 0 && (
              <Text style={styles.retryText}>Retry attempt: {state.retryCount}</Text>
            )}
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => {
                cancel();
                setShowProgress(false);
              }}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: 20,
    minHeight: Dimensions.get('window').height - 100,
    justifyContent: 'center',
  },
  header: {
    marginBottom: 32,
    marginTop: 20,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
  },
  headerTextContainer: {
    flex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  actionSection: {
    flexDirection: 'row',
    gap: 15,
    marginBottom: 30,
  },
  actionButton: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cameraButton: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  galleryButton: {
    borderColor: COLORS.secondary,
    borderWidth: 2,
  },
  actionButtonIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  imagePreview: {
    alignItems: 'center',
    marginBottom: 30,
  },
  previewTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 12,
  },
  previewImage: {
    width: width * 0.6,
    height: width * 0.8,
    borderRadius: 12,
    marginBottom: 16,
  },
  analyzeButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  analyzeButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  reuploadButton: {
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.textSecondary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 12,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  reuploadButtonText: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },
  infoSection: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 30,
  },
  infoTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 16,
  },
  stepContainer: {
    gap: 12,
  },
  uploadSection: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 40,
  },
  uploadArea: {
    borderWidth: 2,
    borderColor: '#4A90E2',
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 40,
    alignItems: 'center',
    backgroundColor: 'rgba(74, 144, 226, 0.05)',
  },
  cloudIcon: {
    position: 'relative',
    alignItems: 'center',
    marginBottom: 16,
  },
  cloudText: {
    fontSize: 48,
    color: '#4A90E2',
  },
  uploadArrow: {
    position: 'absolute',
    fontSize: 24,
    color: '#4A90E2',
    top: 12,
    fontWeight: 'bold',
  },
  uploadText: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 8,
  },
  uploadSubtext: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  utilitySection: {
    gap: 12,
  },
  utilityButton: {
    backgroundColor: COLORS.surface,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
  },
  utilityButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  progressOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressModal: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    minWidth: width * 0.8,
  },
  progressTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 16,
    marginBottom: 8,
  },
  progressMessage: {
    fontSize: 16,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  progressBarContainer: {
    width: '100%',
    height: 6,
    backgroundColor: COLORS.background,
    borderRadius: 3,
    marginBottom: 16,
  },
  progressBar: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 3,
  },
  retryText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: 16,
  },
  cancelButton: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  cancelButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  restrictedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
    minHeight: Dimensions.get('window').height - 200,
  },
  premiumLockCard: {
    backgroundColor: 'rgba(30, 30, 30, 0.95)',
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 20,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
    maxWidth: 350,
  },
  lockIconContainer: {
    backgroundColor: 'rgba(74, 144, 226, 0.2)',
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 2.5,
    borderColor: COLORS.primary,
  },
  lockIcon: {
    fontSize: 36,
  },
  restrictedTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: 0.8,
  },
  premiumBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    marginBottom: 16,
  },
  premiumBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 1.2,
  },
  restrictedMessage: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
    paddingHorizontal: 8,
  },
  subscriptionButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
    marginBottom: 0,
    width: '100%',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  subscriptionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: 0.4,
  },
  fullScreenBackground: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  demoImage: {
    resizeMode: 'cover',
  },
  blurContainer: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  darkOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.80)',
    width: '100%',
    height: '100%',
  },
  safeAreaContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 20,
  },
});
