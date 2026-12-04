import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, typography } from '../../theme';

interface ScanPermissionFallbackProps {
  variant: 'loading' | 'permission-denied' | 'camera-unavailable';
  onRequestPermission?: () => void;
  onManualEntry: () => void;
  onOpenSampleAiReview: () => void;
  onOpenSampleBarcodeReview?: () => void;
}

export function ScanPermissionFallback({
  variant,
  onRequestPermission,
  onManualEntry,
  onOpenSampleAiReview,
  onOpenSampleBarcodeReview,
}: ScanPermissionFallbackProps) {
  if (variant === 'loading') {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Requesting camera permission...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isDenied = variant === 'permission-denied';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.permissionContainer}>
        <Ionicons
          name={isDenied ? 'camera-outline' : 'alert-circle-outline'}
          size={64}
          color={isDenied ? colors.textTertiary : colors.statusExpired}
        />
        <Text style={styles.permissionTitle}>
          {isDenied ? 'Camera Permission Required' : 'Camera Not Available'}
        </Text>
        <Text style={styles.permissionText}>
          {isDenied
            ? 'We need access to your camera to scan product barcodes. Please grant permission in your device settings, or try a sample review below.'
            : 'Camera is not available on this device. Enter a product manually or try a 1-click sample review below.'}
        </Text>

        {isDenied && onRequestPermission && (
          <TouchableOpacity
            style={styles.permissionButton}
            onPress={onRequestPermission}
            testID="request-permission-button"
          >
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.manualEntryButton}
          onPress={onManualEntry}
          testID={isDenied ? 'manual-entry-fallback-button' : 'manual-entry-button'}
        >
          <Text style={styles.manualEntryButtonText}>
            {isDenied ? 'Use Manual Entry Instead' : 'Use Manual Entry'}
          </Text>
        </TouchableOpacity>

        <View style={styles.sampleSection}>
          <Text style={styles.sampleHeading}>No product on hand? Try an offline sample</Text>
          <TouchableOpacity
            style={styles.samplePrimaryButton}
            onPress={onOpenSampleAiReview}
            testID="dev-fixture-review-link"
          >
            <Ionicons name="sparkles-outline" size={16} color={colors.primary} />
            <Text style={styles.samplePrimaryText}>
              Try Sample AI Review (mixed confidence)
            </Text>
          </TouchableOpacity>
          {onOpenSampleBarcodeReview && (
            <TouchableOpacity
              style={styles.sampleSecondaryButton}
              onPress={onOpenSampleBarcodeReview}
              testID="sample-barcode-review-link"
            >
              <Ionicons name="barcode-outline" size={16} color={colors.textSecondary} />
              <Text style={styles.sampleSecondaryText}>
                Try Sample Barcode Prefill (high confidence)
              </Text>
            </TouchableOpacity>
          )}
          <Text style={styles.sampleDisclaimer}>
            Uses deterministic local fixtures — not a live Gemini or barcode API call.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: spacing.sm,
    ...typography.bodyLarge,
    color: colors.textSecondary,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
  },
  permissionTitle: {
    ...typography.title,
    color: colors.textPrimary,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  permissionText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  permissionButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  permissionButtonText: {
    ...typography.bodyLargeStrong,
    color: colors.white,
  },
  manualEntryButton: {
    backgroundColor: 'transparent',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  manualEntryButtonText: {
    ...typography.bodyLargeStrong,
    color: colors.primary,
  },
  sampleSection: {
    marginTop: spacing.xl,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  sampleHeading: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: spacing.xxs,
  },
  samplePrimaryButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.mintSoft,
    borderWidth: 1,
    borderColor: colors.primaryLight,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  samplePrimaryText: {
    ...typography.bodyStrong,
    color: colors.primary,
  },
  sampleSecondaryButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  sampleSecondaryText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  sampleDisclaimer: {
    ...typography.caption,
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: spacing.xxs,
  },
});
