import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DemoProductInput } from '../../config/demoProducts';
import { showcaseCopy } from '../../copy/showcaseCopy';
import { colors, radius, spacing, typography } from '../../theme';

interface PresenterPickerModalProps {
  visible: boolean;
  copy: string;
  products: DemoProductInput[];
  onSelect: (productId: string) => void;
  onClose: () => void;
}

export function PresenterPickerModal({
  visible,
  copy,
  products,
  onSelect,
  onClose,
}: PresenterPickerModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.eyebrow}>{showcaseCopy.pickerEyebrow}</Text>
          <Text style={styles.title}>{showcaseCopy.pickerTitle}</Text>
          <Text style={styles.copy}>{copy}</Text>
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {products.map((product) => (
              <TouchableOpacity
                key={product.id}
                style={styles.item}
                onPress={() => onSelect(product.id)}
                activeOpacity={0.8}
              >
                <View style={styles.itemContent}>
                  <Text style={styles.itemBrand}>{product.brand}</Text>
                  <Text style={styles.itemName}>{product.name}</Text>
                  <Text style={styles.itemMeta}>
                    {product.volume} • {product.matcherHints.packagingColor}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: '75%',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  eyebrow: {
    ...typography.caption,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  title: {
    ...typography.cardTitle,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  copy: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    lineHeight: 20,
  },
  list: {
    marginTop: spacing.md,
  },
  listContent: {
    gap: spacing.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.cream,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  itemContent: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  itemBrand: {
    ...typography.caption,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  itemName: {
    ...typography.bodyLargeStrong,
    color: colors.textPrimary,
    marginTop: 2,
  },
  itemMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 4,
  },
  closeButton: {
    marginTop: spacing.md,
    alignSelf: 'flex-end',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  closeButtonText: {
    ...typography.bodyStrong,
    color: colors.link,
  },
});
