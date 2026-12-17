import { Modal, StyleSheet, Text, View } from 'react-native';

import { AppLoadingCross } from '@/components/AppLoadingCross';
import { theme } from '@/constants/theme';

type Props = {
  visible: boolean;
};

export function SavingWorkoutModal({ visible }: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {}}>
      <View style={styles.backdrop} accessibilityViewIsModal>
        <View style={styles.sheet}>
          <AppLoadingCross size="medium" color={theme.colors.gold} />
          <Text style={styles.label}>Saving</Text>
          <Text style={styles.body}>Your workout is being saved.</Text>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Saving your workout"
            accessibilityValue={{ text: 'In progress' }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: theme.colors.outline,
    paddingVertical: 32,
    paddingHorizontal: 28,
    alignItems: 'center',
  },
  label: {
    fontFamily: theme.fonts.headlineBold,
    fontSize: 14,
    color: theme.colors.gold,
    textTransform: 'uppercase',
    letterSpacing: 2,
    textAlign: 'center',
    marginTop: 18,
    marginBottom: 10,
  },
  body: {
    fontFamily: theme.fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
  },
});
