import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Shadow } from '@/constants/theme';
import { useBeer } from '@/contexts/beer-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getErrorMessage } from '@/lib/format';

export const CAPTION_PLACEHOLDER = "Let's drink ohrapirtelö";

export function useLogBeerFlow(onSaved?: () => void | Promise<void>) {
  const { addBeer } = useBeer();
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);

  const capture = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Kameraa ei voitu avata', 'Salli kameran käyttö merkataksesi kaljan kuvalla.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      mediaTypes: ['images'],
      quality: 0.7,
    });

    if (!result.canceled && result.assets[0]) {
      setPendingImage(result.assets[0].uri);
      setCaption('');
    }
  };

  const save = async () => {
    if (!pendingImage) return;

    setSaving(true);
    try {
      await addBeer(pendingImage, caption.trim() || CAPTION_PLACEHOLDER);
      setPendingImage(null);
      setCaption('');
      await onSaved?.();
    } catch (error) {
      console.error('addBeer failed:', error);
      Alert.alert('Tallennus epäonnistui', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    if (saving) return;
    setPendingImage(null);
    setCaption('');
  };

  return { pendingImage, caption, setCaption, saving, capture, save, cancel };
}

export function LogBeerModal({
  visible,
  imageUri,
  caption,
  saving,
  onChangeCaption,
  onCancel,
  onSave,
}: {
  visible: boolean;
  imageUri: string | null;
  caption: string;
  saving: boolean;
  onChangeCaption: (text: string) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ThemedView style={[styles.modalCard, Shadow]} lightColor={cardColor} darkColor={cardColor}>
          {imageUri && <Image source={{ uri: imageUri }} style={styles.modalImage} contentFit="cover" />}
          <TextInput
            style={[styles.captionInput, { color: textColor }]}
            placeholder={CAPTION_PLACEHOLDER}
            placeholderTextColor="#8888"
            value={caption}
            onChangeText={onChangeCaption}
          />
          <View style={styles.modalButtons}>
            <Pressable
              style={[styles.modalCancelButton, saving && styles.buttonDisabled]}
              onPress={onCancel}
              disabled={saving}>
              <ThemedText>Peruuta</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.modalSaveButton, saving && styles.buttonDisabled]}
              onPress={onSave}
              disabled={saving}>
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <ThemedText style={styles.modalSaveButtonText}>Jaa feediin</ThemedText>
              )}
            </Pressable>
          </View>
        </ThemedView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#00000088',
  },
  modalCard: {
    padding: 20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    gap: 14,
  },
  modalImage: {
    width: '100%',
    height: 260,
    borderRadius: 16,
  },
  captionInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#8888',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#8882',
  },
  modalSaveButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#B3722C',
  },
  modalSaveButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
