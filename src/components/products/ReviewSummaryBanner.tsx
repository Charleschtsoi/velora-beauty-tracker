import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ReviewSummary } from '../../utils/fieldConfidence';

interface ReviewSummaryBannerProps {
  summary: ReviewSummary;
}

export function ReviewSummaryBanner({ summary }: ReviewSummaryBannerProps) {
  const needsAttention = summary.needsReviewCount > 0 || summary.missingCritical.length > 0;

  return (
    <View
      style={[
        styles.container,
        needsAttention ? styles.caution : styles.calm,
      ]}
      testID="review-summary"
    >
      <Ionicons
        name={summary.needsReviewCount > 0 ? 'alert-circle' : 'checkmark-circle'}
        size={22}
        color={summary.needsReviewCount > 0 ? '#b45309' : '#047857'}
      />
      <View style={styles.copy}>
        <Text style={styles.headline}>{summary.headline}</Text>
        <Text style={styles.detail}>{summary.detail}</Text>
        <Text style={styles.meta}>
          {summary.filledCount} pre-filled
          {summary.needsReviewCount > 0
            ? ` · ${summary.needsReviewCount} to double-check`
            : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 1,
  },
  caution: {
    backgroundColor: '#fffbeb',
    borderColor: '#f59e0b',
  },
  calm: {
    backgroundColor: '#ecfdf5',
    borderColor: '#6ee7b7',
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  headline: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
  },
  detail: {
    fontSize: 13,
    color: '#4b5563',
    lineHeight: 18,
  },
  meta: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
});
