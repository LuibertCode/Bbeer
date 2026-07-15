import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Shadow } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { type Comment, useEngagement } from '@/contexts/engagement-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatDateTime, getErrorMessage } from '@/lib/format';

const DANGER_COLOR = '#C0392B';

export function CommentsModal({
  beerId,
  visible,
  onClose,
  onCommentAdded,
  onCommentDeleted,
}: {
  beerId: string;
  visible: boolean;
  onClose: () => void;
  onCommentAdded: () => void;
  onCommentDeleted: () => void;
}) {
  const { fetchComments, addComment, deleteComment } = useEngagement();
  const { session } = useAuth();
  const userId = session!.user.id;
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const iconColor = useThemeColor({}, 'icon');

  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    fetchComments(beerId)
      .then((data) => {
        if (!cancelled) setComments(data);
      })
      .catch((error) => {
        if (!cancelled) Alert.alert('Failed to load comments', getErrorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, beerId, fetchComments]);

  const handlePost = async () => {
    const trimmed = body.trim();
    if (!trimmed) return;
    setPosting(true);
    try {
      const comment = await addComment(beerId, trimmed);
      setComments((prev) => [...prev, comment]);
      setBody('');
      onCommentAdded();
    } catch (error) {
      Alert.alert('Failed to post comment', getErrorMessage(error));
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = (comment: Comment) => {
    Alert.alert('Delete comment', 'Delete this comment?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteComment(comment.id);
            setComments((prev) => prev.filter((c) => c.id !== comment.id));
            onCommentDeleted();
          } catch (error) {
            Alert.alert('Failed to delete comment', getErrorMessage(error));
          }
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ThemedView style={[styles.card, Shadow]} lightColor={cardColor} darkColor={cardColor}>
          <View style={styles.header}>
            <ThemedText type="subtitle">Comments</ThemedText>
            <Pressable onPress={onClose} hitSlop={8}>
              <IconSymbol name="xmark" size={20} color={iconColor} />
            </Pressable>
          </View>

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {loading ? (
              <ActivityIndicator style={styles.loadingIndicator} />
            ) : comments.length === 0 ? (
              <ThemedText style={styles.emptyText}>No comments yet.</ThemedText>
            ) : (
              comments.map((comment) => (
                <View key={comment.id} style={[styles.commentRow, { borderBottomColor: borderColor }]}>
                  <View style={styles.commentBody}>
                    <ThemedText type="defaultSemiBold">@{comment.username}</ThemedText>
                    <ThemedText>{comment.body}</ThemedText>
                    <ThemedText style={styles.commentTime}>{formatDateTime(comment.timestamp)}</ThemedText>
                  </View>
                  {comment.userId === userId && (
                    <Pressable onPress={() => handleDelete(comment)} hitSlop={8}>
                      <IconSymbol name="trash.fill" size={16} color={DANGER_COLOR} />
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.inputRow}>
            <TextInput
              style={[styles.input, { color: textColor, borderColor }]}
              placeholder="Write a comment..."
              placeholderTextColor="#8888"
              value={body}
              onChangeText={setBody}
              multiline
            />
            <Pressable
              onPress={handlePost}
              disabled={posting || body.trim().length === 0}
              style={({ pressed }) => [
                styles.postButton,
                { opacity: pressed || posting || body.trim().length === 0 ? 0.6 : 1 },
              ]}>
              {posting ? <ActivityIndicator /> : <ThemedText type="link">Post</ThemedText>}
            </Pressable>
          </View>
        </ThemedView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#00000088',
  },
  card: {
    padding: 20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '75%',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 4,
  },
  loadingIndicator: {
    marginVertical: 24,
  },
  emptyText: {
    opacity: 0.6,
    textAlign: 'center',
    marginVertical: 24,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  commentBody: {
    flex: 1,
    gap: 2,
  },
  commentTime: {
    fontSize: 12,
    opacity: 0.5,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  input: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    maxHeight: 100,
  },
  postButton: {
    paddingVertical: 10,
  },
});
