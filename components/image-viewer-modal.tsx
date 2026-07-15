import { Image } from 'expo-image';
import { Modal, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';

export function ImageViewerModal({ imageUri, onClose }: { imageUri: string | null; onClose: () => void }) {
  return (
    <Modal visible={imageUri !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        {imageUri && <Image source={{ uri: imageUri }} style={styles.image} contentFit="contain" />}
        <SafeAreaView style={styles.closeButtonSafeArea}>
          <Pressable onPress={onClose} hitSlop={12} style={styles.closeButton}>
            <IconSymbol name="xmark" size={20} color="#fff" />
          </Pressable>
        </SafeAreaView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#000000e6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  closeButtonSafeArea: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  closeButton: {
    margin: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff33',
  },
});
